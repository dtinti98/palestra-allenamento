// Motore di disegno "stile 4": atleta (uomo o donna) con contorni continui, muscoli con fibre che
// seguono le articolazioni e attrezzi che non coprono il muscolo allenato.
// Viste: 'side' (di profilo, rivolto a destra), 'front' e 'back'. Le pose stanno in exercises4.js.
export const L4 = { torso: 50, neck: 15, ua: 28, fa: 25, th: 38, sh: 36, ft: 12 };
export const C4 = {
  skin: '#dcd7ce', skinD: '#b3aca0', skinFar: '#b9b3a8', skinFarD: '#9d968b', line: '#4d4943', lineFar: '#7d776e', def: '#8b857a',
  hair: '#c9c3b8', hairL: '#a59e92', pelvis: '#d3cec4', pelvisFar: '#b3ada2',
  shoe: '#cfc9bf', shoeD: '#b3aca0', shoeFar: '#a9a398', sole: '#8b857a',
  red: '#d9432a', redL: '#ee7a5f', redD: '#7c1c0e', ora: '#f0a136', oraL: '#f8c981', oraD: '#8a5207',
  rest: '#cbc5ba', restL: '#d9d4ca', restD: '#8a8479', restFar: '#aca69a', restFarD: '#857f74',
  metal: '#4b5058', metalD: '#2b2f35', metalL: '#a9afb7', steel: '#8b9199', pad: '#40566a', padL: '#5d7890', padD: '#26333f', wood: '#c2b39c',
  floor: '#cfc6b8', ink: '#2a2622', bg: '#fbf8f2',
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
  while (da > 0.35 * Math.PI) da -= 2 * Math.PI; while (da < -1.65 * Math.PI) da += 2 * Math.PI;
  a0 += (open * Math.PI) / 180; da = Math.min(da - (2 * open * Math.PI) / 180, -0.2);
  return Array.from({ length: n }, (_, i) => { const a = a0 + (da * i) / (n - 1); return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; });
}

const fill = (d, c, x = '') => `<path d="${d}" fill="${c}"${x}/>`;
const line = (d, c = C4.def, w = 0.7, op = 0.75) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${op}" stroke-linecap="round" stroke-linejoin="round"/>`;
const circ = (c, r, f, st = 'none', w = 0, x = '') => `<circle cx="${r2(c[0])}" cy="${r2(c[1])}" r="${r2(r)}" fill="${f}" stroke="${st}" stroke-width="${w}"${x}/>`;
// sagoma unica: prima tutti i contorni, poi tutti i riempimenti, così le giunzioni spariscono
const merged = (parts, w = 1.1, ink = C4.line) => parts.map(([d]) => `<path d="${d}" fill="${ink}" stroke="${ink}" stroke-width="${w * 2}" stroke-linejoin="round"/>`).join('') +
  parts.map(([d, c]) => fill(d, c)).join('');
// segmento con contorno solo sui lati indicati (niente linea dove si attacca al resto del corpo)
const seg = (path, lines, color, far) => lines.map((l) => `<path d="${open(l)}" fill="none" stroke="${far ? C4.lineFar : C4.line}" stroke-width="${far ? 1.8 : 2.2}" stroke-linecap="round" stroke-linejoin="round"/>`).join('') + fill(path, color);

// ---------------- corporature ----------------
// Stesso scheletro per uomo e donna, così pose e attrezzi valgono per entrambi; cambiano i volumi.
export const BODY = {
  m: {
    ua: 1, fa: 1, th: 1, sh: 1, glute: 12, head: 0.95, neck: 0, sw: 19, hw: 9.5, fArm: 1, fLeg: 1,
    front: [[-0.1, 6.5], [0.05, 8.6], [0.2, 8.9], [0.38, 8.8], [0.55, 10], [0.7, 12.4], [0.82, 12.6], [0.94, 10], [1.05, 6.2]],
    rear: [[1.13, -5.2], [1.02, -8.4], [0.88, -10.8], [0.7, -11.2], [0.52, -10], [0.35, -8.8], [0.2, -8.9], [0.02, -11.3]],
    half: [[-0.06, 13.4], [0.08, 12.6], [0.28, 11.2], [0.48, 13], [0.66, 16], [0.8, 18], [0.92, 19.5], [1.0, 15], [1.07, 8.2], [1.16, 5.3], [1.3, 5]],
  },
  f: {
    ua: 0.83, fa: 0.85, th: 0.99, sh: 0.92, glute: 12.5, head: 0.91, neck: 0.9, sw: 15.6, hw: 10.3, fArm: 0.8, fLeg: 1,
    front: [[-0.1, 6.3], [0.05, 8.1], [0.2, 7.9], [0.38, 6.9], [0.52, 7.7], [0.64, 11.2], [0.74, 13], [0.85, 10.4], [0.95, 7.6], [1.05, 5]],
    rear: [[1.13, -4.3], [1.02, -6.8], [0.88, -8.9], [0.7, -9.1], [0.52, -7.7], [0.35, -6.9], [0.2, -8.2], [0.02, -11.6]],
    half: [[-0.06, 14], [0.08, 12.9], [0.28, 8.7], [0.48, 9.8], [0.66, 13], [0.78, 14.4], [0.92, 15.6], [1.0, 12.4], [1.07, 6.8], [1.16, 4.4], [1.3, 4.2]],
  },
};

// ---------------- muscoli ----------------
// Un muscolo è definito dai suoi due bordi, da origine a inserzione: le fibre sono le curve intermedie.
let LITE = false; // miniature della libreria: muscoli senza fibre, disegno molto più leggero
// mappa toccabile: con ZONE attivo ogni muscolo è un gruppo con data-mus = chiave di MUSCLES.
// Di fronte tricipiti e dorsali sono strisce sottili: si colorano ma si toccano solo da dietro.
const SOLO_RETRO = ['tricipiti', 'dorso'];
let ZONE = false, chiave = '';
function muscle(state, e1, e2, opts) {
  const s = muscleSVG(state, e1, e2, opts);
  return ZONE === 'retro' || (ZONE && !SOLO_RETRO.includes(chiave)) ? `<g data-mus="${chiave}">${s}</g>` : s;
}
function muscleSVG(state, e1, e2, { split = [], fibers = 4 } = {}) {
  if (state < 0) return fill(between(e1, e2), C4.restFar, ` stroke="${C4.restFarD}" stroke-width=".6" stroke-linejoin="round"`);
  const [c, l, k] = state === 1 ? [C4.red, C4.redL, C4.redD] : state === 2 ? [C4.ora, C4.oraL, C4.oraD] : [C4.rest, C4.restL, C4.restD];
  if (LITE) return fill(between(e1, e2), c, ` stroke="${k}" stroke-width="${state ? 0.9 : 0.65}" stroke-linejoin="round"`);
  if (!state) fibers = Math.min(2, fibers);
  e1 = resample(e1); e2 = resample(e2);
  const row = (t) => e1.map((p, i) => mix(p, e2[i], t));
  let s = fill(between(e1, e2), c, ` stroke="${k}" stroke-width="${state ? 0.9 : 0.65}" stroke-linejoin="round"`);
  // luce sulla parte più sporgente
  s += fill(between(row(0.2).slice(1, -1), row(0.42).slice(1, -1)), l, ' fill-opacity=".55"');
  for (let i = 1; i <= fibers; i++) s += line(open(row(i / (fibers + 1))), k, 0.45, 0.5);
  for (const t of split) s += line(open(row(t)), k, state ? 0.95 : 0.6, 0.9);
  return s;
}


