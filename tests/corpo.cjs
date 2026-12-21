// Corpo da toccare in Esercizi: ogni muscolo apre i suoi esercizi, uomo e donna, 390 px scuro e 320 px chiaro.
const { chromium } = require('playwright');
const path = require('path');
const URL = 'http://localhost:8765/';
const SHOTS = process.env.SHOTS;
const issues = [];
const ko = (m) => { issues.push(m); console.log('  ✗', m); };
const ok = (m) => console.log('  ✓', m);
(async () => {
  const { LIB, MUSCLES } = await import('file://' + path.join(__dirname, '../js/exercises.js'));
  const groupOf = (m) => (m.startsWith('deltoidi') ? 'deltoidi' : m);
  const attesi = (g, tipo) => Object.values(LIB).filter((L) => (L[tipo] || []).some((m) => groupOf(m) === g));
  const b = await chromium.launch();
  for (const [w, cs, sesso] of [[390, 'dark', 'm'], [320, 'light', 'f']]) {
    console.log(`\n===== ${w}px ${cs} ${sesso === 'f' ? 'donna' : 'uomo'}`);
    const ctx = await b.newContext({ viewport: { width: w, height: 760 }, colorScheme: cs, serviceWorkers: 'block', hasTouch: true, isMobile: true, deviceScaleFactor: SHOTS ? 2 : 1 });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => ko('JS error: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') ko('console: ' + m.text()); });
    const go = async (h) => { await p.goto(URL + h); await p.waitForTimeout(250); };
    const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `corpo-${n}-${sesso}.png`) }); };
    const stato = () => p.evaluate(() => ({ g: [...document.querySelectorAll('.filters [aria-pressed="true"]')].map((x) => x.dataset.g).join(), n: document.querySelectorAll('.tile').length,
      hint: document.getElementById('hint').textContent, titoli: [...document.querySelectorAll('#results .section-title')].map((x) => x.textContent) }));
    // un punto dello schermo che cade proprio sul muscolo, davanti o dietro
    const punti = (m) => p.evaluate((mus) => {
      window.scrollTo(0, 0);
      return [...document.querySelectorAll(`#body [data-mus="${mus}"]`)].map((el) => {
        const r = el.getBoundingClientRect();
        for (let j = 1; j < 12; j++) for (let i = 1; i < 12; i++) {
          const x = r.left + (r.width * ((i * 5) % 12)) / 12, y = r.top + (r.height * ((j * 5) % 12)) / 12, t = document.elementFromPoint(x, y);
          if (t && t.closest('[data-mus]') && t.closest('[data-mus]').dataset.mus === mus) return [x, y];
        }
        return null;
      }).filter(Boolean);
    }, m);
    await go('');
    await p.evaluate((s) => { localStorage.clear(); }, sesso); await go('#/storico/impostazioni');
    if (sesso === 'f') { await p.selectOption('#sesso', 'f'); await p.waitForTimeout(150); }
    await go('#/esercizi');
    let s = await stato();
    s.g === 'tutti' && s.n === Object.keys(LIB).length && /Tocca un muscolo/.test(s.hint) ? ok('all\'inizio: tutti gli esercizi e il suggerimento') : ko('inizio ' + JSON.stringify(s));
    await shot('inizio');
    let rotti = 0;
    for (const m of Object.keys(MUSCLES)) {
      const g = groupOf(m), pts = await punti(m);
      if (!pts.length) { ko(`${m}: nessuna zona da toccare`); rotti++; continue; }
      for (const [x, y] of pts) {
        await p.click('.filters [data-g="tutti"]'); await p.evaluate(() => window.scrollTo(0, 0));
        await p.touchscreen.tap(x, y); await p.waitForTimeout(30);
        s = await stato();
        const prim = attesi(g, 'primary'), tot = new Set([...prim, ...attesi(g, 'secondary')]).size;
        if (s.g !== g || s.n !== tot || (prim.length && s.titoli[0] !== 'Muscolo principale')) { ko(`${m} a ${Math.round(x)},${Math.round(y)}: ${JSON.stringify(s)}, attesi ${g} con ${tot}`); rotti++; }
      }
      if (m === 'petto') await shot('petto');
      if (m === 'glutei') await shot('glutei');
    }
    if (!rotti) ok('ogni muscolo toccato apre i suoi esercizi');
    // il tasto scelto si vede nella riga dei nomi
    await p.click('.filters [data-g="tutti"]');
    const [pol] = await punti('polpacci'); await p.touchscreen.tap(...pol); await p.waitForTimeout(50);
    (await p.$eval('.filters [aria-pressed="true"]', (e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })) ? ok('il nome del muscolo scelto è in vista') : ko('nome del muscolo fuori dallo schermo');
    await p.evaluate(() => window.scrollTo(0, 0)); await p.touchscreen.tap(...pol); await p.waitForTimeout(50);
    (await stato()).g === 'tutti' ? ok('secondo tocco: torna a tutti') : ko('secondo tocco ' + JSON.stringify(await stato()));
    // tocco sullo sfondo: non cambia niente
    const r = await p.$eval('#body', (e) => { const q = e.getBoundingClientRect(); return [q.left + 3, q.top + 3]; });
    await p.touchscreen.tap(...r); (await stato()).g === 'tutti' ? ok('tocco sullo sfondo ignorato') : ko('lo sfondo sceglie un muscolo');
    // la scelta resta tornando dalla pagina di un esercizio
    const [pet] = await punti('petto'); await p.touchscreen.tap(...pet); await p.waitForTimeout(50);
    await p.click('.tile'); await p.waitForTimeout(200); await p.goBack(); await p.waitForTimeout(250);
    (await stato()).g === 'petto' ? ok('tornando da un esercizio il muscolo resta scelto') : ko('scelta persa tornando');
    // ricerca per nome: il corpo lascia il posto ai risultati
    await p.fill('#q', 'panca'); s = await stato();
    s.g === 'tutti' && s.n > 3 && !(await p.isVisible('#body')) ? ok(`ricerca: ${s.n} risultati, corpo nascosto`) : ko('ricerca ' + JSON.stringify(s));
    await p.fill('#q', ''); (await p.isVisible('#body')) ? ok('ricerca vuota: il corpo torna') : ko('il corpo non torna');
    const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 1) ko(`la pagina scorre in orizzontale di ${o}px`);
    await ctx.close();
  }
  await b.close();
  console.log(issues.length ? `\n${issues.length} problemi` : '\nTutto a posto');
  process.exit(issues.length ? 1 : 0);
})();
