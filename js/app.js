import { figureSVG4, pairSVG4 } from './figure4.js';
import { LIB, MUSCLES } from './exercises.js';
import { INTENSITA, INTENSITA_LABEL } from './exercises_cardio.js';
import { bodyMapSVG, muscoloAt } from './bodymap.js';
import { makeStats, serieIn, serieTxt } from './stats.js';
import { renderSchedeList, renderSchedaEdit, pickRow, catalog, guessLoad, ATTREZZI_LABEL } from './editor.js';
import { lineChart, barChart, pairBars, initTips } from './charts.js';
import { openCalc, ICON_CALC } from './calc.js';
import * as CY from './ciclo.js';
import { allineaCarichi, cambiaTipoCarico, riportaSettimaneOltre, nSettimane } from './carichi.js';
import { ICO_PLAY, ICO_PAUSE, ICO_LINK, ICO_CHECK } from './icons.js';

// ---------------------------------------------------------------- stato
const KEY = 'palestra.v1';
const $app = document.getElementById('app');
const EMPTY_DIARIO = { generato: null, pesate: [], misure: [], contesto: {}, piani: [], schede: [] };
let DATA = null;
const setData = () => { DATA = { ...EMPTY_DIARIO, ...(S.diario || {}) }; };
const hasScheda = () => DATA.schede.length > 0;
let S = loadState();

function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && Array.isArray(s.sessions)) return { settings: {}, pesate: [], misure: [], ...s };
  } catch (e) { /* storage non disponibile */ }
  return { sessions: [], pesate: [], misure: [], exported: [], current: null, settings: {} };
}
function save() {
  allinea();
  setData();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Impossibile salvare sul dispositivo'); }
}

// carichi nell'unità scelta per ogni esercizio (per braccio / somma) e sedute oltre la fine della scheda
function allinea() {
  if (!S.diario || !Array.isArray(S.diario.schede)) return 0;
  return allineaCarichi(S.diario.schede, S.sessions) + riportaSettimaneOltre(S.diario.schede, S.sessions, S.settings.continuaScheda);
}

// ---------------------------------------------------------------- utilità
// nei titoli in Fraunces il «+» è troppo piccolo: lo mostro in Public Sans
const ttl = (t) => esc(t).replace(/\+/g, '<span class="pl">+</span>');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => (n == null || n === '' || Number.isNaN(+n) ? '–' : (+n).toLocaleString('it-IT', { maximumFractionDigits: d, useGrouping: 'always' }));
// singolare o plurale
const nEs = (n) => `${n} ${n === 1 ? 'esercizio' : 'esercizi'}`;
const parseNum = (v) => { if (v == null || v === '') return null; const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dShort = (iso) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) : '');
const dLong = (iso) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }) : '');
const STEP = { sum: 2, single: 1, barbell: 2.5, machine: 5, plate: 2.5, bw: 1.25, free: 1 };
const LOAD_LABEL = { sum: 'kg totali', single: 'kg', arm: 'kg/braccio', barbell: 'kg', machine: 'kg', plate: 'kg', bw: 'zavorra kg', free: 'kg' };

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}

function restSeconds(txt, range) {
  if (txt) {
    const m = txt.match(/(\d+)\s*′(?:\s*(\d+)\s*″)?/);
    if (m) return +m[1] * 60 + (m[2] ? +m[2] : 0);
    const s = txt.match(/(\d+)\s*″/);
    if (s) return +s[1];
  }
  if (range && range[1] <= 6) return 180;
  if (range && range[1] <= 10) return 120;
  return 90;
}

// ---------------------------------------------------------------- dati
function schedaFor(dateISO) {
  const list = DATA.schede.filter((s) => s.inizio && s.inizio <= dateISO);
  return list.length ? list[list.length - 1] : DATA.schede[DATA.schede.length - 1];
}
function weekFor(scheda, dateISO) {
  let w = 1;
  scheda.settimane.forEach((d, i) => { if (d && d <= dateISO) w = i + 1; });
  return w;
}
// settimana corrente: quella del calendario, o più avanti se Danilo è passato alla successiva a mano
function curWeek(sch, today = todayISO()) {
  const auto = weekFor(sch, today);
  const a = S.settings.weekAdv;
  const w = a && a.scheda === sch.id ? Math.max(auto, Math.min(a.week, sch.settimane.length)) : auto;
  // scheda finita: non si va oltre l'ultima settimana prevista, salvo «vai avanti con questa»
  return sch.fine && S.settings.continuaScheda !== sch.id ? Math.min(w, nSettimane(sch)) : w;
}
// primo giorno di una settimana della scheda
const weekStart = (sch, w) => sch.settimane[w - 1] || addDays(sch.settimane.find(Boolean) || sch.inizio, 7 * (w - 1));
function weekRange(sch, w) {
  const a = new Date(weekStart(sch, w) + 'T12:00:00'), b = new Date(addDays(weekStart(sch, w), 6) + 'T12:00:00');
  const m = (d) => d.toLocaleDateString('it-IT', { month: 'short' }).replace('.', '');
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${m(b)}` : `${a.getDate()} ${m(a)} – ${b.getDate()} ${m(b)}`;
}
let homeWeek = null; // settimana che si sta guardando in home con le frecce (null = quella corrente)
function dayName(scheda, g) {
  const parts = (scheda.nome.split(' - ')[1] || '').split(' / ');
  const i = scheda.giorni.indexOf(g);
  return parts.length === scheda.giorni.length ? parts[i] : `Giorno ${g}`;
}
// scheda di una sessione: quella vera, o una scheda virtuale con gli esercizi dell'allenamento libero
function sessSch(sess) {
  if (!sess) return null;
  if (sess.libero) return { id: 'L' + sess.id, nome: `${sess.titolo || 'Allenamento libero'} - Libero`, giorni: ['L'], settimane: [], seduteSvolte: [], esercizi: sess.lista || [] };
  return DATA.schede.find((s) => s.id === sess.scheda) || null;
}
const sessLabel = (sess) => (sess.libero ? 'allenamento libero' : `giorno ${sess.giorno}`);
const exById = (id) => { for (const s of DATA.schede) for (const e of s.esercizi) if (e.id === id) return { ex: e, scheda: s }; return null; };
const libFor = (ex) => LIB[ex.illustrazione] || null;
const customFor = (ex) => (S.customEx || {})[ex.illustrazione] || null;
const musclesFor = (ex) => libFor(ex) || customFor(ex) || { primary: [], secondary: [] };
// cardio: si segnano minuti e intensità invece di carico e ripetizioni
const isCardio = (ex) => !!ex && (ex.tipoCarico === 'cardio' || !!(LIB[ex.illustrazione] || {}).cardio || !!((S.customEx || {})[ex.illustrazione] || {}).cardio);
const intLbl = (k) => (INTENSITA_LABEL[k] || '').toLowerCase();
const cardioDone = (r) => (r && !r.saltato ? r.serie.filter((x) => x.fatto && x.minuti != null) : []);
const cardioTxt = (bl) => (bl.length === 1 ? `${fmt(bl[0].minuti)} min · intensità ${intLbl(bl[0].intensita)}` : bl.map((b) => `${fmt(b.minuti)} min ${intLbl(b.intensita)}`).join(' + '));
const cardioPlan = (e) => (e.minuti ? `${fmt(e.minuti)} min` : 'minuti liberi') + (e.intensita ? ` · intensità ${intLbl(e.intensita)}` : '');
// tutte le volte di un esercizio cardio (schede e allenamenti liberi), in ordine di data
function cardioHist(key, exclude) {
  const out = [];
  for (const s of S.sessions) {
    if (s.id === exclude) continue;
    const lista = s.libero ? s.lista || [] : sessSch(s)?.esercizi.filter((e) => e.giorno === s.giorno) || [];
    for (const e of lista) if (e.illustrazione === key) { const bl = cardioDone(s.esercizi[e.id]); if (bl.length) out.push({ data: s.data, blocchi: bl, minuti: bl.reduce((a, b) => a + b.minuti, 0), intensita: bl[bl.length - 1].intensita, dove: s.libero ? 'Libero' : `S${s.scheda}`, settimana: s.settimana }); }
  }
  return out.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
}
const cardioMin = (sess) => Object.values(sess.esercizi || {}).reduce((a, r) => a + cardioDone(r).reduce((m, b) => m + b.minuti, 0), 0);
// disegni in versione uomo o donna secondo il sesso nelle impostazioni (uomo se non indicato)
const sexFig = () => (S.settings.sesso === 'f' ? 'f' : 'm');
const figureSVG = (lib, t, o = {}) => figureSVG4(lib, t, { ...o, sex: sexFig() });
// miniatura: disegno del movimento, o mappa dei muscoli per gli esercizi creati sul telefono
function thumbHTML(ex, label) {
  const lib = libFor(ex); if (lib) return figureSVG(lib, 1, { lite: true, label: label || lib.title });
  const c = customFor(ex); return c ? bodyMapSVG(c.primary, c.secondary || [], { sex: sexFig() }) : '';
}

function bodyweight(dateISO) {
  const all = [...DATA.pesate, ...(S.pesate || [])].filter((x) => x.data <= (dateISO || '9999')).sort((a, b) => (a.data < b.data ? -1 : 1));
  if (!all.length) return 64;
  // come nel diario: media delle pesate della settimana (da lunedì); se non ce ne sono, le ultime 4
  const d = new Date((dateISO || todayISO()) + 'T12:00:00Z');
  const mon = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
  const week = all.filter((x) => x.data >= mon);
  const use = week.length ? week : all.slice(-4);
  return Math.round((use.reduce((a, b) => a + b.peso, 0) / use.length) * 100) / 100;
}

function sessionEntry(sess, ex) {
  const r = sess.esercizi[ex.id];
  if (!r || r.saltato) return null;
  const done = r.serie.filter((x) => x.fatto && x.carico != null);
  if (!done.length) return null;
  const reps = done.map((x) => x.reps ?? ex.reps);
  const loads = done.map((x) => x.carico);
  const top = Math.max(...loads);
  return {
    settimana: sess.settimana, data: sess.data, carico: top, reps: Math.round((reps.reduce((a, b) => a + b, 0) / reps.length) * 100) / 100,
    serie: done, fonte: 'app', sessione: sess.id,
  };
}

// storico di un esercizio: diario + allenamenti registrati nell'app (l'app prevale sulla stessa settimana)
function history(ex, { exclude } = {}) {
  if (ex.libero) return historyMov(ex.illustrazione, exclude);
  const out = new Map();
  for (const h of ex.storico) out.set(h.settimana, { ...h, fonte: 'diario' });
  for (const s of S.sessions) {
    if (s.id === exclude) continue;
    const e = sessionEntry(s, ex);
    if (e) out.set(e.settimana, e);
  }
  return [...out.values()].sort((a, b) => a.settimana - b.settimana);
}

// tutte le volte di un movimento: schede (diario + app) e allenamenti liberi, in ordine di data
function historyMov(key, exclude) {
  const out = [];
  for (const sch of DATA.schede) for (const e of sch.esercizi) if (e.illustrazione === key) for (const h of history(e, { exclude })) out.push({ ...h, dove: `S${sch.id}` });
  for (const s of S.sessions) {
    if (!s.libero || s.id === exclude) continue;
    for (const x of s.lista || []) if (x.illustrazione === key) { const e = sessionEntry(s, x); if (e) out.push({ ...e, settimana: null, dove: 'Libero' }); }
  }
  return out.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
}

function doneDays(scheda, week) {
  const set = new Set(scheda.seduteSvolte[week - 1] || []);
  for (const s of S.sessions) if (s.scheda === scheda.id && s.settimana === week && s.chiusa) set.add(s.giorno);
  return set;
}

// ripetizioni serie per serie (8/8/8). Il diario ha solo la media: se è intera le serie sono quelle,
// altrimenti si ricostruiscono dal totale (≈), con le serie più alte all'inizio.
function repsText(h, nSerie) {
  if (h.serie) return h.serie.map((x) => fmt(x.reps)).join('/');
  const n = nSerie || 0, r = h.reps;
  if (!n || r == null) return `${fmt(r ?? '')}`;
  const tot = Math.round(r * n);
  if (Math.abs(tot - r * n) > 0.05) return `${fmt(r)} di media`;
  const base = Math.floor(tot / n), extra = tot - base * n;
  const sets = Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
  return (extra ? '≈ ' : '') + sets.join('/');
}
function loadText(ex, h) {
  if (ex.tipoCarico === 'bw') {
    const bw = h.pesoCorporeo ?? h.serie?.[0]?.pesoCorporeo;
    const z = bw != null ? Math.round((h.carico - bw) * 4) / 4 : null;
    return z != null ? `${z > 0 ? '+' + fmt(z) : 'corpo libero'} (${fmt(h.carico)} kg)` : `${fmt(h.carico)} kg`;
  }
  return `${fmt(h.carico)} kg`;
}
function lastLine(ex, exclude) {
  if (isCardio(ex)) { const l = cardioHist(ex.illustrazione, exclude).pop(); return l ? `${dShort(l.data)}: ${cardioTxt(l.blocchi)}` : 'Nessuna volta registrata'; }
  const h = history(ex, { exclude });
  const l = h[h.length - 1];
  return l ? `Sett. ${l.settimana}: ${loadText(ex, l)} · ${repsText(l, serieIn(ex, l.settimana))}` : 'Nessun carico registrato';
}

// doppia progressione: tutte le serie in cima al range -> segnalarlo (decide il PT di quanto salire)
function atTop(ex, h) {
  if (!h || !ex.range) return false;
  const top = ex.range[1];
  if (h.serie) return h.serie.length >= serieIn(ex, h.settimana) && h.serie.every((x) => (x.reps ?? 0) >= top);
  return h.repsRegistrate && h.reps >= top;
}

// ---------------------------------------------------------------- shell
const view = { anim: null };
function setTop(title, subtitle = '', back = null) {
  document.body.classList.remove('masthead', 'day-page', 'ed-page', 'calc-open');
  document.getElementById('calcOv')?.remove();
  document.getElementById('askOv')?.remove();
  document.getElementById('title').textContent = title;
  document.getElementById('subtitle').textContent = subtitle;
  const b = document.getElementById('back');
  b.hidden = !back;
  b.onclick = () => { location.hash = back; };
  document.title = `${title} · Palestra`;
}
function setTab(tab) {
  document.querySelectorAll('.tabs a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function animate(el, lib, label) {
  stopAnim();
  if (!el || !lib) return;
  let playing = false, t0 = performance.now(), last = 0;
  const btn = el.parentElement.querySelector('.play');
  const frame = (now) => {
    if (!el.isConnected) return stopAnim();
    if (playing && now - last > 50) {
      last = now;
      const p = ((now - t0) % 2800) / 2800;
      const t = lib.d4 && lib.d4.loop ? p : (1 - Math.cos(p * Math.PI * 2)) / 2; // cardio: ciclo continuo
      el.innerHTML = figureSVG(lib, t, { label });
    }
    view.anim = requestAnimationFrame(frame);
  };
  view.anim = requestAnimationFrame(frame);
  if (btn) btn.onclick = () => {
    playing = !playing;
    if (playing) t0 = performance.now();
    btn.innerHTML = playing ? `${ICO_PAUSE}Pausa` : `${ICO_PLAY}Movimento`;
    if (!playing) el.innerHTML = figureSVG(lib, 1, { label });
  };
}
function stopAnim() { if (view.anim) cancelAnimationFrame(view.anim); view.anim = null; }

// ---------------------------------------------------------------- HOME
function renderWelcome() {
  setTop('Allenamento', 'Nessuna scheda caricata');
  setTab('home');
  $app.innerHTML = `<div class="card hero"><h1>Benvenuto</h1><div class="muted">Questa app ti guida negli allenamenti della tua scheda, serie per serie, e tiene lo storico sul telefono.</div></div>
    <div class="section-title">Per iniziare</div>
    <div class="card settings">
      <div style="font-size:15px"><b>Hai un backup?</b> Importalo qui: carica scheda, carichi, pesate e misure. I dati restano solo su questo telefono.</div>
      <label class="btn primary block" style="cursor:pointer;justify-content:center">Importa un backup<input type="file" id="imp" accept="application/json,.json" hidden></label>
    </div>
    <div class="card settings" style="margin-top:12px">
      <div style="font-size:15px"><b>Parti da zero?</b> Crea la tua scheda (giornate, esercizi dalla lista, serie, ripetizioni, recupero e superserie) oppure importala da un file.</div>
      <a class="btn primary block" href="#/schede">Crea o importa una scheda</a>
    </div>
    <div class="card settings" style="margin-top:12px">
      <div style="font-size:15px">Senza scheda puoi già sfogliare gli esercizi con i disegni e segnare pesate e misure.</div>
      <div style="display:grid;gap:8px"><a class="btn" href="#/esercizi">Vedi gli esercizi</a><a class="btn" href="#/storico/peso">Pesate e misure</a></div>
    </div>${freeCardHTML()}`;
  bindImport();
}

function renderHome() {
  if (!hasScheda()) return renderWelcome();
  const today = todayISO();
  const sch = schedaFor(today);
  const curW = curWeek(sch, today);
  const maxW = sch.settimane.length;
  if (homeWeek != null && (homeWeek === curW || homeWeek < 1 || homeWeek > maxW)) homeWeek = null;
  const week = homeWeek ?? curW;
  const past = week < curW, future = week > curW;
  const autoW = weekFor(sch, today);
  // settimana raggiunta a mano: da quella prima si può tornare indietro
  const canUndo = past && week >= autoW && curW > autoW;
  setTop('Allenamento', '');
  setTab('home');
  document.body.classList.add('masthead');
  const done = doneDays(sch, week);
  const next = sch.giorni.find((g) => !done.has(g));
  const cur = S.current && S.sessions.find((s) => s.id === S.current);
  const nSett = nSettimane(sch);
  const dLungo = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
  // finita: passata la data di fine e fatta l'ultima settimana (o passata un'altra settimana ancora)
  const finita = !!sch.fine && today > sch.fine && S.settings.continuaScheda !== sch.id && (doneDays(sch, nSett).size >= sch.giorni.length || today > addDays(sch.fine, 7));
  const openHere = cur && !cur.libero && cur.scheda === sch.id && cur.settimana === week ? cur.giorno : null; // giornata aperta in questa settimana
  // testata a rivista
  let h = `<header class="mast"><div class="kick">Scheda ${sch.id} · ${week > nSett ? `${nSett} settimane, finita` : `settimana ${week} di ${nSett}`}</div>
    <h1>${esc(sch.nome.split(' - ')[0])}</h1><div class="sub">Dal ${dLungo(sch.inizio)} al ${dLungo(sch.fine || sch.settimane[sch.settimane.length - 1])}</div>
    <div class="wk" aria-hidden="true">${Array.from({ length: nSett }, (_, i) => `<i class="${i + 1 < week ? 'd' : i + 1 === week ? 'c' : ''}"></i>`).join('')}</div>
    <div class="wk-nav"><button id="wPrev" aria-label="Settimana precedente" ${week <= 1 ? 'disabled' : ''}>‹</button><div><b>Settimana ${week}</b><small>${weekRange(sch, week)} · ${done.size} di ${sch.giorni.length} sedute</small></div><button id="wNext" aria-label="Settimana successiva" ${week >= maxW ? 'disabled' : ''}>›</button></div></header>`;
  if (past || future) h += `<div class="past-band"><span>${past ? 'Stai guardando una settimana passata' : 'Stai guardando una settimana futura'}</span><button class="lk" id="wBack">Torna alla ${curW}</button></div>`;
  if (canUndo) h += `<button class="lk wk-undo" id="wUndo">Sei passato alla ${curW} per sbaglio? Rimani sulla ${week}</button>`;
  if (cur) {
    const curSch = sessSch(cur);
    const exs = curSch.esercizi.filter((e) => e.giorno === cur.giorno);
    const nDone = exs.filter((e) => isExDone(cur, e)).length;
    h += `<a class="card resume" href="#/sessione"><div class="grow"><b>Allenamento in corso</b><div class="muted">${cur.libero ? 'Allenamento libero' : `Giornata ${esc(cur.giorno)}`} · ${nDone} di ${nEs(exs.length)}</div></div><span class="btn primary small">Riprendi</span></a>`;
  }
  {
    const dow = new Date(today + 'T12:00:00Z').getUTCDay();
    const mon = mondayOf(today), prev = addDays(mon, -7);
    const target = dow === 0 ? mon : dow === 1 ? prev : null;
    if (target && exportWeeks().includes(target) && !(S.exported || []).includes(target)) {
      h += `<a class="card resume" href="#/storico/impostazioni" style="border-color:var(--accent-2)"><div class="grow"><b>Fine settimana: esporta i dati</b><div class="muted">Settimana dal ${dShort(target)}, da caricare in chat per diario e dashboard</div></div><span class="btn small">Esporta</span></a>`;
    }
  }
  // prossima seduta in primo piano
  if (past) { /* settimana passata: solo l'elenco, con «Completa» sulle giornate mancanti */ } else if (future) {
    const quando = new Date(weekStart(sch, week) + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' });
    h += `<section class="wk-done"><div class="k">Settimana ${week} · inizierebbe ${quando}</div><h2>Non ancora iniziata</h2><p>Stai solo guardando: la settimana in corso resta la ${curW} finché non passi a questa.</p><button class="btn primary block" id="wAdv">Passa alla settimana ${week} →</button></section>`;
  } else if (finita) {
    h += `<section class="wk-done"><div class="k">${esc(sch.nome.split(' - ')[0])}</div><h2>Scheda finita</h2><p>Le ${nSett} settimane previste sono finite il ${dLungo(sch.fine)}. Puoi preparare la prossima scheda oppure andare avanti con questa.</p>
      <a class="btn primary block" href="#/schede">Crea la prossima</a><button class="btn ghost block" id="keepSch">Continua con questa</button></section>`;
  } else if (next && openHere === next) { /* la prossima seduta è già aperta: basta «Riprendi» qui sopra */ } else if (next) {
    const exs = sch.esercizi.filter((e) => e.giorno === next);
    const serie = exs.reduce((a, e) => a + (isCardio(e) ? 0 : serieIn(e, week)), 0);
    const gear = gearFor(sch, next);
    h += `<section class="next-box"><div class="kick">Prossima seduta</div>
      <div class="lt"><span class="L">${next}</span><div class="grow">${gear.length ? `<div class="gearlbl">Porta con te</div><div class="gear">${gear.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
      <h2>${ttl(dayName(sch, next))}</h2><div class="m">${nEs(exs.length)} · ${serie} serie</div></div></div>
      <ol>${exs.slice(0, 3).map((e) => `<li><span>${esc(e.nome)}</span><span>${isCardio(e) ? esc(cardioPlan(e)) : `${serieIn(e, week)} × ${esc(rangeTxt(e))}`}</span></li>`).join('')}${exs.length > 3 ? `<li class="more">e ${exs.length - 3 === 1 ? 'un altro esercizio' : `altri ${exs.length - 3} esercizi`}</li>` : ''}</ol>
      <button class="btn ${cur ? 'ghost' : 'primary'} block go" id="goNext">Inizia giornata ${next}</button></section>`;
  } else {
    const nextMon = weekStart(sch, week + 1);
    const quando = new Date(nextMon + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' });
    h += `<section class="wk-done"><div class="k">Settimana ${week} completata</div><h2>${sch.giorni.length} di ${sch.giorni.length} sedute fatte</h2>${week < maxW
      ? `<p>La settimana ${week + 1} inizierebbe ${quando}. Puoi passarci subito.</p><button class="btn primary block" id="wAdv">Passa alla settimana ${week + 1} →</button>`
      : `<p>Era l'ultima settimana della scheda. Puoi rifare una giornata o fare un allenamento libero.</p>`}</section>`;
  }
  // giornate della settimana
  h += `<div class="home-sec"><span>${past || future ? `Settimana ${week}` : 'Questa settimana'}</span><a href="#/schede">Gestisci le schede</a></div><div class="days">`;
  for (const g of sch.giorni) {
    const n = sch.esercizi.filter((e) => e.giorno === g);
    const series = n.reduce((a, e) => a + (isCardio(e) ? 0 : serieIn(e, week)), 0);
    const isDone = done.has(g);
    const when = isDone ? doneDate(sch, week, g) : null;
    const st = isDone ? `✓ ${when ? dWeek(when) : 'fatta'}` : g === openHere ? 'In corso' : past ? '<span class="comp">Completa</span>' : g === next && !future && !finita ? 'Prossima' : '';
    h += `<a class="day ${isDone ? 'done' : g === openHere ? 'next' : past ? 'miss' : g === next && !future && !finita && !openHere ? 'next' : ''}" href="#/giorno/${g}${past ? `?w=${week}` : ''}"><span class="letter">${g}</span>
      <span class="grow"><b class="name">${esc(dayName(sch, g))}</b><small class="meta">${past && !isDone ? `Non fatta · ${nEs(n.length)}` : `${nEs(n.length)} · ${series} serie`}</small></span>
      <span class="st">${st}</span></a>`;
  }
  h += `</div>`;
  h += freeCardHTML();
  if (DATA.generato) h += `<p class="muted foot-note">Carichi del diario aggiornati al ${esc(DATA.generato.slice(0, 10).split('-').reverse().join('/'))}. Gli allenamenti che registri qui restano salvati su questo dispositivo.</p>`;
  $app.innerHTML = h;
  // le frecce servono solo a guardare; si cambia settimana solo con «Passa alla settimana»
  const goWeek = (w) => { homeWeek = w === curW ? null : w; renderHome(); window.scrollTo(0, 0); };
  const setCur = (w) => { if (w > autoW) S.settings.weekAdv = { scheda: sch.id, week: w }; else delete S.settings.weekAdv; homeWeek = null; save(); renderHome(); window.scrollTo(0, 0); toast(`Settimana ${w}`); };
  document.getElementById('wPrev').onclick = () => goWeek(week - 1);
  document.getElementById('wNext').onclick = () => goWeek(week + 1);
  const wb = document.getElementById('wBack'); if (wb) wb.onclick = () => goWeek(curW);
  const wa = document.getElementById('wAdv');
  if (wa) wa.onclick = () => {
    const to = future ? week : curW + 1;
    if (doneDays(sch, curW).size < sch.giorni.length && !confirm(`Passare alla settimana ${to}? La settimana ${curW} non è finita: potrai completarla tornando indietro con ‹.`)) return;
    setCur(to);
  };
  const wu = document.getElementById('wUndo'); if (wu) wu.onclick = () => setCur(week);
  const ks = document.getElementById('keepSch'); if (ks) ks.onclick = () => { S.settings.continuaScheda = sch.id; save(); renderHome(); window.scrollTo(0, 0); };
  const gb = document.getElementById('goNext');
  if (gb) gb.onclick = () => {
    const c = S.current && S.sessions.find((s) => s.id === S.current);
    if (c && !(c.scheda === sch.id && c.giorno === next && !c.libero)) { location.hash = `#/giorno/${next}`; return; } // banner nella giornata
    startSession(sch, next, week);
  };
}
const rangeTxt = (e) => (e.max ? 'max' : e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}` : e.range.join('–')) : `${e.reps ?? ''}`);
const dWeek = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' });
// data in cui una giornata è stata fatta (solo per le sedute registrate nell'app)
function doneDate(sch, week, g) {
  const s = S.sessions.filter((x) => !x.libero && x.scheda === sch.id && x.settimana === week && x.giorno === g && x.chiusa).sort((a, b) => (a.data < b.data ? 1 : -1))[0];
  return s ? s.data : null;
}
// attrezzatura da portare per una giornata (scelta nell'editor scheda)
function gearFor(sch, g) {
  const l = (sch.attrezzatura && sch.attrezzatura[g]) || [];
  return l.map((k) => ATTREZZI_LABEL[k] || k).filter(Boolean);
}

// ---------------------------------------------------------------- ANTEPRIMA GIORNATA
function renderDay(g, wParam) {
  if (!hasScheda()) { location.hash = '#/'; return; }
  const today = todayISO();
  const sch = schedaFor(today);
  const wq = parseInt(wParam, 10);
  const week = wq >= 1 && wq <= sch.settimane.length ? wq : curWeek(sch, today);
  const exs = sch.esercizi.filter((e) => e.giorno === g);
  if (!exs.length) { location.hash = '#/'; return; }
  const cur = S.current && S.sessions.find((s) => s.id === S.current);
  // la giornata già iniziata si riapre e basta
  if (cur && !cur.libero && cur.scheda === sch.id && cur.giorno === g) { location.hash = '#/sessione'; return; }
  const nSerie = exs.reduce((a, e) => a + (isCardio(e) ? 0 : serieIn(e, week)), 0);
  setTop(`Giornata ${g}`, `Settimana ${week} · ${nEs(exs.length)} · ${nSerie} serie`, '#/');
  if (week < curWeek(sch, today)) document.getElementById('subtitle').textContent = `Da completare nella settimana ${week} · ${nEs(exs.length)}`;
  setTab('home');
  document.body.classList.add('day-page');
  const links = ssLinks(sch.id, g, exs);
  let h = cur ? switchBannerHTML(cur, `la giornata ${g}`, false) : '';
  h += `<h1 class="pg-title">${ttl(dayName(sch, g))}</h1>`;
  const gear = gearFor(sch, g);
  if (gear.length) h += `<div class="gear-blk"><div class="gearlbl">Porta con te</div><div class="gear">${gear.map((x) => `<span>${esc(x)}</span>`).join('')}</div></div>`;
  h += `<div class="ex-list">`;
  exs.forEach((e, i) => {
    if (i > 0 && links.has(exs[i - 1].id)) h += `<div class="ss-tag">${ICO_LINK}In superserie</div>`;
    h += `<a class="ex-item${links.has(e.id) || (i > 0 && links.has(exs[i - 1].id)) ? ' in-ss' : ''}" href="#/esercizio/${esc(e.illustrazione)}?from=${encodeURIComponent(e.id)}">
      <div class="thumb paper">${thumbHTML(e)}</div>
      <div class="grow"><h3><span class="n">${i + 1}</span>${esc(e.nome)}</h3>
      <div class="sub">${isCardio(e) ? `Cardio · ${esc(cardioPlan(e))}` : `${serieIn(e, week)} × ${esc(rangeTxt(e))} · rec. ${esc(e.recupero || fmtRest(restSeconds(null, e.range)))}`}</div>
      <div class="last">${esc(lastLine(e))}</div></div></a>`;
  });
  h += `</div>`;
  const opts = sch.settimane.map((d, i) => d ? `<option value="${i + 1}" ${i + 1 === week ? 'selected' : ''}>settimana ${i + 1}</option>` : '').join('');
  h += `<div class="day-foot"><button class="btn primary block" id="start">${cur ? `Concludi e inizia la ${g}` : `Inizia giornata ${g}`}</button>
    <div class="opt"><label class="wk-pick">Registra nella <select id="week" aria-label="Settimana in cui registrare">${opts}</select></label><a href="#/scheda/${sch.id}?g=${encodeURIComponent(g)}">Modifica giornata</a></div></div>`;
  $app.innerHTML = h;
  document.getElementById('start').onclick = () => startSession(sch, g, +document.getElementById('week').value);
}
// Superserie: per ogni scheda e giornata, gli id degli esercizi legati al successivo.
// Se Danilo non ha mai scelto, valgono gli esercizi che nel diario hanno «superset» nel nome.
const ssKey = (schId, g) => `${schId}-${g}`;
function ssLinks(schId, g, exs) {
  const saved = S.settings.superserie && S.settings.superserie[ssKey(schId, g)];
  if (saved) return new Set(saved);
  const out = new Set();
  exs.forEach((e, i) => { if (exs[i + 1] && /superset/i.test(e.nome) && /superset/i.test(exs[i + 1].nome)) out.add(e.id); });
  return out;
}
function setSsLink(schId, g, exs, id, on) {
  const L = ssLinks(schId, g, exs);
  if (on) L.add(id); else L.delete(id);
  S.settings.superserie = { ...(S.settings.superserie || {}), [ssKey(schId, g)]: [...L] };
  save();
}
// indici della superserie che contiene l'esercizio idx (null se è da solo)
function ssGroup(schId, g, exs, idx) {
  const L = ssLinks(schId, g, exs);
  let a = idx, b = idx;
  while (a > 0 && L.has(exs[a - 1].id)) a--;
  while (b < exs.length - 1 && L.has(exs[b].id)) b++;
  return b > a ? Array.from({ length: b - a + 1 }, (_, k) => a + k) : null;
}
function ssRest(exs, grp) {
  for (const k of grp) { const m = (exs[k].note || '').match(/(\d+)\s*″\s*tra i giri/); if (m) return +m[1]; }
  const last = exs[grp[grp.length - 1]];
  return restSeconds(last.recupero, last.range);
}
const fmtRest = (s) => (s >= 60 ? `${Math.floor(s / 60)}′${s % 60 ? (s % 60) + '″' : ''}` : `${s}″`);

function startSession(sch, g, week) {
  homeWeek = null;
  const cur = S.current && S.sessions.find((s) => s.id === S.current);
  if (cur && !cur.libero && cur.scheda === sch.id && cur.giorno === g && cur.settimana === week) { location.hash = '#/sessione'; return; }
  closeOrDiscard(cur);
  const sess = {
    id: 's' + Date.now().toString(36), scheda: sch.id, settimana: week, giorno: g, data: todayISO(), inizio: Date.now(),
    idx: 0, esercizi: {}, chiusa: false, pesoCorporeo: bodyweight(todayISO()),
  };
  S.sessions.push(sess);
  S.current = sess.id;
  save();
  location.hash = '#/sessione';
}

// ---------------------------------------------------------------- ALLENAMENTO APERTO
// Chiude l'allenamento aperto: si salva se ha almeno una serie fatta, altrimenti si scarta.
function closeOrDiscard(cur) {
  if (!cur) return;
  const any = Object.values(cur.esercizi).some((r) => !r.saltato && r.serie.some((x) => x.fatto));
  if (any) { cur.chiusa = true; cur.fine = cur.fine || Date.now(); } else S.sessions = S.sessions.filter((s) => s.id !== cur.id);
  S.current = null; stopTimer();
}
// conBtn: il pulsante per concludere sta nel riquadro; nella giornata è già quello grande in basso
function switchBannerHTML(cur, nuovo, conBtn = true) {
  const any = Object.values(cur.esercizi).some((r) => !r.saltato && r.serie.some((x) => x.fatto));
  return `<div class="card switch-banner" role="alert"><b>Hai un allenamento in corso (${esc(sessLabel(cur))}).</b>
    <div class="small">Vuoi concluderlo e iniziare ${esc(nuovo)}? ${any ? 'Le serie già fatte vengono salvate.' : 'Non ha serie fatte, quindi viene scartato.'}</div>
    <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">${conBtn ? '<button class="btn primary small" id="swGo">Concludi e inizia</button>' : ''}<a class="btn small" href="#/sessione">Torna all'allenamento</a></div></div>`;
}
function bindSwitchBanner(onGo) { const b = document.getElementById('swGo'); if (b) b.onclick = onGo; }