// ---------------- articolazioni ----------------
const COPY = { gr: 'gr', ha: 'ha', hand: 'hand', el: 'el', ua: 'ua', fa: 'fa', uaScale: 'uaScale', faScale: 'faScale', elbow: 'elbow', knee: 'knee', ft: 'ft', kn: 'kn', thScale: 'thScale', shScale: 'shScale' };
// Il lato lontano, se non indicato, segue quello vicino: braccia sovrapposte, gambe appena sfalsate.
function fullPose(P) {
  const o = { ...P };
  const armGiven = ['handF', 'uaF', 'elF', 'grF'].some((k) => k in P);
  const legGiven = ['footF', 'thF', 'knF'].some((k) => k in P);
  for (const k of Object.keys(COPY)) {
    const isArm = ['hand', 'el', 'ua', 'fa', 'uaScale', 'faScale', 'elbow', 'gr', 'ha'].includes(k);
    if (P[k + 'N'] !== undefined && P[k + 'F'] === undefined && !((isArm && armGiven && k !== 'elbow') || (!isArm && legGiven && k !== 'knee' && k !== 'ft'))) o[k + 'F'] = P[k + 'N'];
  }
  if (!legGiven) {
    const g = P.gap ?? 7;
    if (P.footN) o.footF = [P.footN[0] - g, P.footN[1]];
    else if (P.thN !== undefined) { o.thF = P.thN - 3; o.shF = P.shN - 3; }
  }
  return o;
}
function ik(a, t, l1, l2, bend) {
  let d = Math.hypot(t[0] - a[0], t[1] - a[1]);
  const u = unit(sub(t, a)); d = Math.min(d, l1 + l2 - 0.05);
  const al = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const rot = (g) => [u[0] * Math.cos(g) - u[1] * Math.sin(g), u[0] * Math.sin(g) + u[1] * Math.cos(g)];
  const c1 = mv(a, rot(al), l1), c2 = mv(a, rot(-al), l1);
  if (bend === 'cw') return [c1, mv(a, u, d)]; // stesso lato per tutto il movimento
  if (bend === 'ccw') return [c2, mv(a, u, d)];
  const score = { front: (p) => p[0], back: (p) => -p[0], down: (p) => p[1], up: (p) => -p[1] }[bend];
  return [score(c1) >= score(c2) ? c1 : c2, mv(a, u, d)];
}
export function joints4(P0) {
  const P = fullPose(P0), J = { hip: P.hip };
  J.shoulder = mv(P.hip, dir(P.torso), L4.torso);
  J.neckDir = P.neck ?? P.torso;
  J.head = mv(J.shoulder, dir(J.neckDir), L4.neck);
  for (const s of ['N', 'F']) {
    if (P.rack) { // bilanciere sulle spalle: dietro (squat) o davanti (front squat)
      const T = bone(P.hip, J.shoulder, 1), bk = P.rack === 'back', bar = bk ? T.at(1.0, -11.6) : T.at(1.0, 11);
      J.bar = bar;
      if (bk) [J['elbow' + s], J['hand' + s]] = ik(J.shoulder, mv(bar, T.d, -5.2), L4.ua, L4.fa, 'down');
      else { J['elbow' + s] = mv(J.shoulder, dir(P.torso - 180 + 82), 27); J['hand' + s] = mv(bar, T.n, 5.6); }
    } else if (P['gr' + s]) { // presa: il centro del pugno sta nel punto indicato
      const [e, g] = ik(J.shoulder, P['gr' + s], L4.ua, L4.fa + GRIP, P['elbow' + s] || 'down');
      J['elbow' + s] = e; J['hand' + s] = mv(e, unit(sub(g, e)), L4.fa);
    } else if (P['el' + s]) { J['elbow' + s] = P['el' + s]; J['hand' + s] = P['hand' + s]; }
    else if (P['hand' + s]) [J['elbow' + s], J['hand' + s]] = ik(J.shoulder, P['hand' + s], L4.ua * (P['uaScale' + s] ?? 1), L4.fa * (P['faScale' + s] ?? 1), P['elbow' + s] || 'down');
    else {
      J['elbow' + s] = mv(J.shoulder, dir(P['ua' + s]), L4.ua * (P['uaScale' + s] ?? 1));
      J['hand' + s] = mv(J['elbow' + s], dir(P['fa' + s]), L4.fa * (P['faScale' + s] ?? 1));
    }
    if (P['kn' + s]) { J['knee' + s] = P['kn' + s]; J['ankle' + s] = P['foot' + s]; }
    else if (P['foot' + s]) [J['knee' + s], J['ankle' + s]] = ik(P.hip, P['foot' + s], L4.th * (P['thScale' + s] ?? 1), L4.sh * (P['shScale' + s] ?? 1), P['knee' + s] || 'front');
    else {
      J['knee' + s] = mv(P.hip, dir(P['th' + s]), L4.th * (P['thScale' + s] ?? 1));
      J['ankle' + s] = mv(J['knee' + s], dir(P['sh' + s]), L4.sh * (P['shScale' + s] ?? 1));
    }
    J['toe' + s] = mv(J['ankle' + s], dir(P['ft' + s] ?? 90), L4.ft);
  }
  if (P.anchor) {
    const [j, at] = P.anchor, d = sub(at, J[j]);
    for (const k of Object.keys(J)) if (Array.isArray(J[k])) J[k] = [J[k][0] + d[0], J[k][1] + d[1]];
  }
  for (const s of ['N', 'F']) {
    J['hd' + s] = P['ha' + s] !== undefined ? dir(P['ha' + s]) : unit(sub(J['hand' + s], J['elbow' + s]));
    J['grip' + s] = mv(J['hand' + s], J['hd' + s], GRIP);
  }
  return J;
}
const GRIP = 5.2; // distanza fra polso e centro della presa

// ---------------- profilo: gamba ----------------
function shoe(an, toe, far) {
  const f = unit(sub(toe, an)), up = [f[1], -f[0]];
  const p = (x, y) => mv(mv(an, f, x), up, y - 6.6);
  const upper = [p(-6.2, 1.6), p(-6.4, 4.4), p(-4.9, 8.6), p(-0.6, 8), p(3.9, 9), p(7.6, 6.6), p(12.2, 5), p(15.6, 3.6), p(16.6, 1.6)];
  const col = far ? C4.shoeFar : C4.shoe, ink = far ? C4.lineFar : C4.line;
  const sole = `M${S(p(-6.7, 2.1))} L${S(p(16.7, 2.1))} Q${S(p(17.4, 0.2))} ${S(p(15, 0))} L${S(p(-5.6, 0))} Q${S(p(-7.2, 0.3))} ${S(p(-6.7, 2.1))}Z`;
  return `<path d="M${S(upper[0])}${curve(upper)}Z" fill="${col}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>` +
    (far ? '' : fill(`M${S(p(-6, 2.2))} L${S(p(-5.9, 4.6))} Q${S(p(-2, 5.4))} ${S(p(0.4, 2.2))}Z`, C4.shoeD) +
      line(`M${S(p(4.6, 7.4))} L${S(p(6.4, 5.2))} M${S(p(6.8, 6.4))} L${S(p(8.4, 4.4))} M${S(p(9, 5.6))} L${S(p(10.2, 3.9))}`, C4.sole, 0.8, 1)) +
    `<path d="${sole}" fill="${C4.sole}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>`;
}

function leg(J, s, T, mus, B, far) {
  const kn = J['knee' + s], an = J['ankle' + s];
  const Th = bone(J.hip, kn, -1), Sh = bone(kn, an, -1), a = B.th, c = B.sh;
  const skin = far ? C4.skinFar : C4.skin, dark = far ? C4.skinFarD : C4.skinD;
  const neg = (b) => [-b.n[0], -b.n[1]];
  const glute = arc(J.hip, neg(T), neg(Th), B.glute, 5, 24);
  const th = (l) => l.map(([t, o]) => Th.at(t, o * a)), sh = (l) => l.map(([t, o]) => Sh.at(t, o * c));
  // stinco e ginocchio
  const shR = sh([[0, -4.9], [0.14, -6], [0.3, -7.4], [0.46, -6.5], [0.66, -3.9], [0.86, -2.8], [1.02, -3.3]]);
  const shF = [Sh.at(-0.03, 5.8), ...sh([[0.06, 5.9], [0.14, 5.3], [0.35, 4.7], [0.65, 3.6], [0.88, 2.9], [1.02, 3.1]])];
  const flex = clamp(1 - (Th.d[0] * Sh.d[0] + Th.d[1] * Sh.d[1])); // 0 = gamba tesa
  const cap = mv(kn, unit([Th.n[0] + Sh.n[0] + 1e-6, Th.n[1] + Sh.n[1]]), 0.5 + 1.1 * flex);
  const shin = circ(cap, 5.9 * a + 1.1, far ? C4.lineFar : C4.line) + seg(closedPath([...shR, ...[...shF].reverse()]), [shR, shF], skin, far) + circ(cap, 5.9 * a, skin);
  const shIn = shR.map((p, i) => mix(p, Sh.at([0, 0.14, 0.3, 0.46, 0.66, 0.86, 1.02][i]), i ? 0.42 : 0));
  let o = shin + fill(between(shR, shIn), dark, ' fill-opacity=".7"');
  o += muscle(mus('polpacci'), sh([[0, -3.8], [0.14, -5.6], [0.3, -7.1], [0.46, -6.2], [0.7, -3.4]]), sh([[0.01, -1], [0.14, 0], [0.3, 0.4], [0.46, -0.8], [0.7, -3]]), { split: [0.55] });
  o += shoe(an, J['toe' + s], far);
  // coscia e gluteo
  const thB = th([[0.23, -9.4], [0.34, -8.6], [0.5, -8.2], [0.72, -6.6], [0.9, -5.3], [1.0, -4.9]]);
  const waist = T.at(0.2, B.rear[6][1]);
  const thR = [waist, ...glute, ...thB];
  const thF = th([[0.08, 8.8], [0.3, 9.6], [0.55, 8.9], [0.8, 6.9], [0.97, 6]]);
  o += seg(closedPath([T.at(0.21, 0), ...thR, Th.at(1.09, 0), ...[...thF].reverse(), T.at(0.12, 7 * a)]), [thR, thF], skin, far);
  o += fill(between(thB, thB.map((p, i) => mix(p, Th.at([0.23, 0.34, 0.5, 0.72, 0.9, 1][i]), i && i < 5 ? 0.42 : 0))), dark, ' fill-opacity=".7"');
  if (!far) o += line(open([Th.at(0.97, 2.6), Th.at(1.03, 1.6), Th.at(1.06, 3)]));
  const hem = 0.4;
  const pelvis = [T.at(0.22, 0), waist, ...glute, ...th([[0.23, -9.4], [0.34, -8.6], [hem, -8.45], [hem + 0.03, 0], [hem, 9.4], [0.3, 9.6], [0.08, 8.8]]), T.at(0.12, 7 * a), T.at(0.2, B.front[2][1])];
  o += fill(`M${S(pelvis[0])}${curve(pelvis)}Z`, far ? C4.pelvisFar : C4.pelvis);
  {
    const inset = (p, k) => mv(p, unit(sub(J.hip, p)), k);
    o += muscle(mus('quadricipiti'), th([[0.1, 8.3], [0.3, 9.1], [0.55, 8.4], [0.78, 6.6], [0.95, 5.4]]), th([[0.1, 5], [0.3, 0.6], [0.55, -0.6], [0.78, 0.8], [0.95, 4]]), { split: [0.45] });
    o += muscle(mus('femorali'), [...th([[0.1, -8], [0.23, -9], [0.34, -8.3], [0.5, -7.9], [0.72, -6.3]]), Th.at(1, -4.6), Sh.at(0.1, -3.9)], [...th([[0.1, -3], [0.3, -0.6], [0.5, 0.5], [0.72, -0.1]]), Th.at(1, -1.9), Sh.at(0.1, -3.5)], { split: [0.52], fibers: 5 });
    o += muscle(mus('glutei'), [T.at(0.25, B.rear[5][1] + 1.2), ...glute.map((p) => inset(p, 0.4)), ...th([[0.23, -8.9], [0.3, -4.6], [0.34, -0.6]])],
      [T.at(0.25, B.rear[5][1] + 1.6), T.at(0.17, -2.6), T.at(0.05, 0.6), ...th([[0.1, 2.6], [0.24, 2], [0.34, -0.4]])], { fibers: 5 });
    o += muscle(mus('abduttori'), [T.at(0.24, -4.5), T.at(0.12, -4.6), Th.at(0.04, -3), Th.at(0.18, 0.4)], [T.at(0.24, 3), T.at(0.12, 3.8), Th.at(0.04, 3.4), Th.at(0.18, 1)], { fibers: 3 });
  }
  return o;
}

