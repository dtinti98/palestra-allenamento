// Motore di disegno "stile 4": atleta di profilo con contorni continui (non più segmenti
// a capsula), muscoli con fibre che seguono l'articolazione e attrezzi che non coprono il
// muscolo allenato. Parte dalle stesse pose di exercises.js (sideJoints / lerpPose).
// Per ora copre la vista laterale; gli altri disegni restano a figure3.js.
import { L, sideJoints, lerpPose } from './figure.js';

export const C4 = {
  skin: '#e8c3a3', skinD: '#cf9a76', skinFar: '#cda283', skinFarD: '#b78865', line: '#4a2d1f', lineFar: '#7a5440', def: '#9a6547',
  hair: '#2a211b', shorts: '#343a44', shortsD: '#23282f', shortsFar: '#2b3038',
  shoe: '#f7f4ee', shoeD: '#d9d3c8', shoeFar: '#d8d2c7', sole: '#8e8a84',
  red: '#d9432a', redL: '#ee7a5f', redD: '#7c1c0e', ora: '#f0a136', oraL: '#f8c981', oraD: '#8a5207',
  metal: '#4b5058', metalD: '#2b2f35', metalL: '#a9afb7', floor: '#cfc6b8', ink: '#2a2622', bg: '#fbf8f2',
};

// ---------------- geometria ----------------
const r2 = (n) => Math.round(n * 10) / 10;
const S = (p) => `${r2(p[0])},${r2(p[1])}`;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mv = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const dir = (t) => [Math.sin((t * Math.PI) / 180), Math.cos((t * Math.PI) / 180)];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// curva morbida per i punti dati (Catmull-Rom → Bézier)
function curve(pts, closed = false, k = 1 / 6) {
  const n = pts.length, at = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  let s = '';
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    s += ` C${S(mv(p1, sub(p2, p0), k))} ${S(mv(p2, sub(p3, p1), -k))} ${S(p2)}`;
  }
  return s;
}
const open = (pts) => `M${S(pts[0])}${curve(pts)}`;
const closedPath = (pts) => `M${S(pts[0])}${curve(pts, true)}Z`;
// forma chiusa fra due bordi che partono e arrivano insieme
const between = (e1, e2) => { const b = [...e2].reverse(); return `M${S(e1[0])}${curve(e1)} L${S(b[0])}${curve(b)}Z`; };

// ridistribuisce una curva in n punti equidistanti, così i due bordi di un muscolo si corrispondono
function resample(pts, n = 7) {
  const d = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < 8; j++) {
      const t = j / 8, a = t * t, b = a * t;
      d.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * a + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * b)));
    }
  }
  d.push(pts[pts.length - 1]);
  const acc = [0]; for (let i = 1; i < d.length; i++) acc.push(acc[i - 1] + Math.hypot(...sub(d[i], d[i - 1])));
  return Array.from({ length: n }, (_, i) => {
    const w = (acc[acc.length - 1] * i) / (n - 1); let k = 1; while (k < acc.length - 1 && acc[k] < w) k++;
    return mix(d[k - 1], d[k], clamp((w - acc[k - 1]) / (acc[k] - acc[k - 1] || 1)));
  });
}

// sistema di riferimento di un osso: at(t, o) = punto a frazione t, spostato di o verso il davanti
function bone(a, b, front) {
  const v = sub(b, a), len = Math.hypot(...v), d = unit(v), n = front > 0 ? [-d[1], d[0]] : [d[1], -d[0]];
  return { a, b, d, n, len, at: (t, o = 0) => mv(mv(a, d, len * t), n, o) };
}
// punto sul lato di un'articolazione, lungo la bisettrice delle due normali
const joint = (p, A, B, o) => mv(p, unit([A.n[0] + B.n[0], A.n[1] + B.n[1]]), o);
// arco attorno a un punto fra due direzioni
function arc(c, u, v, r, n, open = 0) { // open = gradi in più a ogni estremità
  let a0 = Math.atan2(u[1], u[0]), da = Math.atan2(v[1], v[0]) - a0;
  while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  a0 += (open * Math.PI) / 180; da -= (2 * open * Math.PI) / 180;
  return Array.from({ length: n }, (_, i) => { const a = a0 + (da * i) / (n - 1); return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; });
}

