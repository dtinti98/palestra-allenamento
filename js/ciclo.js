// Ciclo mestruale (facoltativo, spento di base): serve a spiegare i cali di forza nei grafici.
// Dati in S.ciclo = { on, durata, giorni, chiedi, inizi: ['AAAA-MM-GG', …], lung: { inizio: giorni } } (lung: cicli corretti a mano); la risposta di fine allenamento sta in sess.ciclo.
// Restano sul telefono: entrano nel backup completo, nell'export per Claude solo se scelto.

const DAY = 864e5;
const t = (iso) => Date.parse(iso + 'T12:00:00Z');
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
export const addD = (d, n) => iso(t(d) + n * DAY);
const diff = (a, b) => Math.round((t(a) - t(b)) / DAY);

export function ciclo(S) {
  const c = S.ciclo && typeof S.ciclo === 'object' ? S.ciclo : {};
  return {
    on: !!c.on && (S.settings || {}).sesso !== 'm', chiedi: c.chiedi !== false,
    durata: Number.isFinite(c.durata) ? c.durata : 28, giorni: Number.isFinite(c.giorni) ? c.giorni : 5,
    inizi: Array.isArray(c.inizi) ? c.inizi.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort() : [],
    lung: c.lung && typeof c.lung === 'object' ? c.lung : {},
  };
}
export function setCiclo(S, patch) { S.ciclo = { ...ciclo(S), ...patch }; }

// inizio del ciclo che comprende il giorno d come giorno di mestruazioni, o null
export const lungDi = (c, s) => (Number.isFinite(c.lung[s]) ? c.lung[s] : c.giorni);
export const fineDi = (c, s) => addD(s, lungDi(c, s) - 1);
export function inizioDi(c, d) {
  for (let i = c.inizi.length - 1; i >= 0; i--) { const k = diff(d, c.inizi[i]); if (k >= 0 && k < lungDi(c, c.inizi[i])) return c.inizi[i]; }
  return null;
}
// tutti i giorni di mestruazioni segnati
export const giorniSet = (c) => new Set(c.inizi.flatMap((s) => Array.from({ length: lungDi(c, s) }, (_, k) => addD(s, k))));
// corregge un ciclo: nuovo primo e ultimo giorno (null = toglie il ciclo)
export function correggi(S, vecchio, inizio, fine) {
  const c = ciclo(S);
  const lung = { ...c.lung }; if (vecchio) delete lung[vecchio];
  let inizi = vecchio ? c.inizi.filter((x) => x !== vecchio) : c.inizi.slice();
  if (inizio) {
    const n = diff(fine, inizio) + 1;
    inizi = [...inizi.filter((x) => x < inizio ? diff(inizio, x) >= lungDi(c, x) : diff(x, fine) > 0), inizio].sort();
    if (n !== c.giorni) lung[inizio] = n;
  }
  for (const k of Object.keys(lung)) if (!inizi.includes(k)) delete lung[k];
  setCiclo(S, { inizi, lung });
}
export const inCiclo = (c, d) => inizioDi(c, d) != null;
// giorno del ciclo (1 = primo giorno di mestruazioni), contato dall'ultimo inizio
export function giornoCiclo(c, d) {
  const last = c.inizi.filter((x) => x <= d).pop();
  if (!last) return null;
  const n = diff(d, last) + 1;
  return n <= Math.max(c.durata * 2, 60) ? n : null;
}
export function prossimo(c, oggi) {
  const last = c.inizi.filter((x) => x <= oggi).pop();
  if (!last) return null;
  let p = addD(last, c.durata);
  while (p < oggi) p = addD(p, c.durata);
  return p;
}
// tocco su un giorno: se è già nel ciclo lo toglie, altrimenti segna lì l'inizio
export function tocca(S, d) {
  const c = ciclo(S);
  const st = inizioDi(c, d);
  if (st) { correggi(S, st, null); return 'tolto'; }
  // un nuovo inizio che tocca un ciclo già segnato lo allunga (stesso ciclo segnato male), non lo cancella
  let fine = addD(d, c.giorni - 1);
  const vicini = c.inizi.filter((x) => x > d && x <= fine);
  if (!vicini.length) { setCiclo(S, { inizi: [...c.inizi, d].sort() }); return 'segnato'; }
  for (const x of vicini) if (fineDi(c, x) > fine) fine = fineDi(c, x);
  for (const x of vicini) correggi(S, x, null);
  correggi(S, null, d, fine);
  return 'segnato';
}
// la seduta era in ciclo? prima la risposta data a fine allenamento, poi il calendario
export function sessInCiclo(c, sess) {
  if (sess.ciclo && typeof sess.ciclo.si === 'boolean') return sess.ciclo.si;
  return inCiclo(c, sess.data);
}
// fasce per lineChart su asse a settimane: [{x0, x1, label}]
export function fasceSettimane(globali, inCycle) {
  const gs = [...new Set(globali)].sort((a, b) => a - b).filter(inCycle);
  const out = [];
  for (const g of gs) { const l = out[out.length - 1]; if (l && g - l.g1 === 1) { l.g1 = g; l.x1 = g + 0.45; } else out.push({ g1: g, x0: g - 0.45, x1: g + 0.45, label: 'ciclo' }); }
  return out;
}