// ---------------- profilo: busto e testa ----------------
function torso(J, mus, B) {
  const T = bone(J.hip, J.shoulder, 1), at = (l) => l.map(([t, o]) => T.at(t, o));
  const hd = dir(J.neckDir), hn = [-hd[1], hd[0]], k = B.head;
  const c = mv(mv(J.head, hn, 2.4), hd, 2.4 - (0.95 - k) * 12);
  const H = (x, y) => mv(mv(c, hn, x * k), hd, y * k);
  const f = B.front, r = B.rear, F = (t, d = 0) => { // bordo anteriore a frazione t
    for (let i = 1; i < f.length; i++) if (t <= f[i][0]) return T.at(t, f[i - 1][1] + ((f[i][1] - f[i - 1][1]) * (t - f[i - 1][0])) / (f[i][0] - f[i - 1][0]) + d);
    return T.at(t, f[f.length - 1][1] + d);
  }, R = (t, d = 0) => { for (let i = 1; i < r.length; i++) if (t >= r[i][0]) return T.at(t, r[i][1] + ((r[i - 1][1] - r[i][1]) * (t - r[i][0])) / (r[i - 1][0] - r[i][0]) + d); return T.at(t, r[r.length - 1][1] + d); };
  const front = at(f), rear = at(r);
  const path = `M${S(front[0])}${curve(front)} L${S(H(3.4 - B.neck, -8.6))} L${S(H(-7 + B.neck, -4))} ${curve([H(-7 + B.neck, -4), H(-6.9 + B.neck, -9), ...rear])}Z`;
  const belly = clamp(T.n[1] * 1.3);
  const strip = (pts, ts, q) => between(pts, pts.map((p, i) => mix(p, T.at(ts[i]), i && i < pts.length - 1 ? q : 0)));
  let shade = belly > 0.02 ? fill(strip(front.slice(1), f.slice(1).map((x) => x[0]), 0.5), C4.skinD, ` fill-opacity="${r2(0.7 * belly)}"`) : '';
  if (belly < 0.98) shade += fill(strip(rear.slice(1), r.slice(1).map((x) => x[0]), 0.42), C4.skinD, ` fill-opacity="${r2(0.7 * (1 - belly))}"`);
  const fem = B === BODY.f;
  const def = line(`M${S(T.at(0.64, 1.6))} L${S(T.at(0.6, 3.6))} M${S(T.at(0.57, 1))} L${S(T.at(0.53, 3))}`);
  let m = '';
  m += muscle(mus('dorso'), [R(0.87, 0.6), R(0.7, 0.6), R(0.52, 0.6), R(0.38, 0.7), R(0.28, 1.2)], [T.at(0.87, -2), T.at(0.7, 1), T.at(0.52, -1.4), T.at(0.38, -4.2), R(0.28, 2.2)], { fibers: 5 });
  m += muscle(mus('lombari'), [R(0.17, 0.6), R(0.35, 0.5), R(0.52, 0.5), R(0.7, 0.5)], [R(0.17, 5), R(0.35, 5.6), R(0.52, 5), R(0.7, 1.2)], { split: [0.5], fibers: 3 });
  m += muscle(mus('trapezi'), [H(-6.2 + B.neck, -5.4), H(-6.1 + B.neck, -9), R(1.13, 0.7), R(1.02, 0.6), R(0.88, 0.5), R(0.64, 0.5)], [H(-5.6 + B.neck, -5.4), H(-3.6 + B.neck, -9), T.at(1.12, 1), T.at(0.98, -1), R(0.84, 6.4), R(0.64, 0.9)], { fibers: 4 });
  m += muscle(mus('petto'), fem ? [F(0.97, -0.6), F(0.88, -0.6), F(0.78, -0.5), F(0.69, -0.8)] : [F(0.97, -0.8), F(0.84, -0.5), F(0.72, -0.5), F(0.65, -1.4)], [T.at(0.95, 1.4), T.at(0.85, 1.4), T.at(0.75, 4), T.at(fem ? 0.69 : 0.65, 8.4)], { fibers: 4 });
  m += muscle(mus('addome'), [F(0.62, -0.5), F(0.42, -0.5), F(0.24, -0.5), F(0.06, -0.8)], [F(0.62, -5.4), F(0.42, -5.6), F(0.24, -5.4), F(0.06, -2)], { fibers: 2 });
  if (mus('addome')) m += muscle(mus('addome'), [T.at(0.6, 3.4), T.at(0.42, 1.8), T.at(0.22, 1.8)], [T.at(0.6, 1), T.at(0.42, -3.6), T.at(0.22, -4.2)], { fibers: 3 });
  return { T, H, hd, hn, path, inner: shade + def + m };
}

function headSide(X, B) {
  const { H, hn, hd } = X, fem = B === BODY.f;
  const face = fem
    ? [H(-1.5, 10.8), H(4, 10), H(7.3, 7), H(8.2, 4), H(7.8, 1.8), H(9, -0.8), H(9.7, -2), H(8.3, -3.2), H(8.9, -4.4), H(8.2, -5.3), H(8.6, -6.3), H(7.4, -7.4), H(7.4, -9), H(5.6, -10.1), H(2.4, -8.9), H(-1.8, -6.4), H(-5.6, -5.6), H(-8.4, -2.8), H(-9.3, 1.8), H(-7.4, 7.4)]
    : [H(-1.5, 10.8), H(4, 10), H(7.4, 7), H(8.3, 3.8), H(8, 1.9), H(9.4, -0.6), H(10.4, -2.1), H(8.7, -3.3), H(9, -4.6), H(8.4, -5.4), H(8.7, -6.4), H(7.9, -7.4), H(8, -9.2), H(6.2, -10.6), H(2.6, -9.4), H(-1.6, -6.6), H(-5.6, -5.6), H(-8.4, -2.8), H(-9.3, 1.8), H(-7.4, 7.4)];
  const hair = fem
    ? `M${S(H(7.2, 7.4))} Q${S(H(4.4, 6.6))} ${S(H(2, 4.2))} Q${S(H(0.6, 2.6))} ${S(H(-0.6, 2.2))} Q${S(H(-3.4, 0))} ${S(H(-4.6, -4.2))} Q${S(H(-7.6, -5.6))} ${S(H(-8.8, -3.4))} Q${S(H(-10.8, 2.6))} ${S(H(-8.2, 7.6))} Q${S(H(-4.6, 12.4))} ${S(H(1, 11.9))} Q${S(H(5.6, 11.4))} ${S(H(7.2, 7.4))}Z`
    : `M${S(H(6.6, 7.8))} Q${S(H(4.6, 6.4))} ${S(H(2.4, 6.2))} Q${S(H(1.8, 3))} ${S(H(0.9, 1.4))} L${S(H(-1.4, 1.6))} Q${S(H(-3.4, -1.6))} ${S(H(-5.4, -4.6))} Q${S(H(-9, -4))} ${S(H(-9.8, 1.8))} Q${S(H(-9.4, 7.4))} ${S(H(-4.6, 10.6))} Q${S(H(2.4, 13))} ${S(H(6.6, 7.8))}Z`;
  const ear = [H(-0.6, 1.5), H(-2.2, 2.3), H(-3.4, 0.8), H(-2.9, -1.4), H(-1.5, -2.9), H(-0.7, -1.4)];
  let tail = '';
  if (fem) { // coda: segue la gravità, ma non attraversa testa o panca
    const up = clamp(-hn[1]), down = clamp(hn[1]), free = 1 - Math.abs(hn[1]);
    const d = unit([-hn[0] * 0.45 + hd[0] * (up - down) + 0.001, free * 1.1 - hn[1] * 0.45 + hd[1] * (up - down)]);
    const p0 = H(-7.6, 6.6), n = [-d[1], d[0]], q = (x, y) => mv(mv(p0, d, x), n, y);
    const side = Math.sign(n[0] * hn[0] + n[1] * hn[1]) || 1;
    const t = [q(-2.4, 0), q(0, 2.4), q(6, 3.4 - side * 0.6), q(12, 2.2 - side * 1.2), q(17.5, -side * 2), q(12, -2.4 - side * 1.2), q(6, -3 - side * 0.6), q(0, -2.4)];
    tail = `<path d="${closedPath(t)}" fill="${C4.hair}" stroke="${C4.line}" stroke-width="1"/>` + line(open([q(1, 0.4), q(7, 0.4 - side * 0.6), q(14, -side * 1.4)]), C4.hairL, 0.8, 0.9);
  }
  return {
    path: closedPath(face), tail,
    inner: fill(hair, C4.hair) + line(open(ear), C4.def, 0.7, 0.8) + line(open([H(4.6, 2.6), H(6.4, 2.2), H(7.6, 2.8)]), C4.def, 0.7, 0.8) + line(open([H(6.4, -5.2), H(8.3, -5.3)]), C4.def, 0.7, 0.8),
  };
}

// ---------------- mani ----------------
function handShape(J, s, kind, hd) {
  const w = J['hand' + s], F = bone(w, mv(w, J['hd' + s], 10), -1), q = (x, y) => mv(mv(w, F.d, x), F.n, y);
  if (kind === 'flat') { // palmo a terra o su un piano
    const f = dir(hd ?? 90), up = [f[1], -f[0]], p = (x, y) => mv(mv(w, f, x), up, y);
    return { path: closedPath([p(-3.2, 1.2), p(-3.4, -2.4), p(1, -3.6), p(7, -3.6), p(11.6, -3.1), p(11.4, -1.4), p(6.6, -0.2), p(3.4, 2.4), p(0.6, 3.4)]), lines: line(open([p(4, -1.6), p(8, -2.2), p(11, -2.4)]), C4.line, 0.7, 0.6) };
  }
  if (kind === 'open') return { path: closedPath([q(-3, 2.6), q(1, 3), q(5, 3.4), q(9, 2.6), q(12.6, 0.8), q(12.2, -1.2), q(8, -2.6), q(3, -3.2), q(-3, -2.6)]), lines: line(open([q(2, 2.6), q(5, 1.6), q(7.6, 1.8)]), C4.line, 0.7, 0.6) };
  return {
    path: closedPath([q(-3, 2.7), q(0, 2.6), q(2.4, 3.9), q(5.8, 4.7), q(8.8, 3.2), q(9.8, 0), q(8.7, -3.5), q(5.4, -4.5), q(2.4, -3.8), q(0, -2.5), q(-3, -2.6)]),
    lines: line(open([q(2.6, -3.6), q(1.9, -1.4), q(2.4, 1.2)]), C4.line, 0.8, 0.75) + line(open([q(8.9, -2.6), q(8.6, 0.6), q(6.8, 2.9)]), C4.line, 0.8, 0.6),
  };
}