const fill = (d, c, x = '') => `<path d="${d}" fill="${c}"${x}/>`;
const line = (d, c = C4.def, w = 0.7, op = 0.75) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${op}" stroke-linecap="round" stroke-linejoin="round"/>`;
// sagoma unica: prima tutti i contorni, poi tutti i riempimenti, così le giunzioni spariscono
const merged = (parts, w = 1.1, ink = C4.line) => parts.map(([d]) => `<path d="${d}" fill="${ink}" stroke="${ink}" stroke-width="${w * 2}" stroke-linejoin="round"/>`).join('') +
  parts.map(([d, c]) => fill(d, c)).join('');

// ---------------- muscoli ----------------
// Un muscolo è definito dai suoi due bordi, da origine a inserzione: le fibre sono le curve intermedie.
function muscle(state, e1, e2, { split = [], fibers = 4 } = {}) {
  if (!state) return '';
  const [c, l, k] = state === 1 ? [C4.red, C4.redL, C4.redD] : [C4.ora, C4.oraL, C4.oraD];
  e1 = resample(e1); e2 = resample(e2);
  const row = (t) => e1.map((p, i) => mix(p, e2[i], t));
  let s = fill(between(e1, e2), c, ` stroke="${k}" stroke-width=".9" stroke-linejoin="round"`);
  // luce sulla parte più sporgente
  s += fill(between(row(0.2).slice(1, -1), row(0.42).slice(1, -1)), l, ' fill-opacity=".55"');
  for (let i = 1; i <= fibers; i++) s += line(open(row(i / (fibers + 1))), k, 0.45, 0.5);
  for (const t of split) s += line(open(row(t)), k, 0.95, 0.9);
  return s;
}

// ---------------- parti del corpo ----------------
function legShape(J, s, T) {
  const hip = J.hip, kn = J['knee' + s], an = J['ankle' + s];
  const Th = bone(hip, kn, -1), Sh = bone(kn, an, -1);
  const back = (b) => [-b.n[0], -b.n[1]];
  const glute = arc(hip, back(T), back(Th), 12, 4, 24);
  const front = [Th.at(-0.12, 6.5), Th.at(0.08, 8.8), Th.at(0.3, 9.6), Th.at(0.55, 8.9), Th.at(0.8, 6.8), joint(kn, Th, Sh, 6.3), Sh.at(0.13, 5.3), Sh.at(0.35, 4.7), Sh.at(0.65, 3.6), Sh.at(0.88, 2.9), Sh.at(1.02, 3.1)];
  const rear = [T.at(0.22, 0), T.at(0.2, -8.8), ...glute, Th.at(0.23, -9.4), Th.at(0.34, -8.6), Th.at(0.5, -8.2), Th.at(0.72, -6.4), joint(kn, Th, Sh, -4.9), Sh.at(0.14, -6), Sh.at(0.3, -7.4), Sh.at(0.46, -6.5), Sh.at(0.66, -3.9), Sh.at(0.86, -2.8), Sh.at(1.02, -3.3)];
  return { Th, Sh, front, rear, glute, path: closedPath([...rear, ...[...front].reverse()]) };
}

function shoe(an, toe, far) {
  const f = unit(sub(toe, an)), up = [f[1], -f[0]];
  const p = (x, y) => mv(mv(an, f, x), up, y - 6.6);
  const upper = [p(-6.2, 1.6), p(-6.4, 4.4), p(-4.9, 8.6), p(-0.6, 8), p(3.9, 9), p(7.6, 6.6), p(12.2, 5), p(15.6, 3.6), p(16.6, 1.6)];
  const col = far ? C4.shoeFar : C4.shoe;
  const body = `M${S(upper[0])}${curve(upper)}Z`;
  const sole = `M${S(p(-6.7, 2.1))} L${S(p(16.7, 2.1))} Q${S(p(17.4, 0.2))} ${S(p(15, 0))} L${S(p(-5.6, 0))} Q${S(p(-7.2, 0.3))} ${S(p(-6.7, 2.1))}Z`;
  return `<path d="${body}" fill="${col}" stroke="${C4.line}" stroke-width="1.2" stroke-linejoin="round"/>` +
    (far ? '' : fill(`M${S(p(-6, 2.2))} L${S(p(-5.9, 4.6))} Q${S(p(-2, 5.4))} ${S(p(0.4, 2.2))}Z`, C4.shoeD) +
      line(`M${S(p(4.6, 7.4))} L${S(p(6.4, 5.2))} M${S(p(6.8, 6.4))} L${S(p(8.4, 4.4))} M${S(p(9, 5.6))} L${S(p(10.2, 3.9))}`, C4.sole, 0.8, 1)) +
    `<path d="${sole}" fill="${C4.sole}" stroke="${C4.line}" stroke-width="1" stroke-linejoin="round"/>`;
}

