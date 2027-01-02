// Serie diverse per settimana (colonne W1–W8): import, editor, giornata e seduta.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os');
const U = 'http://localhost:8765/';
let bad = 0;
const ok = (m) => console.log('  ✓ ' + m), ko = (m) => { bad++; console.log('  ✗ ' + m); };
// lunedì di due settimane fa: la scheda è alla settimana 3
const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 14);
const inizio = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const F = os.tmpdir() + '/scheda-serie-settimane.json';
fs.writeFileSync(F, JSON.stringify({ formato: 'palestra-scheda', versione: 1, scheda: { titolo: 'Prova serie', inizio, settimane: 4, giorni: [{ nome: 'Spinta', esercizi: [
  { esercizio: 'bb_bench', serie: [2, 3, 4, 5], ripetizioni: '6-8', recupero: 150 },
  { esercizio: 'lateral_raise', serie: 3, ripetizioni: '12-15', recupero: 60 }] }] } }));

(async () => {
  const b = await chromium.launch();
  for (const [w, scheme] of [[390, 'light'], [320, 'dark']]) {
    console.log(`\n===== ${w}px ${scheme}`);
    const p = await b.newPage({ viewport: { width: w, height: 800 }, colorScheme: scheme });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (x) => x.accept());
    const go = async (h) => { await p.goto(U + h); await p.waitForTimeout(220); };
    const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('palestra.v1')));
    await go(''); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
    await go('#/schede'); await p.setInputFiles('#schImp', F); await p.waitForTimeout(400);
    await p.click('.ed-ex[data-x="0"] summary'); await p.waitForTimeout(80);
    (await p.$eval('.ed-ex[data-x="0"] [data-f="serie"]', (x) => x.value)) === '2 3 4 5' ? ok('editor: serie per settimana «2 3 4 5»') : ko('editor serie ' + await p.$eval('.ed-ex[data-x="0"] [data-f="serie"]', (x) => x.value));
    /2·3·4·5 ×/.test(await p.$eval('.ed-ex[data-x="0"] summary small', (x) => x.textContent)) ? ok('editor: riepilogo «2·3·4·5 ×»') : ko('riepilogo editor');
    await p.click('#sSave'); await p.waitForTimeout(300);
    let ex = (await st()).diario.schede[0].esercizi;
    ex[0].serie === 2 && JSON.stringify(ex[0].serieSettimane) === '[2,3,4,5]' && ex[1].serieSettimane == null ? ok('salvata: serieSettimane [2,3,4,5], l\'altro esercizio senza') : ko('salvata ' + JSON.stringify(ex.map((e) => [e.serie, e.serieSettimane])));
    await go('#/giorno/A');
    const subs = await p.$$eval('.ex-item .sub', (x) => x.map((y) => y.textContent));
    /^4 ×/.test(subs[0]) && /^3 ×/.test(subs[1]) ? ok('giornata, settimana 3: «4 ×» e «3 ×»') : ko('giornata ' + subs.join(' | '));
    /7 serie/.test(await p.$eval('#subtitle', (x) => x.textContent)) ? ok('giornata: 7 serie in tutto') : ko('totale ' + await p.$eval('#subtitle', (x) => x.textContent));
    await go('#/giorno/A?w=1');
    /^2 ×/.test(await p.$eval('.ex-item .sub', (x) => x.textContent)) ? ok('settimana 1: «2 ×»') : ko('settimana 1 ' + await p.$eval('.ex-item .sub', (x) => x.textContent));
    await go('#/giorno/A'); await p.click('#start'); await p.waitForTimeout(300);
    const nSet = await p.$$eval('.set', (x) => x.length);
    nSet === 4 ? ok('seduta: 4 serie da fare') : ko('seduta serie ' + nSet);
    /4 ×/.test(await p.$eval('.target', (x) => x.textContent)) ? ok('seduta: obiettivo «4 × 6–8»') : ko('target ' + await p.$eval('.target', (x) => x.textContent));
    await go('#/'); await go('#/storico/volume'); await go('#/storico/forza'); await go('#/esercizio/bb_bench');
    // tornare a serie fisse dall'editor
    await go('#/scheda/' + (await st()).diario.schede[0].id); await p.click('.ed-ex[data-x="0"] summary'); await p.waitForTimeout(80);
    await p.fill('.ed-ex[data-x="0"] [data-f="serie"]', '3'); await p.click('#sSave'); await p.waitForTimeout(300);
    ex = (await st()).diario.schede[0].esercizi;
    ex[0].serie === 3 && ex[0].serieSettimane == null ? ok('editor: scrivendo «3» si torna a serie fisse') : ko('serie fisse ' + JSON.stringify([ex[0].serie, ex[0].serieSettimane]));
    console.log('  errori JS: ' + (errs.length ? errs.join(' | ') : 'nessuno')); bad += errs.length;
    await p.close();
  }
  await b.close();
  console.log('\nPROBLEMI: ' + bad); process.exit(bad ? 1 : 0);
})();