// ---------------- profilo: braccio ----------------
function arm(J, s, mus, B, ex, far) {
  const sh = J.shoulder, el = J['elbow' + s], ha = J['hand' + s];
  const U = bone(sh, el, -1), F = bone(el, ha, -1), a = B.ua, b = B.fa;
  const skin = far ? C4.skinFar : C4.skin, dark = far ? C4.skinFarD : C4.skinD, ink = far ? C4.lineFar : C4.line, w = far ? 0.9 : 1.1;
  const u = (l) => l.map(([t, o]) => U.at(t, o * a)), f = (l) => l.map(([t, o]) => F.at(t, o * b));
  const uF = u([[-0.17, 1.6], [-0.05, 5.4], [0.18, 6.5], [0.38, 5.2], [0.6, 5.5], [0.84, 4.3], [1, 3.6]]);
  const uR = u([[-0.17, -1.6], [-0.05, -5.6], [0.18, -6.6], [0.38, -5.7], [0.58, -5.6], [0.82, -4.2], [1, -3.7]]);
  const fF = f([[-0.08, 3.4], [0, 3.6], [0.14, 4.5], [0.34, 4.3], [0.66, 3], [0.98, 2.6]]), fR = f([[-0.08, -3.4], [0, -3.6], [0.14, -4], [0.34, -3.8], [0.66, -2.8], [0.98, -2.5]]);
  const kind = (far && ex.handFar) || ex.hand || 'fist', H = handShape(J, s, kind, ex.handDir);
  const tU = [-0.17, -0.05, 0.18, 0.38, 0.58, 0.82, 1], tF = [-0.08, 0, 0.14, 0.34, 0.66, 0.98];
  let o = merged([[closedPath([...uR, ...[...uF].reverse()]), skin], [`M${S(mv(el, [1, 0], -3.3 * b))} a${r2(3.3 * b)},${r2(3.3 * b)} 0 1 0 ${r2(6.6 * b)},0 a${r2(3.3 * b)},${r2(3.3 * b)} 0 1 0 ${r2(-6.6 * b)},0Z`, skin]], w, ink);
  o += fill(between(uR, uR.map((p, i) => mix(p, U.at(tU[i]), i && i < 6 ? 0.45 : 0))), dark, ' fill-opacity=".7"');
  {
    o += muscle(mus('bicipiti'), u([[0.3, 4.8], [0.46, 5.1], [0.66, 5], [0.96, 3]]), u([[0.3, 2.4], [0.46, -0.2], [0.66, -0.4], [0.96, 1]]), { fibers: 3 });
    o += muscle(mus('tricipiti'), u([[0.2, -6], [0.42, -5.3], [0.62, -5], [0.96, -3.2]]), u([[0.2, -3.6], [0.42, -0.4], [0.62, 0], [0.96, -1.4]]), { fibers: 3, split: [0.5] });
    const d = mus('deltoidi'), da = mus('deltoidi-ant') || d, dp = mus('deltoidi-post') || d;
    o += muscle(dp, u([[-0.17, -1.6], [-0.05, -5], [0.18, -5.9], [0.34, -4.2], [0.52, 0]]), u([[-0.17, -1.2], [-0.05, -1.8], [0.18, -2], [0.34, -1.4], [0.52, 0]]), { fibers: 2 });
    o += muscle(da, u([[-0.17, 1.6], [-0.05, 4.8], [0.18, 5.8], [0.34, 4], [0.52, 0]]), u([[-0.17, 1.2], [-0.05, 1.8], [0.18, 2], [0.34, 1.4], [0.52, 0]]), { fibers: 2 });
    o += muscle(d, u([[-0.18, -1.4], [-0.05, -2], [0.18, -2.2], [0.34, -1.6], [0.52, 0]]), u([[-0.18, 1.4], [-0.05, 2], [0.18, 2.2], [0.34, 1.6], [0.52, 0]]), { fibers: 3 });
  }
  o += seg(H.path, [], skin, far).replace('<path ', `<path stroke="${ink}" stroke-width="${2 * w}" paint-order="stroke" stroke-linejoin="round" `);
  o += seg(closedPath([...fR, ...[...fF].reverse()]), [fR, fF], skin, far) + fill(H.path, skin);
  o += fill(between(fR, fR.map((p, i) => mix(p, F.at(tF[i]), i && i < 5 ? 0.45 : 0))), dark, ' fill-opacity=".7"');
  {
    o += muscle(mus('avambracci'), f([[0.02, 3.2], [0.16, 4.2], [0.38, 3.8], [0.84, 1.6]]), f([[0.02, -3], [0.16, -3.7], [0.38, -3.3], [0.84, -1.2]]), { fibers: 4, split: [0.5] });
    if (!far) o += H.lines;
  }
  return o;
}

export function drawSide4(P, ex, B) {
  const J = joints4(P), prim = ex.primary || [], sec = ex.secondary || [];
  const mus = (m) => (prim.includes(m) ? 1 : sec.includes(m) ? 2 : 0), none = () => -1;
  const X = torso(J, mus, B), hd = headSide(X, B), T = X.T;
  const pelvis = [[0.2, B.rear[6][1] + 0.4], [0.02, -10], [-0.1, -6], [-0.12, 5], [0.05, B.front[1][1]], [0.18, B.front[2][1]], [0.19, 0]].map(([t, o]) => T.at(t, o));
  const mid = ex.mid ? ex.mid(J) : '', armN = arm(J, 'N', mus, B, ex);
  return { J, svg: arm(J, 'F', none, B, ex, true) + leg(J, 'F', T, none, B, true) + (ex.between ? ex.between(J) : '') + hd.tail + merged([[X.path, C4.skin], [hd.path, C4.skin]]) + hd.inner + X.inner + fill(closedPath(pelvis), C4.pelvis) + leg(J, 'N', T, mus, B) + mid + armN };
}

// ---------------- di fronte e di schiena ----------------
export function joints4F(P, B) {
  const J = { hip: P.hip }, up = dir(P.torso ?? 180), rt = [-up[1], up[0]]; // rt = verso destra di chi guarda
  const pv = dir(P.pelvis ?? P.torso ?? 180), lr = [-pv[1], pv[0]]; // il bacino può inclinarsi meno del busto
  J.neckBase = mv(P.hip, up, L4.torso); J.shoulder = J.neckBase; J.up = up; J.rt = rt;
  J.head = mv(J.neckBase, up, L4.neck + 2.5);
  for (const [s, g] of [['R', -1], ['L', 1]]) {
    const v = (k, d) => P[k + s] ?? P[k] ?? d, D = (a) => dir(g * a);
    J['shoulder' + s] = mv(mv(J.neckBase, rt, g * (B.sw - (P.squeeze || 0))), up, -3.5 + (P.shrug || 0));
    J['hipJ' + s] = mv(P.hip, lr, g * B.hw);
    J['elbow' + s] = mv(J['shoulder' + s], D(v('ua')), L4.ua * v('uaScale', 1));
    J['hand' + s] = mv(J['elbow' + s], D(v('fa')), L4.fa * v('faScale', 1));
    J['knee' + s] = mv(J['hipJ' + s], D(v('th')), L4.th * v('thScale', 1));
    J['ankle' + s] = mv(J['knee' + s], D(v('sh')), L4.sh * v('shScale', 1));
    J['grip' + s] = mv(J['hand' + s], v('faScale', 1) < 0.35 ? [0, 0] : unit(sub(J['hand' + s], J['elbow' + s])), GRIP);
  }
  J.gripN = J.gripR; J.handN = J.handR; J.gripF = J.gripL;
  return J;
}