function leg(J, s, T, mus, far) {
  const G = legShape(J, s, T), { Th, Sh, front, rear } = G;
  const skin = far ? C4.skinFar : C4.skin, dark = far ? C4.skinFarD : C4.skinD;
  // ombra lungo il retro di coscia e polpaccio
  const sh = rear.slice(7), inner = sh.map((p, i) => mix(p, [Th.at(0.34, 0), Th.at(0.5, 0), Th.at(0.72, 0), J['knee' + s], Sh.at(0.14, 0), Sh.at(0.3, 0), Sh.at(0.46, 0), Sh.at(0.66, 0), Sh.at(0.86, 0), Sh.at(1.02, 0)][i], 0.42));
  const shade = fill(between(sh, [sh[0], ...inner.slice(1)]), dark, ' fill-opacity=".7"');
  // pantaloncini aderenti: dalla vita a un terzo della coscia
  const hem = 0.4;
  const shorts = [T.at(0.22, 0), T.at(0.2, -8.8), ...G.glute, Th.at(0.23, -9.4), Th.at(0.34, -8.6), Th.at(hem, -8.45), Th.at(hem + 0.03, 0), Th.at(hem, 9.5), Th.at(0.3, 9.6), Th.at(0.08, 8.8), Th.at(-0.1, 7.6), T.at(0.2, 8.9)];
  const base = [
    line(open([Th.at(0.44, -0.6), Th.at(0.66, 0.4), Th.at(0.86, 2.6)])),
    line(open([Th.at(0.7, 5.6), Th.at(0.84, 3), Th.at(0.93, 3.4)])),
    line(open([joint(J['knee' + s], Th, Sh, 3.2), Sh.at(0.07, 2.4), Sh.at(0.12, 3.6)])),
    line(open([Sh.at(0.12, -1.4), Sh.at(0.32, -1), Sh.at(0.5, -2.2), Sh.at(0.62, -3.2)])),
  ].join('');
  return { G, skinPart: [G.path, skin], detail: shade + (far ? '' : base), shorts: fill(`M${S(shorts[0])}${curve(shorts)}Z`, far ? C4.shortsFar : C4.shorts), hem: line(open([Th.at(hem, -7.9), Th.at(hem + 0.03, 0), Th.at(hem, 8.9)]), C4.shortsD, 1.1, 1), shoe: shoe(J['ankle' + s], J['toe' + s], far), muscles: legMuscles(J, s, G, T, mus) };
}