// ---------------------------------------------------------------- ALLENAMENTO LIBERO
// Fuori scheda: esercizi aggiunti man mano. Non conta come seduta della scheda,
// ma entra nei carichi del movimento, nel tonnellaggio, nello storico e nell'export.
function freeCardHTML() {
  return `<a class="free-card" href="#/libero"><div class="grow"><b>Allenamento libero</b><small>Fuori scheda, salva carichi e tonnellaggio</small></div><span class="b2">Inizia</span></a>`;
}
function renderFreeStart() {
  const cur = S.current && S.sessions.find((s) => s.id === S.current);
  if (cur && cur.libero) { location.hash = '#/sessione'; return; }
  const start = () => {
    closeOrDiscard(S.current && S.sessions.find((s) => s.id === S.current));
    const sess = { id: 's' + Date.now().toString(36), libero: true, scheda: null, settimana: null, giorno: 'L', titolo: 'Allenamento libero', data: todayISO(), inizio: Date.now(),
      idx: 0, esercizi: {}, lista: [], chiusa: false, pesoCorporeo: bodyweight(todayISO()), aggiungi: true };
    S.sessions.push(sess); S.current = sess.id; save(); location.hash = '#/sessione';
  };
  if (!cur) return start();
  setTop('Allenamento libero', 'Fuori scheda', '#/'); setTab('home');
  $app.innerHTML = switchBannerHTML(cur, 'un allenamento libero');
  bindSwitchBanner(start);
}
let freeQuery = '';
function renderFreePicker(sess) {
  stopAnim();
  const exs = sess.lista || [];
  setTop('Aggiungi un esercizio', exs.length ? `Allenamento libero · ${nEs(exs.length)}` : 'Allenamento libero · fuori scheda', exs.length ? null : '#/');
  setTab('');
  const q = freeQuery.trim().toLowerCase();
  const items = catalog(S).filter((c) => !q || c.title.toLowerCase().includes(q) || c.primary.some((m) => (MUSCLES[m] || m).toLowerCase().includes(q)));
  const recent = [...new Set(S.sessions.filter((s) => s.libero && s.id !== sess.id).flatMap((s) => (s.lista || []).map((x) => x.illustrazione)))].slice(-8).reverse();
  let h = `<input class="search" id="fq" type="search" value="${esc(freeQuery)}" placeholder="Cerca per nome o muscolo" aria-label="Cerca un esercizio" autocomplete="off">`;
  if (!q && recent.length) h += `<div class="section-title">Usati di recente</div><div class="pick-list">${recent.map((k) => catalog(S).find((c) => c.key === k)).filter(Boolean).map(pickHTML).join('')}</div>`;
  h += `<div class="section-title">${q ? `${items.length} ${items.length === 1 ? 'risultato' : 'risultati'}` : 'Tutti gli esercizi'}</div><div class="pick-list">${items.slice(0, q ? 60 : 200).map(pickHTML).join('')}</div>`;
  if (!items.length) h += `<div class="muted">Nessun esercizio trovato. Puoi crearlo da Gestisci le schede.</div>`;
  h += `<div class="acts">${exs.length ? '<button class="btn ghost block" id="fBack">Torna all\'allenamento</button>' : '<button class="btn ghost block" id="fCancel">Annulla</button>'}</div>`;
  $app.innerHTML = h;
  const inp = document.getElementById('fq');
  inp.oninput = () => { freeQuery = inp.value; const pos = inp.selectionStart; renderFreePicker(sess); const n = document.getElementById('fq'); n.focus(); n.setSelectionRange(pos, pos); };
  $app.querySelectorAll('[data-key]').forEach((b) => { b.onclick = () => addFreeEx(sess, b.dataset.key); });
  const fb = document.getElementById('fBack'); if (fb) fb.onclick = () => { sess.aggiungi = false; save(); route(); };
  const fc = document.getElementById('fCancel'); if (fc) fc.onclick = () => { closeOrDiscard(sess); save(); location.hash = '#/'; };
}
const pickHTML = (c) => pickRow(c, `data-key="${esc(c.key)}"`, thumbHTML({ illustrazione: c.key }, c.title));
function addFreeEx(sess, key) {
  const c = catalog(S).find((x) => x.key === key); if (!c) return;
  const prev = historyMov(key, sess.id).slice(-1)[0];
  const tipo = c.cardio ? 'cardio' : guessLoad(c.title);
  if (tipo === 'cardio') {
    const l = cardioHist(key, sess.id).pop();
    const ex = { id: 'x' + Date.now().toString(36), giorno: 'L', nome: c.title, illustrazione: key, serie: 1, reps: null, range: null, recupero: null, tipoCarico: 'cardio',
      minuti: null, intensita: l ? l.intensita : 'media', storico: [], note: '', libero: true };
    sess.lista = [...(sess.lista || []), ex];
    sess.idx = sess.lista.length - 1; sess.aggiungi = false; freeQuery = '';
    save(); window.scrollTo(0, 0); route(); return;
  }
  const ex = { id: 'x' + Date.now().toString(36), giorno: 'L', nome: c.title, illustrazione: key, serie: prev && prev.serie ? Math.max(1, Math.min(10, prev.serie.length)) : 3,
    reps: null, range: null, recupero: '90″', tipoCarico: tipo, storico: [], note: '', libero: true };
  sess.lista = [...(sess.lista || []), ex];
  sess.idx = sess.lista.length - 1; sess.aggiungi = false; freeQuery = '';
  save(); window.scrollTo(0, 0); route();
}
function bindFreeSession(sess, e, rec) {
  const add = document.getElementById('freeAdd'); if (add) add.onclick = () => { sess.aggiungi = true; save(); window.scrollTo(0, 0); route(); };
  const sa = document.getElementById('setAdd');
  if (sa) sa.onclick = () => { const l = rec.serie[rec.serie.length - 1] || {}; rec.serie.push(isCardio(e) ? { minuti: null, intensita: l.intensita || 'media', carico: null, reps: null, fatto: false } : { carico: l.carico ?? null, zavorra: l.zavorra ?? null, reps: null, fatto: false }); e.serie = rec.serie.length; save(); route(); };
  const sd = document.getElementById('setDel');
  if (sd) sd.onclick = () => { rec.serie.pop(); e.serie = rec.serie.length; save(); route(); };
  const xd = document.getElementById('exDel');
  if (xd) xd.onclick = () => {
    if (rec.serie.some((x) => x.fatto) && !confirm(`Togliere ${e.nome} con le serie già fatte?`)) return;
    sess.lista = sess.lista.filter((x) => x.id !== e.id); delete sess.esercizi[e.id];
    sess.idx = Math.max(0, Math.min(sess.idx, sess.lista.length - 1)); if (!sess.lista.length) sess.aggiungi = true;
    save(); route();
  };
}
function liberoExport(x) {
  const esercizi = [];
  for (const e of x.lista || []) {
    const r = x.esercizi[e.id];
    if (!r || r.saltato) continue;
    const done = r.serie.filter((y) => y.fatto && y.carico != null);
    if (!done.length) continue;
    const reps = done.map((y) => y.reps);
    const L = LIB[e.illustrazione] || (S.customEx || {})[e.illustrazione];
    const o = { esercizio: e.nome, id_movimento: e.illustrazione, muscolo_primario: L && L.primary ? L.primary[0] || null : null, tipo_carico: e.tipoCarico,
      serie: done.map((y) => ({ carico: y.carico, reps: y.reps })), carico_max: Math.max(...done.map((y) => y.carico)),
      reps_medie: Math.round((reps.reduce((a, b) => a + b, 0) / reps.length) * 100) / 100,
      tonnellaggio: Math.round(done.reduce((a, y) => a + y.carico * (y.reps || 0), 0) * (e.tipoCarico === 'arm' ? 2 : 1)) };
    if (e.tipoCarico === 'bw') { o.zavorra = done[0].zavorra ?? 0; o.peso_corporeo = done[0].pesoCorporeo ?? x.pesoCorporeo; }
    esercizi.push(o);
  }
  return { data: x.data, titolo: x.titolo || 'Allenamento libero', esercizi, tonnellaggio_totale: esercizi.reduce((a, b) => a + b.tonnellaggio, 0) };
}