export function drawFront4(P, ex, B, back) {
  const J = joints4F(P, B), fem = B === BODY.f, prim = ex.primary || [], sec = ex.secondary || [];
  const mus = (m) => { chiave = m; return prim.includes(m) ? 1 : sec.includes(m) ? 2 : 0; };
  ZONE = ex.zone ? (back ? 'retro' : 'fronte') : false;
  const { up, rt } = J, T = (t, o) => mv(mv(J.hip, up, t * L4.torso), rt, o);
  const nr = B.half.length, sides = [['R', -1], ['L', 1]];
  const w = (t) => { const h = B.half; for (let i = 1; i < nr; i++) if (t <= h[i][0]) return h[i - 1][1] + ((h[i][1] - h[i - 1][1]) * (t - h[i - 1][0])) / (h[i][0] - h[i - 1][0]); return h[nr - 1][1]; };
  const lift = (P.shrug || 0) / L4.torso;
  let legs = '', arms = '';
  // ---- gambe
  for (const [s, g] of sides) {
    const kn = J['knee' + s], an = J['ankle' + s], a = B.fLeg, short = (P['thScale' + s] ?? P.thScale ?? 1) < 0.75;
    const Th = bone(J['hipJ' + s], kn, g > 0 ? -1 : 1), Sh = bone(kn, an, g > 0 ? -1 : 1);
    const th = (l) => l.map(([t, o]) => Th.at(t, o * a)), sh = (l) => l.map(([t, o]) => Sh.at(t, o * a * (fem ? 0.94 : 1)));
    const so = sh([[0, 5], [0.12, 5.3], [0.3, 6.2], [0.5, 5.3], [0.75, 3.4], [1, 3]]), si = sh([[0, -4.9], [0.1, -4.8], [0.28, -6], [0.45, -5.2], [0.7, -3.2], [1, -3]]);
    legs += footFront(an, g, back) + seg(closedPath([...so, ...[...si].reverse()]), [so, si], C4.skin) + fill(between(si, si.map((p, i) => mix(p, Sh.at([0, 0.1, 0.28, 0.45, 0.7, 1][i]), i && i < 5 ? 0.45 : 0))), C4.skinD, ' fill-opacity=".6"');
    if (back) {
      legs += line(open(sh([[0.08, 0], [0.3, 0.3], [0.5, 0]]))) + line(open(sh([[0.5, -3], [0.56, 0], [0.48, 3.4]]))) + line(open(sh([[0.62, 0], [0.92, 0]])));
      legs += muscle(mus('polpacci'), sh([[0.03, 3], [0.14, 5], [0.3, 5.8], [0.47, 4.6], [0.55, 1.6]]), sh([[0.03, 0.8], [0.14, 0.4], [0.3, 0.4], [0.47, 0.4], [0.55, 0.6]]), { fibers: 3 }) + muscle(mus('polpacci'), sh([[0.03, -3], [0.14, -4.6], [0.3, -5.6], [0.5, -4.4], [0.6, -1.4]]), sh([[0.03, -0.8], [0.14, -0.4], [0.3, -0.4], [0.5, -0.4], [0.6, -0.6]]), { fibers: 3 });
    } else {
      legs += line(open(sh([[0.1, 1.6], [0.4, 0.8], [0.8, -0.6]])));
      legs += muscle(mus('polpacci'), sh([[0.06, 4.8], [0.3, 5.7], [0.5, 4.8], [0.66, 3.4]]), sh([[0.06, 3.4], [0.3, 2.4], [0.5, 2.2], [0.66, 2.8]]), { fibers: 2 }) + muscle(mus('polpacci'), sh([[0.08, -4.4], [0.28, -5.5], [0.45, -4.7], [0.62, -3.2]]), sh([[0.08, -3], [0.28, -2.2], [0.45, -2], [0.62, -2.6]]), { fibers: 2 });
    }
    const to = th(short ? [[-0.1, 5.4], [0.2, 7.6], [0.7, 7.4], [1, 6]] : [[-0.13, 2.4], [-0.02, 4.9], [0.16, 7.2], [0.4, 7.4], [0.7, 6], [0.88, 5.6], [1, 5.2]]);
    const ti = th(short ? [[0, -7.4], [0.3, -7.2], [0.7, -6.6], [1, -5.6]] : [[0.02, -8.4], [0.16, -8.2], [0.36, -7.3], [0.62, -5.9], [0.86, -5.6], [1, -5]]);
    const capK = Th.at(1 + (short ? 0.18 : 0.12), 0);
    legs += (short ? circ(kn, 6.4 * a + 1.1, C4.line) : '') + seg(closedPath([...to, capK, ...[...ti].reverse()]), [to, ti], C4.skin) + (short ? circ(kn, 6.4 * a, C4.skin) : '');
    if (!back) legs += line(open([Th.at(0.92, 3.2), Th.at(1, 3.8), Th.at(1.08, 2)])) + line(open([Th.at(0.92, -3), Th.at(1, -3.6), Th.at(1.08, -2)]));
    else if (!short) legs += line(open(th([[0.92, 3.4], [1.02, 0], [0.92, -3.4]])));
    if (!short) {
      legs += fill(between(ti.slice(1), ti.slice(1).map((p, i) => mix(p, Th.at([0.16, 0.36, 0.62, 0.86, 1][i]), i && i < 4 ? 0.4 : 0))), C4.skinD, ' fill-opacity=".6"');
      if (!back) legs += line(open(th([[0.5, 2.6], [0.75, 1], [0.86, 2.4]]))) + line(open(th([[0.6, -2.6], [0.78, -1], [0.88, -2.4]])));
      else legs += line(open(th([[0.45, 0], [0.7, 0.4], [0.88, 2.6]])));
      if (back) legs += muscle(mus('femorali'), th([[0.2, 6.6], [0.45, 6.4], [0.7, 5], [0.98, 3.8]]), th([[0.2, 0.6], [0.45, 0.2], [0.7, 0.4], [0.98, 2.6]]), { fibers: 3 }) + muscle(mus('femorali'), th([[0.2, -6.8], [0.45, -6], [0.7, -4.9], [0.98, -3.8]]), th([[0.2, -0.4], [0.45, -0.2], [0.7, -0.2], [0.98, -2.6]]), { fibers: 3 });
      else legs += muscle(mus('quadricipiti'), th([[0.14, 6.2], [0.4, 6.6], [0.7, 5.2], [0.9, 3]]), th([[0.14, 1.6], [0.4, 1.4], [0.7, 1.2], [0.9, 2]]), { fibers: 3 }) + muscle(mus('quadricipiti'), th([[0.3, -5.6], [0.55, -5.6], [0.8, -5], [0.94, -2.8]]), th([[0.3, -3], [0.55, -1.6], [0.8, -1.2], [0.94, -1.8]]), { fibers: 2 }) + muscle(mus('quadricipiti'), th([[0.08, 2], [0.4, 1.2], [0.7, 1], [0.9, 0.6]]), th([[0.08, -1.2], [0.4, -2], [0.7, -1.4], [0.9, -0.8]]), { fibers: 2 });
    }
    const hem = short ? 0.62 : 0.4;
    const sO = short ? th([[-0.1, 5.4], [0.2, 7.6], [hem, 7.6]]) : th([[-0.02, 4.6], [0.16, 7.2], [hem, 7.4]]), sI = short ? th([[hem, -6.8], [0.3, -7.2], [0, -7.4]]) : th([[hem, -7], [0.16, -8.2], [0.02, -8.4]]);
    legs += fill(`M${S(sO[0])}${curve(sO)} Q${S(Th.at(hem + 0.05, 0))} ${S(sI[0])}${curve(sI)}Z`, C4.pelvis);
    // abduttori: medio gluteo e fascia lata, sul fianco
    legs += short ? muscle(mus('abduttori'), [T(0.16, g * (w(0.12) - 0.8)), T(0.02, g * (w(0) - 0.4)), Th.at(0.3, 7.4 * a), Th.at(0.8, 6.8 * a)], [T(0.16, g * (w(0.12) - 3)), T(0.02, g * (w(0) - 6)), Th.at(0.3, 1.6), Th.at(0.8, 3.4)], { fibers: 3 })
      : muscle(mus('abduttori'), [T(0.16, g * (w(0.12) - 0.6)), T(0, g * (w(0) - 0.3)), ...th([[0.2, 7], [0.42, 6.8]])], [T(0.16, g * (w(0.12) - 4)), T(0, g * (w(0) - 5.4)), ...th([[0.2, 3], [0.42, 5.6]])], { fibers: 3 });
  }
  // ---- busto
  const pt = (t, o) => T(t + (t > 0.85 ? lift * Math.min(1, (t - 0.85) / 0.1) * (t < 1.1 ? 1 : 0.15) : 0), o);
  // in basso il busto rientra: il contorno del fianco lo fa la coscia, senza gradino
  const hf = B.half.map(([t, o], i) => [t, i ? o : o * 0.72]), right = hf.map(([t, o]) => pt(t, o)), left = hf.map(([t, o]) => pt(t, -o));
  const path = closedPath([...right, ...[...left].reverse()]);
  let body = merged([[path, C4.skin]]);
  body += fill(between(left.slice(1, 7), B.half.slice(1, 7).map(([t, o], i) => T(t, -o * (i && i < 5 ? 0.62 : 1)))), C4.skinD, ' fill-opacity=".55"');
  body += fill(closedPath([T(1.3, -4), T(1.3, 4), T(1.17, 4.4), T(1.14, 0), T(1.17, -4.4)]), C4.skinD, ' fill-opacity=".7"');
  let m = '';
  const sm = (k) => (fem ? k * 0.86 : k);
  if (!back) {
    body += line(open([T(0.6, 0), T(0.1, 0)]));
    for (const [, g] of sides) body += line(open([T(1.0, g * 3), T(0.98, g * 9), T(1.02, g * sm(14))]));
    for (const [, g] of sides) {
      m += muscle(mus('trapezi'), [pt(1.24, g * (4.6 - B.neck * 0.8)), pt(1.09, g * (w(1.07) - 0.4)), pt(1.0, g * (w(1.0) - 0.6))], [pt(1.24, g * (3.4 - B.neck * 0.8)), pt(1.03, g * 3.2), pt(0.985, g * (w(1.0) - 1.4))], { fibers: 3 });
      m += fem ? muscle(mus('petto'), [T(0.96, g * 1.2), T(0.97, g * 7), T(0.9, g * 13.2)], [T(0.74, g * 1.2), T(0.655, g * 7.2), T(0.78, g * 13.2)], { fibers: 5 }) + line(open([T(0.75, g * 1.2), T(0.68, g * 3), T(0.645, g * 7.2), T(0.69, g * 11.6), T(0.8, g * 13.4)]), C4.line, 1, 0.75)
        : muscle(mus('petto'), [T(0.96, g * 1.2), T(0.965, g * 8), T(0.89, g * 16.2)], [T(0.7, g * 1.2), T(0.665, g * 8), T(0.79, g * 15.6)], { fibers: 6 });
      for (const [a, b] of [[0.62, 0.5], [0.48, 0.36], [0.34, 0.08]]) m += muscle(mus('addome'), [T(a, g * 0.7), T((a + b) / 2, g * 0.6), T(b, g * 0.7)], [T(a, g * sm(5.6)), T((a + b) / 2, g * sm(6.2)), T(b, g * (b < 0.2 ? 3.4 : sm(5.6)))], { fibers: 1 });
      m += muscle(mus('addome'), [T(0.62, g * (w(0.62) - 0.8)), T(0.44, g * (w(0.44) - 0.6)), T(0.28, g * (w(0.28) - 0.5)), T(0.12, g * (w(0.12) - 0.8))], [T(0.6, g * sm(7.2)), T(0.44, g * sm(7.4)), T(0.28, g * sm(7.2)), T(0.12, g * 6.4)], { fibers: 3 });
      m += muscle(mus('dorso'), [T(0.82, g * (w(0.82) - 0.5)), T(0.66, g * (w(0.66) - 0.4)), T(0.5, g * (w(0.5) - 0.4))], [T(0.8, g * (w(0.82) - 3)), T(0.66, g * (w(0.66) - 2.6)), T(0.5, g * (w(0.5) - 1))], { fibers: 1 });
    }
  } else {
    body += line(open([T(1.0, 0), T(0.5, 0), T(0.12, 0)]));
    for (const [, g] of sides) {
      m += muscle(mus('dorso'), [T(0.82, g * (w(0.82) - 0.6)), T(0.62, g * (w(0.62) - 0.5)), T(0.42, g * (w(0.42) - 1)), T(0.2, g * 1.6)], [T(0.76, g * 7), T(0.62, g * 1.8), T(0.42, g * 1), T(0.2, g * 0.8)], { fibers: 6 });
      m += muscle(mus('lombari'), [T(0.5, g * 4), T(0.34, g * 5), T(0.18, g * 5.4), T(0.06, g * 3)], [T(0.5, g * 0.8), T(0.34, g * 0.7), T(0.18, g * 0.7), T(0.06, g * 0.7)], { fibers: 3 });
      m += muscle(mus('trapezi'), [pt(1.26, g * (4.2 - B.neck * 0.7)), pt(1.09, g * (w(1.07) - 0.5)), pt(0.99, g * (w(1.0) + 0.4)), T(0.8, g * 7.6), T(0.46, g * 0.8)], [pt(1.26, g * 0.5), T(1.08, g * 0.5), T(0.9, g * 0.5), T(0.7, g * 0.5), T(0.46, g * 0.5)], { fibers: 5 });
    }
  }
  const pel = closedPath([T(0.2, -w(0.16) - 0.2), T(0.19, 0), T(0.2, w(0.16) + 0.2), T(0.04, w(0.04)), T(-0.06, w(-0.06)), T(-0.17, 5), T(-0.2, 0), T(-0.17, -5), T(-0.06, -w(-0.06)), T(0.04, -w(0.04))]);
  const pelvis = fill(pel, C4.pelvis);
  let glu = '';
  // mappa del corpo: il gluteo medio sta sopra il bacino, altrimenti resterebbe nascosto
  if (ex.exact && mus('abduttori')) for (const [, g] of sides) glu += muscle(mus('abduttori'), [T(0.17, g * (w(0.14) - 1)), T(0.06, g * (w(0.06) - 0.6)), T(-0.06, g * (w(-0.06) + 0.4)), T(-0.17, g * (w(-0.06) + 1.6))], [T(0.18, g * (w(0.14) - 5)), T(0.06, g * (w(0.06) - 6.4)), T(-0.06, g * (w(-0.06) - 4)), T(-0.17, g * (w(-0.06) - 0.2))], { fibers: 3 });
  if (back) for (const [, g] of sides) glu += muscle(mus('glutei'), [T(0.17, g * 2.2), T(0.1, g * (w(0.1) - 2)), T(-0.06, g * (w(-0.06) - 1)), T(-0.2, g * 11)], [T(0.12, g * 0.8), T(0, g * 0.8), T(-0.12, g * 1), T(-0.22, g * 5)], { fibers: 5 });
  if (back) glu = line(open([T(0.1, 0), T(-0.18, 0)]), C4.def, 1, 1) + glu;
  // ---- testa
  const hd = headFront(J, B, back);
  // ---- braccia
  for (const [s, g] of sides) {
    const el = J['elbow' + s], ha = J['hand' + s], a = B.fArm, side = g > 0 ? -1 : 1;
    const U = bone(J['shoulder' + s], el, side), F = bone(el, ha, side);
    const on = ex.oneArm && ex.oneArm !== s ? (x) => (x.startsWith('delt') ? 0 : mus(x)) : mus;
    const u = (l) => l.map(([t, o]) => U.at(t, o * a)), f = (l) => l.map(([t, o]) => F.at(t, o * a));
    const uO = u([[-0.17, 1], [-0.06, 5], [0.14, 6.4], [0.34, 5.4], [0.58, 5], [0.84, 4.1], [1, 3.7]]), uI = u([[-0.17, -1.4], [-0.02, -4.6], [0.14, -5], [0.34, -5], [0.56, -5.3], [0.84, -4], [1, -3.7]]);
    const fO = f([[-0.08, 3.4], [0, 3.7], [0.16, 4.9], [0.38, 4.3], [0.7, 3], [0.98, 2.6]]), fI = f([[-0.08, -3.4], [0, -3.7], [0.14, -4.3], [0.38, -3.9], [0.7, -2.7], [0.98, -2.6]]);
    let o = merged([[closedPath([...uO, ...[...uI].reverse()]), C4.skin]]) + circ(el, 3.6 * a, C4.skin);
    o += fill(between(uI, uI.map((p, i) => mix(p, U.at([-0.17, -0.02, 0.14, 0.34, 0.56, 0.84, 1][i]), i && i < 6 ? 0.42 : 0))), C4.skinD, ' fill-opacity=".6"');
    if (back) o += muscle(on('tricipiti'), u([[0.26, 4.4], [0.5, 4.4], [0.74, 3.6], [0.97, 1.4]]), u([[0.26, 0.4], [0.5, 0], [0.74, 0], [0.97, 0.4]]), { fibers: 2 }) + muscle(on('tricipiti'), u([[0.22, -4], [0.5, -4.6], [0.74, -3.8], [0.97, -1.4]]), u([[0.22, -0.4], [0.5, -0.2], [0.74, -0.2], [0.97, 0.2]]), { fibers: 2 });
    else o += muscle(on('bicipiti'), u([[0.26, 3], [0.48, 3.8], [0.7, 3.4], [0.96, 1]]), u([[0.26, -2.6], [0.48, -3.4], [0.7, -3], [0.96, -0.6]]), { fibers: 3, split: [0.5] }) + muscle(on('tricipiti'), u([[0.3, -4.6], [0.52, -4.8], [0.74, -4], [0.96, -3]]), u([[0.3, -3.6], [0.52, -2.8], [0.74, -2.4], [0.96, -2.4]]), { fibers: 1 }) + muscle(on('tricipiti'), u([[0.36, 4.9], [0.54, 4.8], [0.74, 4], [0.94, 3.2]]), u([[0.36, 3.6], [0.54, 3], [0.74, 2.8], [0.94, 2.4]]), { fibers: 1 });
    const d = on('deltoidi'), da = on('deltoidi-ant'), dp = on('deltoidi-post');
    // nei disegni la spalla si colora per intero; nella mappa del corpo (exact) ogni capo resta distinto
    const inner = ex.exact ? (back ? dp : da) : back ? dp || d : da || d, outer = ex.exact ? d : d || (back ? dp : da);
    chiave = back ? 'deltoidi-post' : 'deltoidi-ant';
    o += muscle(inner, u([[-0.16, -1.2], [-0.02, -4.2], [0.16, -4.2], [0.34, -2.4], [0.52, 1.2]]), u([[-0.17, 0], [-0.04, 0.2], [0.16, 0.6], [0.34, 1], [0.52, 1.4]]), { fibers: 3 });
    chiave = 'deltoidi';
    o += muscle(outer, u([[-0.17, 0], [-0.04, 0.2], [0.16, 0.6], [0.34, 1], [0.52, 1.4]]), u([[-0.16, 1], [-0.05, 4.4], [0.14, 5.9], [0.34, 4.9], [0.52, 1.8]]), { fibers: 3 });
    const q = (x, y) => mv(mv(ha, F.d, x), F.n, y * a);
    const short = (P['faScale' + s] ?? P.faScale ?? 1) < 0.35;
    const kind = ex.handKind && ex.handKind[s] ? ex.handKind[s] : ex.hand;
    const hp = closedPath(kind === 'open' ? [q(-3, 2.6), q(2, 3.4), q(8, 2.6), q(12, 1), q(12, -1), q(8, -2.6), q(2, -3.4), q(-3, -2.6)] : [q(-3, 2.6), q(1, 3.2), q(3.4, 4.6), q(7.6, 4.4), q(9.4, 2.4), q(9.4, -2.4), q(7.6, -4.4), q(3.4, -4.4), q(1, -3.2), q(-3, -2.6)]);
    o += `<path d="${hp}" fill="${C4.line}" stroke="${C4.line}" stroke-width="2.2" stroke-linejoin="round"/>` + seg(closedPath([...fO, ...[...fI].reverse()]), [fO, fI], C4.skin) + fill(hp, C4.skin);
    o += fill(between(fI, fI.map((p, i) => mix(p, F.at([-0.08, 0, 0.14, 0.38, 0.7, 0.98][i]), i && i < 5 ? 0.42 : 0))), C4.skinD, ' fill-opacity=".6"');
    if (!short) o += muscle(on('avambracci'), f([[0.02, 3], [0.18, 4.4], [0.4, 3.7], [0.86, 1.4]]), f([[0.02, -3], [0.18, -3.8], [0.4, -3.3], [0.86, -1.2]]), { fibers: 4, split: [0.5] });
    if (kind !== 'open') o += line(`M${S(q(5.4, -3.2))} L${S(q(5.4, 3.2))} M${S(q(5.4, -1))} L${S(q(9, -1))} M${S(q(5.4, 1.2))} L${S(q(9, 1.2))}`, C4.line, 0.7, 0.55);
    arms += o;
  }
  ZONE = false;
  const mid = ex.mid ? ex.mid(J) : '';
  const torsoAll = body + m;
  return { J, svg: back ? torsoAll + legs + pelvis + glu + hd + mid + arms : legs + torsoAll + pelvis + hd + mid + arms };
}
function footFront(an, g, back) {
  const p = (x, y) => [an[0] + g * x, an[1] + y];
  if (back) return `<path d="${closedPath([p(-4.4, -2), p(4.2, -2), p(5.4, 3), p(5, 6), p(-4.6, 6), p(-5, 3)])}" fill="${C4.shoe}" stroke="${C4.line}" stroke-width="1.2"/>` + `<path d="M${S(p(-5.4, 5.6))} L${S(p(5.8, 5.6))} L${S(p(5.6, 7.6))} L${S(p(-5.2, 7.6))}Z" fill="${C4.sole}" stroke="${C4.line}" stroke-width="1" stroke-linejoin="round"/>`;
  return `<path d="${closedPath([p(-4, -2.4), p(4, -2.4), p(6, 1.4), p(8, 5.4), p(6.4, 8), p(-3.4, 8), p(-4.8, 5), p(-4.6, 1)])}" fill="${C4.shoe}" stroke="${C4.line}" stroke-width="1.2"/>` +
    line(`M${S(p(-2, 0.4))} L${S(p(3.4, 0.4))} M${S(p(-1.6, 2.4))} L${S(p(4.4, 2.4))}`, C4.sole, 0.8, 1) + `<path d="${open([p(-4.4, 7.4), p(1, 8.6), p(7.4, 7)])}" fill="none" stroke="${C4.sole}" stroke-width="2" stroke-linecap="round"/>`;
}
function headFront(J, B, back) {
  const fem = B === BODY.f, k = B.head, { up, rt } = J, c = mv(J.head, up, -(0.95 - k) * 12), H = (x, y) => mv(mv(c, rt, x * k), up, y * k);
  const sym = (l) => [...l.map(([x, y]) => H(x, y)), ...l.slice().reverse().filter(([x]) => x).map(([x, y]) => H(-x, y))];
  const skull = closedPath(sym(fem ? [[0, 10.8], [5.6, 9.4], [8.2, 4.6], [7.9, -1], [6, -6.4], [2.6, -10], [0, -10.6]] : [[0, 10.8], [5.8, 9.4], [8.4, 4.6], [8.2, -1.4], [7, -6.6], [3.4, -10.4], [0, -11]]));
  const ear = (g) => `<path d="${closedPath([H(g * 7.8, 1.6), H(g * 9.6, 2.2), H(g * 9.5, -0.8), H(g * 8, -3)])}" fill="${C4.skin}" stroke="${C4.line}" stroke-width="1"/>`;
  let o = ear(-1) + ear(1) + merged([[skull, C4.skin]]);
  if (back) {
    o += fill(closedPath(sym(fem ? [[0, 11.8], [6, 10.2], [9, 4.6], [8.4, -2], [5, -6.6], [0, -8]] : [[0, 11.6], [6, 10.1], [8.9, 4.6], [8.4, -2.4], [5.6, -7], [0, -7.8]])), C4.hair, ` stroke="${C4.line}" stroke-width="1.1" stroke-linejoin="round"`);
    if (fem) o += `<path d="${closedPath([H(-2.4, 5), H(2.4, 5), H(3.6, -3), H(2.6, -12), H(0, -17), H(-2.6, -12), H(-3.6, -3)])}" fill="${C4.hair}" stroke="${C4.hairL}" stroke-width=".9"/>` + line(open([H(0, 3), H(0.4, -6), H(0, -14)]), C4.hairL, 0.7, 0.9) + line(`M${S(H(-2.2, 4))} L${S(H(2.2, 4))}`, C4.hairL, 1.4, 1);
    return o;
  }
  const hair = fem ? `M${S(H(-8.6, -1.5))} Q${S(H(-10.4, 8))} ${S(H(-4.8, 11.4))} Q${S(H(0, 13.8))} ${S(H(4.8, 11.4))} Q${S(H(10.4, 8))} ${S(H(8.6, -1.5))} Q${S(H(7.4, 4.6))} ${S(H(1.6, 8.4))} Q${S(H(-6.8, 5.8))} ${S(H(-8.6, -1.5))}Z`
    : `M${S(H(-8.5, 0.6))} Q${S(H(-9.8, 8.4))} ${S(H(-4.6, 11))} Q${S(H(0, 13))} ${S(H(4.8, 11))} Q${S(H(9.8, 8.4))} ${S(H(8.5, 0.6))} L${S(H(7.2, 5))} Q${S(H(3, 7.4))} ${S(H(-3, 6.8))} Q${S(H(-6.4, 6.6))} ${S(H(-7.2, 5))}Z`;
  // coda di cavallo che scende davanti a una spalla
  if (fem) o = `<path d="${closedPath([H(5.6, -5), H(9.4, -3.4), H(11.6, -9), H(11.4, -17), H(8.6, -25), H(6.4, -18), H(6.6, -11)])}" fill="${C4.hair}" stroke="${C4.line}" stroke-width="1.1" stroke-linejoin="round"/>` + line(open([H(8.2, -5), H(9.2, -11), H(8.6, -21)]), C4.hairL, 0.8, 0.9) + o;
  o += `<path d="${hair}" fill="${C4.hair}" stroke="${C4.line}" stroke-width="1.1" stroke-linejoin="round"/>` + (fem ? line(open([H(1.6, 8.4), H(5, 10), H(8, 5)]), C4.hairL, 0.7, 0.9) + line(open([H(1.6, 8.4), H(-3.4, 9.6), H(-7.4, 4.6)]), C4.hairL, 0.7, 0.9) : '');
  o += line(open([H(-5.4, 2.4), H(-3.6, 2), H(-2, 2.4)]), C4.def, 0.7, 0.8) + line(open([H(5.4, 2.4), H(3.6, 2), H(2, 2.4)]), C4.def, 0.7, 0.8) + line(open([H(0.4, 0.6), H(1.1, -2.6), H(-0.6, -2.9)]), C4.def, 0.7, 0.8) + line(open([H(-2, -5.7), H(0, -6), H(2, -5.7)]), C4.def, 0.7, 0.8);
  return o;
}