function legMuscles(J, s, G, T, mus) {
  const { Th, Sh, glute } = G, kn = J['knee' + s];
  const inset = (p, k) => mv(p, unit(sub(J.hip, p)), k);
  let o = '';
  o += muscle(mus('quadricipiti'),
    [Th.at(0.1, 7.6), Th.at(0.3, 8.8), Th.at(0.55, 8.1), Th.at(0.78, 6), Th.at(0.94, 5)],
    [Th.at(0.1, 5), Th.at(0.3, 1), Th.at(0.55, 0), Th.at(0.78, 1.2), Th.at(0.94, 4)], { split: [0.45] });
  o += muscle(mus('polpacci'),
    [Sh.at(0, -3.6), Sh.at(0.14, -5.2), Sh.at(0.3, -6.6), Sh.at(0.46, -5.7), Sh.at(0.68, -3.2)],
    [Sh.at(0.01, -1.8), Sh.at(0.14, -0.8), Sh.at(0.3, -0.4), Sh.at(0.46, -1.4), Sh.at(0.68, -2.6)], { split: [0.55] });
  o += muscle(mus('femorali'),
    [Th.at(0.1, -8), Th.at(0.23, -9), Th.at(0.34, -8.3), Th.at(0.5, -7.9), Th.at(0.72, -6.1), joint(kn, Th, Sh, -4.5), Sh.at(0.1, -3.9)],
    [Th.at(0.1, -3), Th.at(0.3, -0.6), Th.at(0.5, 0.5), Th.at(0.72, -0.1), joint(kn, Th, Sh, -1.9), Sh.at(0.1, -3.5)], { split: [0.52], fibers: 5 });
  o += muscle(mus('glutei'),
    [T.at(0.25, -7.4), ...glute.map((p) => inset(p, 0.4)), Th.at(0.23, -8.9), Th.at(0.3, -4.6), Th.at(0.34, -0.6)],
    [T.at(0.25, -7), T.at(0.17, -2.6), T.at(0.05, 0.6), Th.at(0.1, 2.6), Th.at(0.24, 2), Th.at(0.34, -0.4)], { fibers: 5 });
  o += muscle(mus('abduttori'),
    [T.at(0.2, -3.5), T.at(0.12, -3), Th.at(0.02, -1.4), Th.at(0.12, 0.6)], [T.at(0.2, 3.5), T.at(0.1, 3.6), Th.at(0.02, 3), Th.at(0.12, 1.6)], { fibers: 3 });
  return o;
}

function torso(J, mus) {
  const T = bone(J.hip, J.shoulder, 1);
  const hd = dir(J.neckDir ?? 180), hn = [-hd[1], hd[0]];
  const c = mv(mv(J.head, hn, 2.4), hd, 2.4), k = 0.95;
  const H = (x, y) => mv(mv(c, hn, x * k), hd, y * k);
  const front = [T.at(-0.1, 6.5), T.at(0.05, 8.6), T.at(0.2, 8.9), T.at(0.38, 8.8), T.at(0.55, 10), T.at(0.7, 12.4), T.at(0.82, 12.6), T.at(0.94, 10), T.at(1.05, 6.2)];
  const rear = [T.at(1.13, -5.2), T.at(1.02, -8.4), T.at(0.88, -10.8), T.at(0.7, -11.2), T.at(0.52, -10), T.at(0.35, -8.8), T.at(0.2, -8.9), T.at(0.02, -11.3)];
  const path = `M${S(front[0])}${curve(front)} L${S(H(3.4, -8.6))} L${S(H(-7, -4))} ${curve([H(-7, -4), H(-6.9, -9), ...rear])}Z`;
  // ombra: passa con continuità dal dorso (in piedi) al ventre (busto orizzontale)
  const belly = clamp(T.n[1] * 1.3), axis = (t) => T.at(t, 0);
  const strip = (pts, ts, k) => between(pts, pts.map((p, i) => mix(p, axis(ts[i]), i && i < pts.length - 1 ? k : 0)));
  let shade = fill(strip(front.slice(1), [0.05, 0.2, 0.38, 0.55, 0.7, 0.82, 0.94, 1.04], 0.5), C4.skinD, ` fill-opacity="${r2(0.7 * belly)}"`);
  shade += fill(strip(rear.slice(1), [1.02, 0.88, 0.7, 0.52, 0.35, 0.2, 0.02], 0.42), C4.skinD, ` fill-opacity="${r2(0.7 * (1 - belly))}"`);
  // definizione leggera: pettorale, costato, addome, dorsale
  const def = line(open([T.at(0.9, 4), T.at(0.76, 5.4), T.at(0.67, 8.4), T.at(0.67, 11.6)])) +
    line(open([T.at(0.62, 5.6), T.at(0.45, 4.8), T.at(0.22, 5.2)])) +
    line(`M${S(T.at(0.52, 9.4))} L${S(T.at(0.51, 5.6))} M${S(T.at(0.39, 8.4))} L${S(T.at(0.38, 5.2))}`) +
    line(open([T.at(0.8, -1.5), T.at(0.62, -1), T.at(0.46, -4), T.at(0.33, -6.6)])) +
    line(`M${S(T.at(0.64, 1))} L${S(T.at(0.59, 3.6))} M${S(T.at(0.57, 0))} L${S(T.at(0.52, 2.8))}`);
  let m = '';
  m += muscle(mus('dorso'), [T.at(0.87, -9.6), T.at(0.7, -10.6), T.at(0.52, -8.7), T.at(0.38, -7.1), T.at(0.3, -6.6)], [T.at(0.87, -2), T.at(0.7, 0), T.at(0.52, -2), T.at(0.38, -5), T.at(0.3, -6)], { fibers: 5 });
  m += muscle(mus('lombari'), [T.at(0.17, -8.2), T.at(0.35, -8.3), T.at(0.52, -9.5), T.at(0.7, -10.7)], [T.at(0.17, -4), T.at(0.35, -3), T.at(0.52, -5), T.at(0.7, -9.9)], { split: [0.5], fibers: 3 });
  m += muscle(mus('trapezi'), [H(-6.2, -5.4), H(-6.1, -9), T.at(1.13, -4.4), T.at(1.02, -7.8), T.at(0.88, -10.3), T.at(0.64, -10.6)], [H(-5.6, -5.4), H(-3.6, -9), T.at(1.12, 1), T.at(0.98, -1), T.at(0.84, -4), T.at(0.64, -10.3)], { fibers: 4 });
  m += muscle(mus('petto'), [T.at(0.95, 8), T.at(0.82, 11.6), T.at(0.7, 11.4), T.at(0.65, 9)], [T.at(0.93, 2.4), T.at(0.82, 2.6), T.at(0.72, 5), T.at(0.65, 7.8)], { fibers: 4 });
  m += muscle(mus('addome'), [T.at(0.62, 10.2), T.at(0.42, 8), T.at(0.2, 8), T.at(0.04, 7.4)], [T.at(0.62, 5.8), T.at(0.42, 4.6), T.at(0.2, 4.6), T.at(0.04, 6)], { fibers: 2 });
  return { T, H, path, shade, def, muscles: m };
}

