// Creazione e modifica delle schede, direttamente sul telefono.
// Le schede vivono in S.diario.schede (come quelle importate dal backup del diario):
// gli esercizi che restano conservano il loro storico dei carichi.
import { LIB, MUSCLES } from './exercises.js';
import { ICO_LINK } from './icons.js';
import { INTENSITA, INTENSITA_LABEL } from './exercises_cardio.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LETTERS = 'ABCDEFGHIJ'.split('');
// esercizi aperti nell'editor (righe compatte che si aprono al tocco)
let openEx = new WeakSet();
// attrezzatura da portare, scelta per giornata
export const ATTREZZI = [['cintura', 'Cintura'], ['fasce', 'Fasce'], ['straps', 'Straps'], ['cintura_zavorra', 'Cintura zavorra'], ['ginocchiere', 'Ginocchiere'],
  ['gomitiere', 'Gomitiere'], ['magnesite', 'Magnesite'], ['guanti', 'Guanti'], ['elastici', 'Elastici'], ['cavigliere', 'Cavigliere'], ['scarpe_squat', 'Scarpe da squat'], ['asciugamano', 'Asciugamano']];
export const ATTREZZI_LABEL = Object.fromEntries(ATTREZZI);
const RECUPERI = ['30″', '45″', '60″', '75″', '90″', '2′', '2′30″', '3′', '4′'];
export const TIPI_CARICO = [
  ['barbell', 'Bilanciere'], ['machine', 'Macchina o cavi'], ['sum', 'Due manubri (somma)'], ['single', 'Un manubrio'], ['arm', 'Manubrio per braccio (×2)'],
  ['plate', 'Disco'], ['bw', 'Corpo libero + zavorra'], ['free', 'Altro'], ['cardio', 'Cardio (minuti e intensità)'],
];
// gruppo muscolare per i grafici dello Storico, dal muscolo principale
const GRUPPO = {
  petto: 'Petto', dorso: 'Dorso', trapezi: 'Dorso', lombari: 'Catena posteriore', femorali: 'Catena posteriore',
  deltoidi: 'Spalle', 'deltoidi-ant': 'Spalle', 'deltoidi-post': 'Spalle', bicipiti: 'Bicipiti', avambracci: 'Bicipiti',
  tricipiti: 'Tricipiti', glutei: 'Glutei', abduttori: 'Glutei', quadricipiti: 'Quadricipiti',
};
const clean = (s) => String(s || '').replace(/\s+-\s+|\s+\/\s+/g, ' ').trim();

export function guessLoad(title) {
  const t = title.toLowerCase();
  if (/tapis|\bcorsa\b|cyclette|ellittic|vogator|salto della corda|cardio|spinning|stepper|stair|\bbike\b|camminata(?! del contadino)/.test(t)) return 'cardio';
  if (/zavorr|trazion|dip\b|parallele/.test(t)) return 'bw';
  if (/un manubrio|manubrio su panca|singol/.test(t)) return 'single';
  if (/manubri/.test(t)) return 'sum';
  if (/bilanciere|\bez\b|stacco|squat|military|pendlay/.test(t)) return 'barbell';
  if (/disco/.test(t)) return 'plate';
  return 'machine';
}

// catalogo per la scelta: movimenti disegnati + esercizi creati sul telefono
export function catalog(S) {
  const out = Object.entries(LIB).map(([k, L]) => ({ key: k, title: L.title, primary: L.primary, secondary: L.secondary, custom: false, cardio: !!L.cardio }));
  for (const [k, c] of Object.entries(S.customEx || {})) if (!LIB[k]) out.push({ key: k, title: c.title, primary: c.primary, secondary: c.secondary || [], custom: true, cardio: !!c.cardio });
  return out.sort((a, b) => a.title.localeCompare(b.title, 'it'));
}
const catItem = (S, key) => catalog(S).find((c) => c.key === key);

