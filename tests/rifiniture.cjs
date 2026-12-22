// Rifiniture di dicembre 2026: serie in corso sempre visibile, posizione nell'editor, scheda finita, home con allenamento aperto.
const { chromium } = require('playwright');
const { stato } = require('./dati.cjs');
const U = 'http://localhost:8765/';
let bad = 0;
const ok = (m) => console.log('  ✓ ' + m), ko = (m) => { bad++; console.log('  ✗ ' + m); };

(async () => {
  const b = await chromium.launch();
  const apri = async (w, h, data) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    const p = await c.newPage();
    p.on('pageerror', (e) => ko('errore: ' + e.message));
    await p.clock.setFixedTime(new Date(data));
    await p.goto(U);
    await p.evaluate((s) => localStorage.setItem('palestra.v1', JSON.stringify(s)), stato());
    await p.reload(); await p.waitForTimeout(200);
    p.go = async (x) => { await p.goto(U + x); await p.waitForTimeout(200); };
    return p;
  };

  for (const [w, h] of [[390, 844], [375, 600], [320, 568]]) {
    const p = await apri(w, h, '2026-11-27T18:00:00');
    let n = 0, coperte = 0;
    await p.go('#/giorno/C'); await p.click('#start'); await p.waitForTimeout(200);
    for (let i = 0; i < 6; i++) {
      const visibile = await p.evaluate(() => {
        const r = document.querySelector('.set.cur').getBoundingClientRect(), f = document.querySelector('.sess-foot').getBoundingClientRect();
        return r.top >= 50 && r.bottom <= f.top + 1;
      });
      n++; if (!visibile) coperte++;
      if (i < 5) { await p.click('#skip'); await p.waitForTimeout(80); }
    }
    coperte ? ko(`${w}×${h}: serie in corso coperta in ${coperte} esercizi su ${n}`) : ok(`${w}×${h}: serie in corso visibile in ${n} esercizi su ${n}`);
    await p.go('');
    (await p.$$('.btn.primary:visible')).length === 1 ? ok('home con allenamento aperto: un solo pulsante rosso') : ko('home: più pulsanti rossi');
    await p.context().close();
  }

  const p = await apri(390, 844, '2027-01-05T10:00:00');
  const hash = () => p.evaluate(() => location.hash);
  (await p.$('#keepSch')) ? ok('scheda finita: riquadro dedicato') : ko('manca «Scheda finita»');
  await p.click('#keepSch'); await p.waitForTimeout(150); await p.reload(); await p.waitForTimeout(200);
  (await p.$('#goNext')) && !(await p.$('#keepSch')) ? ok('«Continua con questa» resta dopo la ricarica') : ko('continua con questa');

  await p.go('#/scheda/2'); await p.click('[data-add="2"]'); await p.waitForTimeout(100);
  await p.click('#back'); await p.waitForTimeout(200);
  (await hash()) === '#/scheda/2' && (await p.$('#sSave')) ? ok('indietro dalla scelta esercizio torna alla scheda') : ko('indietro dalla scelta esercizio');
  await p.click('[data-add="2"]'); await p.waitForTimeout(100); await p.click('.pick-item'); await p.waitForTimeout(250);
  const inVista = await p.evaluate(() => { const r = [...document.querySelectorAll('.ed-ex[data-g="2"]')].pop().getBoundingClientRect(); return r.top > 0 && r.top < innerHeight; });
  inVista ? ok('dopo l\'aggiunta si resta sull\'esercizio') : ko('posizione dopo l\'aggiunta');
  await p.click('#back'); await p.waitForTimeout(100); await p.click('#askOv [data-k="leave"]'); await p.waitForTimeout(150);
  await p.click('.sch-item'); await p.waitForTimeout(200); await p.click('#back'); await p.waitForTimeout(150);
  !(await p.$('#askOv')) && (await hash()) === '#/schede' ? ok('senza modifiche si esce senza domande') : ko('domanda senza modifiche');

  await b.close();
  console.log(bad ? `\n${bad} problemi` : '\nTutto ok');
  process.exit(bad ? 1 : 0);
})();
