// Disegni stile 4 degli esercizi cardio. Sono movimenti ciclici: invece di partenza (A) e arrivo (B)
// hanno una funzione at(t) che dà la posa lungo un ciclo intero (t da 0 a 1, poi riparte).
// A e B restano come istantanee (t = 0 e t = tB) per le frecce e per il confronto partenza/arrivo.
// Coordinate come in exercises4.js: riquadro 240x200, pavimento a y=190, atleta rivolto a destra.
import { kit } from './figure4.js';

const { mv, unit, sub, dir, tube, circ, pad, box, line } = kit;
const TAU = Math.PI * 2;
const SOLE = 7.6; // dalla caviglia alla suola con il piede in piano
const pos = (x) => Math.max(0, x);
const r1 = (p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
const cyc = (at, tB = 0.5, more = {}) => ({ at, A: at(0), B: at(tB), tB, loop: true, ...more });

// ---------------- tapis roulant: camminata, camminata in salita, corsa ----------------
// la gamba in appoggio scorre indietro col nastro, quella in volo torna avanti sollevandosi
function treadmill({ slope = 0, run = false }) {
  const S = Math.tan((slope * Math.PI) / 180);
  const cx = 114, DY = 176; // centro del passo e piano del nastro sotto i fianchi
  const deckY = (x) => (S ? 181 - S * (x - 30) : DY); // in salita il nastro si alza davanti, il fondo resta a terra
  const A = run ? 25 : 19, lift = run ? 24 : 9, back = run ? 12 : 3;
  const foot = (ph) => {
    const sw = pos(-Math.sin(ph)); // 0 in appoggio, fino a 1 a metà del volo
    const x = cx + A * Math.cos(ph) - back * sw;
    return [x, deckY(x) - SOLE - lift * sw];
  };
  const at = (t) => {
    const ph = TAU * t;
    // bacino all'altezza che lascia quasi distesa la gamba più lontana dal centro
    const fN = foot(ph), fF = foot(ph + Math.PI), hx = cx - 2, leg = run ? 70.5 : 73.2;
    const reach = (f) => deckY(f[0]) - SOLE - Math.sqrt(leg * leg - (f[0] - hx) ** 2); // con il piede appoggiato sul nastro
    const hy = Math.max(reach(fN), reach(fF)) - (run ? 2 * Math.abs(Math.sin(2 * ph)) : 0);
    const sw = run ? 30 : 17, bend = run ? 92 : 16;
    const ft = (p) => 90 + slope + (run ? 16 : 10) * Math.cos(p) - (run ? 26 : 8) * pos(-Math.sin(p));
    return {
      hip: [hx, hy], torso: run ? 171 : 178 - slope * 0.6, neck: run ? 176 : 180,
      footN: fN, footF: fF, kneeN: 'front', kneeF: 'front', ftN: ft(ph), ftF: ft(ph + Math.PI),
      uaN: -sw * Math.cos(ph), faN: -sw * Math.cos(ph) + bend, uaF: sw * Math.cos(ph), faF: sw * Math.cos(ph) + bend,
    };
  };
  const draw = () => {
    const x0 = 30, x1 = 200, p0 = [x0, deckY(x0)], p1 = [x1, deckY(x1)];
    const d = unit(sub(p1, p0)), n = [-d[1], d[0]];
    const deck = `<path d="M${p0} L${p1} L${mv(p1, n, 9)} L${mv(p0, n, 9)}Z" fill="#4b5058" stroke="#2b2f35" stroke-width="1.3" stroke-linejoin="round"/>` +
      line(`M${mv(p0, n, 1.6)} L${mv(p1, n, 1.6)}`, '#8b9199', 1.2, 0.8) + circ(mv(mv(p0, n, 4.5), d, 4), 3.4, '#a9afb7', '#2b2f35', 1) + circ(mv(mv(p1, n, 4.5), d, -4), 3.4, '#a9afb7', '#2b2f35', 1);
    const legs = tube(mv(p0, n, 9), [x0 + 4, 188.5], 3) + tube(mv(p1, n, 9), [x1 - 6, 188.5], 3);
    const post = [x1 - 6, deckY(x1 - 6)], top = [176, 84];
    return legs + deck + tube(post, top, 4.4) + tube([top[0] + 2, top[1] + 10], [142, 98], 3) + `<rect x="166" y="70" width="26" height="14" rx="3" transform="rotate(-24 179 77)" fill="#40566a" stroke="#26333f" stroke-width="1.3"/>`;
  };
  return cyc(at, 0.5, { back: draw, arr: [run ? ['ankleN', 0, 12, 0.02, 0.45] : ['ankleN', 0, 14, 0.02, 0.45]] });
}

// ---------------- cyclette ----------------
const BIKE_C = [134, 164], BIKE_R = 15;
const pedal = (t, far) => { const a = TAU * t - Math.PI / 2 + (far ? Math.PI : 0); return [BIKE_C[0] + BIKE_R * Math.cos(a), BIKE_C[1] + BIKE_R * Math.sin(a)]; };
const bikeAt = (t) => {
  const ank = (p) => [p[0] - 5, p[1] - 6.5];
  return { hip: [100, 117], torso: 152, neck: 160, footN: ank(pedal(t, false)), footF: ank(pedal(t, true)), kneeN: 'front', kneeF: 'front', ftN: 84, ftF: 84, grN: [160, 97], elbowN: 'down' };
};
const crank = (t, far) => { const p = pedal(t, far); return tube(BIKE_C, p, far ? 2.6 : 3, far ? '#4b5058' : '#8b9199') + tube([p[0] - 6, p[1]], [p[0] + 6, p[1]], 3.2, '#2b2f35'); };
const bike = (J, t) => tube([66, 188.5], [196, 188.5], 3.4) + tube([104, 130], [118, 182], 4) + tube([118, 182], [164, 104], 4.4) + tube([118, 182], [176, 182], 3.4) +
  circ([176, 160], 18, '#40566a', '#26333f', 1.4) + circ([176, 160], 6, '#a9afb7', '#2b2f35', 1) + tube([164, 104], [152, 96], 3) + tube([152, 96], [166, 96], 3.4, '#2b2f35') +
  pad([86, 128], [114, 128], 6.5) + crank(t, true);

// ---------------- ellittica ----------------
const ELL = { c: [118, 162], ax: 19, ay: 6 };
const ellFoot = (t, far) => { const a = TAU * t + (far ? Math.PI : 0); return [ELL.c[0] + ELL.ax * Math.cos(a), ELL.c[1] - ELL.ay * Math.sin(a)]; };
const ELL_P = [182, 136]; // perno delle leve
const lever = (t, far) => mv(ELL_P, dir(198 + (far ? -1 : 1) * 13 * Math.cos(TAU * t)), 58);
const ellAt = (t) => ({ hip: [116, 96], torso: 176, neck: 180, footN: ellFoot(t, false), footF: ellFoot(t, true), kneeN: 'front', kneeF: 'front', ftN: 92, ftF: 92,
  grN: lever(t, false), grF: lever(t, true), elbowN: 'down', elbowF: 'down' });
const plate = (J, far) => { const f = J[far ? 'ankleF' : 'ankleN'], p = [f[0] + 4, f[1] + SOLE + 1]; return tube(p, [196, 176], far ? 2.6 : 3, far ? '#4b5058' : '#8b9199') + pad([p[0] - 14, p[1]], [p[0] + 14, p[1]], 4.5); };
const ellBack = (J, t) => tube([40, 188.5], [206, 188.5], 3.4) + circ([196, 172], 14, '#40566a', '#26333f', 1.4) + tube([190, 186], ELL_P, 4.4) + tube(ELL_P, [196, 70], 4) +
  `<rect x="186" y="58" width="22" height="13" rx="3" transform="rotate(-20 197 64)" fill="#40566a" stroke="#26333f" stroke-width="1.3"/>` + plate(J, true) + tube(ELL_P, J.gripF, 3, '#4b5058');
const ellMid = (J) => plate(J, false);
const ellFront = (J) => tube(ELL_P, J.gripN, 3.2, '#8b9199') + circ(ELL_P, 3, '#a9afb7', '#2b2f35', 1);

// ---------------- vogatore ----------------
const RAIL = 178, HIPY = RAIL - 8 - 11.4, STRETCH = [150, 162];
const rowA = { hip: [102, HIPY], torso: 146, neck: 152, footN: STRETCH, kneeN: 'up', ftN: 142, gap: 6, grN: [166, 146], elbowN: 'down' };
const rowB = { hip: [77, HIPY], torso: 197, neck: 192, footN: STRETCH, kneeN: 'up', ftN: 142, gap: 6, grN: [104, 128], elbowN: 'back' };
const rowBack = (J) => tube([24, 188.5], [24, RAIL + 2], 3) + tube([22, RAIL + 2], [196, RAIL + 2], 4) + tube([188, RAIL + 2], [188, 188.5], 3) +
  circ([196, 156], 22, '#40566a', '#26333f', 1.4) + circ([196, 156], 7, '#a9afb7', '#2b2f35', 1) + tube([158, 176], STRETCH.map((v, i) => v + [6, 6][i]), 3) +
  pad([J.hip[0] - 15, RAIL - 8], [J.hip[0] + 13, RAIL - 8], 6.5) + tube([J.hip[0] - 6, RAIL - 1.5], [J.hip[0] + 6, RAIL - 1.5], 3, '#2b2f35');
const rowMid = (J) => kit.cable(J.gripN, [182, 152]) + tube(mv(J.gripN, [0, 1], -7), mv(J.gripN, [0, 1], 7), 3.6, '#2b2f35');

// ---------------- scale (stair climber) ----------------
// scala mobile: gradini di metallo su un telaio inclinato, carter laterale, colonna con il display e corrimano ai lati
const STEP = (i) => ({ x: 92 + i * 22, top: 178 - i * 15 });
const SLOPE = 15 / 22, cover = (x) => 187 - SLOPE * (x - 104); // bordo alto del carter, sotto le punte dei gradini
const stairs = () => {
  let teeth = 'M88,188.5 V178';
  for (let i = 0; i < 5; i++) { const s = STEP(i); teeth += ` H${s.x + 22} V${s.top - 15}`; }
  teeth += ' H206 V188.5 Z';
  let o = `<rect x="70" y="182.5" width="142" height="7" rx="2" fill="#4b5058" stroke="#2b2f35" stroke-width="1.3"/>`; // basamento
  o += `<path d="${teeth}" fill="#5b616a" stroke="#2b2f35" stroke-width="1.3" stroke-linejoin="round"/>`;
  for (let i = 0; i < 5; i++) { // battistrada zigrinato e alzata più scura
    const s = STEP(i);
    o += line(`M${s.x + 1.5},${s.top + 1.6} H${s.x + 20.5}`, '#a9afb7', 1.4, 0.9) + line(`M${s.x + 3},${s.top + 4} H${s.x + 19}`, '#2b2f35', 0.8, 0.5);
    o += line(`M${s.x + 22},${s.top - 13} V${s.top - 1}`, '#2b2f35', 1.6, 0.6);
  }
  // carter laterale con la feritoia e le viti
  o += `<path d="M100,188.5 L100,${r1([0, cover(100)])[1]} L208,${r1([0, cover(208)])[1]} L208,188.5 Z" fill="#40566a" stroke="#26333f" stroke-width="1.4" stroke-linejoin="round"/>`;
  o += line(`M110,${cover(110) + 6} L200,${cover(200) + 6}`, '#5d7890', 1.4, 0.9) + [130, 168].map((x) => circ([x, cover(x) + 12], 1.4, '#26333f')).join('');
  // colonna, display e corrimano lontano
  o += tube([200, cover(200) + 4], [194, 74], 6, '#8b9199') + `<rect x="181" y="56" width="28" height="17" rx="3" transform="rotate(-22 195 64)" fill="#2b2f35" stroke="#26333f" stroke-width="1.3"/>` +
    `<rect x="186" y="60" width="18" height="9" rx="1.5" transform="rotate(-22 195 64)" fill="#5d7890"/>`;
  o += rail(true);
  return o;
};
// corrimano: dalla colonna verso dietro all'altezza del bacino, poi giù fino al carter
const rail = (far) => { const c = far ? '#4b5058' : '#a9afb7', w = far ? 3 : 3.4, dy = far ? -1.5 : 0; return tube([193, 86 + dy], [158, 96 + dy], w, c) + tube([158, 96 + dy], [146, 99 + dy], w, c) + tube([146, 99 + dy], [146, cover(146) + 2], w, c); };
const stA = { hip: [112, 99], torso: 176, neck: 180, footN: [STEP(1).x + 9, STEP(1).top - SOLE], footF: [STEP(0).x + 9, STEP(0).top - SOLE], kneeN: 'front', kneeF: 'front', ftN: 90, ftF: 90, grN: [152, 97], elbowN: 'down', grF: [150, 96], elbowF: 'down' };
const stB = { ...stA, hip: [114, 91], footN: [STEP(2).x + 9, STEP(2).top - SOLE], footF: [STEP(1).x + 9, STEP(1).top - SOLE] };

// ---------------- salto della corda (di fronte) ----------------
const ropeAt = (t) => {
  const up = (1 - Math.cos(TAU * t)) / 2; // in aria quando la corda passa sotto i piedi
  return { hip: [120, 106 - 9 * up], torso: 180, th: 4 - up * 1.5, sh: -2 + up * 3, ua: 14, fa: 46 };
};
const ropePath = (J, t) => {
  const a = J.gripR, b = J.gripL, hy = (a[1] + b[1]) / 2;
  const apex = 97 - 92 * Math.cos(TAU * t), c = (4 * apex - hy) / 3;
  return `<path d="M${r1(a)} C${r1([a[0] - 16, c])} ${r1([b[0] + 16, c])} ${r1(b)}" fill="none" stroke="#2a2622" stroke-width="1.7" stroke-linecap="round"/>`;
};
const inFront = (t) => { const k = ((t % 1) + 1) % 1; return k > 0.02 && k < 0.5; };
const handles = (J) => ['R', 'L'].map((s) => { const g = J['grip' + s], d = unit(sub(J['grip' + s], J['hand' + s])); return tube(mv(g, d, -4), mv(g, d, 6), 3.6, '#40566a'); }).join('');

export const D4_CARDIO = {
  treadmill_walk: treadmill({}),
  treadmill_incline_walk: treadmill({ slope: 9 }),
  treadmill_run: treadmill({ run: true }),
  stationary_bike: cyc(bikeAt, 0.5, { back: bike, front: (J, t) => crank(t, false), arr: [(a) => { const c = BIKE_C; return [0, 0.55, 1.1, 1.65, 2.2].map((k) => { const g = -Math.PI / 2 + k; return [c[0] + 24 * Math.cos(g), c[1] + 24 * Math.sin(g)]; }); }] }),
  elliptical: cyc(ellAt, 0.5, { back: ellBack, mid: ellMid, front: ellFront, arr: [['ankleN', 0, 24, 0.02, 0.45]] }),
  rowing_machine: { A: rowA, B: rowB, back: rowBack, mid: rowMid, arr: [['hip', 0, 20, 0.05, 0.95]] },
  stair_climber: { A: stA, B: stB, back: stairs, front: () => rail(false), arr: [(a, b) => [[a.ankleN[0] + 22, a.ankleN[1] - 2], [b.ankleN[0] + 18, (a.ankleN[1] + b.ankleN[1]) / 2 - 2], [b.ankleN[0] + 22, b.ankleN[1] - 2]]] },
  jump_rope: { view: 'front', ...cyc(ropeAt, 0.5), back: (J, t) => (inFront(t) ? '' : ropePath(J, t)), front: (J, t) => (inFront(t) ? ropePath(J, t) : '') + handles(J),
    arr: [(a) => [[a.hipJR[0] - 40, 150], [a.hipJR[0] - 40, 138], [a.hipJR[0] - 40, 126]]] },
};