// ---------------------------------------------------------------- bozza <-> scheda
const mondayOf = (iso) => { const d = new Date(iso + 'T12:00:00Z'); return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); };
const addDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const rangeTxt = (e) => (e.max ? 'max' : e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}` : `${e.range[0]}-${e.range[1]}`) : `${e.reps ?? ''}`);

function toDraft(sch, S, dayName, ssLinks) {
  const giorni = [...new Set([...(sch.giorni || []), ...sch.esercizi.map((e) => e.giorno)])];
  return {
    id: sch.id, titolo: sch.nome.split(' - ')[0], inizio: sch.inizio, settimane: sch.fine ? Math.max(1, Math.round((Date.parse(sch.fine) - Date.parse(sch.inizio)) / 6048e5)) : sch.settimane.length || 8,
    giorni: giorni.map((g) => {
      const exs = sch.esercizi.filter((e) => e.giorno === g);
      const links = ssLinks(sch.id, g, exs);
      return {
        g, nome: dayName(sch, g), attrezzatura: [...((sch.attrezzatura || {})[g] || [])],
        esercizi: exs.map((e) => ({ id: e.id, nome: e.nome, key: e.illustrazione, serie: e.serie, serieSett: Array.isArray(e.serieSettimane) && e.serieSettimane.length > 1 ? [...e.serieSettimane] : null, reps: rangeTxt(e), recupero: e.recupero || '', tipoCarico: e.tipoCarico || 'machine', ss: links.has(e.id),
          ...(e.tipoCarico === 'cardio' ? { minuti: e.minuti ?? '', intensita: e.intensita || 'media' } : {}) })),
      };
    }),
  };
}
function newDraft(today) {
  return { id: null, titolo: 'Nuova scheda', inizio: mondayOf(today), settimane: 8, giorni: [{ g: 'A', nome: 'Giorno A', esercizi: [] }] };
}

function parseReps(t) {
  if (/^\s*max\s*$/i.test(String(t))) return { range: null, reps: null, max: true }; // a cedimento: si registra quante ne fai
  const m = String(t).match(/(\d+)\s*[-–]\s*(\d+)/);
  if (m) { const a = Math.min(+m[1], +m[2]), b = Math.max(+m[1], +m[2]); return { range: [a, b], reps: Math.round((a + b) / 2) }; }
  const n = parseInt(t, 10);
  return Number.isFinite(n) && n > 0 ? { range: [n, n], reps: n } : null;
}

function fromDraft(d, old, S) {
  const id = d.id ?? Math.max(0, ...(S.diario?.schede || []).map((s) => +s.id || 0)) + 1;
  const start = mondayOf(d.inizio);
  // le colonne del diario possono andare oltre la fine della scheda: si tengono se l'inizio non cambia
  const nCol = old && old.inizio === start ? Math.max(d.settimane, (old.settimane || []).length) : d.settimane;
  const settimane = Array.from({ length: nCol }, (_, i) => addDays(start, i * 7));
  const oldEx = new Map((old?.esercizi || []).map((e) => [e.id, e]));
  const esercizi = [];
  let n = 0;
  for (const day of d.giorni) {
    for (const x of day.esercizi) {
      const cat = catItem(S, x.key);
      const prev = oldEx.get(x.id);
      if (x.tipoCarico === 'cardio') {
        // cardio: un blocco con minuti e intensità, niente serie, ripetizioni, recupero e carico
        const min = parseFloat(String(x.minuti ?? '').replace(',', '.'));
        esercizi.push({
          ...(prev || { storico: [], riferimento: null, note: '' }),
          id: x.id || `u${Date.now().toString(36)}${n++}`, giorno: day.g, nome: String(x.nome || '').replace(/\s+/g, ' ').trim() || (cat ? cat.title : 'Cardio'),
          illustrazione: x.key, serie: 1, reps: null, range: null, max: false, recupero: null, tipoCarico: 'cardio',
          minuti: Number.isFinite(min) && min > 0 ? Math.round(min * 10) / 10 : null, intensita: INTENSITA_LABEL[x.intensita] ? x.intensita : 'media',
          gruppo: null, caricoIniziale: null, note: prev ? prev.note || '' : String(x.note || '').trim(),
        });
        continue;
      }
      const pr = parseReps(x.reps) || { range: [10, 10], reps: 10 };
      esercizi.push({
        ...(prev || { storico: [], riferimento: null, note: '' }),
        id: x.id || `u${Date.now().toString(36)}${n++}`, giorno: day.g, nome: String(x.nome || '').replace(/\s+/g, ' ').trim() || (cat ? cat.title : 'Esercizio'),
        illustrazione: x.key, serie: Math.max(1, Math.min(10, +x.serie || 3)),
        // serie diverse per settimana (W1, W2…): la prima vale anche come «serie»
        serieSettimane: Array.isArray(x.serieSett) && x.serieSett.length > 1 ? x.serieSett.slice(0, 26).map((v) => Math.max(1, Math.min(10, +v || 1))) : null,
        // ripetizioni di riferimento del diario: si tengono se il range non cambia
        reps: pr.max ? null : prev && prev.range && pr.range.join() === prev.range.join() ? prev.reps : pr.reps, range: pr.range, max: !!pr.max,
        recupero: x.recupero || null, tipoCarico: x.tipoCarico || 'machine',
        gruppo: prev?.gruppo ?? (cat ? GRUPPO[cat.primary[0]] || null : null),
        note: prev ? (prev.note || '').replace(/Rec\.[^.]*\.\s*/, x.recupero ? `Rec. ${x.recupero}. ` : '') : String(x.note || '').trim(),
        // carico proposto alla prima seduta (schede importate), finché non c'è storico
        caricoIniziale: typeof x.kg === 'number' && x.kg >= 0 ? x.kg : prev?.caricoIniziale ?? null,
      });
    }
  }
  const titolo = clean(d.titolo) || `Scheda ${id}`;
  return {
    ...(old || {}),
    id, nome: `${titolo} - ${d.giorni.map((x) => clean(x.nome) || `Giorno ${x.g}`).join(' / ')}`,
    inizio: start, fine: old && old.inizio === start && old.fine && Math.round((Date.parse(old.fine) - Date.parse(start)) / 6048e5) === d.settimane ? old.fine : addDays(start, d.settimane * 7 - 1),
    giorni: d.giorni.map((x) => x.g), settimane,
    attrezzatura: Object.fromEntries(d.giorni.filter((x) => (x.attrezzatura || []).length).map((x) => [x.g, x.attrezzatura])),
    seduteSvolte: Array.from({ length: nCol }, (_, i) => (old?.seduteSvolte || [])[i] || []),
    esercizi,
  };
}

// ---------------------------------------------------------------- pagine
let draft = null, draftOld = null, picker = null;
let goTo = null; // dove riportare la pagina dopo il disegno: {gi, xi} esercizio, {gi, add: true} pulsante «Aggiungi», {gi} giornata
let gearOpen = new WeakSet(); // giornate con l'elenco dell'attrezzatura aperto

// riga di un esercizio da scegliere (scheda e allenamento libero)
export const pickRow = (c, attr, thumb) => `<button class="pick-item" ${attr}><span class="thumb paper">${thumb}</span><span class="grow"><b>${esc(c.title)}</b><small>${esc(c.primary.map((m) => MUSCLES[m] || m).join(', '))}${c.custom ? ' · creato da te' : ''}</small></span></button>`;

// modifiche non salvate: la bozza com'è ora contro com'era all'apertura
const draftKey = (d) => JSON.stringify({ t: d.titolo, i: d.inizio, s: +d.settimane, g: d.giorni.map((x) => ({ ...x, attrezzatura: x.attrezzatura || [] })) });
const isDirty = () => !!draft && !picker && draft._snap !== draftKey(draft);
function askLeave({ onSave, onLeave }) {
  document.getElementById('askOv')?.remove();
  const ov = Object.assign(document.createElement('div'), { id: 'askOv', className: 'calc-ov' });
  ov.innerHTML = `<div class="calc-sheet" role="dialog" aria-modal="true" aria-labelledby="askT"><h2 id="askT">Vuoi salvare le modifiche?</h2>
    <button class="btn primary block" data-k="save">Salva la scheda</button><button class="btn ghost block" data-k="leave">Esci senza salvare</button><button class="lk" data-k="stay">Continua a modificare</button></div>`;
  document.body.append(ov);
  ov.onclick = (ev) => {
    const k = ev.target.closest('[data-k]')?.dataset.k; if (!k && ev.target !== ov) return;
    ov.remove(); if (k === 'save') onSave(); if (k === 'leave') onLeave();
  };
  ov.querySelector('[data-k="save"]').focus();
}

export function renderSchedeList(ctx) {
  const { DATA, S, $app, setTop, setTab, dShort, todayISO, schedaFor } = ctx;
  setTop('Le tue schede', 'Crea una scheda nuova o modifica quelle esistenti', '#/');
  setTab('home');
  picker = null;
  const cur = DATA.schede.length ? schedaFor(todayISO()) : null;
  let h = `<div style="display:grid;gap:8px;margin-bottom:14px"><a class="btn primary block" href="#/scheda/nuova">+ Nuova scheda</a>
    <label class="btn ghost block" style="cursor:pointer;justify-content:center">Importa scheda (file JSON)<input type="file" id="schImp" accept="application/json,.json,text/plain" hidden></label></div>`;
  if (!DATA.schede.length) h += `<div class="card empty">Nessuna scheda ancora. Creane una: scegli le giornate, gli esercizi dalla lista, serie, ripetizioni e recupero.</div>`;
  if (DATA.schede.length) h += `<div class="sch-list">`;
  for (const s of DATA.schede.slice().reverse()) {
    const n = s.esercizi.length;
    const stato = cur && s.id === cur.id ? 'In corso' : s.inizio > todayISO() ? 'Da iniziare' : 'Passata';
    h += `<a class="sch-item" href="#/scheda/${s.id}"><div class="grow"><b>${esc(s.nome.split(' - ')[0])}</b><div class="muted">${esc(s.nome.split(' - ')[1] || '')}</div>
      <div class="muted small">Dal ${dShort(s.inizio)} al ${dShort(s.fine)} · ${s.giorni.length} ${s.giorni.length === 1 ? 'giornata' : 'giornate'} · ${n} ${n === 1 ? 'esercizio' : 'esercizi'}</div></div><span class="badge ${stato === 'In corso' ? 'on' : ''}">${stato}</span></a>`;
  }
  if (DATA.schede.length) h += `</div>`;
  $app.innerHTML = h;
  bindSchedaImport(ctx);
}

// Importa una scheda da file JSON (formato «palestra-scheda», vedi docs/formato-scheda.md):
// apre l'editor con la bozza precompilata, la scheda si salva solo con Salva.
function bindSchedaImport(ctx) {
  const { S, toast, todayISO } = ctx;
  const inp = document.getElementById('schImp'); if (!inp) return;
  inp.onchange = async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    let res;
    try {
      const { parseSchedaJSON } = await import('./scheda-import.js');
      res = parseSchedaJSON(await f.text(), { lib: LIB, muscles: MUSCLES, customEx: S.customEx || {}, guessLoad });
    } catch (e) { toast('File non leggibile come scheda'); return; }
    if (!res || !res.ok) {
      const err = (res && res.errori) || ['formato sconosciuto'];
      const box = document.getElementById('schImpErr') || Object.assign(document.createElement('div'), { id: 'schImpErr', className: 'card imp-err' });
      box.innerHTML = `<b>Questa scheda non si può importare</b><ul>${err.slice(0, 8).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
      ctx.$app.prepend(box); window.scrollTo(0, 0); return;
    }
    const nuovi = res.nuoviEsercizi || {};
    const add = Object.entries(nuovi).filter(([k, v]) => v && v.title && Array.isArray(v.primary) && !LIB[k] && !(S.customEx || {})[k]);
    if (add.length) { S.customEx = { ...(S.customEx || {}), ...Object.fromEntries(add) }; ctx.save(); }
    draft = { ...res.draft, inizio: res.draft.inizio || mondayOf(todayISO()), settimane: res.draft.settimane || 8, _for: 'nuova', _avvisi: res.avvisi || [], _importata: f.name };
    draftOld = null; picker = null;
    if (location.hash === '#/scheda/nuova') renderSchedaEdit('nuova', ctx); else location.hash = '#/scheda/nuova';
  };
}