export const CICLO_LEGEND = `<div class="chart-legend cy-leg"><span class="pt"><i></i>seduta</span><span class="pt cy"><i></i>seduta in ciclo</span><span class="band"><i></i>ciclo</span></div>`;

const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
let mese = null; // 'AAAA-MM'
let sel = null; // inizio del ciclo che si sta correggendo

export function calendarioHTML(S, oggi) {
  const c = ciclo(S);
  if (!mese) mese = oggi.slice(0, 7);
  const [Y, M] = mese.split('-').map(Number);
  const first = `${mese}-01`, nDays = new Date(Date.UTC(Y, M, 0)).getUTCDate();
  const lead = (new Date(t(first)).getUTCDay() + 6) % 7;
  const allen = new Set((S.sessions || []).filter((x) => x.chiusa).map((x) => x.data));
  let g = '';
  for (let i = 0; i < lead; i++) g += '<span></span>';
  for (let d = 1; d <= nDays; d++) {
    const k = `${mese}-${String(d).padStart(2, '0')}`;
    const on = inCiclo(c, k), fut = k > oggi, isSel = on && sel && inizioDi(c, k) === sel;
    g += `<button data-cyd="${k}" class="${on ? 'on' : ''}${isSel ? ' sel' : ''}${k === oggi ? ' today' : ''}" ${fut ? 'disabled' : ''} aria-pressed="${on}" aria-label="${d} ${MESI[M - 1]}${on ? ', ciclo' : ''}${allen.has(k) ? ', allenamento' : ''}">${d}${allen.has(k) ? '<i></i>' : ''}</button>`;
  }
  const gn = giornoCiclo(c, oggi), pr = prossimo(c, oggi);
  const prTxt = pr ? new Date(t(pr)).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '') : '–';
  return `<div class="cy-cal">
    <div class="cy-mh"><button class="cy-nav" data-cym="-1" aria-label="Mese prima">‹</button><h3>${MESI[M - 1]} ${Y}</h3><button class="cy-nav" data-cym="1" aria-label="Mese dopo" ${mese >= oggi.slice(0, 7) ? 'disabled' : ''}>›</button></div>
    <div class="cy-grid cy-wd">${['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((x) => `<span>${x}</span>`).join('')}</div>
    <div class="cy-grid">${g}</div>
    <div class="cy-leg2"><span class="m"><i></i>mestruazioni</span><span class="a"><i></i>allenamento</span></div>
    <div class="cy-now"><div><small>Oggi</small><b>${gn ? `giorno ${gn}` : '–'}</b></div><div><small>Prossimo</small><b>${prTxt}${pr ? ' <em>circa</em>' : ''}</b></div></div>
    ${sel && c.inizi.includes(sel) ? editHTML(c, sel, oggi) : `<button class="btn primary block" id="cyToday">Segna inizio ciclo oggi</button>
    <p class="fine">Tocca il primo giorno: i ${c.giorni} giorni di mestruazioni si segnano da soli. Per cambiare le date tocca un giorno già segnato.</p>`}</div>`;
}
const dTxt = (d) => new Date(t(d)).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '');
function editHTML(c, s, oggi) {
  const f = fineDi(c, s), n = lungDi(c, s);
  const libero = (d) => { const x = inizioDi(c, d); return x == null || x === s; };
  const row = (k, lbl, d, minus, plus) => `<div class="cy-row"><div class="grow"><b>${lbl}</b></div><span class="cy-stp cy-dt"><button data-cye="${k}" data-d="-1" ${minus ? '' : 'disabled'} aria-label="${lbl}: un giorno prima">‹</button><b>${dTxt(d)}</b><button data-cye="${k}" data-d="1" ${plus ? '' : 'disabled'} aria-label="${lbl}: un giorno dopo">›</button></span></div>`;
  return `<div class="cy-edit"><h4>Correggi questo ciclo</h4><p class="fine">${n} ${n === 1 ? 'giorno' : 'giorni'} di mestruazioni</p>
    ${row('inizio', 'Primo giorno', s, libero(addD(s, -1)) && n < 15, n > 1)}${row('fine', 'Ultimo giorno', f, n > 1, f < oggi && n < 15 && libero(addD(f, 1)))}
    <button class="btn primary block" id="cyDone">Fatto</button><button class="lk danger" id="cyDel">Togli questo ciclo</button></div>`;
}
export function bindCalendario(S, oggi, { save, route, toast }) {
  document.querySelectorAll('[data-cye]').forEach((b) => { b.onclick = () => {
    const c = ciclo(S); let s = sel, f = fineDi(c, sel);
    if (b.dataset.cye === 'inizio') s = addD(s, +b.dataset.d); else f = addD(f, +b.dataset.d);
    const other = (d) => { const x = inizioDi(c, d); return x != null && x !== sel; };
    if (s > f || f > oggi || diff(f, s) >= 15 || other(s) || other(f)) return;
    correggi(S, sel, s, f); sel = s; save(); route();
  }; });
  const dn = document.getElementById('cyDone'); if (dn) dn.onclick = () => { sel = null; route(); };
  const dl = document.getElementById('cyDel'); if (dl) dl.onclick = () => { correggi(S, sel, null); sel = null; save(); toast('Ciclo tolto'); route(); };
  document.querySelectorAll('[data-cym]').forEach((b) => { b.onclick = () => {
    const [Y, M] = mese.split('-').map(Number); const d = new Date(Date.UTC(Y, M - 1 + +b.dataset.cym, 1)); mese = iso(d.getTime()).slice(0, 7); route();
  }; });
  document.querySelectorAll('[data-cyd]').forEach((b) => { b.onclick = () => {
    const d = b.dataset.cyd, st = inizioDi(ciclo(S), d);
    if (st) { sel = sel === st ? null : st; route(); return; } // tocco su un ciclo: lo apre per correggerlo
    tocca(S, d); sel = null; save(); route();
  }; });
  const td = document.getElementById('cyToday');
  if (td) td.onclick = () => {
    const c = ciclo(S);
    if (c.inizi.includes(oggi)) { toast('Oggi è già segnato come inizio'); return; }
    const st = inizioDi(c, oggi);
    if (st) { sel = st; mese = oggi.slice(0, 7); toast(`Oggi è già nel ciclo iniziato il ${dTxt(st)}: correggilo qui sotto`); route(); return; }
    tocca(S, oggi); sel = null; save(); mese = oggi.slice(0, 7); toast('Inizio ciclo segnato oggi'); route();
  };
}