// ---------------------------------------------------------------- SESSIONE GUIDATA
// numeri lunghi (102,5) più piccoli, così restano leggibili nello stepper
// numeri nelle caselle: il carattere si rimpicciolisce quanto serve perché il numero stia tutto
const fitCtx = document.createElement('canvas').getContext('2d');
const fitNum = (el) => {
  el.style.fontSize = '';
  if (!el.value || !el.clientWidth) return;
  const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize);
  const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 4;
  fitCtx.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
  const w = fitCtx.measureText(el.value).width;
  if (w > avail && avail > 0) el.style.fontSize = Math.max(12, Math.floor((fs * avail) / w)) + 'px';
};
if (document.fonts) document.fonts.ready.then(() => document.querySelectorAll('.stepper input').forEach(fitNum)).catch(() => {});
addEventListener('resize', () => document.querySelectorAll('.stepper input').forEach(fitNum));
function isExDone(sess, e) {
  const r = sess.esercizi[e.id];
  return !!r && (r.saltato || (r.serie.filter((x) => x.fatto).length >= Math.min(r.serie.length, serieIn(e, sess.settimana))));
}
function ensureRec(sess, e) {
  if (!sess.esercizi[e.id] && isCardio(e)) {
    // un blocco cardio: minuti e intensità della scheda, altrimenti quelli dell'ultima volta
    const l = cardioHist(e.illustrazione, sess.id).pop();
    sess.esercizi[e.id] = { saltato: false, serie: Array.from({ length: e.serie || 1 }, () => ({ minuti: e.minuti ?? null, intensita: e.intensita || (l && l.intensita) || 'media', carico: null, reps: null, fatto: false })) };
  }
  if (!sess.esercizi[e.id]) {
    const h = history(e, { exclude: sess.id });
    const l = h[h.length - 1];
    let c = l ? l.carico : e.caricoIniziale ?? null;
    let z = null;
    if (e.tipoCarico === 'bw') {
      const bwThen = l ? (l.pesoCorporeo ?? l.serie?.[0]?.pesoCorporeo ?? sess.pesoCorporeo) : sess.pesoCorporeo;
      z = l ? Math.max(0, Math.round((l.carico - bwThen) * 4) / 4) : e.caricoIniziale ?? 0;
      c = null;
    }
    sess.esercizi[e.id] = { saltato: false, tc: e.tipoCarico || 'machine', serie: Array.from({ length: serieIn(e, sess.settimana) }, () => ({ carico: c, zavorra: z, reps: null, fatto: false })) };
  }
  return sess.esercizi[e.id];
}

function renderSession() {
  const sess = S.current && S.sessions.find((s) => s.id === S.current);
  if (!sess) { location.hash = '#/'; return; }
  const sch = sessSch(sess);
  if (!sch) { S.current = null; save(); location.hash = '#/'; return; }
  document.body.classList.add('in-session');
  const exs = sch.esercizi.filter((e) => e.giorno === sess.giorno);
  if (sess.libero && (sess.aggiungi || !exs.length)) return renderFreePicker(sess);
  if (sess.idx >= exs.length) { location.hash = '#/riepilogo'; return; }
  const e = exs[sess.idx];
  const lib = libFor(e);
  const rec = ensureRec(sess, e);
  save();
  if (sess.libero) setTop(`Libero · ${sess.idx + 1} di ${exs.length}`, `${dLong(sess.data)} · fuori scheda`, '#/');
  else setTop(`Giorno ${sess.giorno} · ${sess.idx + 1} di ${exs.length}`, `Settimana ${sess.settimana} · ${dayName(sch, sess.giorno)}`, '#/');
  setTab('');

  const cardio = isCardio(e);
  const hist = cardio ? cardioHist(e.illustrazione, sess.id) : history(e, { exclude: sess.id });
  const lastH = hist[hist.length - 1];
  const range = e.max ? 'max' : e.range ? (e.range[0] === e.range[1] ? `${e.range[0]}` : e.range.join('–')) : e.reps != null ? `${e.reps}` : 'rip.';
  const grp = ssGroup(sch.id, sess.giorno, exs, sess.idx);
  const rest = cardio ? 0 : grp ? ssRest(exs, grp) : restSeconds(e.recupero, e.range);
  const prim = musclesFor(e).primary, sec = musclesFor(e).secondary || [];

  const linksP = ssLinks(sch.id, sess.giorno, exs);
  // superserie: i segmenti degli esercizi collegati stanno in un unico riquadro
  let h = `<div class="progress">${exs.map((x, i) => {
    const inPrev = i > 0 && linksP.has(exs[i - 1].id), toNext = linksP.has(x.id);
    const seg = `<i class="${i === sess.idx ? 'cur' : sess.esercizi[x.id]?.saltato ? 'skip' : isExDone(sess, x) ? 'done' : ''}"></i>`;
    let n = 1; if (toNext && !inPrev) while (i + n < exs.length && linksP.has(exs[i + n - 1].id)) n++;
    return (toNext && !inPrev ? `<span class="ssg" style="--n:${n}">` : '') + seg + (inPrev && !toNext ? '</span>' : '');
  }).join('')}</div>`;
  h += `<div class="ex-head"><h2>${esc(e.nome)}</h2><div class="target-row">${cardio ? `<div class="target"><b>Cardio</b> · ${esc(e.libero && !e.minuti ? 'minuti e intensità' : cardioPlan(e))}</div>` : `<div class="target">${e.libero ? `<b>${rec.serie.length} serie</b>` : `<b>${serieIn(e, sess.settimana)} × ${range}</b>`} · recupero ${fmtRest(rest)}${grp ? ' dopo il giro' : ''}</div><button class="calc-btn" id="calcBtn" type="button">${ICON_CALC}Calcola</button>`}</div></div>`;
  if (grp) {
    const others = grp.filter((k) => k !== sess.idx).map((k) => exs[k].nome).join(' e ');
    h += `<div class="ss-banner"><b>${ICO_LINK}Superserie</b> con ${esc(others)}: una serie per esercizio, poi recupero. <button id="ssOff">Separa</button></div>`;
  }
  // sotto le serie va tutto quello che non serve per segnare: così la serie in corso si vede appena apri
  let sotto = '';
  h += `<div class="split"><div class="figure-wrap session-fig"><div class="paper figbox" id="fig">${lib ? figureSVG(lib, 1, { label: lib.title }) : customFor(e) ? bodyMapSVG(prim, sec, { sex: sexFig() }) : ''}</div>${lib ? `<button class="play">${ICO_PLAY}Movimento</button>` : ''}</div><div class="side">`;
  h += `<div class="mus">${prim.map((m) => `<span class="p">${esc(MUSCLES[m])}</span>`).join('')}${sec.map((m) => `<span>${esc(MUSCLES[m])}</span>`).join('')}</div>`;
  if (lastH && cardio) {
    h += `<div class="prev last-box"><span>Volta scorsa · ${dShort(lastH.data)}</span><b class="num">${esc(cardioTxt(lastH.blocchi))}</b></div>`;
    if (hist.length > 1) sotto += `<details class="prev-more"><summary>Le volte prima</summary><table class="num">${hist.slice(-4, -1).reverse().map((x) => `<tr><td>${dShort(x.data)} <span class="muted">${esc(x.dove)}</span></td><td>${esc(cardioTxt(x.blocchi))}</td></tr>`).join('')}</table></details>`;
  } else if (lastH) {
    h += `<div class="prev last-box"><span>Volta scorsa · ${dShort(lastH.data)}${e.libero && lastH.dove ? ` · ${esc(lastH.dove)}` : ''}</span><b class="num">${esc(loadText(e, lastH))} · ${esc(repsText(lastH, serieIn(e, lastH.settimana)))}</b></div>`;
    if (hist.length > 1) {
      sotto += `<details class="prev-more"><summary>Le volte prima</summary><table class="num">${hist.slice(-4, -1).reverse().map((x) => `<tr><td>${e.libero ? `${dShort(x.data)} <span class="muted">${esc(x.dove || '')}</span>` : `Sett. ${x.settimana} <span class="muted">${dShort(x.data)}</span>`}</td><td>${esc(loadText(e, x))}</td><td>${esc(repsText(x, serieIn(e, x.settimana)))}</td></tr>`).join('')}</table></details>`;
    }
    if (atTop(e, lastH)) sotto = `<div class="hint">L'ultima volta sei arrivato in cima al range (${e.range[1]} rip.) in tutte le serie: con la doppia progressione puoi salire di carico. Di quanto lo decide il PT.</div>` + sotto;
  } else h += `<div class="prev last-box"><span>Volta scorsa</span><span>Nessun dato precedente.</span></div>`;
  h += `</div></div>`;
  const note = (e.note || '').replace(/Rec\.[^.]*\.\s*/, '').replace(/Rip\.[^.]*\.?\s*/, '').trim();
  if (note) sotto = `<div class="note">${esc(note)}</div>` + sotto;

  // serie: tabella con la serie in corso in evidenza
  const curSet = rec.serie.findIndex((x) => !x.fatto);
  const isBw = e.tipoCarico === 'bw';
  const lbl = LOAD_LABEL[e.tipoCarico] || 'kg';
  // come si conta il carico: per braccio (raddoppiato nel tonnellaggio), somma dei manubri, bilanciere
  if (['arm', 'single', 'sum', 'barbell'].includes(e.tipoCarico) && !e.libero) {
    const lt = e.tipoCarico === 'single' ? null : e.tipoCarico; // «un manubrio» di prima: conta com'è finché non scegli
    const ref = rec.serie[curSet >= 0 ? curSet : rec.serie.length - 1]?.carico ?? null;
    sotto = `<div class="lt-pick"><div class="lt-l">Carico:</div><div class="lt-segs" role="radiogroup">${[['arm', 'Per braccio'], ['sum', 'Somma manubri'], ['barbell', 'Bilanciere']].map(([k, l]) => `<button data-lt="${k}" role="radio" aria-checked="${k === lt}">${l}</button>`).join('')}</div>
      ${lt === 'arm' && ref != null ? `<div class="lt-n">${fmt(ref)} kg → ${fmt(ref * 2)} kg</div>` : ''}</div>` + sotto;
  }
  if (cardio) {
    h += `<div class="sets-hd cardio"><span class="hd-n">N.</span><span>Minuti</span><span>Intensità</span><span></span></div><div class="sets">`;
    rec.serie.forEach((x, i) => {
      const cl = x.fatto ? 'done' : i === curSet ? 'cur' : 'todo';
      const tick = i === curSet ? `id="doneSet"` : `data-act="done"`;
      const int = i === curSet ? `<div class="int-segs" role="radiogroup" aria-label="Intensità">${INTENSITA.map(([k, l]) => `<button type="button" data-int="${k}" role="radio" aria-checked="${k === x.intensita}">${l}</button>`).join('')}</div>`
        : `<span class="int-txt">${esc(INTENSITA_LABEL[x.intensita] || '–')}</span>`;
      h += `<div class="set cardio ${cl}" data-i="${i}"><span class="n">${i + 1}</span>
        <div class="stepper"><button data-act="min-" aria-label="Meno minuti">−</button><input data-f="min" inputmode="decimal" value="${x.minuti ?? ''}" placeholder="min" aria-label="Minuti blocco ${i + 1}"><button data-act="min+" aria-label="Più minuti">+</button></div>
        ${int}<button class="tick" ${tick} aria-label="Blocco ${i + 1} fatto"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button></div>`;
    });
  } else {
  h += `<div class="sets-hd"><span class="hd-n">N.</span><span>${esc(lbl.charAt(0).toUpperCase() + lbl.slice(1))}</span><span>Rip.</span><span></span></div><div class="sets">`;
  rec.serie.forEach((x, i) => {
    const cl = x.fatto ? 'done' : i === curSet ? 'cur' : 'todo';
    const lv = isBw ? x.zavorra : x.carico;
    const tick = i === curSet ? `id="doneSet"` : `data-act="done"`;
    h += `<div class="set ${cl}" data-i="${i}"><span class="n">${i + 1}</span>
      <div class="stepper"><button data-act="load-" aria-label="Meno carico">−</button><input data-f="load" inputmode="decimal" value="${lv ?? ''}" placeholder="kg" aria-label="Carico serie ${i + 1}"><button data-act="load+" aria-label="Più carico">+</button></div>
      <div class="stepper"><button data-act="reps-" aria-label="Meno ripetizioni">−</button><input data-f="reps" inputmode="numeric" value="${x.reps ?? ''}" placeholder="${esc(range)}" aria-label="Ripetizioni serie ${i + 1}"><button data-act="reps+" aria-label="Più ripetizioni">+</button></div>
      <button class="tick" ${tick} aria-label="Serie ${i + 1} fatta"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button></div>`;
  });
  }
  h += `</div>`;
  if (e.libero) h += `<div class="row free-tools"><button class="btn small ghost" id="setAdd">+ ${cardio ? 'Blocco' : 'Serie'}</button>${rec.serie.length > 1 && !rec.serie[rec.serie.length - 1].fatto ? `<button class="btn small ghost" id="setDel">− ${cardio ? 'Blocco' : 'Serie'}</button>` : ''}<span class="grow"></span><button class="btn small ghost" id="exDel">Togli esercizio</button></div>`;
  if (isBw) h += `<div class="bw-info">Peso corporeo usato: <b>${fmt(sess.pesoCorporeo)} kg</b>. Il carico è peso corporeo + zavorra (senza zavorra, solo peso corporeo). Il peso viene dalle pesate di questa settimana.</div>`;

  if (!grp && !cardio && exs[sess.idx + 1] && !isCardio(exs[sess.idx + 1])) sotto += `<div class="ss-banner off"><button id="ssOn">+ Fai in superserie con ${esc(exs[sess.idx + 1].nome)}</button></div>`;
  h += `<div class="sess-more">${sotto}</div>`;

  // fascia scura dei comandi
  const allDone = curSet === -1;
  const last = sess.idx === exs.length - 1;
  sessCtx = { sess, e, rec, curSet, rest, exs, allDone, last, cardio };
  h += `<div class="sess-foot"><div class="nav-row"><button class="btn ghost" id="prev" ${sess.idx === 0 ? 'disabled' : ''} aria-label="Esercizio precedente">←</button>`;
  h += `<div id="mainSlot">${mainBtnHTML()}</div></div>`;
  h += `<div class="rest-adj" id="restAdj" ${timer ? '' : 'hidden'}><button data-t="-15">−15″</button><button data-t="+15">+15″</button></div>`;
  h += `<div class="links"><button id="list">Lista esercizi</button>${sess.libero ? '<button id="freeAdd">+ Esercizio</button>' : ''}<button id="skip">${last || allDone ? 'Riepilogo giornata' : 'Prossimo esercizio'}</button><button id="finish" class="end">Termina</button></div></div>`;
  $app.innerHTML = h;
  if (lib) animate(document.getElementById('fig'), lib, lib.title);

  // eventi
  const setsEl = $app.querySelector('.sets');
  setsEl.querySelectorAll('.stepper input').forEach(fitNum);
  setsEl.addEventListener('input', (ev) => {
    if (ev.target.matches('.stepper input')) fitNum(ev.target);
    const row = ev.target.closest('.set'); if (!row) return;
    const s = rec.serie[+row.dataset.i];
    if (ev.target.dataset.f === 'load') { const v = parseNum(ev.target.value); if (isBw) s.zavorra = v; else s.carico = v; }
    if (ev.target.dataset.f === 'reps') s.reps = parseNum(ev.target.value);
    if (ev.target.dataset.f === 'min') s.minuti = parseNum(ev.target.value);
    save();
  });
  setsEl.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const row = b.closest('.set'); const i = +row.dataset.i; const s = rec.serie[i];
    const act = b.dataset.act;
    if (b.dataset.int) {
      s.intensita = b.dataset.int;
      row.querySelectorAll('[data-int]').forEach((x) => x.setAttribute('aria-checked', x.dataset.int === s.intensita));
      save(); return;
    }
    if (act === 'min+' || act === 'min-') {
      s.minuti = Math.max(0, (s.minuti ?? 0) + (act === 'min+' ? 5 : -5));
      const inp = row.querySelector('[data-f=min]'); inp.value = s.minuti; fitNum(inp);
      save(); return;
    }
    if (act === 'load+' || act === 'load-') {
      const k = isBw ? 'zavorra' : 'carico';
      const step = STEP[e.tipoCarico] || 1;
      s[k] = Math.max(0, Math.round(((s[k] ?? 0) + (act === 'load+' ? step : -step)) * 100) / 100);
      row.querySelector('[data-f=load]').value = s[k]; fitNum(row.querySelector('[data-f=load]'));
      save(); return;
    }
    if (act === 'reps+' || act === 'reps-') {
      const base = s.reps ?? (e.range ? e.range[1] : e.reps) ?? (e.max ? (rec.serie.filter((y) => y.fatto && y.reps != null).pop() || {}).reps : null) ?? 0;
      s.reps = Math.max(0, s.reps == null ? base : base + (act === 'reps+' ? 1 : -1));
      row.querySelector('[data-f=reps]').value = s.reps;
      save(); return;
    }
    if (act === 'done') toggleSet(sess, e, rec, i, rest, exs);
  });
  bindMainBtn();
  document.getElementById('restAdj').onclick = (ev) => { const t = ev.target.dataset.t; if (t) adjustTimer(t === '+15' ? 15 : -15); };
  document.getElementById('prev').onclick = () => { sess.idx = Math.max(0, sess.idx - 1); save(); window.scrollTo(0, 0); route(); };
  // passa al prossimo lasciando le serie come sono (in superserie: dopo tutto il gruppo)
  document.getElementById('skip').onclick = () => {
    if (sessCtx && sessCtx.allDone && !sessCtx.last) { location.hash = '#/riepilogo'; return; }
    if (rec.saltato) rec.saltato = false;
    sess.idx = (grp ? grp[grp.length - 1] : sess.idx) + 1; save(); window.scrollTo(0, 0); route();
  };
  const ssOff = document.getElementById('ssOff');
  if (ssOff) ssOff.onclick = () => { for (const k of grp.slice(0, -1)) setSsLink(sch.id, sess.giorno, exs, exs[k].id, false); route(); };
  const ssOn = document.getElementById('ssOn');
  if (ssOn) ssOn.onclick = () => { setSsLink(sch.id, sess.giorno, exs, e.id, true); route(); };
  document.getElementById('list').onclick = () => showList(sess, exs);
  $app.querySelectorAll('[data-lt]').forEach((b) => { b.onclick = () => {
    if (b.dataset.lt === e.tipoCarico) return;
    const ch = cambiaTipoCarico(sch, e, b.dataset.lt, S.sessions, sess); // converte anche le volte scorse
    save(); route();
    if (ch) toast(`Volte scorse convertite: ${fmt(ch.esempio[0])} kg → ${fmt(ch.esempio[1])} kg ${ch.a === 'arm' ? 'per braccio' : 'in tutto'}`);
  }; });
  if (!cardio) document.getElementById('calcBtn').onclick = () => {
    const k = isBw ? 'zavorra' : 'carico';
    const doneL = rec.serie.filter((x) => x.fatto && x[k] != null).map((x) => x[k]);
    const oggi = curSet >= 0 && rec.serie[curSet][k] != null ? rec.serie[curSet][k] : doneL.length ? doneL[doneL.length - 1] : null;
    const massimale = !isBw && lastH && lastH.carico && lastH.reps ? Math.round(lastH.carico * (1 + lastH.reps / 30) * 10) / 10 : null;
    openCalc({ S, save, toast, e, isBw, curSet, oggi, massimale, onUse: (kg) => {
      const x = rec.serie[curSet]; if (!x) return;
      x[k] = kg; save(); route(); toast(`${fmt(kg)} kg nella serie ${curSet + 1}`);
    } });
  };
  document.getElementById('finish').onclick = () => { location.hash = '#/riepilogo'; };
  if (sess.libero) bindFreeSession(sess, e, rec);
  showCurSet();
  keepAwake();
}
// sui telefoni piccoli: se la serie in corso è coperta dalla fascia scura, la pagina scorre quanto basta
function showCurSet() {
  const row = $app.querySelector('.set.cur'), foot = $app.querySelector('.sess-foot'); if (!row || !foot) return;
  const over = row.getBoundingClientRect().bottom + 8 - foot.getBoundingClientRect().top;
  if (over > 0) window.scrollBy(0, over);
}

