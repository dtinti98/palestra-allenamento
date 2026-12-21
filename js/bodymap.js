// Mappa del corpo, fronte e retro, uomo e donna: i muscoli allenati sono colorati e, volendo, toccabili.
// Il corpo è quello delle figure di fronte in figure4.js, fermo in piedi.
import { C4, BRACCIO, corpo } from './figure4.js';

// opts.sex   'f' = donna, altrimenti uomo
// opts.vista 'fronte' o 'retro' = una figura sola, più grande; senza, le due affiancate
// opts.zone  true = ogni muscolo porta data-mus con la sua chiave di MUSCLES (vedi muscoloAt)
export function bodyMapSVG(primary = [], secondary = [], opts = {}) {
  const sex = opts.sex === 'f' ? 'f' : 'm', mus = (k) => (primary.includes(k) ? 1 : secondary.includes(k) ? 2 : 0);
  const una = (cx, retro) => {
    const punto = (g) => ([x, y]) => [cx + g * x, 6 + y], br = BRACCIO[sex];
    const c = corpo(sex, retro, mus, { punto, braccio: (g) => ({ S: punto(g)(br.S), E: punto(g)(br.E), W: punto(g)(br.W), g: br.g }) }, { zone: opts.zone });
    return c.sotto + c.braccia + (opts.vista ? '' : // con una figura sola l'etichetta la mette la pagina
      `<text x="${cx}" y="195.5" text-anchor="middle" font-size="9.5" font-weight="600" fill="${C4.ink}" font-family="'Public Sans',system-ui,sans-serif">${retro ? 'Retro' : 'Fronte'}</text>`);
  };
  const w = opts.vista ? 120 : 240, body = opts.vista ? una(60, opts.vista === 'retro') : una(64, false) + una(176, true);
  return `<svg viewBox="0 0 ${w} 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Muscoli coinvolti"><rect width="${w}" height="200" fill="${C4.bg}"/>${body}</svg>`;
}

// Muscolo toccato in una mappa con zone: quello sotto il dito o, se il dito cade poco fuori, il più vicino.
// Restituisce la chiave di MUSCLES, o null se il tocco è lontano dal corpo.
const PICCOLI = ['lombari', 'abduttori']; // stretti e circondati da muscoli grandi: hanno un margine in più
const contorni = new WeakMap(); // punti lungo il bordo di ogni muscolo, calcolati al primo tocco
export function muscoloAt(svg, clientX, clientY, raggio = 9) {
  const m = svg.getScreenCTM();
  if (!m) return null;
  const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
  // le zone disegnate dopo stanno sopra: si parte dall'ultima
  const zone = [...svg.querySelectorAll('[data-mus]')].reverse();
  const sotto = zone.find((g) => g.querySelector('path').isPointInFill(p));
  if (!contorni.has(svg)) contorni.set(svg, zone.map((g) => {
    const path = g.querySelector('path'), len = path.getTotalLength();
    return Array.from({ length: 20 }, (_, i) => path.getPointAtLength((len * i) / 20));
  }));
  // dentro un muscolo, solo i piccoli accanto possono vincere, e di poco; fuori, vince il più vicino
  let best = sotto ? sotto.dataset.mus : null, min = sotto ? 3 : raggio;
  if (PICCOLI.includes(best)) return best;
  contorni.get(svg).forEach((punti, i) => {
    const m = zone[i].dataset.mus;
    if (sotto && (!PICCOLI.includes(m) || (m === 'abduttori' && sotto.dataset.mus === 'glutei'))) return;
    for (const q of punti) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < min) { min = d; best = m; } }
  });
  return best;
}
