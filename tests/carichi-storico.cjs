// «Per braccio» e storico: le sedute di prima della scelta (carico = somma dei due manubri) vanno dimezzate,
// una volta sola; il tonnellaggio non le raddoppia più. Sedute oltre l'ultima settimana di una scheda finita.
// Dati inventati, non serve il server: node tests/carichi-storico.cjs
let bad = 0;
const ok = (m) => console.log('  ✓ ' + m), ko = (m) => { bad++; console.log('  ✗ ' + m); };
const eq = (a, b, m) => (JSON.stringify(a) === JSON.stringify(b) ? ok(m) : ko(`${m}: ${JSON.stringify(a)} invece di ${JSON.stringify(b)}`));

const settimane = Array.from({ length: 10 }, (_, i) => new Date(Date.UTC(2030, 0, 7 + 7 * i)).toISOString().slice(0, 10));
const serie = (kg, n = 3, reps = 10) => Array.from({ length: n }, () => ({ carico: kg, zavorra: null, reps, fatto: true }));
const sess = (id, w, g, data, es) => ({ id, scheda: 1, settimana: w, giorno: g, data, chiusa: true, esercizi: es });

function dati() {
  const ex = (id, nome, tipoCarico, storico) => ({ id, giorno: 'A', nome, illustrazione: 'x', serie: 3, reps: 10, tipoCarico, storico });
  const sch = {
    id: 1, nome: 'Prova - A / B', inizio: settimane[0], fine: new Date(Date.UTC(2030, 0, 7 + 7 * 8 - 1)).toISOString().slice(0, 10), settimane, giorni: ['A', 'B'], seduteSvolte: [],
    esercizi: [
      // scelto «Per braccio» dalla settimana 5: prima 30 (somma), dopo 16 per braccio
      ex('e1', 'Curl', 'arm', [{ settimana: 1, data: settimane[0], carico: 30, reps: 10 }, { settimana: 2, data: settimane[1], carico: 30, reps: 10 }]),
      // sempre un manubrio solo: mai dimezzato
      ex('e2', 'Rematore un braccio', 'arm', [{ settimana: 1, data: settimane[0], carico: 20, reps: 10 }]),
      // somma manubri, mai cambiato
      ex('e3', 'Panca manubri', 'sum', [{ settimana: 1, data: settimane[0], carico: 50, reps: 10 }]),
      // «Per braccio» scelto ma nessuna seduta dopo: nessun salto, resta com'è
      ex('e4', 'Alzate', 'arm', [{ settimana: 1, data: settimane[0], carico: 20, reps: 10 }]),
    ],
  };
  const sessions = [
    sess('s3', 3, 'A', settimane[2], { e1: { saltato: false, serie: serie(32) }, e2: { saltato: false, serie: serie(22) }, e3: { saltato: false, serie: serie(52) } }),
    sess('s4', 4, 'A', settimane[3], { e1: { saltato: false, serie: serie(32) }, e2: { saltato: false, serie: serie(24) }, e3: { saltato: false, serie: serie(52) } }),
    sess('s5', 5, 'A', settimane[4], { e1: { saltato: false, serie: serie(16) }, e2: { saltato: false, serie: serie(24) }, e3: { saltato: false, serie: serie(54) } }),
    sess('s6', 6, 'A', settimane[5], { e1: { saltato: false, serie: serie(17) }, e2: { saltato: false, serie: serie(26) } }),
    // settimana 8 fatta solo in parte, poi B registrata come «settimana 9»
    sess('s8', 8, 'A', settimane[8], {}),
    sess('s9', 9, 'B', settimane[8], {}),
  ];
  return { schede: [sch], sessions };
}