// ---------------- attrezzi ----------------
const poly = (pts) => `M${pts.map(S).join(' L')}Z`;
const tube = (a, b, w = 3.2, c = C4.steel) => `<line x1="${r2(a[0])}" y1="${r2(a[1])}" x2="${r2(b[0])}" y2="${r2(b[1])}" stroke="${C4.metalD}" stroke-width="${w + 1.8}" stroke-linecap="round"/><line x1="${r2(a[0])}" y1="${r2(a[1])}" x2="${r2(b[0])}" y2="${r2(b[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const rot = (c, ang) => { const u = dir(ang + 90), v = [-u[1], u[0]]; return (x, y) => mv(mv(c, u, x), v, y); };
export const kit = {
  circ, line, poly, tube, dir, mv, unit, sub, mix, open,
  floor: (y = 190) => `<line x1="8" y1="${y}" x2="232" y2="${y}" stroke="${C4.floor}" stroke-width="2.2" stroke-linecap="round"/>`,
  // cuscino: da a verso b, spesso th; side = da che lato sta lo spessore (1 = sotto se va verso destra)
  pad: (a, b, th = 6.5, side = 1) => {
    const d = unit(sub(b, a)), n = [-d[1] * side, d[0] * side], r = Math.min(2.4, th / 2.2);
    const p = [mv(a, d, r), mv(b, d, -r), mv(mv(b, d, 0), n, r), mv(mv(b, d, 0), n, th - r), mv(mv(b, d, -r), n, th), mv(mv(a, d, r), n, th), mv(a, n, th - r), mv(a, n, r)];
    const path = `M${S(p[0])} L${S(p[1])} Q${S(b)} ${S(p[2])} L${S(p[3])} Q${S(mv(b, n, th))} ${S(p[4])} L${S(p[5])} Q${S(mv(a, n, th))} ${S(p[6])} L${S(p[7])} Q${S(a)} ${S(p[0])}Z`;
    return `<path d="${path}" fill="${C4.pad}" stroke="${C4.padD}" stroke-width="1.3" stroke-linejoin="round"/>` + line(`M${S(mv(mv(a, d, 3), n, 1.9))} L${S(mv(mv(b, d, -3), n, 1.9))}`, C4.padL, 1.2, 0.9);
  },
  // panca: piano da x1 a x2 all'altezza top
  bench: (x1, x2, top, fl = 190) => tube([x1 + 12, top + 7], [x1 + 8, fl - 1.5]) + tube([x2 - 12, top + 7], [x2 - 8, fl - 1.5]) + tube([x1 + 3, fl - 1.5], [x1 + 14, fl - 1.5]) + tube([x2 - 14, fl - 1.5], [x2 - 3, fl - 1.5]) + kit.pad([x1, top], [x2, top], 7),
  seat: (x1, x2, top, fl = 190) => { const m = (x1 + x2) / 2; return tube([m, top + 7], [m, fl - 1.5], 4) + tube([m - 14, fl - 1.5], [m + 14, fl - 1.5]) + kit.pad([x1, top], [x2, top], 7); },
  box: (x, y, w, h, c = C4.wood) => `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="1.6" fill="${c}" stroke="${C4.metalD}" stroke-width="1.3"/>`,
  // cuscino visto di fronte
  slab: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${C4.pad}" stroke="${C4.padD}" stroke-width="1.3"/>` + line(`M${x + 5},${y + 2.6} H${x + w - 5}`, C4.padL, 1.2, 0.9),
  mat: (x1, x2, fl = 190) => `<rect x="${x1}" y="${fl - 2.4}" width="${x2 - x1}" height="3" rx="1.5" fill="${C4.padL}" stroke="${C4.padD}" stroke-width=".8"/>`,
  // colonna dei pesi, con il pacco pesi in basso
  tower: (x, top = 14, w = 22, fl = 190) => {
    let o = `<rect x="${x}" y="${top}" width="${w}" height="${fl - top}" rx="2" fill="#e6e1d8" stroke="${C4.metalD}" stroke-width="1.4"/>` + line(`M${x + w / 2},${top + 3} V${fl - 44}`, C4.metalD, 1, 0.7);
    const n = Math.min(9, Math.floor((fl - top - 14) / 4.6));
    for (let i = 0; i < n; i++) o += `<rect x="${x + 3}" y="${r2(fl - 5 - (i + 1) * 4.4)}" width="${w - 6}" height="3.8" rx=".8" fill="${C4.metal}" stroke="${C4.metalD}" stroke-width=".7"/>`;
    return o;
  },
  pulley: (p) => circ(p, 4.6, C4.metalL, C4.metalD, 1.3) + circ(p, 1.3, C4.metalD),
  cable: (a, b) => `<line x1="${r2(a[0])}" y1="${r2(a[1])}" x2="${r2(b[0])}" y2="${r2(b[1])}" stroke="${C4.ink}" stroke-width="1.1"/>`,
  // disco: quello lontano è pieno e sta dietro al corpo, quello vicino è trasparente
  plateFar: (c, r = 15) => { const p = mv(c, [1, -1], 1.4); return circ(p, r, C4.metal, C4.metalD, 1.3) + circ(p, r * 0.82, 'none', C4.metalL, 0.8, ' stroke-opacity=".55"') + circ(p, r * 0.34, C4.metalD); },
  plateNear: (c, r = 15) => circ(c, r, C4.metal, C4.metalD, 1.3, ' fill-opacity=".13"') + circ(c, r * 0.82, 'none', C4.metalD, 0.7, ' stroke-opacity=".45"') + circ(c, 2.5, C4.metalL, C4.metalD, 1.1) + circ(c, 0.8, C4.metalD),
  barEnd: (c) => circ(c, 2.6, C4.metalL, C4.metalD, 1.2) + circ(c, 0.8, C4.metalD),
  // manubrio visto per lungo, con centro c e asse inclinato di ang (0 = verticale, 90 = orizzontale)
  dbBack: (c, ang = 90, len = 19, r = 6.2) => { const q = rot(c, ang - 90); return `<path d="M${S(q(-len / 2, 0))} L${S(q(len / 2, 0))}" stroke="${C4.metalD}" stroke-width="4.4"/>` + [-1, 1].map((g) => { const x = g * len / 2, a = 3.2; return `<path d="${poly([q(x - a, -r + 1.4), q(x - a + 1.2, -r), q(x + a - 1.2, -r), q(x + a, -r + 1.4), q(x + a, r - 1.4), q(x + a - 1.2, r), q(x - a + 1.2, r), q(x - a, r - 1.4)])}" fill="${C4.metal}" stroke="${C4.metalD}" stroke-width="1.2" stroke-linejoin="round"/>` + line(`M${S(q(x - 1.2, -r + 1.8))} L${S(q(x - 1.2, r - 1.8))}`, C4.metalL, 0.8, 0.6); }).join(''); },
  // manubrio visto di punta
  dbFar: (c, r = 7) => { const p = mv(c, [1, -1], 0.9); return circ(p, r, C4.metal, C4.metalD, 1.2); },
  dbNear: (c, r = 7) => circ(c, r, C4.metal, C4.metalD, 1.2, ' fill-opacity=".3"') + circ(c, r * 0.62, 'none', C4.metalL, 0.8, ' stroke-opacity=".7"') + circ(c, 1.6, C4.metalL, C4.metalD, 0.9),
  // bilanciere visto di fronte
  barFront: (a, b, over = 26, r = 16) => { const d = unit(sub(b, a)), l = mv(a, d, -over), k = mv(b, d, over), n = [-d[1], d[0]]; return tube(l, k, 1.8, C4.metalL) + [[l, 1], [k, -1]].map(([p, g]) => { const at = (x, y) => mv(mv(p, d, x * g), n, y); return `<path d="${poly([at(3, -r), at(8, -r), at(8, r), at(3, r)])}" fill="${C4.metal}" stroke="${C4.metalD}" stroke-width="1.3" stroke-linejoin="round"/><path d="${poly([at(9, -r * 0.7), at(12.4, -r * 0.7), at(12.4, r * 0.7), at(9, r * 0.7)])}" fill="${C4.metal}" stroke="${C4.metalD}" stroke-width="1.2" stroke-linejoin="round"/>`; }).join(''); },
  roller: (c, r = 5.6) => circ(c, r, C4.pad, C4.padD, 1.3) + circ(c, r * 0.4, C4.padL),
  rope: (c, ang = 0) => { const d = dir(ang); return `<path d="M${S(mv(c, d, -5))} L${S(mv(c, d, 6))}" stroke="${C4.ink}" stroke-width="3.6" stroke-linecap="round"/>` + circ(mv(c, d, 7), 2.6, C4.ink); },
  grip: (c, ang = 0, len = 14) => { const d = dir(ang); return tube(mv(c, d, -len / 2), mv(c, d, len / 2), 2.2, C4.metal); },
};

