// Mappa del corpo (fronte e retro) con i muscoli di focus colorati: stesso manichino anatomico
// dei disegni, in versione uomo o donna.
import { C4, BODY, drawFront4 } from './figure4.js';

const pose = (x) => ({ hip: [x, 95], torso: 180, ua: 15, fa: 9, th: 5, sh: -1 });

export function bodyMapSVG(primary = [], secondary = [], opts = {}) {
  const B = BODY[opts.sex === 'f' ? 'f' : 'm'], ex = { primary, secondary, hand: 'open', exact: true };
  const label = (x, txt) => `<text x="${x}" y="194" text-anchor="middle" font-size="10" font-weight="600" fill="${C4.ink}" font-family="'Public Sans',system-ui,sans-serif">${txt}</text>`;
  return `<svg viewBox="0 0 240 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Muscoli coinvolti"><rect width="240" height="200" fill="${C4.bg}"/>` +
    drawFront4(pose(66), ex, B, false).svg + drawFront4(pose(174), ex, B, true).svg + label(66, 'Fronte') + label(174, 'Retro') + '</svg>';
}