function head(H) {
  const face = [H(-1.5, 10.8), H(4, 10), H(7.4, 7), H(8.3, 3.8), H(8, 1.9), H(9.4, -0.6), H(10.4, -2.1), H(8.7, -3.3), H(9, -4.6), H(8.4, -5.4), H(8.7, -6.4), H(7.9, -7.4), H(8, -9.2), H(6.2, -10.6), H(2.6, -9.4), H(-1.6, -6.6), H(-5.6, -5.6), H(-8.4, -2.8), H(-9.3, 1.8), H(-7.4, 7.4)];
  const hair = `M${S(H(6.6, 7.8))} Q${S(H(4.6, 6.4))} ${S(H(2.4, 6.2))} Q${S(H(1.8, 3))} ${S(H(0.9, 1.4))} L${S(H(-1.4, 1.6))} Q${S(H(-3.4, -1.6))} ${S(H(-5.4, -4.6))} Q${S(H(-9, -4))} ${S(H(-9.8, 1.8))} Q${S(H(-9.4, 7.4))} ${S(H(-4.6, 10.6))} Q${S(H(2.4, 13))} ${S(H(6.6, 7.8))}Z`;
  const ear = [H(-0.6, 1.5), H(-2.2, 2.3), H(-3.4, 0.8), H(-2.9, -1.4), H(-1.5, -2.9), H(-0.7, -1.4)];
  return {
    path: closedPath(face),
    detail: fill(`M${S(H(-1.6, -6.4))} Q${S(H(3, -6.8))} ${S(H(7.6, -8.8))} L${S(H(6.2, -10.5))} Q${S(H(2.6, -9.8))} ${S(H(-1.6, -6.4))}Z`, C4.skinD, ' fill-opacity=".75"') +
      fill(hair, C4.hair) +
      `<path d="${closedPath(ear)}" fill="${C4.skin}" stroke="${C4.line}" stroke-width=".8"/>` +
      line(open([H(4.4, 3.9), H(6, 4.3), H(7.6, 4)]), C4.hair, 0.85, 1) +
      line(`M${S(H(6.3, 1.6))} L${S(H(6.4, 0.5))}`, C4.hair, 1.5, 1) +
      line(`M${S(H(6.4, -5.3))} L${S(H(8.4, -5.3))}`, C4.line, 0.8, 0.9),
  };
}