function toggleSet(sess, e, rec, i, rest, exs) {
  const s = rec.serie[i];
  if (s.fatto) { s.fatto = false; save(); route(); return; }
  if (isCardio(e)) {
    const row = $app.querySelector(`.set[data-i="${i}"]`), inp = row.querySelector('[data-f=min]');
    const mv = parseNum(inp.value);
    s.minuti = mv ?? e.minuti ?? null;
    if (!s.minuti) { toast('Scrivi quanti minuti hai fatto'); inp.focus(); return; }
    s.intensita = s.intensita || e.intensita || 'media';
    s.fatto = true; save(); route(); return;
  }
  const isBw = e.tipoCarico === 'bw';
  const row = $app.querySelector(`.set[data-i="${i}"]`);
  const lv = parseNum(row.querySelector('[data-f=load]').value);
  const rv = parseNum(row.querySelector('[data-f=reps]').value);
  if (isBw) s.zavorra = lv ?? 0; else s.carico = lv;
  if (!isBw && s.carico == null && e.tipoCarico !== 'free') { toast('Scrivi il carico della serie'); row.querySelector('[data-f=load]').focus(); return; }
  s.reps = rv ?? e.reps ?? (e.range ? e.range[1] : null); // vuoto = ripetizioni prescritte, come nel diario
  if (s.reps == null) { toast(e.max ? 'Scrivi quante ripetizioni hai fatto' : 'Scrivi le ripetizioni della serie'); row.querySelector('[data-f=reps]').focus(); return; }
  if (isBw) { s.pesoCorporeo = sess.pesoCorporeo; s.carico = Math.round((sess.pesoCorporeo + (s.zavorra || 0)) * 100) / 100; }
  if (e.tipoCarico === 'free' && s.carico == null) s.carico = 0;
  s.fatto = true;
  // il carico si propaga alle serie successive non ancora fatte
  rec.serie.slice(i + 1).forEach((n) => { if (!n.fatto) { if (isBw) n.zavorra = s.zavorra; else n.carico = s.carico; } });
  save();
  const sch = sessSch(sess);
  const grp = sch && ssGroup(sch.id, sess.giorno, exs, sess.idx);
  if (grp) {
    const recs = grp.map((k) => ensureRec(sess, exs[k]));
    const rounds = Math.max(...recs.map((r) => r.serie.length));
    let next = null;
    for (let r = 0; r < rounds && !next; r++) for (let j = 0; j < grp.length && !next; j++) if (recs[j].serie[r] && !recs[j].serie[r].fatto) next = { k: grp[j], r };
    const endOfDay = grp[grp.length - 1] === exs.length - 1;
    if (next && next.r === i && next.k > sess.idx) { stopTimer(); sess.idx = next.k; }
    else if (next) { startTimer(rest, `Serie ${next.r + 1} · ${exs[next.k].nome}`); sess.idx = next.k; }
    else { if (!endOfDay) startTimer(rest, 'Prossimo esercizio'); sess.idx = grp[grp.length - 1]; }
    save(); window.scrollTo(0, 0); route(); return;
  }
  const lastSet = rec.serie.every((x) => x.fatto);
  const lastEx = sess.idx === exs.length - 1;
  if (!(lastSet && lastEx)) startTimer(rest, lastSet ? 'Prossimo esercizio' : `Serie ${i + 2}`);
  route();
}

function showList(sess, exs) {
  const sch = sessSch(sess);
  let h = `<div class="ex-list sess-list">`;
  exs.forEach((x, i) => {
    const r = sess.esercizi[x.id];
    const done = isExDone(sess, x), n = r ? r.serie.filter((k) => k.fatto).length : 0, tot = r ? r.serie.length : x.serie;
    const cur = i === sess.idx;
    const st = r?.saltato ? 'saltato' : isCardio(x) ? (done ? `${ICO_CHECK}fatto · ${esc(cardioTxt(cardioDone(r)))}` : cur ? 'In corso · cardio' : 'Cardio') : done ? `${ICO_CHECK}${tot} serie fatte` : `${cur ? 'In corso · ' : ''}${n} di ${tot} serie`;
    h += `<button class="ex-item${done ? ' done' : ''}${cur ? ' cur' : ''}" data-i="${i}"${cur ? ' aria-current="true"' : ''}>
      <div class="thumb paper">${thumbHTML(x, x.nome)}</div>
      <div class="grow"><h3><span class="n">${i + 1}</span>${esc(x.nome)}</h3><div class="sub">${st}</div></div></button>`;
  });
  h += `</div>`;
  stopAnim();
  setTop(sess.libero ? 'Allenamento libero · esercizi' : `Giorno ${sess.giorno} · esercizi`, sess.libero ? dLong(sess.data) : dayName(sch, sess.giorno), '#/sessione');
  $app.innerHTML = h;
  $app.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => { sess.idx = +b.dataset.i; save(); route(); }; });
  document.getElementById('back').onclick = () => route();
}

// ---------------------------------------------------------------- timer di recupero
// Il recupero si vede sul pulsante principale: il bordo si riempie mentre scorre il tempo.
let timer = null;
let sessCtx = null;
const mmss = (l) => `${Math.floor(l / 60)}:${String(l % 60).padStart(2, '0')}`;
const timerLeft = () => (timer ? Math.max(0, Math.ceil((timer.end - Date.now()) / 1000)) : 0);

function mainBtnHTML(go = false) {
  const c = sessCtx; if (!c) return '';
  // il recupero non blocca: la serie successiva si segna quando vuoi; il bordo del riquadro si riempie col tempo
  const ring = timer ? '<svg class="ring" aria-hidden="true"><path class="track"/><path class="bar" pathLength="100"/></svg>' : '';
  if (c.allDone) {
    const clock = timer ? `<small class="rest-clock">Recupero <b class="num" id="restClock">${mmss(timerLeft())}</b></small>` : '';
    return `<button class="btn primary${timer ? ' resting' : ''}${go ? ' go' : ''}" id="next">${ring}<span class="rest-txt"><span>${c.last ? 'Fine allenamento' : 'Prossimo esercizio →'}</span>${clock}</span></button>`;
  }
  if (timer) {
    const nl = String(timer.nextLabel || '').replace(/^Serie/, 'serie');
    return `<div class="btn rest-box resting">${ring}<div class="grow"><small>Recupero${nl ? ` · poi ${esc(nl)}` : ''}</small><b class="num" id="restClock">${mmss(timerLeft())}</b></div><button id="skipRest" type="button">Salta →</button></div>`;
  }
  if (c.cardio) return `<div class="btn rest-box idle${go ? ' go' : ''}"><div class="grow"><small>Cardio${c.rec.serie.length > 1 ? ` · blocco ${c.curSet + 1} di ${c.rec.serie.length}` : ''} · segna ✓ alla fine</small><b class="num">${c.e.minuti ? `${fmt(c.e.minuti)} min` : 'a tempo'}</b></div></div>`;
  return `<div class="btn rest-box idle${go ? ' go' : ''}"><div class="grow"><small>Serie ${c.curSet + 1} di ${c.rec.serie.length} · poi recupero</small><b class="num">${fmtRest(c.rest)}</b></div></div>`;
}
function bindMainBtn() {
  const c = sessCtx; if (!c) return;
  const ds = document.getElementById('doneSet');
  if (ds) ds.onclick = () => toggleSet(c.sess, c.e, c.rec, c.curSet, c.rest, c.exs);
  const sk = document.getElementById('skipRest');
  if (sk) sk.onclick = () => { stopTimer(); const slot = document.getElementById('mainSlot'); slot.innerHTML = mainBtnHTML(); bindMainBtn(); };
  const nx = document.getElementById('next');
  if (nx) nx.onclick = () => { c.sess.idx += 1; save(); window.scrollTo(0, 0); route(); };
  if (timer) { layoutRing(); drawTimer(); }
  const adj = document.getElementById('restAdj'); if (adj) adj.hidden = !timer;
}
// bordo arrotondato che parte dal centro in alto e gira in senso orario
function layoutRing() {
  const btn = document.querySelector('#mainSlot .btn'); if (!btn || !btn.querySelector('.ring')) return;
  const svg = btn.querySelector('.ring');
  const w = btn.offsetWidth, h = btn.offsetHeight, sw = 4, i = sw / 2;
  const r = Math.min(parseFloat(getComputedStyle(btn).borderTopLeftRadius) || 14, h / 2) - i / 2;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const d = `M${w / 2},${i} H${w - r - i} A${r},${r} 0 0 1 ${w - i},${r + i} V${h - r - i} A${r},${r} 0 0 1 ${w - r - i},${h - i} H${r + i} A${r},${r} 0 0 1 ${i},${h - r - i} V${r + i} A${r},${r} 0 0 1 ${r + i},${i} Z`;
  svg.querySelectorAll('path').forEach((x) => x.setAttribute('d', d));
}
function drawTimer() {
  if (!timer) return;
  const l = timerLeft();
  const btn = document.querySelector('#mainSlot .btn');
  if (btn && btn.querySelector('.ring')) {
    const done = Math.min(100, Math.max(0, (1 - (timer.end - Date.now()) / (timer.total * 1000)) * 100));
    btn.querySelector('.ring path.bar').style.strokeDashoffset = String(100 - done);
    const ck = document.getElementById('restClock'); if (ck) ck.textContent = mmss(l);
  }
  if (l <= 0) endRest(true);
}
function endRest(natural) {
  if (!timer) return;
  clearInterval(timer.iv); timer = null;
  const slot = document.getElementById('mainSlot');
  if (slot) { slot.innerHTML = mainBtnHTML(natural); bindMainBtn(); }
}
function startTimer(sec, nextLabel) {
  if (timer) clearInterval(timer.iv);
  timer = { end: Date.now() + sec * 1000, total: sec, nextLabel, iv: null };
  timer.iv = setInterval(drawTimer, 200);
}
function adjustTimer(d) {
  if (!timer) return;
  timer.end += d * 1000;
  timer.total = Math.max(timer.total, Math.ceil((timer.end - Date.now()) / 1000));
  drawTimer();
}
function stopTimer() { if (timer) { clearInterval(timer.iv); timer = null; } }
window.addEventListener('resize', layoutRing);
let wake = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { /* non supportato */ }
}

// ---------------------------------------------------------------- RIEPILOGO
function sessionText(sess) {
  const sch = sessSch(sess);
  if (!sch) return `Allenamento giorno ${sess.giorno} · ${dLong(sess.data)} (scheda ${sess.scheda} non caricata)`;
  const exs = sch.esercizi.filter((e) => e.giorno === sess.giorno);
  const lines = [sess.libero ? `Allenamento libero · ${dLong(sess.data)} (fuori scheda)` : `Allenamento giorno ${sess.giorno} (${dayName(sch, sess.giorno)}) · Scheda ${sch.id}, settimana ${sess.settimana} · ${dLong(sess.data)}`];
  for (const e of exs) {
    const r = sess.esercizi[e.id];
    if (r && r.saltato) { lines.push(`${e.nome}: saltato`); continue; }
    if (!r) { lines.push(`${e.nome}: non fatto`); continue; }
    const done = r.serie.filter((x) => x.fatto);
    if (!done.length) { lines.push(`${e.nome}: non fatto`); continue; }
    if (isCardio(e)) { lines.push(`${e.nome}: cardio ${cardioTxt(cardioDone(r))}`); continue; }
    const loads = [...new Set(done.map((x) => (e.tipoCarico === 'bw' ? x.zavorra : x.carico)))];
    const reps = done.map((x) => fmt(x.reps)).join('/');
    if (e.tipoCarico === 'bw') {
      lines.push(`${e.nome}: zavorra ${loads.map((z) => fmt(z)).join('-')} kg (peso corporeo ${fmt(sess.pesoCorporeo)}) × ${reps}`);
    } else if (loads.length === 1) {
      lines.push(`${e.nome}: ${fmt(loads[0])} × ${reps}`);
    } else {
      lines.push(`${e.nome}: ${done.map((x) => `${fmt(x.carico)}×${fmt(x.reps)}`).join(', ')}`);
    }
  }
  return lines.join('\n');
}
function tonnage(sess) {
  let t = 0, n = 0;
  const lista = sess.libero ? sess.lista || [] : sessSch(sess)?.esercizi || [];
  for (const [id, r] of Object.entries(sess.esercizi)) {
    const k = lista.find((e) => String(e.id) === id)?.tipoCarico === 'arm' ? 2 : 1; // per braccio: conta i due lati
    for (const x of r.serie) if (x.fatto && !r.saltato && x.minuti == null) { t += (x.carico || 0) * (x.reps || 0) * k; n++; }
  }
  return { t: Math.round(t), n };
}

function renderSummary() {
  const sess = S.current && S.sessions.find((s) => s.id === S.current);
  if (!sess) { location.hash = '#/storico'; return; }
  const sch = sessSch(sess);
  if (!sch) { location.hash = '#/'; return; }
  document.body.classList.add('in-session');
  stopAnim();
  setTop('Riepilogo', sess.libero ? `Allenamento libero · ${dShort(sess.data)}` : `Giornata ${sess.giorno} · settimana ${sess.settimana}`, '#/sessione');
  const { t, n } = tonnage(sess);
  const cmin = cardioMin(sess);
  const mins = Math.round((Date.now() - sess.inizio) / 60000);
  const txt = sessionText(sess);
  const ora = (ms) => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const giorno = new Date(sess.data + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const du = mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60}′` : `${mins}′`;
  let h = `<h1 class="pg-title">Allenamento finito</h1><div class="done-k">${giorno.charAt(0).toUpperCase() + giorno.slice(1)}${sess.inizio && mins < 600 ? `, ${ora(sess.inizio)} → ${ora(Date.now())}` : ''}</div>`;
  h += `<div class="stat3"><div>${!n && cmin ? `<b class="num">${fmt(cmin)}</b><small>minuti di cardio</small>` : `<b class="num">${n}</b><small>serie fatte</small>`}</div><div><b class="num">${Math.round(t).toLocaleString('it-IT', { useGrouping: 'always' })}</b><small>kg tonnellaggio</small></div><div><b class="num">${du}</b><small>durata</small></div></div>`;
  if (n && cmin) h += `<div class="done-k cardio-k">Più ${fmt(cmin)} minuti di cardio</div>`;
  h += secH('Esercizi', `<button class="lk" id="copy">Copia per il diario</button>`);
  h += `<table class="sum num">${sessRows(sess).map((r) => `<tr class="${r.skip ? 'sk' : ''}"><td>${esc(r.nome)}</td><td>${esc(r.val)}</td></tr>`).join('')}</table>`;
  h += `<details class="more-tbl"><summary>Testo per il diario</summary><textarea class="export" id="txt" readonly>${esc(txt)}</textarea></details>`;
  h += CY.domandaHTML(S, sess);
  h += `<div class="acts"><button class="btn primary block" id="close">Salva e chiudi</button><div class="lks"><button class="lk" id="resume">Torna all'allenamento</button>${navigator.share ? '<button class="lk" id="share">Condividi…</button>' : ''}</div></div>`;
  $app.innerHTML = h;
  document.getElementById('copy').onclick = async () => {
    try { await navigator.clipboard.writeText(txt); toast('Testo copiato'); } catch (e) { const ta = document.getElementById('txt'); ta.select(); document.execCommand('copy'); toast('Testo copiato'); }
  };
  const sh = document.getElementById('share');
  if (sh) sh.onclick = () => navigator.share({ title: 'Allenamento', text: txt }).catch(() => {});
  const cyRe = () => { const el = $app.querySelector('.cy-ask'); if (el) { el.outerHTML = CY.domandaHTML(S, sess); CY.bindDomanda(S, sess, { save, route: cyRe }); } };
  CY.bindDomanda(S, sess, { save, route: cyRe });
  document.getElementById('close').onclick = () => {
    sess.chiusa = true; sess.fine = Date.now(); S.current = null; save(); stopTimer();
    try { wake && wake.release(); } catch (e) { /* niente */ }
    if (sess.libero && !tonnage(sess).n && !cardioMin(sess)) { S.sessions = S.sessions.filter((s) => s.id !== sess.id); save(); toast('Allenamento libero vuoto: non salvato'); location.hash = '#/'; return; }
    toast(sess.libero ? 'Allenamento libero salvato' : `Allenamento del giorno ${sess.giorno} salvato`);
    location.hash = '#/';
  };
  document.getElementById('resume').onclick = () => { if (sess.idx >= sch.esercizi.filter((e) => e.giorno === sess.giorno).length) sess.idx = Math.max(0, sess.idx - 1); save(); location.hash = '#/sessione'; };
}

