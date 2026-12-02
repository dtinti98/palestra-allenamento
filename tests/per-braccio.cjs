// Seduta: «Carico: Per braccio | Somma manubri | Bilanciere». Per braccio raddoppia il tonnellaggio.
const { chromium } = require('playwright');
const { stato } = require('./dati.cjs');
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
    await p.goto(U); await p.evaluate((s) => localStorage.setItem('palestra.v1', JSON.stringify(s)), stato()); await p.reload(); await p.waitForTimeout(300);
    // primo esercizio a manubri della giornata B
    await p.goto(U + '#/giorno/B'); await p.waitForTimeout(200); await p.click('#start'); await p.waitForTimeout(250);
    let found = false;
    for (let i = 0; i < 10; i++) { if (await p.$('.lt-pick')) { found = true; break; } await p.click('#skip'); await p.waitForTimeout(150); }
    if (!found) { ko('nessun esercizio con la scelta del carico'); await p.close(); continue; }
    const nome = await p.textContent('.ex-head h2');
    (await p.textContent('.lt-l')).trim() === 'Carico:' ? ok('etichetta «Carico:» (' + nome + ')') : ko('etichetta ' + await p.textContent('.lt-l'));
    const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    o > 1 ? ko('scorre in orizzontale di ' + o + 'px') : ok('nessuno scorrimento orizzontale');
    await p.click('[data-lt="arm"]'); await p.waitForTimeout(150);
    await p.fill('.set.cur [data-f=load]', '20'); await p.fill('.set.cur [data-f=reps]', '10'); await p.click('#doneSet'); await p.waitForTimeout(150);
    /20 kg → 40 kg/.test(await p.textContent('.lt-n').catch(() => '')) ? ok('per braccio: «20 kg → 40 kg»') : ko('nota ' + await p.textContent('.lt-n').catch(() => '(manca)'));
    const S = await st();
    const ex = S.diario.schede.flatMap((s) => s.esercizi).find((e) => e.nome === nome);
    ex && ex.tipoCarico === 'arm' ? ok('scelta salvata sull\'esercizio della scheda') : ko('tipoCarico ' + (ex && ex.tipoCarico));
    // ricordata alla seduta dopo
    await p.goto(U + '#/sessione'); await p.waitForTimeout(200);
    (await p.getAttribute('[data-lt="arm"]', 'aria-checked')) === 'true' ? ok('ricordata riaprendo') : ko('non ricordata');
    // somma: nessuna nota
    await p.click('[data-lt="sum"]'); await p.waitForTimeout(150);
    !(await p.$('.lt-n')) ? ok('somma manubri: nessuna scritta sotto') : ko('scritta con somma');
    // calcolatrice: apre la sezione che corrisponde alla scelta
    const kindIn = async (lt) => { await p.click(`[data-lt="${lt}"]`); await p.waitForTimeout(150); await p.click('#calcBtn'); await p.waitForTimeout(150); await p.click('[data-ct="dischi"]'); await p.waitForTimeout(80);
      const k = await p.$eval('[data-kind][aria-pressed="true"]', (x) => x.dataset.kind); await p.keyboard.press('Escape'); await p.evaluate(() => { document.getElementById('calcOv')?.remove(); document.body.classList.remove('calc-open'); }); await p.waitForTimeout(80); return k; };
    const kb = await kindIn('barbell'), km = await kindIn('sum'), ka = await kindIn('arm');
    kb === 'bil' && km === 'man' && ka === 'man' ? ok('calcolatrice: bilanciere → Bilanciere, manubri → Manubri') : ko('calcolatrice ' + [kb, km, ka]);
    // riepilogo: tonnellaggio raddoppiato (solo questa serie fatta)
    await p.click('#end').catch(() => {}); await p.goto(U + '#/riepilogo'); await p.waitForTimeout(250);
    const t = await p.evaluate(() => [...document.querySelectorAll('.stat3 > div')].find((d) => /tonnellaggio/.test(d.textContent))?.querySelector('b').textContent);
    t === '400' ? ok('riepilogo: 20 kg × 10 per braccio = 400 kg') : ko('tonnellaggio ' + t);
    for (const s of ['riepilogo', 'forza', 'volume', 'allenamenti']) { await p.goto(U + '#/storico/' + s); await p.waitForTimeout(200); }
    console.log('  errori JS: ' + (errs.length ? errs.join(' | ') : 'nessuno')); bad += errs.length;
    await p.close();
  }
  await b.close();
  console.log('\nPROBLEMI: ' + bad); process.exit(bad ? 1 : 0);
})();