function arm(J, s, mus, far) {
  const sh = J.shoulder, el = J['elbow' + s], ha = J['hand' + s];
  const U = bone(sh, el, -1), F = bone(el, ha, -1);
  const skin = far ? C4.skinFar : C4.skin, dark = far ? C4.skinFarD : C4.skinD;
  const front = [U.at(-0.17, 1.6), U.at(-0.05, 5.4), U.at(0.18, 6.5), U.at(0.38, 5.2), U.at(0.6, 5.5), U.at(0.84, 4.1), joint(el, U, F, 3.7), F.at(0.14, 4.5), F.at(0.34, 4.3), F.at(0.66, 3), F.at(0.98, 2.5)];
  const rear = [U.at(-0.17, -1.6), U.at(-0.05, -5.6), U.at(0.18, -6.6), U.at(0.38, -5.7), U.at(0.58, -5.6), U.at(0.82, -4), joint(el, U, F, -3.8), F.at(0.14, -4), F.at(0.34, -3.8), F.at(0.66, -2.8), F.at(0.98, -2.5)];
  const path = closedPath([...rear, ...[...front].reverse()]);
  const cut = (pts) => pts.map((p, i) => mix(p, [U.at(-0.2, 0), U.at(-0.06, 0), U.at(0.18, 0), U.at(0.38, 0), U.at(0.6, 0), U.at(0.84, 0), el, F.at(0.14, 0), F.at(0.34, 0), F.at(0.66, 0), F.at(0.98, 0)][i], 0.45));
  const shade = fill(between(rear, [rear[0], ...cut(rear).slice(1)]), dark, ' fill-opacity=".7"');
  const def = far ? '' : line(open([U.at(0.05, -5.6), U.at(0.3, -4), U.at(0.5, -0.4), U.at(0.3, 3.6), U.at(0.08, 5.4)])) +
    line(open([U.at(0.5, -0.4), U.at(0.7, 0.2), U.at(0.9, 0.8)])) + line(open([F.at(0.04, 1.6), F.at(0.26, 0.4), F.at(0.6, 0.4)]));
  let m = muscle(mus('bicipiti'), [U.at(0.3, 4.4), U.at(0.46, 4.9), U.at(0.66, 4.6), U.at(0.94, 2.6)], [U.at(0.3, 2.4), U.at(0.46, 0.2), U.at(0.66, 0.2), U.at(0.94, 1.6)], { fibers: 3 });
  m += muscle(mus('tricipiti'), [U.at(0.24, -5.2), U.at(0.42, -5), U.at(0.62, -4.7), U.at(0.92, -2.9)], [U.at(0.24, -3.6), U.at(0.42, -0.8), U.at(0.62, -0.4), U.at(0.92, -2)], { fibers: 3, split: [0.5] });
  m += muscle(mus('avambracci'), [F.at(0.02, 3), F.at(0.18, 3.8), F.at(0.4, 3.4), F.at(0.8, 1.6)], [F.at(0.02, -2.4), F.at(0.18, -3.2), F.at(0.4, -2.9), F.at(0.8, -1.2)], { fibers: 4, split: [0.5] });
  const d = mus('deltoidi'), da = mus('deltoidi-ant') || d, dp = mus('deltoidi-post') || d;
  const tip = U.at(0.52, 0);
  m += muscle(dp, [U.at(-0.17, -1.6), U.at(-0.05, -5), U.at(0.18, -5.7), U.at(0.34, -4), tip], [U.at(-0.17, -1.4), U.at(-0.05, -2), U.at(0.18, -2.2), U.at(0.34, -1.4), tip], { fibers: 2 });
  m += muscle(da, [U.at(-0.17, 1.6), U.at(-0.05, 4.8), U.at(0.18, 5.6), U.at(0.34, 3.8), tip], [U.at(-0.17, 1.4), U.at(-0.05, 2), U.at(0.18, 2.2), U.at(0.34, 1.4), tip], { fibers: 2 });
  m += muscle(d, [U.at(-0.18, -1.4), U.at(-0.05, -2), U.at(0.18, -2.2), U.at(0.34, -1.4), tip], [U.at(-0.18, 1.4), U.at(-0.05, 2), U.at(0.18, 2.2), U.at(0.34, 1.4), tip], { fibers: 3 });
  return { U, F, path, skin, svg: merged([[path, skin], [fist(J, s), skin]], far ? 0.9 : 1.1, far ? C4.lineFar : C4.line) + shade + def + m + (far ? '' : fistLines(J, s)) };
}