// ---------------------------------------------------------------- LIBRERIA
let libFilter = 'tutti', libQuery = '';
// gruppi della libreria: le voci sotto il corpo e le zone da toccare sono le stesse (le tre parti della spalla stanno insieme)
const LIB_GROUPS = ['petto', 'dorso', 'trapezi', 'lombari', 'deltoidi', 'bicipiti', 'tricipiti', 'avambracci', 'addome', 'glutei', 'abduttori', 'quadricipiti', 'femorali', 'polpacci'];
const groupOf = (m) => (m.startsWith('deltoidi') ? 'deltoidi' : m);
const groupLabel = (g) => (g === 'deltoidi' ? 'Spalle' : g === 'abduttori' ? 'Abduttori' : g === 'cardio' ? 'Cardio' : MUSCLES[g]);
function usedKeys() {
  const m = new Map();
  for (const s of DATA.schede) for (const e of s.esercizi) if (e.illustrazione && (LIB[e.illustrazione] || (S.customEx || {})[e.illustrazione])) {
    if (!m.has(e.illustrazione)) m.set(e.illustrazione, []);
    m.get(e.illustrazione).push({ e, s });
  }
  return m;
}
function renderLibrary() {
  setTop('Esercizi', hasScheda() ? 'Gli esercizi della tua scheda e gli altri disponibili' : 'Tutti gli esercizi disponibili');
  setTab('esercizi');
  const used = usedKeys();
  const lastSch = (k) => (used.has(k) ? Math.max(...used.get(k).map((x) => x.s.id)) : 0);
  const CUS = S.customEx || {};
  const T = (k) => (LIB[k] || CUS[k]).title;
  const keys = [...Object.keys(LIB), ...Object.keys(CUS)].sort((a, b) => lastSch(b) - lastSch(a) || T(a).localeCompare(T(b), 'it'));
  document.body.classList.add('masthead');
  const curId = hasScheda() ? schedaFor(todayISO()).id : null;
  let h = `<header class="mast"><div class="kick">${keys.length} movimenti</div><h1>Esercizi</h1></header>`;
  h += `<input class="search" id="q" type="search" placeholder="Cerca un esercizio" value="${esc(libQuery)}">`;
  h += `<div class="lib-body" id="body"></div><p class="lib-hint" id="hint" aria-live="polite"></p>`;
  h += `<div class="filters">${['tutti', 'cardio', ...LIB_GROUPS].map((g) => `<button data-g="${g}">${g === 'tutti' ? 'Tutti' : esc(groupLabel(g))}</button>`).join('')}</div>`;
  h += `<div id="results"></div>`;
  $app.innerHTML = h;
  const $body = document.getElementById('body'), $filters = $app.querySelector('.filters');
  const tile = (k) => {
    const L = LIB[k] || CUS[k];
    const ids = [...new Set((used.get(k) || []).map((x) => x.s.id))];
    const sch = ids.includes(curId) ? '<i>in scheda</i>' : ids.length ? esc(ids.map((i) => `scheda ${i}`).join(', ')) : '';
    return `<a class="card tile" href="#/esercizio/${k}"><div class="paper">${LIB[k] ? figureSVG(L, 1, { lite: true, label: L.title }) : bodyMapSVG(L.primary, L.secondary || [], { sex: sexFig() })}</div><h3>${esc(L.title)}</h3><div class="sub">${esc(L.primary.map((m) => MUSCLES[m]).join(', '))}${sch ? `<span class="sch">${sch}</span>` : ''}</div></a>`;
  };
  const grid = (ks) => `<div class="grid">${ks.map(tile).join('')}</div>`;
  const drawList = () => {
    const q = libQuery.trim().toLowerCase(), all = libFilter === 'tutti';
    const found = keys.filter((k) => !q || T(k).toLowerCase().includes(q) || (used.get(k) || []).some((x) => x.e.nome.toLowerCase().includes(q)));
    const trains = (k, tipo) => (libFilter === 'cardio' ? tipo === 'primary' && !!(LIB[k] || CUS[k]).cardio : ((LIB[k] || CUS[k])[tipo] || []).some((m) => groupOf(m) === libFilter));
    const main = all ? found : found.filter((k) => trains(k, 'primary'));
    const also = all ? [] : found.filter((k) => !trains(k, 'primary') && trains(k, 'secondary'));
    const n = main.length + also.length;
    document.getElementById('hint').textContent = !all ? `${groupLabel(libFilter)}: ${nEs(n)}` : q ? '' : 'Tocca un muscolo per vedere i suoi esercizi.';
    document.getElementById('results').innerHTML = !n ? '<div class="empty">Nessun esercizio trovato</div>'
      : all || libFilter === 'cardio' ? grid(main) : (main.length ? `<div class="section-title">Muscolo principale</div>${grid(main)}` : '') + (also.length ? `<div class="section-title">Muscolo secondario</div>${grid(also)}` : '');
  };
  // il corpo lascia il posto ai risultati mentre si cerca per nome
  const drawBody = () => { $body.hidden = !!libQuery.trim(); $body.innerHTML = bodyMapSVG(Object.keys(MUSCLES).filter((m) => groupOf(m) === libFilter), [], { sex: sexFig(), zone: true }); };
  const pick = (g) => {
    libFilter = g;
    $filters.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.g === g));
    const b = $filters.querySelector('[aria-pressed="true"]');
    $filters.scrollLeft = b.offsetLeft - ($filters.clientWidth - b.offsetWidth) / 2;
    drawBody(); drawList();
  };
  pick(libFilter);
  $filters.onclick = (ev) => { const b = ev.target.closest('[data-g]'); if (b) pick(b.dataset.g); };
  $body.onclick = (ev) => {
    const m = muscoloAt($body.querySelector('svg'), ev.clientX, ev.clientY); if (!m) return;
    const g = groupOf(m); pick(g === libFilter ? 'tutti' : g);
  };
  document.getElementById('q').oninput = (ev) => {
    libQuery = ev.target.value;
    if (libQuery.trim() && libFilter !== 'tutti') pick('tutti'); else { $body.hidden = !!libQuery.trim(); drawList(); }
  };
}

function chartSVG(points) {
  if (points.length < 2) return '';
  const W = 320, H = 130, P = { l: 34, r: 10, t: 12, b: 22 };
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (y0 === y1) { y0 -= 5; y1 += 5; }
  const pad = (y1 - y0) * 0.15; y0 -= pad; y1 += pad;
  const X = (v) => P.l + ((v - x0) / (x1 - x0 || 1)) * (W - P.l - P.r);
  const Y = (v) => H - P.b - ((v - y0) / (y1 - y0)) * (H - P.t - P.b);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento del carico">`;
  for (const v of [y0 + pad, y1 - pad]) s += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="10" fill="var(--muted)">${fmt(v, 1)}</text>`;
  s += `<path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round"/>`;
  points.forEach((p, i) => {
    s += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="3.6" fill="var(--surface)" stroke="var(--accent)" stroke-width="2"><title>${esc(p.label)}: ${fmt(p.y)} kg</title></circle>`;
    if (i === 0 || i === points.length - 1 || points.length <= 6) s += `<text x="${X(p.x)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--muted)">${esc(p.short)}</text>`;
  });
  s += `<text x="${X(points[points.length - 1].x)}" y="${Y(points[points.length - 1].y) - 8}" text-anchor="end" font-size="11" font-weight="700" fill="var(--text)">${fmt(points[points.length - 1].y)}</text>`;
  return s + '</svg>';
}

function renderExercise(key, from) {
  const L = LIB[key];
  const C = !L && (S.customEx || {})[key];
  if (C) {
    const fromEx = from && exById(from);
    setTop(C.title, 'Esercizio creato da te', fromEx ? `#/giorno/${fromEx.ex.giorno}` : '#/esercizi');
    setTab(fromEx ? 'home' : 'esercizi');
    $app.innerHTML = `<div class="bodymap"><div class="paper">${bodyMapSVG(C.primary, C.secondary || [], { sex: sexFig() })}</div></div>
      <div class="chips" style="margin-top:12px">${C.primary.map((m) => `<span class="chip"><span class="dot"></span>${esc(MUSCLES[m])}</span>`).join('')}${(C.secondary || []).map((m) => `<span class="chip sec"><span class="dot"></span>${esc(MUSCLES[m])}</span>`).join('')}</div>`;
    return;
  }
  if (!L) { location.hash = '#/esercizi'; return; }
  const used = usedKeys().get(key) || [];
  const fromEx = from && exById(from);
  const back = fromEx ? `#/giorno/${fromEx.ex.giorno}` : '#/esercizi';
  setTop(L.title, used.map((x) => x.e.nome).filter((v, i, a) => a.indexOf(v) === i).join(' · '), back);
  setTab(fromEx ? 'home' : 'esercizi');
  let h = `<div class="paper pair" style="margin-bottom:12px">${pairSVG4(L, { sex: sexFig() })}</div>` + `<div class="split"><div class="figure-wrap"><div class="paper" id="fig">${figureSVG(L, 1, { label: L.title })}</div><button class="play">${ICO_PLAY}Movimento</button></div>`;
  h += `<div class="bodymap"><div class="paper">${bodyMapSVG(L.primary, L.secondary, { sex: sexFig() })}</div><div class="legend"><span><i style="background:var(--accent)"></i>principale</span><span><i style="background:var(--accent-2)"></i>secondario</span></div></div></div>`;
  h += `<div class="chips" style="margin-top:12px">${L.primary.map((m) => `<span class="chip"><span class="dot"></span>${esc(MUSCLES[m])}</span>`).join('')}${L.secondary.map((m) => `<span class="chip sec"><span class="dot"></span>${esc(MUSCLES[m])}</span>`).join('')}</div>`;
  h += `<div class="section-title">Esecuzione</div><ul class="tips">${L.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const ordered = [...used].sort((a, b) => (fromEx && a.e.id === fromEx.ex.id ? -1 : fromEx && b.e.id === fromEx.ex.id ? 1 : b.s.id - a.s.id));
  if (L.cardio) {
    // cardio: nelle schede si vede cosa è previsto, sotto tutte le volte fatte
    for (const { e, s } of ordered) h += `<div class="section-title">${esc(e.nome)} · Scheda ${s.id}, giornata ${esc(e.giorno)}</div><div class="ex-hist"><div class="muted" style="font-size:14px">${esc(cardioPlan(e))}</div></div>`;
    const ch = cardioHist(key);
    h += `<div class="section-title">Le volte fatte</div><div class="ex-hist">${ch.length ? `<table class="tbl num"><tr><th>Data</th><th>Minuti</th><th>Intensità</th></tr>${ch.slice().reverse().map((x) => `<tr><td>${dShort(x.data)} <span class="muted">${esc(x.dove)}</span></td><td>${x.blocchi.map((b) => fmt(b.minuti)).join(' + ')}</td><td>${esc(x.blocchi.map((b) => INTENSITA_LABEL[b.intensita] || '–').join(' + '))}</td></tr>`).join('')}</table>` : '<div class="muted">Ancora nessuna volta registrata.</div>'}</div>`;
    $app.innerHTML = h;
    animate(document.getElementById('fig'), L, L.title);
    return;
  }
  for (const { e, s } of ordered) {
    const hist = history(e);
    h += `<div class="section-title">${esc(e.nome)} · Scheda ${s.id}, giornata ${esc(e.giorno)}</div>`;
    h += `<div class="ex-hist"><div class="muted" style="font-size:14px">${serieTxt(e)} × ${esc(rangeTxt(e))}${e.recupero ? ` · rec. ${esc(e.recupero)}` : ''}</div>`;
    if (hist.length) {
      const pts = hist.map((x) => ({ x: x.settimana, y: x.carico, label: `Sett. ${x.settimana}`, short: `S${x.settimana}` }));
      h += `<div class="chart">${chartSVG(pts)}</div>`;
      h += `<table class="tbl num"><tr><th>Sett.</th><th>Carico</th><th>Rip.</th></tr>${hist.slice().reverse().map((x) => `<tr><td>${x.settimana}${x.data ? ` <span class="muted">${dShort(x.data)}</span>` : ''}</td><td>${esc(loadText(e, x))}</td><td>${esc(repsText(x, serieIn(e, x.settimana)))}</td></tr>`).join('')}</table>`;
    } else h += `<div class="muted">Nessun carico registrato.</div>`;
    h += `</div>`;
  }
  const lib = historyMov(key).filter((x) => x.dove === 'Libero');
  if (lib.length) {
    const ex0 = { tipoCarico: guessLoad(L.title) };
    h += `<div class="section-title">Negli allenamenti liberi</div><div class="ex-hist"><table class="tbl num"><tr><th>Data</th><th>Carico</th><th>Rip.</th></tr>${lib.slice().reverse().map((x) => `<tr><td>${dShort(x.data)}</td><td>${esc(loadText(ex0, x))}</td><td>${esc(repsText(x))}</td></tr>`).join('')}</table></div>`;
  }
  $app.innerHTML = h;
  animate(document.getElementById('fig'), L, L.title);
}

// ---------------------------------------------------------------- STORICO E PROGRESSI
const SUBS = [['riepilogo', 'Riepilogo'], ['peso', 'Peso'], ['forza', 'Forza'], ['volume', 'Volume'], ['allenamenti', 'Allenamenti'], ['ciclo', 'Ciclo'], ['impostazioni', 'Impostazioni ed export']];
const SCH_COL = { 1: '#b3a593', 2: 'var(--accent)', 3: '#b07a2a', 4: '#8a9a8e', 5: 'var(--text)' };
const PAL = ['var(--text)', 'var(--accent)', '#b07a2a', '#8a9a8e', '#7a6d5e', '#c98a63'];
const GEAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
// intestazione di sezione a rivista, con eventuale contenuto a destra
const secH = (t, right = '') => `<div class="sec-h"><h3>${t}</h3>${right ? `<div class="r">${right}</div>` : ''}</div>`;
let storicoScheda = null, pesoRange = 60, esSel = null, misuraKey = 'vita';

// campi delle misure, con la colonna del foglio «Peso e misure» del diario
const MISURE = [ // chiave, etichetta, unità, passo, colonna del diario
  ['peso', 'Peso', 'kg', '0.1', 'B'],
  ['grasso_pct', 'Grasso corporeo (BF)', '%', '0.1', 'D'],
  ['viscerale', 'Grasso viscerale', '%', '0.1', 'E'],
  ['massa_muscolare', 'Massa muscolare', 'kg', '0.1', null],
  ['muscolo_pct', 'Massa muscolare %', '%', '0.1', null],
  ['vita', 'Vita', 'cm', '0.5', 'H'],
  ['fianchi', 'Glutei', 'cm', '0.5', 'I'],
  ['torace', 'Torace', 'cm', '0.5', 'J'],
  ['braccio', 'Bicipite', 'cm', '0.5', 'K'],
  ['coscia', 'Coscia', 'cm', '0.5', 'L'],
  ['basale', 'Metabolismo basale', 'kcal', '1', 'M'],
];
const etaAl = (nascita, iso = todayISO()) => {
  if (!nascita) return null;
  const [y, m, d] = nascita.split('-').map(Number), [Y, M, D] = iso.split('-').map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
};
const MISURE_CALC = [['massa_magra', 'Massa magra', 'kg'], ['massa_grassa', 'Massa grassa', 'kg']];
const misuraLabel = (k) => ([...MISURE, ...MISURE_CALC].find((m) => m[0] === k) || [k, k])[1];
const misuraUnit = (k) => ([...MISURE, ...MISURE_CALC].find((m) => m[0] === k) || [k, k, ''])[2];

const MIS_BREVE = { grasso_pct: 'Grasso', viscerale: 'Viscerale', massa_muscolare: 'Muscoli', muscolo_pct: 'Muscoli', basale: 'Basale' }; // etichette corte nel modulo a due colonne
function misuraForm() {
  const today = todayISO();
  return `<details class="card weigh misura" id="misura"><summary><h3>Nuova misurazione</h3><span class="muted" style="font-size:13px">Peso, BF, circonferenze. Compila solo quello che hai misurato.</span></summary>
    <div class="mis-grid"><label class="mrow full"><span>Data</span><input type="date" id="mdate" value="${today}" max="${today}"></label>
    ${MISURE.map(([k, l, u, st]) => `<label class="mrow"><span>${MIS_BREVE[k] || l}</span><span class="minp"><input type="text" inputmode="decimal" autocomplete="off" data-m="${k}" aria-label="${l} in ${u}"><small>${u}</small></span></label>`).join('')}
    <div class="muted" id="mcalc" style="font-size:13px">Con peso e BF calcolo massa magra e massa grassa, come nel diario.</div>
    <button class="btn primary block" id="msave">Salva misurazione</button></div>
    <details class="m-imp" id="mimp"><summary>Importa misurazioni vecchie (JSON)</summary>
      <p class="muted small">Incolla il testo JSON oppure scegli un file. Puoi mettere solo le misure che hai, la data può essere anche 15/10/2025. Se una data c'è già, i valori nuovi si aggiungono a quelli salvati.</p>
      <pre class="m-ex">{"misure": [
  {"data": "2025-10-01", "peso": 78.2,
   "grasso_pct": 15.1, "vita": 82}
]}</pre>
      <p class="muted small">Chiavi: ${MISURE.map(([k, l, u]) => `<code>${k}</code> ${esc(l.toLowerCase())} (${u})`).join(', ')}.</p>
      <textarea id="mjson" rows="5" spellcheck="false" placeholder='{"misure": [ ... ]}' aria-label="Testo JSON delle misurazioni"></textarea>
      <div class="m-imp-a"><label class="btn">Scegli file<input type="file" id="mfile" accept="application/json,.json,text/plain" hidden></label><button class="btn primary" id="mimpgo">Importa</button></div>
    </details></details>`;
}
// ---- misurazioni da JSON: {formato?: "palestra-misure", misure: [{data, peso, grasso_pct, ...}]} oppure direttamente la lista
const M_ALIAS = { bf: 'grasso_pct', grasso: 'grasso_pct', massa_grassa_pct: 'grasso_pct', glutei: 'fianchi', bicipite: 'braccio', muscolo: 'massa_muscolare', muscoli: 'massa_muscolare', mm: 'muscolo_pct', mm_pct: 'muscolo_pct', massa_muscolare_pct: 'muscolo_pct', muscolare_pct: 'muscolo_pct', metabolismo: 'basale', metabolismo_basale: 'basale', grasso_viscerale: 'viscerale' };
const M_LIM = { peso: [30, 200], grasso_pct: [0.5, 60], viscerale: [0, 60], massa_muscolare: [10, 120], muscolo_pct: [10, 80], vita: [40, 200], fianchi: [40, 200], torace: [40, 200], braccio: [15, 80], coscia: [25, 120], basale: [800, 4000] };
function misuraErr(m) {
  for (const [k, [lo, hi]] of Object.entries(M_LIM)) if (m[k] != null && (m[k] < lo || m[k] > hi)) return `${misuraLabel(k)} fuori scala (${fmt(m[k])})`;
  return null;
}
function parseMisureJSON(text) {
  let j;
  try { j = JSON.parse(text); } catch (e) { throw new Error('Il testo non è JSON valido'); }
  const list = Array.isArray(j) ? j : j && Array.isArray(j.misure) ? j.misure : null;
  if (!list) throw new Error('Manca la lista «misure»');
  const ok = [], errs = [], keys = new Set(MISURE.map(([k]) => k));
  list.forEach((r, i) => {
    const n = i + 1;
    if (!r || typeof r !== 'object') { errs.push(`riga ${n}: non è un oggetto`); return; }
    let d = String(r.data ?? r.date ?? '').trim();
    const it = d.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (it) d = `${it[3]}-${it[2].padStart(2, '0')}-${it[1].padStart(2, '0')}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)) || d > todayISO()) { errs.push(`riga ${n}: data non valida (${r.data ?? '—'})`); return; }
    const m = { data: d };
    for (const [k0, v] of Object.entries(r)) {
      const k = M_ALIAS[k0.toLowerCase()] || k0.toLowerCase();
      if (!keys.has(k) || v == null || v === '') continue;
      const x = parseNum(v); if (x == null) { errs.push(`riga ${n}: ${k0} non è un numero`); continue; }
      m[k] = x;
    }
    // BF scritto come frazione (0,15) → 15%
    if (m.grasso_pct != null && m.grasso_pct > 0 && m.grasso_pct < 1) m.grasso_pct = Math.round(m.grasso_pct * 1000) / 10;
    if (Object.keys(m).length === 1) { errs.push(`riga ${n} (${d}): nessuna misura`); return; }
    const e = misuraErr(m); if (e) { errs.push(`riga ${n} (${d}): ${e}`); return; }
    ok.push(m);
  });
  return { ok, errs };
}
function importMisure(list) {
  const byDate = new Map((S.misure || []).map((m) => [m.data, m]));
  let nuove = 0, agg = 0;
  for (const m of list) {
    const old = byDate.get(m.data);
    if (old) { Object.assign(old, m); agg++; } else { const c = { ...m }; byDate.set(m.data, c); nuove++; }
    if (m.peso != null) { S.pesate = (S.pesate || []).filter((x) => x.data !== m.data); S.pesate.push({ data: m.data, peso: m.peso }); }
  }
  S.misure = [...byDate.values()].sort((a, b) => (a.data < b.data ? -1 : 1));
  save();
  return { nuove, agg };
}
function bindMisura() {
  const el = document.getElementById('misura'); if (!el) return;
  const val = (k) => parseNum(el.querySelector(`[data-m="${k}"]`).value);
  const calc = () => {
    const pz = val('peso'), bf = val('grasso_pct');
    document.getElementById('mcalc').innerHTML = pz && bf != null ? `Massa grassa <b>${fmt(pz * bf / 100, 2)} kg</b> · massa magra <b>${fmt(pz - pz * bf / 100, 2)} kg</b>` : 'Con peso e BF calcolo massa magra e massa grassa, come nel diario.';
  };
  el.querySelectorAll('[data-m]').forEach((i) => { i.oninput = calc; });
  document.getElementById('msave').onclick = () => {
    const d = document.getElementById('mdate').value || todayISO();
    const m = { data: d };
    for (const [k] of MISURE) { const v = val(k); if (v != null) m[k] = v; }
    if (Object.keys(m).length === 1) { toast('Inserisci almeno una misura'); return; }
    if (m.peso != null && (m.peso < 30 || m.peso > 200)) { toast('Peso non valido'); return; }
    if (m.grasso_pct != null && (m.grasso_pct <= 0 || m.grasso_pct >= 60)) { toast('BF non valido'); return; }
    const LIM = { viscerale: [0, 60], massa_muscolare: [10, 120], muscolo_pct: [10, 80], vita: [40, 200], fianchi: [40, 200], torace: [40, 200], braccio: [15, 80], coscia: [25, 120], basale: [800, 4000] };
    for (const [k, [lo, hi]] of Object.entries(LIM)) if (m[k] != null && (m[k] < lo || m[k] > hi)) { toast(`${misuraLabel(k)} non valido`); return; }
    S.misure = (S.misure || []).filter((x) => x.data !== d); S.misure.push(m);
    if (m.peso != null) { S.pesate = (S.pesate || []).filter((x) => x.data !== d); S.pesate.push({ data: d, peso: m.peso }); }
    save(); toast(`Misurazione del ${dShort(d)} salvata`); route();
  };
  const ta = document.getElementById('mjson');
  document.getElementById('mfile').onchange = async (ev) => { const f = ev.target.files[0]; if (f) ta.value = await f.text(); ev.target.value = ''; };
  document.getElementById('mimpgo').onclick = () => {
    if (!ta.value.trim()) { toast('Incolla il JSON o scegli un file'); return; }
    let r;
    try { r = parseMisureJSON(ta.value); } catch (e) { toast(e.message); return; }
    if (!r.ok.length) { alert('Nessuna misurazione importabile.\n\n' + r.errs.slice(0, 8).join('\n')); return; }
    const ds = r.ok.map((m) => m.data).sort();
    const esist = new Set((S.misure || []).map((m) => m.data));
    const sost = r.ok.filter((m) => esist.has(m.data)).length;
    const msg = `Importare ${r.ok.length} ${r.ok.length === 1 ? 'misurazione' : 'misurazioni'} dal ${ds[0].split("-").reverse().join("/")} al ${ds[ds.length - 1].split("-").reverse().join("/")}?`
      + (sost ? `\n${sost} ${sost === 1 ? 'data esiste già e verrà aggiornata' : 'date esistono già e verranno aggiornate'}.` : '')
      + (r.errs.length ? `\n\nScartate ${r.errs.length}:\n${r.errs.slice(0, 6).join('\n')}${r.errs.length > 6 ? '\n…' : ''}` : '');
    if (!confirm(msg)) return;
    const res = importMisure(r.ok);
    toast(`Importate: ${res.nuove} nuove${res.agg ? `, ${res.agg} aggiornate` : ''}`); route();
  };
}
const sign = (n, d = 1) => (n == null ? '–' : `${n > 0 ? '+' : ''}${fmt(n, d).replace('-', '−')}`);
const pct = (n) => (n == null ? '–' : `${n > 0 ? '+' : ''}${fmt(n * 100, 0).replace(/^-/, '−').replace(/^−0$/, '0')}%`);
const tone = (n) => (n == null || Math.abs(n) < 1e-4 ? '' : n > 0 ? 'up' : 'down');
const kpiCard = (lbl, val, unit, sub, cls = '') => `<div class="card kpi ${cls}"><span class="kpi-l">${lbl}</span><b class="num">${val}<small>${unit}</small></b><span class="kpi-s">${sub}</span></div>`;