export function impostazioniHTML(S) {
  if ((S.settings || {}).sesso === 'm') return '';
  const c = ciclo(S);
  const sw = (id, on, lbl) => `<button class="tgl" id="${id}" role="switch" aria-checked="${on}" aria-label="${lbl}"><i></i></button>`;
  const stp = (k, v, lbl) => `<span class="cy-stp"><button data-cys="${k}" data-d="-1" aria-label="Meno ${lbl}">−</button><b class="num">${v}</b><button data-cys="${k}" data-d="1" aria-label="Più ${lbl}">+</button></span>`;
  let h = `<div class="cy-set">
    <div class="cy-row"><div class="grow"><b>Segna il ciclo</b><small>Mostra i giorni del ciclo nei grafici, per capire i cali di forza</small></div>${sw('cyOn', c.on, 'Segna il ciclo')}</div>`;
  if (c.on) h += `
    <div class="cy-row"><div class="grow"><b>Durata del ciclo</b><small>Dal primo giorno al successivo</small></div>${stp('durata', c.durata, 'giorni di ciclo')}</div>
    <div class="cy-row"><div class="grow"><b>Giorni di mestruazioni</b></div>${stp('giorni', c.giorni, 'giorni di mestruazioni')}</div>
    <div class="cy-row"><div class="grow"><b>Chiedi a fine allenamento</b></div>${sw('cyAsk', c.chiedi, 'Chiedi a fine allenamento')}</div>`;
  h += `<div class="cy-note"><b>Resta solo su questo telefono</b>Entra nel backup completo, ma non nell'export per Claude a meno che tu non lo scelga.</div></div>`;
  return h;
}
export function bindImpostazioni(S, { save, route }) {
  const on = document.getElementById('cyOn');
  if (on) on.onclick = () => { setCiclo(S, { on: !ciclo(S).on }); save(); route(); };
  const ask = document.getElementById('cyAsk');
  if (ask) ask.onclick = () => { setCiclo(S, { chiedi: !ciclo(S).chiedi }); save(); route(); };
  document.querySelectorAll('[data-cys]').forEach((b) => { b.onclick = () => {
    const k = b.dataset.cys, c = ciclo(S), lim = k === 'durata' ? [15, 60] : [1, 10];
    setCiclo(S, { [k]: Math.min(lim[1], Math.max(lim[0], c[k] + +b.dataset.d)) }); save(); route();
  }; });
}