(async () => {
  const C = await import('../js/carichi.js');
  const { makeStats } = await import('../js/stats.js');
  const top = (sessions, id, e) => Math.max(...sessions.find((s) => s.id === id).esercizi[e].serie.map((x) => x.carico));

  console.log('\n===== conversione all\'avvio');
  const D = dati();
  const n = C.allineaCarichi(D.schede, D.sessions);
  const [e1, e2, e3, e4] = D.schede[0].esercizi;
  eq([...e1.storico.map((h) => h.carico), top(D.sessions, 's3', 'e1'), top(D.sessions, 's4', 'e1'), top(D.sessions, 's5', 'e1'), top(D.sessions, 's6', 'e1')], [15, 15, 16, 16, 16, 17], 'Curl: somme prima della scelta dimezzate (30 → 15, 32 → 16), per braccio dopo');
  eq([e2.storico[0].carico, top(D.sessions, 's3', 'e2'), top(D.sessions, 's6', 'e2')], [20, 22, 26], 'Rematore a un braccio: nessun dimezzamento');
  eq([e3.storico[0].carico, top(D.sessions, 's5', 'e3')], [50, 54], 'Panca manubri in somma: invariata');
  eq(e4.storico[0].carico, 20, 'Per braccio senza salto: invariato');
  n === 4 ? ok('4 registrazioni convertite (2 del diario, 2 sedute)') : ko(`${n} registrazioni convertite invece di 4`);
  [...e1.storico, ...D.sessions.flatMap((s) => Object.values(s.esercizi))].every((r) => r.tc) ? ok('ogni registrazione ricorda l\'unità') : ko('manca tc');

  console.log('\n===== niente doppio dimezzamento');
  const snap = JSON.stringify(D);
  const n2 = C.allineaCarichi(D.schede, D.sessions) + C.allineaCarichi(D.schede, D.sessions);
  n2 === 0 && JSON.stringify(D) === snap ? ok('seconda e terza volta: nessun cambiamento') : ko('cambiato di nuovo: ' + n2);

  console.log('\n===== tonnellaggio');
  const st = makeStats({ pesate: [], misure: [], schede: D.schede }, { sessions: D.sessions, pesate: [], misure: [] }, '2030-03-31');
  const t = (w, id) => st.carichi.find((c) => c.settimana === w && c.id === id)?.tonn;
  eq([t(1, 'e1'), t(4, 'e1'), t(5, 'e1')], [900, 960, 960], 'Curl: 15×10×3×2, 16×10×3×2 prima e dopo la scelta (non più 1.920)');

  console.log('\n===== cambio della scelta nella seduta');
  const D2 = dati(); C.allineaCarichi(D2.schede, D2.sessions);
  const ex3 = D2.schede[0].esercizi[2];
  const aperta = sess('s7', 7, 'A', settimane[6], { e3: { saltato: false, tc: 'sum', serie: [{ carico: 27, reps: 10, fatto: true }, { carico: 54, reps: null, fatto: false }] } });
  D2.sessions.push(aperta);
  const ch = C.cambiaTipoCarico(D2.schede[0], ex3, 'arm', D2.sessions, aperta);
  eq([ex3.tipoCarico, ex3.storico[0].carico, top(D2.sessions, 's5', 'e3')], ['arm', 25, 27], 'somma → per braccio: le volte scorse dimezzate');
  eq(aperta.esercizi.e3.serie.map((x) => x.carico), [27, 27], 'seduta aperta: serie fatta com\'è, serie da fare dimezzata');
  ch && ch.esempio[0] === 54 && ch.esempio[1] === 27 ? ok('avviso: 54 → 27') : ko('avviso ' + JSON.stringify(ch));
  C.allineaCarichi(D2.schede, D2.sessions) === 0 ? ok('dopo il cambio è già tutto allineato') : ko('allinea ha cambiato ancora');
  C.cambiaTipoCarico(D2.schede[0], ex3, 'sum', D2.sessions, null);
  eq([ex3.storico[0].carico, top(D2.sessions, 's5', 'e3')], [50, 54], 'e tornando a somma si raddoppia di nuovo');
  C.cambiaTipoCarico(D2.schede[0], ex3, 'barbell', D2.sessions, null);
  eq(ex3.storico[0].carico, 50, 'somma → bilanciere: invariato');

  console.log('\n===== settimana oltre la fine della scheda');
  const D3 = dati();
  C.nSettimane(D3.schede[0]) === 8 ? ok('scheda da 8 settimane') : ko('settimane ' + C.nSettimane(D3.schede[0]));
  C.riportaSettimaneOltre(D3.schede, D3.sessions, null);
  eq(D3.sessions.find((s) => s.id === 's9').settimana, 8, 'B della «settimana 9» riportata nella settimana 8');
  const D4 = dati(); D4.sessions.push(sess('s8b', 8, 'B', settimane[7], {}));
  C.riportaSettimaneOltre(D4.schede, D4.sessions, null);
  eq(D4.sessions.find((s) => s.id === 's9').settimana, 9, 'se la settimana 8 ha già la B, resta nella 9');
  const D5 = dati(); C.riportaSettimaneOltre(D5.schede, D5.sessions, 1);
  eq(D5.sessions.find((s) => s.id === 's9').settimana, 9, 'scheda continuata: resta nella 9');

  console.log('\nPROBLEMI: ' + bad); process.exit(bad ? 1 : 0);
})();