function pesataForm(st) {
  const last = st.pesate[st.pesate.length - 1];
  const today = todayISO();
  const oggi = st.pesate.find((p) => p.data === today);
  const nota = oggi ? `già ${fmt(oggi.peso)} kg${oggi.fonte === 'diario' ? ' dal diario' : ''}: salvando la sostituisci` : last ? `ultima ${fmt(last.peso)} kg il ${dShort(last.data)}` : '';
  return `<div class="weigh" id="weigh"><div class="w-lb"><b>Pesata di oggi</b><input type="date" id="wdate" value="${today}" max="${today}" aria-label="Data della pesata"></div>
    <button class="pm" data-w="-" aria-label="Meno 0,1 kg">−</button><input class="w-v num" id="wkg" inputmode="decimal" value="${fmt(oggi ? oggi.peso : last ? last.peso : 64)}" aria-label="Peso in kg"><button class="pm" data-w="+" aria-label="Più 0,1 kg">+</button>
    <button class="btn primary sv" id="wsave">Salva</button>${nota ? `<small class="w-n">${nota}</small>` : ''}</div>`;
}
function bindPesata() {
  const el = document.getElementById('weigh'); if (!el) return;
  const inp = document.getElementById('wkg');
  el.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { const v = parseNum(inp.value) ?? 64; inp.value = fmt(Math.round((v + (b.dataset.w === '+' ? 0.1 : -0.1)) * 100) / 100); }; });
  document.getElementById('wsave').onclick = () => {
    const v = parseNum(inp.value); const d = document.getElementById('wdate').value || todayISO();
    if (v == null || v < 30 || v > 200) { toast('Peso non valido'); return; }
    S.pesate = (S.pesate || []).filter((p) => p.data !== d); S.pesate.push({ data: d, peso: v });
    for (const m of S.misure || []) if (m.data === d && m.peso != null) m.peso = v;
    save();
    toast(`Pesata del ${dShort(d)} salvata: ${fmt(v)} kg`); route();
  };
}

function renderHistory(sub = 'riepilogo') {
  const cyOn = CY.ciclo(S).on; cyCache = null;
  const subs = (hasScheda() ? SUBS : SUBS.filter(([k]) => k === 'peso' || k === 'allenamenti' || k === 'ciclo' || k === 'impostazioni')).filter(([k]) => k !== 'ciclo' || cyOn);
  if (!subs.some(([k]) => k === sub)) sub = subs[0][0];
  setTop('Storico', 'Progressi calcolati sul telefono');
  setTab('storico');
  document.body.classList.add('masthead');
  const today = todayISO();
  const st = makeStats(DATA, S, today);
  const curSch = hasScheda() ? schedaFor(today).id : null;
  if (storicoScheda == null) storicoScheda = curSch;
  let h = `<header class="mast"><div class="kick">Calcolato sul telefono</div><h1>Storico</h1></header>`;
  const tab = (k, l, x = '') => `<a href="#/storico/${k}" role="tab" aria-selected="${k === sub}"${x}>`;
  h += `<div class="stabs-w" role="tablist"><nav class="segs stabs" role="presentation">${subs.filter(([k]) => k !== 'impostazioni').map(([k, l]) => `${tab(k, l)}${l}</a>`).join('')}</nav>${subs.filter(([k]) => k === 'impostazioni').map(([k, l]) => `${tab(k, l, ` class="gear-tab" aria-label="${l}" title="${l}"`)}${GEAR_SVG}</a>`).join('')}</div>`;
  const schSel = () => `<div class="sch-sel">${DATA.schede.map((x) => `<button data-sch="${x.id}" aria-pressed="${x.id === storicoScheda}">Scheda ${x.id}</button>`).join('')}</div>`;
  const pesoChart = (ps) => lineChart({ series: [
    { name: 'pesate', color: 'var(--muted-2)', width: 1.1, r: 2, dotFill: 'var(--muted-2)', points: ps.map((p) => ({ x: Date.parse(p.data), y: p.peso, tip: `${dShort(p.data)}: ${fmt(p.peso)} kg${p.fonte === 'app' ? ' (app)' : ''}` })), endLabel: false },
    { name: 'media 7 giorni', color: 'var(--accent)', dots: false, width: 2.5, points: ps.map((p) => ({ x: Date.parse(p.data), y: p.media7, tip: `${dShort(p.data)}: media ${fmt(p.media7, 2)} kg` })) },
  ], xLabels: xDates(ps.map((p) => p.data)), yFmt: (v) => fmt(v, 1), endLabel: false });

  if (sub === 'riepilogo') {
    const kp = st.kpiPeso, fz = st.forza;
    h += `<p class="lead">${st.tendenza != null ? `Il peso ${st.tendenza >= 0 ? 'sale' : 'scende'} di <em>${fmt(Math.abs(st.tendenza), 2)} kg</em> a settimana.` : ''}
      ${fz ? ` La forza stimata della scheda ${fz.scheda} è <em>${pct(fz.delta)}</em> dalla prima settimana completa.` : ''}</p>`;
    h += `<div class="stat3"><div><b class="num">${kp ? fmt(kp.peso, 1) : '–'}</b><small>kg media sett.</small></div><div><b class="num">${st.tendenza != null ? sign(st.tendenza, 2) : '–'}</b><small>kg a settimana</small></div><div><b class="num">${fz ? fmt(fz.tot, 1) : '–'}</b><small>kg forza stimata</small></div></div>`;
    const last = st.pesate.filter((p) => Date.parse(p.data) >= Date.parse(today) - 60 * 864e5);
    h += `<div class="chart-card">${secH('Peso, ultimi 60 giorni', '<a href="#/storico/peso">Dettagli</a>')}${pesoChart(last.length > 1 ? last : st.pesate.slice(-30))}</div>`;
    h += pesataForm(st);
  }

  if (sub === 'peso') {
    h += pesataForm(st);
    const ps = pesoRange ? st.pesate.filter((p) => Date.parse(p.data) >= Date.parse(today) - pesoRange * 864e5) : st.pesate;
    h += `<div class="chart-card">${secH('Peso giornaliero', [[30, '30 g'], [60, '60 g'], [0, 'Tutto']].map(([v, l]) => `<button class="rng" data-range="${v}" aria-pressed="${v === pesoRange}">${l}</button>`).join(''))}${pesoChart(ps)}</div>`;
    const pw = st.pesoSett;
    h += `<div class="chart-card">${secH('Media per settimana')}
      ${lineChart({ series: [{ name: 'Peso medio', color: 'var(--text)', width: 2, r: 3.2, dotFill: 'var(--text)', points: pw.map((w) => ({ x: w.globale, y: w.peso, hollow: w.n < 3, tip: `Settimana dal ${dShort(w.dal)}: ${fmt(w.peso, 2)} kg · ${w.n} pesate` })) }],
        xLabels: pw.filter((w, i) => i % Math.ceil(pw.length / 5) === 0 || i === pw.length - 1).map((w) => ({ x: w.globale, label: dShort(w.dal) })), yFmt: (v) => fmt(v, 1), endLabel: false })}
      <p class="fine">Media delle pesate di ogni settimana (da lunedì). Il cerchio vuoto segna le settimane con meno di tre pesate.</p></div>`;
    // dall'inizio: prima e ultima misura di ogni voce
    const M = st.misure;
    if (M.length) {
      // ultimo campo: 1 = verde se sale, -1 = verde se scende, 0 = nessun colore
      const voci = [['peso', 'Peso', 'kg', 1, 0], ['massa_magra', 'Massa magra', 'kg', 2, 1], ['massa_grassa', 'Massa grassa', 'kg', 2, -1], ['grasso_pct', 'Grasso', '%', 1, -1], ['massa_muscolare', 'Massa muscolare', 'kg', 1, 1], ['muscolo_pct', 'Massa muscolare', '%', 1, 1], ['vita', 'Vita', 'cm', 1, -1], ['braccio', 'Bicipite', 'cm', 1, 1]];
      const righe = voci.map(([k, l, u, d, good]) => { const v = M.filter((m) => m[k] != null); return v.length ? { l, u, d, good, a: v[0][k], z: v[v.length - 1][k] } : null; }).filter(Boolean);
      const keys = [...MISURE.map((m) => m[0]), ...MISURE_CALC.map((m) => m[0])].filter((k) => k !== 'peso' && M.some((m) => m[k] != null));
      if (!keys.includes(misuraKey)) misuraKey = keys[0];
      const dLungo = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
      h += secH(`Dall'inizio, ${dLungo(M[0].data)}`, keys.length ? `<label class="sel-wrap"><span>${esc(misuraLabel(misuraKey))}</span><select id="mkey" aria-label="Andamento di una misura">${keys.map((k) => `<option value="${k}" ${k === misuraKey ? 'selected' : ''}>${misuraLabel(k)}</option>`).join('')}</select></label>` : '');
      if (righe.length) h += `<table class="tbl dall num"><tr><th></th><th>${dShort(M[0].data)}</th><th>${dShort(M[M.length - 1].data)}</th><th>Var.</th></tr>${righe.map((r) => { const dv = r.z - r.a; return `<tr><td>${r.l}</td><td>${fmt(r.a, r.d)}${r.u === '%' ? '%' : ''}</td><td>${fmt(r.z, r.d)}${r.u === '%' ? '%' : ''}</td><td class="${(r.good > 0 && dv > 1e-9) || (r.good < 0 && dv < -1e-9) ? 'up' : ''}">${sign(dv, r.d)} ${r.u === '%' ? 'punti' : r.u}</td></tr>`; }).join('')}</table>`;
      if (misuraKey) {
        const pts = M.filter((m) => m[misuraKey] != null);
        h += `<div class="chart-card mis-chart"><div class="mis-l">Andamento · ${esc(misuraLabel(misuraKey))}</div>${lineChart({ series: [{ name: misuraLabel(misuraKey), color: 'var(--text)', width: 2, r: 3.2, points: pts.map((m) => ({ x: Date.parse(m.data), y: m[misuraKey], tip: `${dShort(m.data)}: ${fmt(m[misuraKey], misuraKey === 'basale' ? 0 : 2)} ${misuraUnit(misuraKey)}${m.fonte === 'app' ? ' (app)' : ''}` })) }],
          xLabels: xDates(pts.map((m) => m.data)), yFmt: (v) => fmt(v, misuraKey === 'basale' ? 0 : 1), legend: false })}${pts.length < 2 ? '<p class="fine">Serve almeno un\'altra misurazione per vedere l\'andamento.</p>' : ''}</div>`;
      }
    }
    {
      const alt = S.settings.altezza, lastPeso = st.kpiPeso ? st.kpiPeso.peso : null, eta = etaAl(S.settings.nascita);
      const lm = st.misure.filter((m) => m.massa_muscolare != null).pop();
      const bits = [];
      if (alt && lastPeso) bits.push(`BMI ${fmt(lastPeso / (alt / 100) ** 2, 1)}`);
      if (eta != null) bits.push(`${eta} anni`);
      if (lm) bits.push(`massa muscolare ${fmt(lm.massa_muscolare, 1)} kg (${dShort(lm.data)})`);
      const lp = st.misure.filter((m) => m.muscolo_pct != null).pop();
      if (lp && (!lm || lp.data > lm.data)) bits.push(`massa muscolare ${fmt(lp.muscolo_pct, 1)}% (${dShort(lp.data)})`);
      let t = bits.length ? bits.join(' · ') + '. ' : '';
      if (!alt || !S.settings.nascita) t += `Per BMI ed età inserisci ${!alt && !S.settings.nascita ? 'altezza e data di nascita' : !alt ? 'l\'altezza' : 'la data di nascita'} nelle <a href="#/storico/impostazioni">impostazioni</a>. `;
      if (M.length) t += 'La bioimpedenza varia con idratazione e orario: leggila come tendenza.';
      if (t) h += `<p class="fine">${t}</p>`;
    }
    h += misuraForm();
    if (M.length) {
      const cols = [['peso', 'Peso'], ['grasso_pct', 'BF %'], ['massa_magra', 'Magra'], ['massa_grassa', 'Grassa'], ['massa_muscolare', 'Muscol.'], ['muscolo_pct', 'Musc. %'], ['viscerale', 'Visc. %'], ['vita', 'Vita'], ['fianchi', 'Glutei'], ['torace', 'Torace'], ['braccio', 'Bicip.'], ['coscia', 'Coscia'], ['basale', 'Basale']]
        .filter(([k]) => M.some((m) => m[k] != null));
      h += secH('Tutte le misurazioni') + `<div class="table-wrap"><table class="tbl num"><tr><th>Data</th>${cols.map(([, l]) => `<th>${l}</th>`).join('')}<th></th></tr>
        ${M.slice().reverse().map((m) => `<tr><td>${dShort(m.data)}${m.fonte === 'app' ? '' : '<br><small class="muted">diario</small>'}</td>${cols.map(([k]) => `<td>${m[k] == null ? '–' : fmt(m[k], k === 'basale' ? 0 : k === 'massa_magra' || k === 'massa_grassa' ? 2 : 1)}</td>`).join('')}
          <td>${m.fonte === 'app' ? `<button class="x" data-delm="${m.data}" aria-label="Elimina misurazione">✕</button>` : ''}</td></tr>`).join('')}</table></div>`;
    }
    const mine = (S.pesate || []).slice().sort((a, b) => (a.data < b.data ? 1 : -1));
    if (mine.length) {
      h += secH('Pesate inserite nell\'app', '<button class="lk" id="copyw">Copia per il diario</button>') + `<div class="rows">${mine.map((p) => `<div class="li"><span class="grow">${dLong(p.data)}</span><b class="num">${fmt(p.peso)} kg</b><button class="x" data-delw="${p.data}" aria-label="Elimina">✕</button></div>`).join('')}</div>`;
    }
  }

  if (sub === 'forza') {
    const sch = DATA.schede.find((x) => x.id === storicoScheda);
    h += schSel();
    const ms = st.massimali.filter((m) => m.scheda === sch.id);
    const bases = [...new Set(ms.map((m) => m.base))];
    h += `<div class="chart-card">${secH('Massimali stimati')}<p class="fine">1RM stimato con Epley, carico × (1 + rip./30). Solo settimane complete: sono limiti inferiori, non massimali testati.</p>
      ${ms.length ? lineChart({ series: bases.map((b, i) => ({ name: b, color: PAL[i % PAL.length], width: 2.2, r: 3, dotFill: PAL[i % PAL.length], points: ms.filter((m) => m.base === b).map((m) => ({ x: m.globale, y: m.e1rm, tip: `${b} · sett. ${m.settimana}: ${fmt(m.e1rm, 1)} kg` })) })),
        xLabels: [...new Map(ms.map((m) => [m.globale, m.settimana]))].map(([g, w]) => ({ x: g, label: `S${w}` })), yFmt: (v) => fmt(v, 0), endLabel: false, bands: cyBands(ms.map((m) => m.globale)) }) : '<div class="chart-empty">Ancora nessuna settimana completa in questa scheda.</div>'}</div>`;
    // andamento di un movimento attraverso tutte le schede
    const mov = (c) => { const r = exById(c.id); return r ? r.ex.illustrazione || c.id : c.id; };
    const movs = new Map(); // key -> {label, scheda}
    for (const x of DATA.schede) for (const e of x.esercizi) if (st.carichi.some((c) => c.id === e.id)) { const k = e.illustrazione || e.id; const o = movs.get(k); if (!o || x.id === sch.id || (o.scheda !== sch.id && x.id > o.scheda)) movs.set(k, { label: `${e.giorno} · ${e.nome}`, scheda: x.id, rif: e.riferimento, giorno: e.giorno }); }
    const inSch = [...movs.entries()].filter(([, v]) => v.scheda === sch.id).sort((a, b) => a[1].label.localeCompare(b[1].label, 'it'));
    const nPts = (k) => st.carichi.filter((c) => mov(c) === k).length;
    if (!esSel || !movs.has(esSel)) esSel = (inSch.filter(([, v]) => v.rif).sort((a, b) => nPts(b[0]) - nPts(a[0]))[0] || inSch[0] || [...movs.entries()][0] || [])[0];
    if (esSel) {
      const rows = st.carichi.filter((c) => mov(c) === esSel).sort((a, b) => a.globale - b.globale);
      const schIds = [...new Set(rows.map((r) => r.scheda))];
      const markers = schIds.slice(1).map((id) => { const i = rows.findIndex((r) => r.scheda === id); return { x: (rows[i - 1].globale + rows[i].globale) / 2, left: `Scheda ${rows[i - 1].scheda}`, right: `Scheda ${id}` }; });
      const step = Math.ceil(rows.length / 4);
      const cyIn = (r) => cyOn && cyRow(r);
      const cyAny = cyOn && rows.some(cyIn);
      h += `<div class="chart-card">${secH('Andamento di un esercizio')}
        <div class="es-pick"><select id="essel" class="sel-link big" aria-label="Esercizio">${[...movs.entries()].sort((a, b) => (b[1].scheda === sch.id) - (a[1].scheda === sch.id) || a[1].label.localeCompare(b[1].label, 'it')).map(([k, v]) => `<option value="${esc(k)}" ${k === esSel ? 'selected' : ''}>${esc(v.label)}${v.scheda !== sch.id ? ` (scheda ${v.scheda})` : ''}</option>`).join('')}</select><span>${schIds.length > 1 ? 'tutte le schede' : `scheda ${schIds[0] || sch.id}`}</span></div>
        ${lineChart({ series: [
          { name: 'carico (kg)', color: 'var(--text)', width: 2.2, r: 3.6, points: rows.map((r) => ({ x: r.globale, y: r.carico, hollow: !cyOn, fill: 'var(--text)', ring: cyIn(r) ? 'var(--cy)' : null, label: r.repsFatte != null || r.reps != null ? fmt(r.repsFatte ?? r.reps, 2) : '', tip: `Scheda ${r.scheda}, sett. ${r.settimana}: ${fmt(r.carico)} kg × ${fmt(r.reps, 2)}${r.piu ? ' · «+»' : ''}${r.fonte === 'app' ? ' (app)' : ''}${cyIn(r) ? ' · in ciclo' : ''}` })) },
          { name: '1RM stimato', color: 'var(--accent)', width: 1.8, dash: '5 4', dots: false, points: rows.map((r) => ({ x: r.globale, y: Math.round(r.carico * (1 + (r.repsFatte ?? r.reps ?? 0) / 30) * 10) / 10, tip: `Scheda ${r.scheda}, sett. ${r.settimana}: 1RM stimato ${fmt(r.carico * (1 + (r.repsFatte ?? r.reps ?? 0) / 30), 1)} kg` })) },
        ], markers, labelRow: 'rip.', height: 220, bands: cyOn ? cyBands(rows.map((r) => r.globale)) : [], legend: !cyAny, xLabels: rows.filter((r, i) => i % step === 0 || i === rows.length - 1).map((r) => ({ x: r.globale, label: dShort(r.data) })), yFmt: (v) => fmt(v, 0), endLabel: false })}
        ${cyAny ? CY.CICLO_LEGEND + cyConfronto(rows, cyIn) : ''}
        <p class="fine">Sotto ogni punto le ripetizioni medie per serie. Tocca un punto per il dettaglio della settimana.${movs.get(esSel) && /zavorr|trazion|dip/i.test(movs.get(esSel).label) ? ' Il carico comprende il peso corporeo.' : ''}</p></div>`;
    }
    h += secH('Carichi registrati', '<span class="muted">kg × ripetizioni medie</span>');
    const weeks = [...new Set(st.carichi.filter((c) => c.scheda === sch.id).map((c) => c.settimana))].sort((a, b) => a - b);
    for (const g of sch.giorni) {
      const list = sch.esercizi.filter((e) => e.giorno === g);
      h += `<h4 class="tbl-h">Giornata ${g} · ${ttl(dayName(sch, g))}</h4><div class="table-wrap"><table class="tbl num loads"><tr><th class="sticky">Esercizio</th>${weeks.map((w) => `<th>S${w}</th>`).join('')}<th>Var.</th></tr>`;
      for (const e of list) {
        const rs = st.carichi.filter((c) => c.id === e.id);
        const vals = weeks.map((w) => rs.find((r) => r.settimana === w));
        const got = vals.filter(Boolean);
        const v = got.length > 1 ? (got[got.length - 1].carico - got[0].carico) / got[0].carico : null;
        h += `<tr><td class="sticky">${esc(e.nome)}</td>${vals.map((r) => `<td class="${r && r.piu ? 'b' : ''}">${r ? `${fmt(r.carico)}${r.repsFatte != null ? `<small>×${fmt(r.repsFatte, 2)}</small>` : ''}` : ''}</td>`).join('')}<td class="${tone(v)}">${v == null ? '' : pct(v)}</td></tr>`;
      }
      h += `</table></div>`;
    }
    h += `<p class="fine">In grassetto i carichi «+». Trazioni e dip: peso corporeo + zavorra.</p>`;
  }

  if (sub === 'volume') {
    const ws = st.settimane.filter((x) => x.tonn > 0).sort((a, b) => a.globale - b.globale);
    h += `<div class="chart-card">${secH('Tonnellaggio per settimana')}<p class="fine">Serie × ripetizioni × carico. Più chiare le settimane incomplete. Tra schede diverse il volume non è confrontabile.</p>
      ${barChart({ bars: ws.map((x) => ({ label: `S${x.settimana}`, segs: [{ v: x.tonn, color: SCH_COL[x.scheda] || 'var(--accent)', light: !x.completa, tip: `Scheda ${x.scheda}, sett. ${x.settimana}: ${fmt(x.tonn, 0)} kg · ${x.sedute}/${x.previsti} sedute${x.completa ? '' : ' · incompleta'}` }] })),
        yFmt: (v) => (v >= 1000 ? `${fmt(v / 1000, 0)}k` : fmt(v, 0)), labelEvery: Math.ceil(ws.length / 6) })}
      <div class="chart-legend">${DATA.schede.map((x) => `<span><i style="background:${SCH_COL[x.id] || 'var(--accent)'}"></i>Scheda ${x.id}</span>`).join('')}</div></div>`;
    const gs = st.gruppiSintesi(storicoScheda);
    h += `<div class="chart-card">${secH('Per gruppo muscolare', schSel())}<p class="fine">${gs.first ? `${gs.first === gs.last ? `Una sola settimana completa (S${gs.first}).` : `Prima (S${gs.first}) e ultima (S${gs.last}) settimana completa.`}` : 'Nessuna settimana completa in questa scheda.'} Ogni esercizio conta nel gruppo che lavora di più.</p>
      ${pairBars(gs.rows.filter((r) => r.prima || r.ultima).sort((a, b) => b.ultima - a.ultima).map((r) => ({ nome: r.gruppo, prima: r.prima, ultima: r.ultima, delta: r.variazione, tipA: `${r.gruppo}, prima settimana: ${fmt(r.prima, 0)} kg`, tipB: `${r.gruppo}, ultima settimana: ${fmt(r.ultima, 0)} kg` })))}
      <div class="chart-legend"><span><i style="background:var(--muted-3)"></i>prima</span><span><i style="background:var(--accent)"></i>ultima</span></div></div>`;
    h += `<details class="more-tbl"><summary>Serie per gruppo muscolare</summary><div class="table-wrap"><table class="tbl num"><tr><th>Gruppo</th><th>Esercizi</th><th>Serie/sett.</th><th>Prima</th><th>Ultima</th><th>Var.</th></tr>
      ${gs.rows.sort((a, b) => b.serie - a.serie).map((r) => `<tr><td>${esc(r.gruppo)}</td><td>${r.esercizi}</td><td>${r.serie}</td><td>${fmt(r.prima, 0)}</td><td>${fmt(r.ultima, 0)}</td><td class="${tone(r.variazione)}">${pct(r.variazione)}</td></tr>`).join('')}</table></div></details>`;
    h += secH('Settimane') + `<div class="table-wrap"><table class="tbl num"><tr><th>Sett.</th><th>Dal</th><th>Sedute</th><th>Serie</th><th>Tonn.</th><th>Peso</th></tr>
      ${st.sett.slice().reverse().map((x) => `<tr class="${x.completa ? '' : 'dim'}"><td>S${x.settimana}${DATA.schede.length > 1 ? ` <small>sch. ${x.scheda}</small>` : ''}</td><td>${dShort(x.dal)}</td><td>${x.sedute}/${x.previsti}</td><td>${x.serie}</td><td>${fmt(x.tonn, 0)}</td><td>${fmt(x.peso, 2)}</td></tr>`).join('')}</table></div>`;
    if (st.liberiSett.length) {
      h += secH('Allenamenti liberi') + `<p class="fine">Fuori scheda: tonnellaggio a parte, non entra nei confronti tra settimane della scheda.</p>
        <div class="table-wrap"><table class="tbl num"><tr><th>Settimana dal</th><th>Sedute</th><th>Serie</th><th>Tonn.</th></tr>
        ${st.liberiSett.slice().reverse().map((x) => `<tr><td>${dShort(x.dal)}</td><td>${x.sedute}</td><td>${x.serie}</td><td>${fmt(x.tonn, 0)}</td></tr>`).join('')}</table></div>`;
    }
  }

  if (sub === 'allenamenti') h += historyListHTML();
  if (sub === 'ciclo') h += CY.calendarioHTML(S, today);
  if (sub === 'impostazioni') h += settingsHTML();
  $app.innerHTML = h;

  $app.querySelectorAll('[data-sch]').forEach((b) => { b.onclick = () => { storicoScheda = +b.dataset.sch; esSel = null; route(); }; });
  $app.querySelectorAll('[data-range]').forEach((b) => { b.onclick = () => { pesoRange = +b.dataset.range; route(); }; });
  const es = document.getElementById('essel'); if (es) es.onchange = () => { esSel = es.value; route(); };
  $app.querySelectorAll('[data-delm]').forEach((b) => { b.onclick = () => { if (!confirm('Eliminare questa misurazione?')) return; S.misure = (S.misure || []).filter((m) => m.data !== b.dataset.delm); save(); route(); }; });
  const mk = document.getElementById('mkey'); if (mk) mk.onchange = () => { misuraKey = mk.value; route(); };
  $app.querySelectorAll('[data-delw]').forEach((b) => { b.onclick = () => { S.pesate = (S.pesate || []).filter((p) => p.data !== b.dataset.delw); save(); route(); }; });
  const cw = document.getElementById('copyw');
  if (cw) cw.onclick = async () => {
    const txt = 'Pesate: ' + (S.pesate || []).slice().sort((a, b) => (a.data < b.data ? -1 : 1)).map((p) => `${dShort(p.data)} ${fmt(p.peso)} kg`).join(' · ');
    try { await navigator.clipboard.writeText(txt); toast('Pesate copiate'); } catch (e) { toast(txt); }
  };
  bindPesata();
  bindMisura();
  if (sub === 'allenamenti') bindHistoryList();
  if (sub === 'ciclo') CY.bindCalendario(S, today, { save, route, toast });
  // tabelle larghe: sfumatura a destra finché c'è altro da scorrere
  $app.querySelectorAll('.table-wrap').forEach((w) => { const f = () => w.classList.toggle('more', w.scrollLeft + w.clientWidth < w.scrollWidth - 2); f(); w.addEventListener('scroll', f, { passive: true }); w.closest('details')?.addEventListener('toggle', f); });
  // riga delle schede: la scheda attiva sempre tutta visibile, sfumato a destra se c'è altro
  const nav = $app.querySelector('.stabs'), act = nav && nav.querySelector('[aria-selected="true"]');
  if (nav) {
    if (act && act.offsetLeft + act.offsetWidth > nav.scrollLeft + nav.clientWidth - 24) nav.scrollLeft = act.offsetLeft + act.offsetWidth - nav.clientWidth + 32;
    const fade = () => { nav.classList.toggle('more', nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 2); nav.classList.toggle('less', nav.scrollLeft > 2); };
    fade(); nav.onscroll = fade;
  }
  if (sub === 'impostazioni') bindSettings();
}

