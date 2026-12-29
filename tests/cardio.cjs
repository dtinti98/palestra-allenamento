// Esercizi cardio: minuti e intensità al posto di serie, carico e ripetizioni (scheda, seduta, libero, export, import).
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os');
const U = 'http://localhost:8765/';
const SHOTS = process.env.CARDIO_SHOTS; // cartella per le anteprime (facoltativa)
let bad = 0;
const ok = (m) => console.log('  ✓ ' + m), ko = (m) => { bad++; console.log('  ✗ ' + m); };

(async () => {
  const b = await chromium.launch();
  for (const [w, scheme] of [[390, 'light'], [320, 'dark']]) {
    console.log(`\n===== ${w}px ${scheme}`);
    const p = await b.newPage({ viewport: { width: w, height: 800 }, colorScheme: scheme, deviceScaleFactor: SHOTS ? 2 : 1 });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
    const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('palestra.v1')));
    const go = async (h) => { await p.goto(U + h); await p.waitForTimeout(200); };
    const shot = async (n) => { if (SHOTS && w === 390) await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
    const overflow = async (n) => { const o = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); o ? ko(`${n}: la pagina esce di lato`) : ok(`${n}: niente fuori misura`); };
    await go(''); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);

    // libreria: filtro Cardio
    await go('#/esercizi'); await p.click('.filters [data-g="cardio"]'); await p.waitForTimeout(150);
    const nC = (await p.$$('#results .tile')).length;
    nC === 8 ? ok('libreria: filtro Cardio con 8 esercizi') : ko('filtro cardio ' + nC);
    await shot('cardio-libreria');
    await go('#/esercizio/treadmill_incline_walk');
    /Le volte fatte/.test(await p.$eval('#app', (e) => e.innerText)) ? ok('pagina esercizio cardio') : ko('pagina esercizio cardio');
    await p.click('.play'); await p.waitForTimeout(700); await p.click('.play');

    // scheda con un cardio
    await go('#/scheda/nuova');
    await p.fill('#sTit', 'Prova cardio'); await p.fill('[data-dname="0"]', 'Gambe');
    await p.click('[data-add="0"]'); await p.fill('#pq', 'leg extension'); await p.waitForTimeout(80); await p.click('.pick-item'); await p.waitForTimeout(120);
    await p.click('[data-add="0"]'); await p.fill('#pq', 'salita'); await p.waitForTimeout(80); await p.click('.pick-item'); await p.waitForTimeout(120);
    const x1 = '.ed-ex[data-x="1"]';
    (await p.$(`${x1} [data-f="minuti"]`)) && !(await p.$(`${x1} [data-f="reps"]`)) ? ok('editor: minuti e intensità al posto di serie e ripetizioni') : ko('editor cardio');
    await p.fill(`${x1} [data-f="minuti"]`, '25'); await p.selectOption(`${x1} [data-f="intensita"]`, 'alta');
    /25 min · intensità alta/.test(await p.$eval(`${x1} summary small`, (e) => e.textContent)) ? ok('editor: riga «Cardio · 25 min · intensità alta»') : ko('riga editor ' + await p.$eval(`${x1} summary small`, (e) => e.textContent));
    await shot('cardio-editor');
    await p.click('#sSave'); await p.waitForTimeout(250);
    let sch = (await st()).diario.schede[0], c = sch.esercizi[1];
    c.tipoCarico === 'cardio' && c.minuti === 25 && c.intensita === 'alta' && c.serie === 1 && c.range == null && c.gruppo == null ? ok('scheda salvata con il cardio') : ko('cardio salvato ' + JSON.stringify(c));
    await go('#/scheda/' + sch.id); await p.click(`${x1} summary`); await p.waitForTimeout(80);
    (await p.$eval(`${x1} [data-f="minuti"]`, (e) => e.value)) === '25' ? ok('riaprendo l\'editor restano 25 minuti') : ko('editor riaperto');
    await p.click('#back'); await p.waitForTimeout(150);

    await go('#/giorno/A');
    const sub = await p.$$eval('.ex-item .sub', (e) => e.map((x) => x.textContent));
    /Cardio · 25 min · intensità alta/.test(sub[1]) && /serie/.test(await p.$eval('#subtitle', (e) => e.textContent)) ? ok('giornata: ' + sub[1]) : ko('giornata ' + sub.join(' | '));
    await p.click('#start'); await p.waitForTimeout(250);
    await p.fill('.set.cur [data-f=load]', '100');
    for (let i = 0; i < 3; i++) { await p.fill('.set.cur [data-f=reps]', '10'); await p.click('#doneSet'); await p.waitForTimeout(120); if (await p.$('#skipRest')) { await p.click('#skipRest'); await p.waitForTimeout(60); } }
    await p.click('#next').catch(() => {}); await p.waitForTimeout(250);
    if (!(await p.$('.set.cardio'))) { await p.click('#skip'); await p.waitForTimeout(250); }
    (await p.$('.set.cardio.cur')) && !(await p.$('#calcBtn')) ? ok('seduta: riga cardio, senza calcolatrice') : ko('seduta cardio');
    (await p.$eval('.set.cur [data-f=min]', (e) => e.value)) === '25' ? ok('minuti della scheda già scritti') : ko('minuti ' + await p.$eval('.set.cur [data-f=min]', (e) => e.value));
    (await p.$eval('[data-int="alta"]', (e) => e.getAttribute('aria-checked'))) === 'true' ? ok('intensità della scheda già scelta') : ko('intensità iniziale');
    await overflow('seduta cardio');
    await shot('cardio-seduta');
    await p.click('[data-int="media"]'); await p.click('.set.cur [data-act="min+"]'); await p.waitForTimeout(60);
    (await p.$eval('.set.cur [data-f=min]', (e) => e.value)) === '30' ? ok('+ aggiunge 5 minuti') : ko('+ minuti');
    await p.click('#doneSet'); await p.waitForTimeout(200);
    let ses = (await st()).sessions[0], r = ses.esercizi[c.id];
    r && r.serie[0].fatto && r.serie[0].minuti === 30 && r.serie[0].intensita === 'media' ? ok('blocco cardio registrato: 30 min, media') : ko('blocco ' + JSON.stringify(r));
    await p.click('#next').catch(() => {}); await p.waitForTimeout(250);
    if (!/riepilogo/.test(p.url())) { await go('#/riepilogo'); }
    const txt = await p.$eval('#txt', (e) => e.value);
    /cardio 30 min · intensità media/.test(txt) && /100 × 10\/10\/10/.test(txt) ? ok('testo per il diario con il cardio') : ko('testo ' + txt);
    /3\b/.test(await p.$eval('.stat3', (e) => e.innerText)) && /30 minuti di cardio/.test(await p.$eval('#app', (e) => e.innerText)) ? ok('riepilogo: serie di forza e minuti di cardio a parte') : ko('riepilogo stat');
    await shot('cardio-riepilogo');
    await p.click('#close'); await p.waitForTimeout(250);

    // allenamento libero solo cardio: si salva
    await go('#/libero'); await p.waitForTimeout(200);
    await p.fill('#fq', 'cyclette'); await p.waitForTimeout(120); await p.click('[data-key]'); await p.waitForTimeout(250);
    await p.click('#doneSet'); await p.waitForTimeout(120);
    /minuti/.test(await p.$eval('#toast', (e) => e.textContent)) ? ok('senza minuti chiede quanti ne hai fatti') : ko('nessun avviso minuti');
    await p.fill('.set.cur [data-f=min]', '15'); await p.click('[data-int="bassa"]'); await p.click('#doneSet'); await p.waitForTimeout(150);
    await p.click('#setAdd'); await p.waitForTimeout(120);
    await p.fill('.set.cur [data-f=min]', '5'); await p.click('[data-int="alta"]'); await p.click('#doneSet'); await p.waitForTimeout(150);
    await p.click('#finish'); await p.waitForTimeout(200);
    /Cyclette: cardio 15 min bassa \+ 5 min alta/.test(await p.$eval('#txt', (e) => e.value)) ? ok('libero: due blocchi nel testo') : ko('testo libero ' + await p.$eval('#txt', (e) => e.value));
    await p.click('#close'); await p.waitForTimeout(250);
    let s = await st(); const lib = s.sessions.find((x) => x.libero);
    lib && lib.chiusa ? ok('allenamento libero con solo cardio salvato') : ko('libero cardio scartato');
    await go('#/storico/allenamenti'); /min cardio/.test(await p.$eval('#app', (e) => e.innerText)) ? ok('storico: minuti di cardio') : ko('storico cardio');
    await go('#/storico/riepilogo'); await go('#/storico/volume'); await go('#/storico/forza');
    // volta scorsa al prossimo libero
    await go('#/libero'); await p.waitForTimeout(200); await p.fill('#fq', 'cyclette'); await p.waitForTimeout(120); await p.click('[data-key]'); await p.waitForTimeout(250);
    /15 min bassa \+ 5 min alta/.test(await p.$eval('.prev.last-box', (e) => e.innerText)) ? ok('volta scorsa del cardio') : ko('volta scorsa ' + await p.$eval('.prev.last-box', (e) => e.innerText));
    await p.click('#exDel'); await p.waitForTimeout(150); await p.click('#fCancel').catch(() => {}); await p.waitForTimeout(150);

    // export per Claude
    await go('#/storico/impostazioni');
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 4000 }).catch(() => null), p.click('#expShare')]);
    if (d) {
      const f = os.tmpdir() + '/cardio-exp.json'; await d.saveAs(f); const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      const cs = j.settimane.flatMap((x) => x.cardio || []);
      const a = cs.find((x) => !x.libero), l = cs.find((x) => x.libero);
      a && a.minuti === 30 && a.blocchi[0].intensita === 'media' && a.previsto.minuti === 25 && l && l.minuti === 20 && l.blocchi.length === 2 ? ok('export: cardio con minuti e intensità') : ko('export cardio ' + JSON.stringify(cs));
      !j.settimane.some((x) => x.diario.allenamento.some((y) => /salita/i.test(y.esercizio))) ? ok('export: il cardio non entra nelle celle del diario') : ko('cardio nelle celle');
    } else ko('export non scaricato');

    // import JSON con cardio
    const { parseSchedaJSON } = await import('file://' + __dirname + '/../js/scheda-import.js');
    const { LIB, MUSCLES } = await import('file://' + __dirname + '/../js/exercises.js');
    const res = parseSchedaJSON({ formato: 'palestra-scheda', versione: 1, scheda: { titolo: 'X', settimane: 8, giorni: [{ nome: 'A', esercizi: [
      { esercizio: 'bb_bench', serie: 3, ripetizioni: '8-10' }, { esercizio: 'treadmill_run', minuti: 15, intensita: 'Alta' },
      { esercizio: 'spinning', nome: 'Spinning', tipoCarico: 'cardio', minuti: 30, muscoli: { primari: ['quadricipiti'] } }] }] } }, { lib: LIB, muscles: MUSCLES, customEx: {} });
    const ex = res.ok && res.draft.giorni[0].esercizi;
    ex && ex[1].tipoCarico === 'cardio' && ex[1].minuti === 15 && ex[1].intensita === 'alta' && ex[2].tipoCarico === 'cardio' && res.nuoviEsercizi.spinning.cardio ? ok('import: cardio con minuti e intensità') : ko('import ' + JSON.stringify(res));
    const bad1 = parseSchedaJSON({ formato: 'palestra-scheda', versione: 1, scheda: { titolo: 'X', settimane: 8, giorni: [{ nome: 'A', esercizi: [{ esercizio: 'treadmill_run', intensita: 'fortissima' }] }] } }, { lib: LIB, muscles: MUSCLES });
    !bad1.ok ? ok('import: intensità sconosciuta rifiutata') : ko('intensità sbagliata accettata');

    console.log('  errori JS: ' + (errs.length ? errs.join(' | ') : 'nessuno')); bad += errs.length;
    await p.close();
  }
  await b.close();
  console.log('\nPROBLEMI: ' + bad); process.exit(bad ? 1 : 0);
})();