// domanda a fine allenamento
const COME = [['bene', 'Bene'], ['stanca', 'Un po\' stanca'], ['dolori', 'Dolori']];
export function daChiedere(S, sess) {
  const c = ciclo(S);
  if (!c.on || !c.chiedi) return false;
  if (sess.ciclo && typeof sess.ciclo.si === 'boolean') return true; // già risposto: si può cambiare
  if (inCiclo(c, sess.data)) return true;
  const no = (S.sessions || []).filter((x) => x.id !== sess.id && x.chiusa && x.data <= sess.data && x.ciclo && x.ciclo.si === false).map((x) => x.data).sort().pop();
  if (!no) return true;
  const last = c.inizi.filter((x) => x <= sess.data).pop();
  if (last && last > no) return true; // il «no» è di prima dell'ultimo ciclo
  if (!last) return sess.data >= addD(no, 7); // senza date da cui prevedere: di nuovo dopo una settimana
  return sess.data >= addD(last, c.durata - 3); // a ridosso del prossimo inizio previsto
}
export function domandaHTML(S, sess) {
  const c = ciclo(S);
  if (!daChiedere(S, sess)) return '';
  const si = sessInCiclo(c, sess);
  const gn = si ? giornoCiclo(c, sess.data) || 1 : giornoCiclo(c, sess.data);
  const come = sess.ciclo && sess.ciclo.come;
  return `<div class="cy-ask"><h4>Oggi sei in ciclo?</h4>
    <div class="cy-chips"><button data-cya="no" aria-pressed="${!si}">No</button><button data-cya="si" class="cy" aria-pressed="${si}">Sì${si && gn ? ` · giorno ${gn}` : ''}</button></div>
    <h4>Come ti sei sentita?</h4>
    <div class="cy-chips">${COME.map(([k, l]) => `<button data-cyc="${k}" aria-pressed="${come === k}">${l}</button>`).join('')}</div></div>`;
}
export function bindDomanda(S, sess, { save, route }) {
  document.querySelectorAll('[data-cya]').forEach((b) => { b.onclick = () => {
    const si = b.dataset.cya === 'si', c = ciclo(S), prima = sess.ciclo || {};
    sess.ciclo = { ...prima, si };
    if (si && !inCiclo(c, sess.data)) { tocca(S, sess.data); sess.ciclo.segnato = true; } // un «sì» segna il giorno nel calendario
    if (!si && prima.segnato) { if (c.inizi.includes(sess.data)) correggi(S, sess.data, null); delete sess.ciclo.segnato; } // ripensamento: toglie quello appena segnato
    save(); route();
  }; });
  document.querySelectorAll('[data-cyc]').forEach((b) => { b.onclick = () => {
    const cur = sess.ciclo && sess.ciclo.come;
    sess.ciclo = { ...(sess.ciclo || { si: sessInCiclo(ciclo(S), sess) }), come: cur === b.dataset.cyc ? null : b.dataset.cyc };
    save(); route();
  }; });
}