// ciclo nei grafici: settimane con giorni di mestruazioni e sedute in ciclo
let cyCache = null;
function cyWeeks() {
  if (cyCache) return cyCache;
  const c = CY.ciclo(S);
  const st = makeStats(DATA, S, todayISO());
  const days = CY.giorniSet(c);
  return (cyCache = { c, has: (g) => { const m = st.monday(g); for (let k = 0; k < 7; k++) if (days.has(addDays(m, k))) return true; return false; } });
}
function cyBands(globali) {
  const c = CY.ciclo(S);
  if (!c.on || !c.inizi.length) return [];
  const { has } = cyWeeks();
  return CY.fasceSettimane(globali, has);
}
function cyRow(r) {
  const c = CY.ciclo(S);
  if (r.fonte === 'app') {
    const s = (S.sessions || []).find((x) => !x.libero && x.chiusa && x.scheda === r.scheda && x.settimana === r.settimana && x.esercizi && x.esercizi[r.id]);
    if (s) return CY.sessInCiclo(c, s);
  }
  return cyWeeks().has(r.globale);
}
function cyConfronto(rows, cyIn) {
  const a = rows.filter(cyIn), b = rows.filter((r) => !cyIn(r));
  if (!a.length || !b.length) return '';
  const m = (xs) => xs.reduce((s, r) => s + r.carico, 0) / xs.length;
  const mi = m(a), mo = m(b), d = (mi - mo) / mo;
  return `<table class="sum num cy-cmp"><tr><td>Carico medio fuori ciclo</td><td>${fmt(mo, 1)} kg</td></tr><tr class="cy"><td>Carico medio in ciclo</td><td>${fmt(mi, 1)} kg</td></tr><tr><td>Differenza</td><td>${d > 0 ? '+' : d < 0 ? '−' : ''}${fmt(Math.abs(d * 100), 0)}%</td></tr></table>
    <p class="fine cy-n">Su ${a.length} ${a.length === 1 ? 'seduta' : 'sedute'} in ciclo e ${b.length} fuori. Con poche sedute il confronto è indicativo.</p>`;
}
function xDates(dates) {
  if (!dates.length) return [];
  const n = Math.min(5, dates.length), out = [];
  for (let i = 0; i < n; i++) { const d = dates[Math.round((i * (dates.length - 1)) / Math.max(1, n - 1))]; out.push({ x: Date.parse(d), label: dShort(d) }); }
  return out;
}

// righe esercizio di una seduta: nome, carico × ripetizioni, saltato
function sessRows(sess) {
  const sch = sessSch(sess); if (!sch) return [];
  return sch.esercizi.filter((e) => e.giorno === sess.giorno).map((e) => {
    const r = sess.esercizi[e.id];
    const done = r && !r.saltato ? r.serie.filter((x) => x.fatto) : [];
    if (!done.length) return { nome: e.nome, val: r && r.saltato ? 'saltato' : 'non fatto', skip: true };
    if (isCardio(e)) return { nome: e.nome, val: cardioTxt(cardioDone(r)) };
    const reps = done.map((x) => fmt(x.reps)).join('/');
    if (e.tipoCarico === 'bw') { const z = [...new Set(done.map((x) => x.zavorra || 0))]; return { nome: e.nome, val: `${z.length === 1 && !z[0] ? 'corpo libero' : `+${z.map((v) => fmt(v)).join('-')} kg`} × ${reps}` }; }
    const loads = [...new Set(done.map((x) => x.carico))];
    return { nome: e.nome, val: loads.length === 1 ? `${fmt(loads[0])} × ${reps}` : done.map((x) => `${fmt(x.carico)}×${fmt(x.reps)}`).join(', ') };
  });
}
const durata = (sess) => { const m = sess.fine && sess.inizio ? Math.round((sess.fine - sess.inizio) / 60000) : null; return m && m > 0 && m < 600 ? (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60}′` : `${m}′`) : ''; };
function historyListHTML() {
  const list = S.sessions.filter((s) => s.chiusa || s.id === S.current).slice().reverse();
  let h = '';
  if (!list.length) h += `<div class="empty">Ancora nessun allenamento registrato qui.<br>Lo storico del diario lo trovi nelle altre sezioni e nella scheda di ogni esercizio.</div>`;
  for (const s of list) {
    const { t } = tonnage(s);
    const rows = sessRows(s), du = durata(s);
    const fatti = rows.filter((r) => !r.skip).length;
    h += `<div class="hist-session"><div class="hs-h"><h3>${s.libero ? 'Allenamento libero' : `Giornata ${esc(s.giorno)}`} · ${dWeek(s.data)} ${new Date(s.data + 'T12:00:00').toLocaleDateString('it-IT', { month: 'short' })}${s.id === S.current ? ' · in corso' : ''}</h3>
      <button class="lk" data-copy="${s.id}">Copia</button><button class="x" data-del="${s.id}" aria-label="Elimina">✕</button></div>
      <div class="hs-m">${s.libero ? 'Fuori scheda' : `Settimana ${s.settimana}`} · ${nEs(fatti)}${du ? ` · ${du}` : ''} · ${fmt(t, 0)} kg${cardioMin(s) ? ` · ${fmt(cardioMin(s))} min cardio` : ''}</div>
      <ul>${rows.map((r) => `<li class="${r.skip ? 'sk' : ''}"><span>${esc(r.nome)}</span><span>${esc(r.val)}</span></li>`).join('')}</ul></div>`;
  }
  if (list.length) h += `<p class="fine">Sedute registrate con l'app, dalla più recente.</p>`;
  return h;
}
function settingsHTML() {
  const theme = S.settings.theme || 'auto';
  let h = exportHTML();
  h += secH('Impostazioni') + `<div class="settings set-rows">
    <label>Data di nascita<input type="date" id="nascita" value="${S.settings.nascita ?? ''}" max="${todayISO()}"></label>
    <label>Altezza (cm)<input type="number" step="1" inputmode="numeric" id="altezza" value="${S.settings.altezza ?? ''}" placeholder="es. 175"></label>
    <label>Sesso<select id="sesso"><option value="" ${!S.settings.sesso ? 'selected' : ''}>Non indicato</option><option value="f" ${S.settings.sesso === 'f' ? 'selected' : ''}>Donna</option><option value="m" ${S.settings.sesso === 'm' ? 'selected' : ''}>Uomo</option></select></label>
    <label>Tema<select id="theme"><option value="auto" ${theme === 'auto' ? 'selected' : ''}>Automatico</option><option value="light" ${theme === 'light' ? 'selected' : ''}>Chiaro</option><option value="dark" ${theme === 'dark' ? 'selected' : ''}>Scuro</option></select></label></div>`;
  const cyH = CY.impostazioniHTML(S);
  h += (cyH ? secH('Ciclo mestruale') + cyH : '') + `<div class="muted small" id="appVer" style="margin-top:10px"></div>`;
  h += backupHTML();
  if (window.caches) caches.keys().then((ks) => { const v = ks.find((k) => k.startsWith('palestra-v')); const el = document.getElementById('appVer'); if (el && v) el.textContent = 'Versione app: ' + v.replace('palestra-', ''); }).catch(() => {});
  return h;
}
function bindHistoryList() {
  $app.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = () => {
      if (!confirm('Eliminare questo allenamento dallo storico dell\'app?')) return;
      S.sessions = S.sessions.filter((s) => s.id !== b.dataset.del);
      if (S.current === b.dataset.del) S.current = null;
      save(); route();
    };
  });
  $app.querySelectorAll('[data-copy]').forEach((b) => {
    b.onclick = async () => { try { await navigator.clipboard.writeText(sessionText(S.sessions.find((s) => s.id === b.dataset.copy))); toast('Testo copiato'); } catch (e) { toast('Copia non riuscita'); } };
  });
}
function bindSettings() {
  document.getElementById('nascita').onchange = (ev) => { const v = ev.target.value; S.settings.nascita = /^\d{4}-\d{2}-\d{2}$/.test(v) && v > '1920' ? v : null; save(); };
  document.getElementById('altezza').onchange = (ev) => { const v = parseNum(ev.target.value); S.settings.altezza = v && v > 100 && v < 230 ? v : null; if (v != null && !S.settings.altezza) { toast('Altezza non valida'); ev.target.value = ''; } save(); };
  document.getElementById('theme').onchange = (ev) => { S.settings.theme = ev.target.value; save(); applyTheme(); };
  document.getElementById('sesso').onchange = (ev) => {
    const v = ev.target.value; S.settings.sesso = v || null;
    if (v === 'f') CY.setCiclo(S, { on: true }); // donna: il ciclo si accende da solo (si può spegnere)
    save(); route(); if (v === 'f') toast('Ciclo attivato: trovi il calendario in Storico → Ciclo');
  };
  CY.bindImpostazioni(S, { save, route });
  bindExport();
}

// ---------------------------------------------------------------- EXPORT / IMPORT
const colLetter = (n) => { let c = ''; while (n > 0) { const m = (n - 1) % 26; c = String.fromCharCode(65 + m) + c; n = Math.floor((n - 1) / 26); } return c; };
const addDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const mondayOf = (iso) => { const d = new Date(iso + 'T12:00:00Z'); return addDays(iso, -((d.getUTCDay() + 6) % 7)); };

// settimane (da lunedì) che hanno allenamenti o pesate registrati nell'app
function exportWeeks() {
  const set = new Set();
  for (const x of S.sessions) if (x.chiusa || x.id === S.current) {
    const sch = !x.libero && DATA.schede.find((k) => k.id === x.scheda);
    set.add(sch && sch.settimane[x.settimana - 1] ? sch.settimane[x.settimana - 1] : mondayOf(x.data));
  }
  for (const p of S.pesate || []) set.add(mondayOf(p.data));
  for (const m of S.misure || []) set.add(mondayOf(m.data));
  return [...set].sort().reverse();
}

