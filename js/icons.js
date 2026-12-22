// Icone a tratto: niente simboli Unicode che su iPhone diventano emoji (▶ ⛓ ⚙).
const ico = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICO_PLAY = ico('<path class="fill" d="M8 5.5v13l10.5-6.5z"/>');
export const ICO_PAUSE = ico('<path d="M9 6v12M15 6v12"/>');
export const ICO_LINK = ico('<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>');
export const ICO_CHECK = ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
