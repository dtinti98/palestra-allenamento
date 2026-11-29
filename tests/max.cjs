// Ripetizioni «max» (a cedimento): editor, seduta, statistiche.
const { chromium } = require('playwright');
const U = 'http://localhost:8765/';
let bad = 0;
const ok = (m) => console.log('  ✓ ' + m), ko = (m) => { bad++; console.log('  ✗ ' + m); };

(async () => {
  const b = await chromium.launch();
  for (const [w, scheme] of [[390, 'light'], [320, 'dark']]) {
    console.log(`\n===== ${w}px ${scheme}`);
    const p = await b.newPage({ viewport: { width: w, height: 800 }, colorScheme: scheme });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
    const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('palestra.v1')));
    const go = async (h) => { await p.goto(U + h); await p.waitForTimeout(200); };
    await go(''); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
    await go('#/scheda/nuova');
    await p.fill('#sTit', 'Prova max'); await p.fill('[data-dname="0"]', 'Tirata');
    await p.click('[data-add="0"]'); await p.fill('#pq', 'trazioni'); await p.waitForTimeout(80); await p.click('.pick-item'); await p.waitForTimeout(120);
    await p.fill('.ed-ex[data-x="0"] [data-f="reps"]', 'max'); await p.fill('.ed-ex[data-x="0"] [data-f="serie"]', '4');
    await p.click('#sSave'); await p.waitForTimeout(250);
    const e = (await st()).diario.schede[0].esercizi[0];
    e.max === true && e.range == null && e.reps == null ? ok('scheda salvata con ripetizioni «max»') : ko('esercizio ' + JSON.stringify([e.max, e.range, e.reps]));
    await go('#/scheda/' + (await st()).diario.schede[0].id); await p.click('.ed-ex[data-x="0"] summary'); await p.waitForTimeout(80);
    (await p.$eval('.ed-ex[data-x="0"] [data-f="reps"]', (x) => x.value)) === 'max' && /4 × max/.test(await p.$eval('.ed-ex[data-x="0"] summary small', (x) => x.textContent)) ? ok('riaprendo l\'editor si legge «4 × max»') : ko('editor riaperto');
    await go('#/giorno/A');
    /4 × max/.test(await p.$eval('.ex-item .sub', (x) => x.textContent)) ? ok('giornata: «4 × max»') : ko('giornata ' + await p.$eval('.ex-item .sub', (x) => x.textContent));
    await p.click('#start'); await p.waitForTimeout(250);
    (await p.$eval('.set.cur [data-f=reps]', (x) => x.placeholder)) === 'max' ? ok('seduta: obiettivo «max» nella casella ripetizioni') : ko('placeholder ' + await p.$eval('.set.cur [data-f=reps]', (x) => x.placeholder));
    await p.fill('.set.cur [data-f=load]', '0'); await p.click('#doneSet'); await p.waitForTimeout(120);
    /quante ripetizioni/.test(await p.$eval('#toast', (x) => x.textContent)) ? ok('senza ripetizioni chiede quante ne hai fatte') : ko('nessun avviso');
    await p.fill('.set.cur [data-f=reps]', '12'); await p.click('#doneSet'); await p.waitForTimeout(150);
    let ses = (await st()).sessions[0];
    ses.esercizi && Object.values(ses.esercizi)[0].serie[0].reps === 12 ? ok('serie registrata con 12 ripetizioni') : ko('serie ' + JSON.stringify(ses.esercizi && Object.values(ses.esercizi)[0].serie[0]));
    await p.click('.set.cur [data-act="reps+"]'); await p.waitForTimeout(60);
    (await p.$eval('.set.cur [data-f=reps]', (x) => x.value)) === '12' ? ok('+ parte dalle ripetizioni della serie prima') : ko('+ ' + await p.$eval('.set.cur [data-f=reps]', (x) => x.value));
    await go('#/riepilogo'); await go('#/storico/forza'); await go('#/storico/volume'); await go('#/storico/allenamenti'); await go('#/storico/riepilogo');
    console.log('  errori JS: ' + (errs.length ? errs.join(' | ') : 'nessuno')); bad += errs.length;
    await p.close();
  }
  await b.close();
  console.log('\nPROBLEMI: ' + bad); process.exit(bad ? 1 : 0);
})();