export function renderSchedaEdit(id, ctx0) {
  const ctx = { ...ctx0, giorno: null }; // i ridisegni successivi non devono tornare alla giornata di partenza
  const { DATA, S, $app, setTop, setTab, todayISO, dayName, ssLinks, toast } = ctx;
  const key = id === 'nuova' ? 'nuova' : +id;
  if (!draft || draft._for !== key) {
    picker = null;
    if (key === 'nuova') { draft = newDraft(todayISO()); draftOld = null; }
    else {
      const sch = DATA.schede.find((s) => s.id === key);
      if (!sch) { location.hash = '#/schede'; return; }
      draft = toDraft(sch, S, dayName, ssLinks); draftOld = sch;
    }
    draft._for = key;
    draft._snap = draftKey(draft);
  }
  // arrivo da «Modifica giornata»: si apre su quella giornata e all'uscita si torna lì
  if (ctx0.giorno) {
    const gi = draft.giorni.findIndex((x) => x.g === ctx0.giorno);
    picker = null; draft._ret = `#/giorno/${encodeURIComponent(ctx0.giorno)}`; if (gi >= 0) goTo = { gi };
    history.replaceState(null, '', `#/scheda/${id}`);
  }
  setTop(key === 'nuova' ? 'Nuova scheda' : `Modifica scheda ${key}`, 'Le modifiche valgono quando premi Salva', '#/schede');
  setTab('home');
  document.body.classList.add('ed-page');
  if (picker) return renderPicker(ctx);
  const uscita = draft._ret || '#/schede';
  document.getElementById('back').onclick = () => {
    const via = () => { draft = null; location.hash = uscita; };
    if (isDirty()) askLeave({ onSave: () => document.getElementById('sSave').click(), onLeave: via }); else via();
  };

  const d = draft;
  let h = '';
  if (d._importata) {
    h += `<div class="card imp-ok"><b>Scheda importata da ${esc(d._importata)}</b><div class="small">Controlla giornate ed esercizi, poi premi «Salva la scheda».</div>${d._avvisi.length ? `<ul class="small">${d._avvisi.slice(0, 12).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>`;
  }
  h += `<div class="settings set-rows ed-head">
    <label>Nome<input id="sTit" value="${esc(d.titolo)}" maxlength="60"></label>
    <label>Inizio (lunedì)<input type="date" id="sIni" value="${d.inizio}"></label>
    <label>Settimane<input type="number" id="sSet" min="1" max="26" inputmode="numeric" value="${d.settimane}"></label></div>`;
  const loadLbl = (v) => ((TIPI_CARICO.find(([k]) => k === v) || [])[1] || '').toLowerCase();
  const rowSub = (x) => (x.tipoCarico === 'cardio' ? `Cardio · ${x.minuti ? `${x.minuti} min` : 'minuti liberi'} · intensità ${(INTENSITA_LABEL[x.intensita] || 'media').toLowerCase()}`
    : `${x.serieSett && x.serieSett.length > 1 ? x.serieSett.join('·') : x.serie} × ${String(x.reps).replace('-', '–')}${x.recupero ? ` · ${x.recupero}` : ''} · ${loadLbl(x.tipoCarico)}`);
  d.giorni.forEach((day, gi) => {
    h += `<div class="sec-h ed-sec" data-day="${gi}"><h3>Giornata ${day.g}</h3>${d.giorni.length > 1 ? `<div class="r"><button class="lk" data-delday="${gi}">Elimina giornata</button></div>` : ''}</div>
      <div class="ed-day"><label class="ed-name"><span class="cap">Nome</span><input data-dname="${gi}" value="${esc(day.nome)}" maxlength="40"></label>
      <div class="ed-name"><span class="cap">Attrezzatura da portare</span><div class="chips pick gear-pick">${[...(day.attrezzatura || []), ...(gearOpen.has(day) ? ATTREZZI.map(([k]) => k).filter((k) => !(day.attrezzatura || []).includes(k)) : [])].map((k) => `<button type="button" data-gear="${gi}:${esc(k)}" class="${(day.attrezzatura || []).includes(k) ? 'on' : ''}" aria-pressed="${(day.attrezzatura || []).includes(k)}">${esc(ATTREZZI_LABEL[k] || k)}</button>`).join('')}${gearOpen.has(day) ? '' : `<button type="button" class="add" data-gearopen="${gi}">+ Aggiungi</button>`}${gearOpen.has(day) ? `<button type="button" class="add" data-gearnew="${gi}">+ Altro</button><button type="button" class="lk" data-gearopen="${gi}">Fatto</button>` : ''}</div>
      ${gearOpen.has(day) || (day.attrezzatura || []).length ? '<div class="hint-i">Comparirà in home come «Porta con te».</div>' : ''}</div>
      <span class="cap">Esercizi</span>`;
    if (!day.esercizi.length) h += `<div class="muted small" style="padding:6px 0">Nessun esercizio: aggiungine uno dalla lista.</div>`;
    day.esercizi.forEach((x, xi) => {
      const cat = catItem(S, x.key);
      const inPrev = xi > 0 && day.esercizi[xi - 1].ss;
      if (x.ss && !inPrev) h += `<div class="ss-grp">`;
      h += `<details class="ed-ex" data-g="${gi}" data-x="${xi}"${openEx.has(x) ? ' open' : ''}>
        <summary><span class="n">${xi + 1}</span><span class="grow"><b>${esc(x.nome)}</b><small>${esc(rowSub(x))}</small></span><span class="hd" aria-hidden="true">⋮⋮</span></summary>
        <div class="ed-body"><div class="row"><input class="ed-nome grow" data-f="nome" value="${esc(x.nome)}" aria-label="Nome dell'esercizio">
          <button class="ic" data-a="up" aria-label="Sposta su" ${xi === 0 ? 'disabled' : ''}>↑</button><button class="ic" data-a="down" aria-label="Sposta giù" ${xi === day.esercizi.length - 1 ? 'disabled' : ''}>↓</button><button class="ic" data-a="del" aria-label="Togli">✕</button></div>
        <div class="muted small">${cat ? esc(cat.primary.map((m) => MUSCLES[m]).join(', ')) + (cat.custom ? ' · creato da te' : '') : ''}</div>
        ${x.tipoCarico === 'cardio' ? `<div class="ed-grid">
          <label>Minuti<input type="number" min="1" max="300" inputmode="numeric" data-f="minuti" value="${esc(x.minuti ?? '')}" placeholder="20"></label>
          <label>Intensità<select data-f="intensita">${INTENSITA.map(([v, l]) => `<option value="${v}" ${v === x.intensita ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        </div>` : `<div class="ed-grid">
          <label>Serie<input data-f="serie" inputmode="decimal" value="${x.serieSett && x.serieSett.length > 1 ? x.serieSett.join(' ') : x.serie}" placeholder="3" title="Un numero, oppure una serie per settimana: 3 3 4 4 4 4 5 2"></label>
          <label>Ripetizioni<input data-f="reps" value="${esc(x.reps)}" placeholder="8-10" inputmode="text"></label>
          <label>Recupero<select data-f="recupero"><option value="">—</option>${[...new Set([...RECUPERI, x.recupero].filter(Boolean))].map((r) => `<option ${r === x.recupero ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
          <label>Carico<select data-f="tipoCarico">${TIPI_CARICO.filter(([v]) => v !== 'cardio').map(([v, l]) => `<option value="${v}" ${v === x.tipoCarico ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        </div>`}</div></details>`;
      if (inPrev && !x.ss) h += `</div>`;
      if (xi < day.esercizi.length - 1) h += `<button class="ss-link${x.ss ? ' on' : ''}" data-ss="${gi}:${xi}" aria-pressed="${x.ss}">${x.ss ? ICO_LINK + 'In superserie · tocca per separare' : '+ Superserie con il successivo'}</button>`;
    });
    h += `<button class="add-ex" data-add="${gi}">+ Aggiungi esercizio</button></div>`;
  });
  if (d.giorni.length < LETTERS.length) h += `<button class="btn ghost block" id="addDay" style="margin-top:12px">+ Aggiungi giornata</button>`;
  if (draftOld) h += `<button class="lk danger" id="sDel" style="margin-top:22px">Elimina questa scheda</button>`;
  h += `<div class="save-bar"><button class="btn primary block" id="sSave">Salva la scheda</button></div>`;
  $app.innerHTML = h;

  // eventi
  const num = (v, lo, hi, dflt) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt; };
  document.getElementById('sTit').oninput = (ev) => { d.titolo = ev.target.value; };
  document.getElementById('sIni').onchange = (ev) => { if (ev.target.value) d.inizio = ev.target.value; };
  document.getElementById('sSet').onchange = (ev) => { d.settimane = num(ev.target.value, 1, 26, d.settimane); ev.target.value = d.settimane; };
  $app.querySelectorAll('[data-dname]').forEach((i) => { i.oninput = () => { d.giorni[+i.dataset.dname].nome = i.value; }; });
  $app.querySelectorAll('[data-gear]').forEach((b) => {
    b.onclick = () => {
      const [gi, k] = [+b.dataset.gear.split(':')[0], b.dataset.gear.slice(b.dataset.gear.indexOf(':') + 1)];
      const day = d.giorni[gi]; const l = day.attrezzatura || (day.attrezzatura = []);
      if (l.includes(k)) l.splice(l.indexOf(k), 1); else l.push(k);
      b.classList.toggle('on', l.includes(k)); b.setAttribute('aria-pressed', l.includes(k));
    };
  });
  $app.querySelectorAll('[data-gearopen]').forEach((b) => { b.onclick = () => { const day = d.giorni[+b.dataset.gearopen]; if (gearOpen.has(day)) gearOpen.delete(day); else gearOpen.add(day); renderSchedaEdit(id, ctx); }; });
  $app.querySelectorAll('[data-gearnew]').forEach((b) => {
    b.onclick = () => {
      const t = clean(prompt('Attrezzatura da aggiungere (es. Cintura per dip)') || '').slice(0, 30); if (!t) return;
      const day = d.giorni[+b.dataset.gearnew]; day.attrezzatura = [...new Set([...(day.attrezzatura || []), t])]; renderSchedaEdit(id, ctx);
    };
  });
  $app.querySelectorAll('.ed-ex').forEach((row) => {
    const x = d.giorni[+row.dataset.g].esercizi[+row.dataset.x];
    row.ontoggle = () => { if (row.open) openEx.add(x); else openEx.delete(x); };
    row.querySelectorAll('[data-f]').forEach((i) => {
      i.onchange = i.oninput = () => {
        const f = i.dataset.f;
        if (f === 'serie') {
          // «3» = stesse serie ogni settimana; «3 3 4 4 4 4 5 2» = una per settimana
          const l = (i.value.match(/\d+/g) || []).map((v) => Math.max(1, Math.min(10, +v))).slice(0, 26);
          if (l.length) { x.serie = l[0]; x.serieSett = l.length > 1 ? l : null; }
        } else x[f] = i.value;
        const sm = row.querySelector('summary small'), nb = row.querySelector('summary b');
        if (nb) nb.textContent = x.nome;
        if (sm) sm.textContent = rowSub(x);
      };
    });
    row.querySelectorAll('[data-a]').forEach((b) => {
      b.onclick = () => {
        const list = d.giorni[+row.dataset.g].esercizi, k = +row.dataset.x;
        if (b.dataset.a === 'del') list.splice(k, 1);
        // spostando un esercizio i legami di superserie restano sulle posizioni
        const swap = (i, j) => { [list[i], list[j]] = [list[j], list[i]]; [list[i].ss, list[j].ss] = [list[j].ss, list[i].ss]; };
        if (b.dataset.a === 'up' && k > 0) swap(k - 1, k);
        if (b.dataset.a === 'down' && k < list.length - 1) swap(k, k + 1);
        if (list.length) list[list.length - 1].ss = false;
        renderSchedaEdit(id, ctx);
      };
    });
  });
  $app.querySelectorAll('[data-ss]').forEach((b) => { b.onclick = () => { const [gi, xi] = b.dataset.ss.split(':').map(Number); const x = d.giorni[gi].esercizi[xi]; x.ss = !x.ss; renderSchedaEdit(id, ctx); }; });
  $app.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => { picker = { gi: +b.dataset.add, q: '', create: false }; renderSchedaEdit(id, ctx); window.scrollTo(0, 0); }; });
  $app.querySelectorAll('[data-delday]').forEach((b) => { b.onclick = () => { const gi = +b.dataset.delday; if (d.giorni[gi].esercizi.length && !confirm(`Eliminare la giornata ${d.giorni[gi].g} con i suoi esercizi?`)) return; d.giorni.splice(gi, 1); renderSchedaEdit(id, ctx); }; });
  const ad = document.getElementById('addDay');
  if (ad) ad.onclick = () => { const g = LETTERS.find((l) => !d.giorni.some((x) => x.g === l)); d.giorni.push({ g, nome: `Giorno ${g}`, esercizi: [], attrezzatura: [] }); renderSchedaEdit(id, ctx); };
  document.getElementById('sSave').onclick = () => {
    if (!d.giorni.some((x) => x.esercizi.length)) { toast('Aggiungi almeno un esercizio'); return; }
    const bad = d.giorni.flatMap((x) => x.esercizi).find((x) => x.tipoCarico !== 'cardio' && !parseReps(x.reps));
    if (bad) { toast(`Ripetizioni non valide per ${bad.nome}: scrivi ad esempio 10 o 8-10`); return; }
    if (draftOld && mondayOf(d.inizio) !== draftOld.inizio && (draftOld.esercizi.some((e) => e.storico.length) || (S.sessions || []).some((s) => s.scheda === draftOld.id))
      && !confirm('Cambiando la data di inizio, le settimane già registrate si spostano con la nuova data. Continuare?')) return;
    const sch = fromDraft(d, draftOld, S);
    const schede = (S.diario?.schede || []).filter((s) => s.id !== sch.id);
    schede.push(sch); schede.sort((a, b) => (a.inizio < b.inizio ? -1 : a.inizio > b.inizio ? 1 : a.id - b.id));
    S.diario = { ...(S.diario || { generato: null, pesate: [], misure: [], contesto: {}, piani: [] }), schede, modificato: new Date().toISOString() };
    // superserie: legami salvati per giornata
    const ss = { ...(S.settings.superserie || {}) };
    for (const day of d.giorni) {
      const ids = sch.esercizi.filter((e) => e.giorno === day.g);
      ss[`${sch.id}-${day.g}`] = day.esercizi.map((x, i) => (x.ss && ids[i + 1] ? ids[i].id : null)).filter(Boolean);
    }
    S.settings.superserie = ss;
    ctx.save(); draft = null; toast(`Scheda «${clean(d.titolo)}» salvata`); location.hash = uscita;
  };
  const del = document.getElementById('sDel');
  if (del) del.onclick = () => {
    if (!confirm('Eliminare questa scheda? Gli allenamenti già registrati restano nello storico, ma senza scheda non si possono più aprire.')) return;
    S.diario.schede = S.diario.schede.filter((s) => s.id !== draftOld.id); S.diario.modificato = new Date().toISOString();
    const cur = S.current && (S.sessions || []).find((s) => s.id === S.current);
    if (cur && cur.scheda === draftOld.id) { cur.chiusa = true; S.current = null; }
    ctx.save(); draft = null; location.hash = '#/schede';
  };
  if (goTo) {
    const { gi, xi, add } = goTo; goTo = null;
    const el = xi != null ? $app.querySelector(`.ed-ex[data-g="${gi}"][data-x="${xi}"]`) : $app.querySelector(add ? `[data-add="${gi}"]` : `[data-day="${gi}"]`);
    // la pagina torna in cima al cambio di indirizzo, quindi si aspetta il disegno
    if (el) requestAnimationFrame(() => { if (!el.isConnected) return; const top = el.getBoundingClientRect().top + window.scrollY; window.scrollTo(0, top - (xi != null || add ? window.innerHeight * 0.3 : 64)); });
  }
}

