// Unità dei carichi registrati: ogni registrazione (riga del diario o esercizio di una seduta)
// ricorda in che modo era scritto il carico (campo `tc`, come tipoCarico dell'esercizio).
//
// Con «Per braccio» (arm) il carico è quello di un manubrio e il tonnellaggio lo conta due volte.
// Con «Somma manubri» (sum) il carico è già la somma dei due. Quando la scelta cambia, i carichi
// già registrati vengono convertiti (28 in somma = 14 per braccio), così lo storico resta confrontabile
// e il tonnellaggio non raddoppia le sedute vecchie. Una registrazione già nell'unità giusta non si
// tocca più: la conversione non si ripete.

// carico «per manubrio»: arm e single; carico totale: tutto il resto (somma, bilanciere, macchina...)
const perManubrio = (tc) => tc === 'arm' || tc === 'single';
const SKIP = new Set(['bw', 'cardio', 'free']);

// fattore per passare da un'unità all'altra
export function fattore(da, a) {
  if (!da || !a || da === a || SKIP.has(da) || SKIP.has(a)) return 1;
  if (perManubrio(da) === perManubrio(a)) return 1;
  return perManubrio(a) ? 0.5 : 2;
}

const round2 = (n) => Math.round(n * 100) / 100;

// tutte le registrazioni di un esercizio di scheda, in ordine di data
function registrazioni(sch, ex, sessions) {
  const out = [];
  for (const h of ex.storico || []) out.push({ data: h.data || (sch.settimane || [])[h.settimana - 1] || '', ord: 0, rec: h, val: () => h.carico });
  for (const s of sessions) {
    if (s.libero || s.scheda !== sch.id) continue;
    const r = s.esercizi && s.esercizi[ex.id];
    if (!r || !Array.isArray(r.serie)) continue;
    out.push({ data: s.data || '', ord: 1, rec: r, sess: s, val: () => { const c = r.serie.filter((x) => x.fatto && x.carico != null).map((x) => x.carico); const a = c.length ? c : r.serie.map((x) => x.carico).filter((x) => x != null); return a.length ? Math.max(...a) : null; } });
  }
  return out.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.ord - b.ord));
}

function converti(reg, a, { soloNonFatte = false } = {}) {
  const r = reg.rec;
  const k = fattore(r.tc, a);
  if (k !== 1) {
    if (reg.ord === 0) { if (r.carico != null) r.carico = round2(r.carico * k); } else for (const x of r.serie) if (x.carico != null && !(soloNonFatte && x.fatto)) x.carico = round2(x.carico * k);
  }
  r.tc = a;
  return k !== 1;
}

// Registrazioni senza `tc` (fatte prima di questa versione): in che unità erano?
// Per gli esercizi che ora sono «Per braccio», prima della scelta il carico era spesso la somma dei due
// manubri. Si riconosce dal salto: andando indietro nel tempo, un carico almeno 1,6 volte quello della volta
// dopo segna il cambio; da lì in poi (più indietro) le registrazioni sono somme. Senza salto restano per braccio.
export const SOGLIA_SALTO = 1.6;
function deduci(regs, tc) {
  if (tc !== 'arm') { for (const g of regs) if (!g.rec.tc) g.rec.tc = tc; return; }
  let somma = false, dopo = null;
  for (let i = regs.length - 1; i >= 0; i--) {
    const g = regs[i], v = g.val();
    if (g.rec.tc) { if (v != null) dopo = v * fattore(g.rec.tc, 'arm'); if (!perManubrio(g.rec.tc)) somma = true; continue; }
    if (!somma && v != null && dopo != null && v >= SOGLIA_SALTO * dopo) somma = true;
    g.rec.tc = somma ? 'sum' : 'arm';
    if (v != null) dopo = somma ? v / 2 : v;
  }
}

// Mette tutte le registrazioni di ogni esercizio di scheda nell'unità scelta ora per l'esercizio.
// Da chiamare all'avvio e dopo un import: non cambia nulla se è già tutto allineato.
// Restituisce quante registrazioni ha convertito.
export function allineaCarichi(schede, sessions) {
  let n = 0;
  for (const sch of schede || []) {
    for (const ex of sch.esercizi || []) {
      const tc = ex.tipoCarico || 'machine';
      if (SKIP.has(tc)) continue;
      const regs = registrazioni(sch, ex, sessions || []);
      if (!regs.length) continue;
      deduci(regs, tc);
      for (const g of regs) if (converti(g, tc)) n++;
    }
  }
  return n;
}

// Cambio della scelta «Per braccio | Somma manubri | Bilanciere» su un esercizio: converte lo storico.
// Nella seduta aperta (`corrente`) restano come sono le serie già fatte: le hai scritte guardando la scelta di allora
// o l'hai cambiata per correggerla. Restituisce { da, a, esempio: [prima, dopo] } se qualcosa è cambiato.
export function cambiaTipoCarico(sch, ex, nuovo, sessions, corrente) {
  const vecchio = ex.tipoCarico || 'machine';
  const regs = registrazioni(sch, ex, sessions || []);
  deduci(regs, vecchio);
  let esempio = null;
  for (const g of regs) {
    const prima = g.val();
    const cur = !!corrente && g.sess === corrente;
    converti(g, nuovo, { soloNonFatte: cur });
    if (cur) continue;
    if (prima != null && fattore(vecchio, nuovo) !== 1) esempio = [prima, g.val()];
  }
  ex.tipoCarico = nuovo;
  return esempio ? { da: vecchio, a: nuovo, esempio } : null;
}

// Seduta oltre l'ultima settimana di una scheda finita (es. «settimana 9» di una scheda da 8):
// se la giornata manca nell'ultima settimana, va lì. Serve per le sedute registrate prima di questa versione.
export const nSettimane = (sch) => (sch.fine ? Math.max(1, Math.round((Date.parse(sch.fine) - Date.parse(sch.inizio)) / 6048e5)) : (sch.settimane || []).length);
export function riportaSettimaneOltre(schede, sessions, continua) {
  let n = 0;
  for (const sch of schede || []) {
    if (!sch.fine || continua === sch.id) continue;
    const last = nSettimane(sch);
    const occ = new Set(sessions.filter((s) => !s.libero && s.scheda === sch.id && s.settimana === last).map((s) => s.giorno));
    for (const s of sessions.filter((x) => !x.libero && x.scheda === sch.id && x.settimana > last).sort((a, b) => (a.data < b.data ? -1 : 1))) {
      if (occ.has(s.giorno)) continue;
      s.settimana = last; occ.add(s.giorno); n++;
    }
  }
  return n;
}