function weekExport(mon, st) {
  const al = addDays(mon, 6);
  const all = S.sessions.filter((x) => {
    const sch = !x.libero && DATA.schede.find((k) => k.id === x.scheda);
    const d = sch && sch.settimane[x.settimana - 1] ? sch.settimane[x.settimana - 1] : mondayOf(x.data);
    return d === mon && (x.chiusa || x.id === S.current);
  });
  const sessions = all.filter((x) => !x.libero), liberiS = all.filter((x) => x.libero);
  const pesate = (S.pesate || []).filter((p) => p.data >= mon && p.data <= al).sort((a, b) => (a.data < b.data ? -1 : 1));
  const misure = (S.misure || []).filter((m) => m.data >= mon && m.data <= al).sort((a, b) => (a.data < b.data ? -1 : 1));
  const misureDiario = misure.map((m) => {
    const o = { data: m.data, colonne: {} };
    for (const [k, , , , col] of MISURE) if (m[k] != null) { o[k] = m[k]; o.colonne[k] = col || 'nessuna colonna nel diario'; }
    if (m.peso != null && m.grasso_pct != null) { o.massa_grassa = Math.round(m.peso * m.grasso_pct) / 100; o.massa_magra = Math.round((m.peso - m.peso * m.grasso_pct / 100) * 100) / 100; }
    return o;
  });
  const sch = (sessions.length ? DATA.schede.find((k) => k.id === sessions[0].scheda) : schedaFor(mon)) || { id: null, settimane: [], esercizi: [], seduteSvolte: [], giorni: [] };
  const w = sch.settimane.indexOf(mon) + 1 || (sch.id != null ? weekFor(sch, mon) : null);
  const rows = sch.esercizi.map((e) => +String(e.id).split('-r')[1]).filter(Number.isFinite);
  const firstRow = rows.length ? Math.min(...rows) : null;
  const sedute = [...new Set([...(sch.seduteSvolte[w - 1] || []), ...sessions.filter((x) => x.chiusa).map((x) => x.giorno)])].sort();
  const righe = [];
  for (const x of sessions) {
    for (const e of sch.esercizi.filter((k) => k.giorno === x.giorno)) {
      const r = x.esercizi[e.id];
      if (!r || r.saltato) continue;
      const done = r.serie.filter((y) => y.fatto && y.carico != null);
      if (!done.length) continue;
      const reps = done.map((y) => y.reps);
      const carichi = [...new Set(done.map((y) => y.carico))];
      const row = +String(e.id).split('-r')[1];
      const ok = Number.isFinite(row) && w;
      const o = {
        giorno: x.giorno, data: x.data, esercizio: e.nome, riga: ok ? row : null,
        cella_carico: ok ? colLetter(5 + w - 1) + row : null, carico: Math.max(...carichi),
        cella_reps: ok ? colLetter(23 + w - 1) + row : null, reps_media: Math.round((reps.reduce((a, b) => a + b, 0) / reps.length) * 100) / 100,
        reps, serie_fatte: done.length, serie_previste: serieIn(e, x.settimana),
      };
      if (carichi.length > 1) o.carichi_per_serie = done.map((y) => y.carico);
      if (e.tipoCarico === 'arm') o.per_braccio = true;
      if (e.tipoCarico === 'bw') { o.zavorra = done[0].zavorra ?? 0; o.peso_corporeo = done[0].pesoCorporeo ?? x.pesoCorporeo; }
      righe.push(o);
    }
  }
  // cardio: minuti e intensità, a parte (nel diario non ha celle)
  const cardio = [];
  for (const x of all) {
    const lista = x.libero ? x.lista || [] : sch.esercizi.filter((k) => k.giorno === x.giorno);
    for (const e of lista) {
      if (!isCardio(e)) continue;
      const bl = cardioDone(x.esercizi[e.id]); if (!bl.length) continue;
      cardio.push({ data: x.data, giorno: x.libero ? null : x.giorno, libero: !!x.libero, esercizio: e.nome, id_movimento: e.illustrazione,
        minuti: bl.reduce((a, b) => a + b.minuti, 0), blocchi: bl.map((b) => ({ minuti: b.minuti, intensita: b.intensita })), previsto: e.minuti ? { minuti: e.minuti, intensita: e.intensita || null } : null });
    }
  }
  const week = st.sett.find((k) => k.dal === mon);
  const testo = [
    `Settimana dal ${dShort(mon)} al ${dShort(al)}` + (sch.id != null ? ` · Scheda ${sch.id}, settimana ${w} · sedute ${sedute.join(' ') || 'nessuna'}` : ''),
    ...all.map((x) => sessionText(x)),
    pesate.length ? 'Pesate: ' + pesate.map((p) => `${dShort(p.data)} ${fmt(p.peso)} kg`).join(' · ') : 'Pesate: nessuna inserita nell\'app',
    ...misure.map((m) => `Misure del ${dShort(m.data)}: ` + MISURE.filter(([k]) => m[k] != null).map(([k, l, u]) => `${l.toLowerCase()} ${fmt(m[k])}${u === '%' ? '%' : ' ' + u}`).join(' · ')),
  ].join('\n\n');
  return {
    settimana: { dal: mon, al, globale: st.gw(mon), scheda: sch.id, settimana_scheda: w, sedute_svolte: sedute.join(' '), cella_sedute: w && firstRow ? colLetter(5 + w - 1) + (firstRow - 2) : null },
    riepilogo: week ? { tonnellaggio: week.tonn, serie: week.serie, peso_medio: week.peso } : null,
    testo, diario: { allenamento: righe, pesate: pesate.map((p) => ({ data: p.data, peso: p.peso })), misure: misureDiario },
    liberi: liberiS.map(liberoExport), cardio,
    sessions: all, pesate, misure,
  };
}

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const meseLabel = (ym) => `${MESI[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
const schedaOfWeek = (mon) => (DATA.schede.find((k) => k.settimane.includes(mon) && (!k.fine || mon <= k.fine)) || schedaFor(mon) || { id: 0 }).id;

// periodi esportabili: settimana, mese, da inizio scheda, totale (solo dove l'app ha dati)
function exportOptions(per) {
  const ws = exportWeeks();
  const done = new Set(S.exported || []);
  const tag = (list) => (list.length && list.every((m) => done.has(m)) ? ' · già esportat' + (list.length > 1 ? 'i' : 'a') : '');
  if (per === 'settimana') return ws.map((m) => ({ v: m, t: `dal ${dShort(m)}${tag([m])}` }));
  if (per === 'mese') return [...new Set(ws.map((m) => m.slice(0, 7)))].map((ym) => ({ v: ym, t: meseLabel(ym) + tag(ws.filter((m) => m.startsWith(ym))) }));
  if (per === 'scheda') return [...new Set(ws.map(schedaOfWeek))].sort((a, b) => b - a).map((id) => ({ v: String(id), t: `Scheda ${id}` + tag(ws.filter((m) => schedaOfWeek(m) === id)) }));
  return [{ v: 'tutto', t: `Tutto (${ws.length} settiman${ws.length === 1 ? 'a' : 'e'})` + tag(ws) }];
}

function exportWeeksFor(per, key) {
  const ws = exportWeeks();
  if (per === 'settimana') return ws.filter((m) => m === key);
  if (per === 'mese') return ws.filter((m) => m.startsWith(key));
  if (per === 'scheda') return ws.filter((m) => String(schedaOfWeek(m)) === key);
  if (per === 'date') { const [dal, al] = key.split('_'); return ws.filter((m) => (!al || m <= al) && (!dal || addDays(m, 6) >= dal)); }
  return ws;
}

// periodo scelto a mano: dal giorno X al giorno Y (settimane intere che lo toccano)
let expDal = null, expAl = null;
const dateKey = () => {
  const ws = exportWeeks();
  let dal = expDal || (ws.length ? ws[ws.length - 1] : todayISO()), al = expAl || todayISO();
  if (dal > al) [dal, al] = [al, dal];
  return `${dal}_${al}`;
};

function buildExport(per, key) {
  const st = makeStats(DATA, S, todayISO());
  const weeks = exportWeeksFor(per, key).sort().map((m) => weekExport(m, st));
  const dal = weeks.length ? weeks[0].settimana.dal : null, al = weeks.length ? weeks[weeks.length - 1].settimana.al : null;
  const etichetta = per === 'settimana' ? `settimana dal ${dShort(key)}` : per === 'mese' ? meseLabel(key) : per === 'scheda' ? `Scheda ${key} da inizio scheda` : per === 'date' ? `dal ${dShort(key.split('_')[0])} al ${dShort(key.split('_')[1])}` : 'tutti i dati dell\'app';
  return {
    tipo: 'palestra-export', versione: 2, creato: new Date().toISOString(),
    profilo: { sesso: S.settings.sesso || null, nascita: S.settings.nascita || null, eta: etaAl(S.settings.nascita), altezza: S.settings.altezza || null },
    periodo: { tipo: per, chiave: key, etichetta, dal, al, settimane: weeks.length },
    nota: 'Export dell\'app Palestra, diviso per settimane. Le celle si riferiscono al foglio «Allenamento» del Diario_palestra (carico in colonna E+settimana della scheda, ripetizioni medie in W+settimana). Pesate e misure vanno nel foglio «Peso e misure», sulla riga della data, nelle colonne indicate (grasso e viscerale in percentuale: nel foglio si scrivono come frazione, 13% = 0,13). Trazioni e dip: carico = peso corporeo + zavorra. Manubri: somma dei due, tranne gli esercizi per lato e quelli con «per_braccio» (carico di un manubrio, nel tonnellaggio conta doppio). «liberi»: allenamenti fuori scheda, senza celle del diario (foglio «Allenamenti liberi», tonnellaggio a parte). «cardio»: esercizi cardio (in scheda e liberi) con minuti e intensità (bassa, media, alta) per blocco; non hanno carico né ripetizioni, non entrano nel tonnellaggio e non hanno celle nel foglio «Allenamento».',
    settimane: weeks.map((w) => ({ settimana: w.settimana, riepilogo: w.riepilogo, diario: w.diario, liberi: w.liberi, cardio: w.cardio })),
    testo: [`Export ${etichetta}`, ...weeks.map((w) => w.testo)].join('\n\n————\n\n'),
    sessions: weeks.flatMap((w) => w.sessions).map((x) => { if (expCiclo && CY.ciclo(S).on) return x; const { ciclo, ...o } = x; return o; }),
    ...(expCiclo && CY.ciclo(S).on ? { ciclo: (() => { const c = CY.ciclo(S); return { durata: c.durata, giorni: c.giorni, lung: c.lung, inizi: c.inizi.filter((d) => !dal || (d >= addDays(dal, -c.giorni) && d <= al)), nota: 'Primo giorno di ogni ciclo; i giorni di mestruazioni sono «giorni» a partire da lì. sessions[].ciclo = risposta a fine allenamento.' }; })() } : {}),
    pesate: weeks.flatMap((w) => w.pesate), misure: weeks.flatMap((w) => w.misure),
  };
}

const PERIODI = [['settimana', 'Settimana'], ['mese', 'Mese'], ['scheda', 'Scheda'], ['date', 'Date'], ['totale', 'Totale']];
let expPer = 'settimana', expCiclo = false;

function exportHTML() {
  const ws = exportWeeks();
  let h = secH('Export per Claude') + `<div class="settings exp-box">`;
  if (!ws.length) h += `<div class="muted" style="font-size:14px">Quando registri allenamenti, pesate o misure nell'app, qui puoi esportarli in un file da darmi in chat per aggiornare diario e dashboard.</div>`;
  else {
    h += `<div class="segs" id="expp" role="group" aria-label="Periodo">${PERIODI.map(([v, t]) => `<button data-per="${v}" aria-pressed="${v === expPer}">${t}</button>`).join('')}</div>
      ${expPer === 'date' ? (() => {
        const k = dateKey(), [dal, al] = k.split('_'), sw = exportWeeksFor('date', k).sort();
        return `<label>Dal<input type="date" id="expDal" value="${dal}" max="${todayISO()}"></label>
      <label>Al<input type="date" id="expAl" value="${al}" max="${todayISO()}"></label>
      <div class="fine" id="expDateInfo">${sw.length ? `Prende ${sw.length === 1 ? 'la settimana intera' : `le ${sw.length} settimane intere`} che toccano queste date: dal ${dShort(sw[0])} al ${dShort(addDays(sw[sw.length - 1], 6))}${sw.every((m) => (S.exported || []).includes(m)) ? ' · già esportat' + (sw.length > 1 ? 'e' : 'a') : ''}.` : 'In queste date l\'app non ha allenamenti, pesate o misure.'}</div>`;
      })() : `<label id="expwl"${expPer === 'totale' ? ' hidden' : ''}>${{ settimana: 'Settimana', mese: 'Mese', scheda: 'Scheda', totale: '' }[expPer]}<select id="expw">${exportOptions(expPer).map((o) => `<option value="${o.v}">${o.t}</option>`).join('')}</select></label>`}
      ${expPer === 'totale' ? `<div style="font-size:14px">${exportOptions('totale')[0].t}</div>` : ''}
      <p class="fine">Allenamenti e pesate del periodo, divisi per settimana, con le celle del diario da aggiornare. Caricalo nella chat del progetto.</p>
      ${CY.ciclo(S).on ? `<label class="cy-exp"><input type="checkbox" id="expCy" ${expCiclo ? 'checked' : ''}> Includi i dati del ciclo</label>` : ''}
      <button class="btn primary block" id="expShare">Esporta</button><button class="lk" id="expCopy">Copia il testo</button>`;
  }
  h += `</div>`;
  return h;
}
function backupHTML() {
  return secH('Backup e ripristino') + `<div class="bk-box">
    <button class="btn" id="exp">Esporta tutto (backup completo)</button>
    <label class="btn" style="cursor:pointer">Importa un file (export o backup)<input type="file" id="imp" accept="application/json,.json" hidden></label>
    <p class="fine">L'import di un backup carica il diario (scheda, carichi, pesate e misure) e aggiunge allenamenti, pesate e misure dell'app che mancano, senza cancellare niente.</p>
    <button class="lk danger" id="wipe">Cancella tutti i dati da questo telefono</button></div>`;
}

async function deliverFile(name, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}

function bindExport() {
  const sel = document.getElementById('expw');
  const key = () => (expPer === 'totale' ? 'tutto' : expPer === 'date' ? dateKey() : sel.value);
  const eDal = document.getElementById('expDal'), eAl = document.getElementById('expAl');
  if (eDal) eDal.onchange = () => { expDal = eDal.value || null; route(); };
  if (eAl) eAl.onchange = () => { expAl = eAl.value || null; route(); };
  $app.querySelectorAll('[data-per]').forEach((b) => { b.onclick = () => { expPer = b.dataset.per; route(); }; });
  const ecy = document.getElementById('expCy'); if (ecy) ecy.onchange = () => { expCiclo = ecy.checked; };
  const sh = document.getElementById('expShare');
  if (sh) sh.onclick = async () => {
    const k = key(); const ex = buildExport(expPer, k);
    if (!ex.settimane.length) { toast('Niente da esportare'); return; }
    const ok = await deliverFile(`palestra_${expPer}_${k}.json`, ex);
    if (ok) { S.exported = [...new Set([...(S.exported || []), ...ex.settimane.map((w) => w.settimana.dal)])]; save(); toast(`Esportato: ${ex.periodo.etichetta}`); route(); }
  };
  const cp = document.getElementById('expCopy');
  if (cp) cp.onclick = async () => { const t = buildExport(expPer, key()).testo; try { await navigator.clipboard.writeText(t); toast('Testo copiato'); } catch (e) { toast('Copia non riuscita'); } };
  document.getElementById('exp').onclick = () => deliverFile(`palestra_backup_${todayISO()}.json`, { tipo: 'palestra-backup', versione: 1, creato: new Date().toISOString(), ...S });
  document.getElementById('wipe').onclick = () => {
    if (!confirm('Cancellare scheda, allenamenti, pesate, misure, ciclo e impostazioni da questo telefono? Fai prima un backup se ti servono.')) return;
    S = { sessions: [], pesate: [], misure: [], exported: [], current: null, settings: {} }; save(); applyTheme(); location.hash = '#/'; route();
  };
  bindImport();
}

function bindImport() {
  const inp = document.getElementById('imp'); if (!inp) return;
  inp.onchange = async (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      // diario (scheda, carichi, pesate e misure del file Excel): dal backup o da un diario.json
      const dia = d && d.diario && Array.isArray(d.diario.schede) ? d.diario : d && Array.isArray(d.schede) && Array.isArray(d.pesate) ? d : null;
      if (!dia && !Array.isArray(d.sessions) && !Array.isArray(d.pesate) && !Array.isArray(d.misure)) throw new Error('formato');
      if (dia && S.diario && S.diario.generato && dia.generato && dia.generato < S.diario.generato && !confirm('Il diario nel file è più vecchio di quello già caricato. Sostituirlo lo stesso?')) { ev.target.value = ''; return; }
      if (dia && S.diario && S.diario.modificato && S.diario.modificato !== dia.modificato && !confirm('Hai creato o modificato delle schede nell\'app: il diario nel file le sostituisce. Continuare?')) { ev.target.value = ''; return; }
      if (dia) S.diario = { ...EMPTY_DIARIO, ...dia };
      if (d.customEx && typeof d.customEx === 'object') for (const [k, v] of Object.entries(d.customEx)) if (v && v.title && Array.isArray(v.primary) && !(S.customEx || {})[k]) S.customEx = { ...(S.customEx || {}), [k]: v };
      const ids = new Set(S.sessions.map((x) => x.id));
      const add = (d.sessions || []).filter((x) => x && x.id && x.esercizi && !ids.has(x.id)).map((x) => ({ ...x, chiusa: true }));
      S.sessions.push(...add);
      const dates = new Set((S.pesate || []).map((p) => p.data));
      const addW = dia === d ? [] : (d.pesate || []).filter((p) => p && /^\d{4}-\d{2}-\d{2}$/.test(p.data) && typeof p.peso === 'number' && !dates.has(p.data));
      S.pesate = [...(S.pesate || []), ...addW];
      const mdates = new Set((S.misure || []).map((m) => m.data));
      const addM = dia === d ? [] : (d.misure || []).filter((m) => m && /^\d{4}-\d{2}-\d{2}$/.test(m.data) && !mdates.has(m.data)).map((m) => {
        const o = { data: m.data }; for (const [k] of MISURE) if (typeof m[k] === 'number') o[k] = m[k]; return o;
      }).filter((m) => Object.keys(m).length > 1);
      S.misure = [...(S.misure || []), ...addM];
      if (d.ciclo && typeof d.ciclo === 'object') { const a = CY.ciclo(S), b = CY.ciclo({ ciclo: d.ciclo }); CY.setCiclo(S, S.ciclo ? { inizi: [...new Set([...a.inizi, ...b.inizi])].sort(), lung: { ...b.lung, ...a.lung } } : { ...b }); }
      if (d.settings && typeof d.settings === 'object') for (const [k, v] of Object.entries(d.settings)) if (S.settings[k] == null && v != null) S.settings[k] = v;
      save(); applyTheme();
      const parts = [];
      if (dia) parts.push(`diario con ${dia.schede.length} ${dia.schede.length === 1 ? 'scheda' : 'schede'}, ${dia.pesate.length} pesate e ${(dia.misure || []).length} misurazioni`);
      if (add.length || addW.length || addM.length || !dia) parts.push(`${add.length} allenamenti, ${addW.length} pesate e ${addM.length} misurazioni dall'app`);
      toast('Importato: ' + parts.join(' + ')); route();
    } catch (e) { toast('File non valido'); }
    ev.target.value = '';
  };
}

function applyTheme() {
  const t = S.settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
}

// ---------------------------------------------------------------- router
const edCtx = () => ({ DATA, S, $app, setTop, setTab, dShort, todayISO, schedaFor, dayName, ssLinks, toast, save: () => save(), rerender: () => route(), thumb: (key, title) => thumbHTML({ illustrazione: key }, title) });
function route() {
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  document.body.classList.remove('in-session');
  stopAnim();
  if (!parts.length) return renderHome();
  if (parts[0] === 'giorno') return renderDay(parts[1], params.get('w'));
  if (parts[0] === 'sessione') return renderSession();
  if (parts[0] === 'libero') return renderFreeStart();
  if (parts[0] === 'riepilogo') return renderSummary();
  if (parts[0] === 'esercizi') return renderLibrary();
  if (parts[0] === 'esercizio') return renderExercise(parts[1], params.get('from'));
  if (parts[0] === 'storico') return renderHistory(parts[1]);
  if (parts[0] === 'schede') return renderSchedeList(edCtx());
  if (parts[0] === 'scheda') return renderSchedaEdit(parts[1] || 'nuova', { ...edCtx(), giorno: params.get('g') });
  return renderHome();
}

async function boot() {
  applyTheme();
  if (allinea()) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage non disponibile */ } }
  setData();
  initTips();
  window.addEventListener('hashchange', () => { window.scrollTo(0, 0); route(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.current) keepAwake(); });
  route();
  if ('serviceWorker' in navigator && window.isSecureContext) {
    // controlla aggiornamenti a ogni apertura e ricarica da solo quando arriva la versione nuova (non durante un allenamento)
    const hadCtrl = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl && !reloaded && !S.current) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
  }
}
boot();