// ---------------- composizione ----------------
function arrow(pts) {
  const n = pts.length, tip = pts[n - 1], d = unit(sub(tip, pts[n - 2])), nn = [-d[1], d[0]], end = mv(tip, d, -5.5);
  return `<path d="${open([...pts.slice(0, -1), end])}" fill="none" stroke="${C4.ink}" stroke-width="2.4" stroke-linecap="round"/>` +
    `<path d="M${S(tip)} L${S(mv(mv(tip, d, -7.5), nn, 4.4))} Q${S(mv(tip, d, -5.6))} ${S(mv(mv(tip, d, -7.5), nn, -4.4))}Z" fill="${C4.ink}" stroke="${C4.ink}" stroke-width=".8" stroke-linejoin="round"/>`;
}
const lerp = (a, b, t) => a + (b - a) * t;
export function lerp4(A, B, t) {
  const o = { ...B, ...A };
  for (const k of Object.keys(o)) {
    const base = k.includes('Scale') ? 1 : undefined, a = A[k] ?? base ?? B[k], b = B[k] ?? base ?? A[k];
    if (typeof a === 'number' && typeof b === 'number') o[k] = lerp(a, b, t);
    else if (Array.isArray(a) && typeof a[0] === 'number') o[k] = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    else o[k] = a;
  }
  return o;
}
const jointsOf = (d, P, B) => (d.view === 'front' || d.view === 'back' ? joints4F(P, B) : joints4(P));