// pugno chiuso su un'impugnatura vista di punta (bilanciere): g = centro della presa
const GRIP = 5.2;
export const gripPoint = (J, s = 'N') => mv(J['hand' + s], unit(sub(J['hand' + s], J['elbow' + s])), GRIP);
const hand = (J, s) => { const F = bone(J['elbow' + s], J['hand' + s], -1); return (x, y) => mv(mv(J['hand' + s], F.d, x), F.n, y); };
function fist(J, s) {
  const q = hand(J, s), out = [q(-3, 2.7), q(0, 2.6), q(2.4, 3.9), q(5.8, 4.7), q(8.8, 3.2), q(9.8, 0), q(8.7, -3.5), q(5.4, -4.5), q(2.4, -3.8), q(0, -2.5), q(-3, -2.6)];
  return closedPath(out);
}
function fistLines(J, s) {
  const q = hand(J, s);
  return line(open([q(2.6, -3.6), q(1.9, -1.4), q(2.4, 1.2)]), C4.line, 0.8, 0.75) + line(open([q(8.9, -2.6), q(8.6, 0.6), q(6.8, 2.9)]), C4.line, 0.8, 0.6);
}

// ---------------- attrezzi ----------------
const circ = (c, r, f, st = 'none', w = 0, x = '') => `<circle cx="${r2(c[0])}" cy="${r2(c[1])}" r="${r2(r)}" fill="${f}" stroke="${st}" stroke-width="${w}"${x}/>`;
export const prop4 = {
  // Bilanciere visto di fianco. Il disco lontano è pieno e sta dietro al corpo; quello vicino è solo
  // un contorno trasparente, così non nasconde il muscolo che lavora.
  plateFar: (c, r) => circ(c, r, C4.metal, C4.metalD, 1.3) + circ(c, r * 0.82, 'none', C4.metalL, 0.8, ' stroke-opacity=".55"') + circ(c, r * 0.34, C4.metalD),
  plateNear: (c, r) => circ(c, r, C4.metal, C4.metalD, 1.3, ' fill-opacity=".13"') + circ(c, r * 0.82, 'none', C4.metalD, 0.7, ' stroke-opacity=".45"') +
    circ(c, 2.5, C4.metalL, C4.metalD, 1.1) + circ(c, 0.8, C4.metalD),
};

// ---------------- composizione ----------------
export function drawSide4(P, ex) {
  const J = sideJoints(P);
  const prim = ex.primary || [], sec = ex.secondary || [];
  const mus = (m) => (prim.includes(m) ? 1 : sec.includes(m) ? 2 : 0);
  const B = torso(J, mus), hd = head(B.H);
  const N = leg(J, 'N', B.T, mus), F = leg(J, 'F', B.T, () => 0, true);
  const aN = arm(J, 'N', mus), aF = arm(J, 'F', () => 0, true);
  const waist = line(open([B.T.at(0.19, -8), B.T.at(0.175, 0), B.T.at(0.17, 8.3)]), C4.shortsD, 1.3, 1);
  // la fascia dei pantaloncini copre il bacino, sotto alla coscia
  const pelvis = fill(closedPath([B.T.at(0.2, -8.4), B.T.at(0.02, -10), B.T.at(-0.1, -6), B.T.at(-0.12, 5), B.T.at(0.05, 8.6), B.T.at(0.18, 8.9), B.T.at(0.19, 0)]), C4.shorts);
  const farSide = aF.svg + merged([F.skinPart], 0.9, C4.lineFar) + F.detail + F.shorts + F.hem + F.shoe;
  const body = merged([[B.path, C4.skin], N.skinPart, [hd.path, C4.skin]]) + B.shade + B.def + hd.detail + N.detail + pelvis + N.shorts + N.hem + waist + N.shoe + B.muscles + N.muscles;
  return { J, svg: farSide + body + aN.svg };
}

