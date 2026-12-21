// Disegni stile 4: ogni movimento della libreria ha la sua posa, in versione uomo e donna,
// senza numeri rotti, senza articolazioni che saltano durante l'animazione e senza piedi sotto il pavimento.
const path = require('path');
const js = (f) => import('file://' + path.join(__dirname, '../js', f));
(async () => {
  const { LIB, MUSCLES } = await js('exercises.js'), { bodyMapSVG } = await js('bodymap.js'), { figureSVG4, pairSVG4, joints4, lerp4 } = await js('figure4.js');
  const issues = [], bad = (m) => { issues.push(m); console.log('  ✗', m); };
  for (const [k, L] of Object.entries(LIB)) {
    if (!L.d4) { bad(`${k}: manca il disegno in exercises4.js`); continue; }
    for (const sex of ['m', 'f']) for (const s of [pairSVG4(L, { sex }), figureSVG4(L, 0.5, { sex }), figureSVG4(L, 1, { sex, lite: true })]) if (/NaN|undefined|Infinity/.test(s)) bad(`${k} (${sex}): numeri rotti`);
    if (L.d4.view) continue;
    let prev;
    for (let i = 0; i <= 50; i++) {
      const J = joints4(lerp4(L.d4.A, L.d4.B, i / 50));
      for (const j in J) if (Array.isArray(J[j]) && prev && Math.hypot(J[j][0] - prev[j][0], J[j][1] - prev[j][1]) > 6) bad(`${k}: ${j} salta a ${i * 2}%`);
      for (const j of ['ankleN', 'ankleF', 'toeN', 'toeF']) if (J[j][1] > 192) bad(`${k}: ${j} sotto il pavimento`);
      prev = J;
    }
  }
  // mappa del corpo: ogni gruppo muscolare si accende, uomo e donna
  for (const sex of ['m', 'f']) for (const m of Object.keys(MUSCLES)) { const s = bodyMapSVG([m], [], { sex }); if (!s.includes('#d9432a') || /NaN|undefined/.test(s)) bad(`mappa (${sex}): ${m} non si vede`); }
  if (issues.length) { console.log(`${issues.length} problemi`); process.exit(1); }
  console.log(`  ✓ ${Object.keys(LIB).length} disegni, uomo e donna`);
})();
