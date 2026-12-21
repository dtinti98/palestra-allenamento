// Ciclo mestruale: impostazioni, calendario, domanda a fine allenamento, fasce nei grafici.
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
    const go = async (h) => { await p.goto(U + h); await p.waitForTimeout(250); };
    const over = async (what) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); o > 1 ? ko(what + ': scorre in orizzontale di ' + o + 'px') : ok(what + ': niente scorrimento orizzontale'); };
    await go(''); await p.evaluate((s) => localStorage.setItem('palestra.v1', JSON.stringify(s)), stato()); await p.reload(); await p.waitForTimeout(300);

    await go('#/storico/impostazioni');
    !(await p.$('.stabs a[href="#/storico/ciclo"]')) && (await p.getAttribute('#cyOn', 'aria-checked')) === 'false' && !(await p.$('[data-cys]')) ? ok('spento di base: niente scheda Ciclo') : ko('stato iniziale');
    await p.click('#cyOn'); await p.waitForTimeout(150);
    await p.$('.stabs a[href="#/storico/ciclo"]') ? ok('acceso: compare la scheda Ciclo') : ko('scheda Ciclo assente');
    await p.click('[data-cys="durata"][data-d="1"]'); await p.waitForTimeout(80); await p.click('[data-cys="durata"][data-d="-1"]'); await p.waitForTimeout(80);
    await p.click('[data-cys="giorni"][data-d="-1"]'); await p.waitForTimeout(80); await p.click('[data-cys="giorni"][data-d="1"]'); await p.waitForTimeout(80);
    let c = (await st()).ciclo;
    c.on && c.durata === 28 && c.giorni === 5 && c.chiedi !== false ? ok('durata 28, mestruazioni 5, chiedi a fine allenamento') : ko('impostazioni ' + JSON.stringify(c));
    await over('impostazioni');

    // calendario: mese prima, tocco il 16
    await go('#/storico/ciclo');
    const oggi = await p.evaluate(() => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); });
    await p.click('[data-cym="-1"]'); await p.waitForTimeout(150);
    const pm = await p.$eval('[data-cyd]', (x) => x.dataset.cyd.slice(0, 7));
    await p.click(`[data-cyd="${pm}-16"]`); await p.waitForTimeout(150);
    const on = await p.$$eval('[data-cyd].on', (xs) => xs.map((x) => x.dataset.cyd.slice(8)));
    on.join(',') === '16,17,18,19,20' ? ok('tocco il 16: segna dal 16 al 20') : ko('giorni segnati ' + on);
    await over('calendario');
    await p.click(`[data-cyd="${pm}-18"]`); await p.waitForTimeout(150);
    (await p.$('.cy-edit')) ? ok('tocco un giorno segnato: si apre «Correggi questo ciclo»') : ko('modifica non aperta');
    await p.click('[data-cye="inizio"][data-d="-1"]'); await p.waitForTimeout(100);
    await p.click('[data-cye="fine"][data-d="1"]'); await p.waitForTimeout(100); await p.click('[data-cye="fine"][data-d="1"]'); await p.waitForTimeout(100);
    const on2 = await p.$$eval('[data-cyd].on', (xs) => xs.map((x) => x.dataset.cyd.slice(8)));
    on2.join(',') === '15,16,17,18,19,20,21,22' ? ok('date corrette: dal 15 al 22') : ko('dopo la modifica ' + on2);
    await over('modifica ciclo');
    await p.click('#cyDel'); await p.waitForTimeout(150);
    (await p.$$('[data-cyd].on')).length === 0 ? ok('«Togli questo ciclo» lo toglie') : ko('non tolto');
    await p.click(`[data-cyd="${pm}-16"]`); await p.waitForTimeout(150);

    // ciclo passato sulle settimane del diario, per i grafici
    const S0 = await st();
    const sch = S0.diario.schede[S0.diario.schede.length - 1];
    const starts = [sch.settimane[1], sch.settimane[3]].filter(Boolean);
    await p.evaluate((xs) => { const s = JSON.parse(localStorage.getItem('palestra.v1')); s.ciclo.inizi = [...new Set([...s.ciclo.inizi, ...xs])].sort(); localStorage.setItem('palestra.v1', JSON.stringify(s)); }, starts);
    await p.reload(); await p.waitForTimeout(250);
    await go('#/storico/forza');
    const bands = await p.$$eval('.chart-svg rect.band', (xs) => xs.length);
    bands > 0 ? ok(`fasce rosa nei grafici (${bands})`) : ko('nessuna fascia');
    (await p.$('.cy-cmp')) && /in ciclo e \d+ fuori/.test(await p.textContent('.cy-n')) ? ok('confronto carico medio in/fuori ciclo') : ko('confronto assente');
    await over('grafici');

    // fine allenamento
    await go('#/giorno/A'); await p.click('#start'); await p.waitForTimeout(250);
    await p.fill('.set.cur [data-f=load]', '40'); await p.fill('.set.cur [data-f=reps]', '8'); await p.click('#doneSet'); await p.waitForTimeout(120);
    await go('#/riepilogo');
    (await p.$('.cy-ask')) ? ok('a fine allenamento: «Oggi sei in ciclo?»') : ko('domanda assente');
    await p.click('[data-cya="si"]'); await p.waitForTimeout(120);
    /Sì · giorno \d+/.test(await p.textContent('[data-cya="si"]')) ? ok('Sì → «Sì · giorno N»') : ko('chip ' + await p.textContent('[data-cya="si"]'));
    await p.click('[data-cyc="stanca"]'); await p.waitForTimeout(120);
    await over('riepilogo');
    await p.click('#close'); await p.waitForTimeout(200);
    const S1 = await st(); const sess = S1.sessions[S1.sessions.length - 1];
    sess.ciclo && sess.ciclo.si === true && sess.ciclo.come === 'stanca' ? ok('risposta salvata con la seduta') : ko('seduta ' + JSON.stringify(sess.ciclo));
    S1.ciclo.inizi.some((d) => d <= oggi && (Date.parse(oggi) - Date.parse(d)) / 864e5 < 5) ? ok('il «sì» segna il giorno nel calendario') : ko('calendario ' + S1.ciclo.inizi);

    await go('#/storico/ciclo');
    (await p.$(`[data-cyd="${oggi}"] i`)) ? ok('calendario: puntino sul giorno dell\'allenamento') : ko('puntino allenamento assente');
    const tabOk = await p.evaluate(() => { const n = document.querySelector('.stabs'), a = n.querySelector('[aria-selected="true"]'); return a.offsetLeft >= n.scrollLeft && a.offsetLeft + a.offsetWidth <= n.scrollLeft + n.clientWidth; });
    tabOk ? ok('scheda «Ciclo» tutta visibile nella riga') : ko('scheda Ciclo tagliata');
    await go('#/storico/impostazioni');
    const th = await p.$eval('#theme', (x) => x.scrollWidth <= x.clientWidth + 1);
    th ? ok('Tema: «Automatico» non tagliato') : ko('Tema tagliato');
    // dopo un «No» non si richiede fino a ridosso del prossimo ciclo
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('palestra.v1')); const d = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
      s.ciclo.inizi = [d(6)]; s.ciclo.lung = {}; s.sessions = s.sessions.map((x) => ({ ...x, ciclo: undefined })); s.sessions.push({ id: 'no1', libero: true, chiusa: true, data: d(1), lista: [], esercizi: {}, ciclo: { si: false } }); localStorage.setItem('palestra.v1', JSON.stringify(s)); });
    await p.reload(); await p.waitForTimeout(250);
    await go('#/giorno/B'); await p.click('#start'); await p.waitForTimeout(250);
    await p.fill('.set.cur [data-f=load]', '40').catch(() => {}); await p.fill('.set.cur [data-f=reps]', '8').catch(() => {}); await p.click('#doneSet'); await p.waitForTimeout(120);
    await go('#/riepilogo');
    !(await p.$('.cy-ask')) ? ok('dopo un «No», lontano dal prossimo ciclo: nessuna domanda') : ko('domanda ripetuta');
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('palestra.v1')); s.ciclo.inizi = [new Date(Date.now() - 26 * 864e5).toISOString().slice(0, 10)]; localStorage.setItem('palestra.v1', JSON.stringify(s)); });
    await p.reload(); await p.waitForTimeout(250);
    (await p.$('.cy-ask')) ? ok('a ridosso del prossimo ciclo: la domanda torna') : ko('domanda assente vicino al ciclo');
    await p.click('#close'); await p.waitForTimeout(200);
    // export per Claude: casella, spenta di base
    await go('#/storico/impostazioni');
    const cb = await p.$('#expCy');
    cb && !(await cb.isChecked()) ? ok('export: «Includi i dati del ciclo» spento di base') : ko('casella export');
    for (const s of ['riepilogo', 'peso', 'volume', 'allenamenti']) await go('#/storico/' + s);
    // sesso: uomo nasconde il ciclo, donna lo accende
    await go('#/storico/impostazioni');
    await p.selectOption('#sesso', 'm'); await p.waitForTimeout(150);
    !(await p.$('#cyOn')) && !(await p.$('.stabs a[href="#/storico/ciclo"]')) ? ok('Sesso uomo: niente ciclo') : ko('uomo: ciclo ancora visibile');
    (await st()).ciclo.inizi.length ? ok('i dati del ciclo restano salvati') : ko('dati del ciclo persi');
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('palestra.v1')); s.ciclo.on = false; localStorage.setItem('palestra.v1', JSON.stringify(s)); }); await p.reload(); await p.waitForTimeout(250);
    await p.selectOption('#sesso', 'f'); await p.waitForTimeout(150);
    (await p.getAttribute('#cyOn', 'aria-checked')) === 'true' && (await p.$('.stabs a[href="#/storico/ciclo"]')) ? ok('Sesso donna: ciclo acceso') : ko('donna: ciclo non acceso');
    console.log('  errori JS: ' + (errs.length ? errs.join(' | ') : 'nessuno')); bad += errs.length;
    await p.close();
  }
  await b.close();
  console.log('\nPROBLEMI: ' + bad); process.exit(bad ? 1 : 0);
})();