// chi sta appeso o solleva sopra la testa non entra nel riquadro: si rimpicciolisce tenendo fermo il pavimento
const zoomT = (d) => `translate(${r2(120 * (1 - d.zoom))},${r2((d.floor ?? 190) * (1 - d.zoom))}) scale(${d.zoom})`;

// d = disegno (posa e attrezzi) di un esercizio, con i muscoli presi dalla libreria
export function poseSVG4(ex, t, sex) {
  const d = { ...ex.d4, primary: ex.primary, secondary: ex.secondary }, B = BODY[sex === 'f' ? 'f' : 'm'], P = lerp4(d.A, d.B, t);
  const J = jointsOf(d, P, B), fl = d.floor ?? 190;
  const fig = d.view === 'front' || d.view === 'back' ? drawFront4(P, d, B, d.view === 'back') : drawSide4(P, d, B);
  const feet = (d.view ? ['R', 'L'] : ['N', 'F']).map((s) => J['ankle' + s]).filter((a) => fl - a[1] < 10);
  const shadow = feet.map((p) => `<ellipse cx="${r2(p[0] + (d.view ? 0 : 5))}" cy="${fl + 0.4}" rx="${d.view ? 10 : 15}" ry="1.6" fill="${C4.ink}" fill-opacity=".16"/>`).join('');
  const all = shadow + (d.back ? d.back(J, t) : '') + fig.svg + (d.front ? d.front(J, t) : '');
  return { J, svg: kit.floor(fl) + (d.zoom ? `<g transform="${zoomT(d)}">${all}</g>` : all) };
}

// frecce: percorso reale di un punto del corpo fra partenza e arrivo, spostato fuori dalla figura.
// d.arr = [[punto, spostamento x, spostamento y, da, a], ...]
function arrows(ex, sex) {
  const d = ex.d4, B = BODY[sex === 'f' ? 'f' : 'm'];
  const svg = (d.arr || []).map((a) => {
    if (typeof a === 'function') return arrow(a(jointsOf(d, d.A, B), jointsOf(d, d.B, B)));
    const [k, dx, dy, t0 = 0.12, t1 = 0.95] = a;
    return arrow([0, 0.25, 0.5, 0.75, 1].map((u) => { const p = jointsOf(d, lerp4(d.A, d.B, lerp(t0, t1, u)), B)[k]; return [p[0] + dx, p[1] + dy]; }));
  }).join('');
  return d.zoom ? `<g transform="${zoomT(d)}">${svg}</g>` : svg;
}

export function figureSVG4(ex, t = 1, opts = {}) {
  LITE = !!opts.lite;
  try {
    return `<svg viewBox="0 0 240 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${opts.label || ''}"><rect width="240" height="200" fill="${C4.bg}"/>${poseSVG4(ex, t, opts.sex).svg}</svg>`;
  } finally { LITE = false; }
}
// partenza e arrivo affiancati, con le frecce del movimento
export function pairSVG4(ex, opts = {}) {
  const A = poseSVG4(ex, 0, opts.sex), B = poseSVG4(ex, 1, opts.sex);
  const badge = (x, n, txt) => `<g font-family="'Public Sans',system-ui,sans-serif" fill="${C4.ink}"><circle cx="${x}" cy="14" r="8" fill="${C4.bg}" stroke="${C4.ink}" stroke-width="1.2"/><text x="${x}" y="17.6" text-anchor="middle" font-size="10" font-weight="700">${n}</text><text x="${x + 13}" y="17.6" font-size="10.5" font-weight="600">${txt}</text></g>`;
  return `<svg viewBox="0 0 480 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${opts.label || ex.title || ''}"><rect width="480" height="200" fill="${C4.bg}"/>` +
    `<g>${A.svg}${arrows(ex, opts.sex)}</g><line x1="240" y1="30" x2="240" y2="180" stroke="#e4dccf" stroke-width="1"/><g transform="translate(240,0)">${B.svg}</g>` +
    badge(14, 1, 'Partenza') + badge(254, 2, 'Arrivo') + `</svg>`;
}