function renderPicker(ctx) {
  const { S, $app, toast } = ctx;
  const day = draft.giorni[picker.gi], gi = picker.gi;
  const chiudi = () => { picker = null; goTo = { gi, add: true }; ctx.rerender(); };
  ctx.setTop(picker.create ? 'Nuovo esercizio' : 'Scegli un esercizio', `Giornata ${day.g} · ${day.nome}`, '#/schede');
  document.body.classList.add('ed-page', 'pick-page');
  document.getElementById('back').onclick = picker.create ? () => { picker.create = false; ctx.rerender(); } : chiudi;
  if (picker.create) {
    const opts = Object.entries(MUSCLES);
    $app.innerHTML = `<div class="card settings"><label>Nome<input id="cNome" value="${esc(picker.q)}" maxlength="50" placeholder="es. Pressa 45°"></label>
      <div class="small muted">Muscoli principali</div><div class="chips pick" id="cPri">${opts.map(([k, l]) => `<button data-m="${k}">${esc(l)}</button>`).join('')}</div>
      <div class="small muted">Muscoli secondari (facoltativi)</div><div class="chips pick" id="cSec">${opts.map(([k, l]) => `<button data-m="${k}">${esc(l)}</button>`).join('')}</div>
      <label>Carico<select id="cLoad">${TIPI_CARICO.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      <button class="btn primary block" id="cSave">Crea e aggiungi</button></div>`;
    const toggle = (box) => box.addEventListener('click', (ev) => { const b = ev.target.closest('[data-m]'); if (b) b.classList.toggle('on'); });
    toggle(document.getElementById('cPri')); toggle(document.getElementById('cSec'));
    document.getElementById('cNome').oninput = (ev) => { document.getElementById('cLoad').value = guessLoad(ev.target.value); };
    document.getElementById('cLoad').value = guessLoad(picker.q);
    document.getElementById('cSave').onclick = () => {
      const nome = clean(document.getElementById('cNome').value);
      const pri = [...document.querySelectorAll('#cPri .on')].map((b) => b.dataset.m);
      const sec = [...document.querySelectorAll('#cSec .on')].map((b) => b.dataset.m).filter((m) => !pri.includes(m));
      if (!nome) { toast('Scrivi il nome dell\'esercizio'); return; }
      if (!pri.length) { toast('Scegli almeno un muscolo principale'); return; }
      const key = 'c_' + nome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + Date.now().toString(36).slice(-4);
      const tipo = document.getElementById('cLoad').value;
      S.customEx = { ...(S.customEx || {}), [key]: { title: nome, primary: pri, secondary: sec, ...(tipo === 'cardio' ? { cardio: true } : {}) } };
      ctx.save();
      day.esercizi.push(tipo === 'cardio' ? { id: null, nome, key, serie: 1, reps: '', recupero: '', tipoCarico: 'cardio', minuti: 20, intensita: 'media', ss: false }
        : { id: null, nome, key, serie: 3, reps: '8-10', recupero: '90″', tipoCarico: tipo, ss: false }); openEx.add(day.esercizi[day.esercizi.length - 1]);
      picker = null; goTo = { gi, xi: day.esercizi.length - 1 }; toast(`«${nome}» creato e aggiunto`); ctx.rerender();
    };
    return;
  }
  const list = catalog(S);
  const draw = () => {
    const q = picker.q.trim().toLowerCase();
    const f = list.filter((c) => !q || c.title.toLowerCase().includes(q) || c.primary.some((m) => MUSCLES[m].toLowerCase().includes(q)));
    document.getElementById('pList').innerHTML = f.map((c) => pickRow(c, `data-k="${esc(c.key)}"`, ctx.thumb(c.key, c.title))).join('') ||
      `<div class="card empty">Nessun esercizio con «${esc(picker.q)}».</div>`;
  };
  $app.innerHTML = `<input class="search" id="pq" type="search" placeholder="Cerca per nome o muscolo" value="${esc(picker.q)}">
    <button class="add-ex" id="pNew">+ Crea un esercizio nuovo</button>
    <div id="pList" class="pick-list"></div>`;
  draw();
  document.getElementById('pq').oninput = (ev) => { picker.q = ev.target.value; draw(); };
  document.getElementById('pNew').onclick = () => { picker.create = true; ctx.rerender(); };
  document.getElementById('pList').onclick = (ev) => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const c = list.find((x) => x.key === b.dataset.k);
    day.esercizi.push(c.cardio ? { id: null, nome: c.title, key: c.key, serie: 1, reps: '', recupero: '', tipoCarico: 'cardio', minuti: 20, intensita: 'media', ss: false }
      : { id: null, nome: c.title, key: c.key, serie: 3, reps: '8-10', recupero: '90″', tipoCarico: guessLoad(c.title), ss: false }); openEx.add(day.esercizi[day.esercizi.length - 1]);
    picker = null; goTo = { gi, xi: day.esercizi.length - 1 }; toast(`${c.title} aggiunto alla giornata ${day.g}`); ctx.rerender();
  };
}