export function poseSVG4(ex, t) {
  const fig = drawSide4(lerpPose(ex.A, ex.B, t), ex), J = fig.J, fl = ex.floor ?? 190;
  const feet = ['N', 'F'].map((s) => J['ankle' + s]).filter((a) => fl - a[1] < 10);
  const ground = `<line x1="8" y1="${fl}" x2="232" y2="${fl}" stroke="${C4.floor}" stroke-width="2.2" stroke-linecap="round"/>` +
    (feet.length ? `<ellipse cx="${r2(feet.reduce((a, p) => a + p[0], 0) / feet.length + 5)}" cy="${fl + 0.4}" rx="21" ry="1.7" fill="${C4.ink}" fill-opacity=".22"/>` : '');
  return { J, svg: ground + (ex.back4 ? ex.back4(J) : '') + fig.svg + (ex.front4 ? ex.front4(J) : '') };
}

function arrow(pts) {
  const n = pts.length, tip = pts[n - 1], d = unit(sub(tip, pts[n - 2])), nn = [-d[1], d[0]], end = mv(tip, d, -5.5);
  return `<path d="${open([...pts.slice(0, -1), end])}" fill="none" stroke="${C4.ink}" stroke-width="2.4" stroke-linecap="round"/>` +
    `<path d="M${S(tip)} L${S(mv(mv(tip, d, -7.5), nn, 4.4))} Q${S(mv(tip, d, -5.6))} ${S(mv(mv(tip, d, -7.5), nn, -4.4))}Z" fill="${C4.ink}" stroke="${C4.ink}" stroke-width=".8" stroke-linejoin="round"/>`;
}

export function figureSVG4(ex, t = 1, opts = {}) {
  return `<svg viewBox="0 0 240 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${opts.label || ''}"><rect width="240" height="200" fill="${C4.bg}"/>${poseSVG4(ex, t).svg}</svg>`;
}
export function pairSVG4(ex, opts = {}) {
  const A = poseSVG4(ex, 0), B = poseSVG4(ex, 1);
  const badge = (x, n, txt) => `<g font-family="'Public Sans',system-ui,sans-serif" fill="${C4.ink}"><circle cx="${x}" cy="14" r="8" fill="none" stroke="${C4.ink}" stroke-width="1.2"/><text x="${x}" y="17.6" text-anchor="middle" font-size="10" font-weight="700">${n}</text><text x="${x + 13}" y="17.6" font-size="10.5" font-weight="600">${txt}</text></g>`;
  return `<svg viewBox="0 0 480 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${opts.label || ex.title || ''}"><rect width="480" height="200" fill="${C4.bg}"/>` +
    `<g>${A.svg}${(ex.arrows4 ? ex.arrows4(A.J, B.J) : []).map(arrow).join('')}</g><line x1="240" y1="30" x2="240" y2="180" stroke="#e4dccf" stroke-width="1"/><g transform="translate(240,0)">${B.svg}</g>` +
    badge(14, 1, 'Partenza') + badge(254, 2, 'Arrivo') + `</svg>`;
}

// ---------------- esercizi già convertiti ----------------
export const LIB4 = {
  rdl: {
    title: 'Romanian deadlift', primary: ['femorali', 'glutei'], secondary: ['lombari', 'trapezi'],
    A: { hip: [112, 109], torso: 180, neck: 178, footN: [115, 182.2], footF: [107, 182.2], uaN: 10, faN: 14, uaF: 10, faF: 14 },
    B: { hip: [95, 114], torso: 108, neck: 116, footN: [115, 182.2], footF: [107, 182.2], uaN: -16, faN: -18, uaF: -16, faF: -18 },
    back4: (J) => prop4.plateFar(mv(gripPoint(J), [1, -1], 1.4), 15), front4: (J) => prop4.plateNear(gripPoint(J), 15),
    arrows4: (A, B) => {
      const a = gripPoint(A), b = gripPoint(B);
      return [[[a[0] + 24, a[1] - 4], [a[0] + 25.5, (a[1] + b[1]) / 2], [a[0] + 24, b[1] + 2]], [[A.hip[0] - 21, A.hip[1] - 2], [A.hip[0] - 32, A.hip[1] - 2], [A.hip[0] - 43, A.hip[1] - 2]]];
    },
  },
};
