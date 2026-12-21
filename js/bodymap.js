// Mappa del corpo, fronte e retro, uomo e donna: i muscoli allenati sono colorati e, volendo, toccabili.
// Il disegno è proprio della mappa (le figure degli esercizi stanno in figure4.js) e segue le misure
// anatomiche: altezza 176 = circa 7 teste e tre quarti, cavallo poco sotto la metà, ginocchio a 126,
// punta delle dita a metà coscia. Si disegna la metà destra (x > 0) e si specchia.
import { C4, tratto } from './figure4.js';

const { muscle, bone, between, closedPath, open, fill, line } = tratto;

// Metà destra della sagoma, dal collo ai piedi e su fino al cavallo.
const SAGOMA = {
  m: {
    fuori: [[5.5, 13], [5.8, 24.5], [7.2, 27.8], [11.5, 30.4], [17, 32], [20.6, 35.5], [19.4, 42], [18.2, 48], [16.6, 56], [14.6, 63], [13.6, 69], [14, 74.5], [15.4, 81], [16.8, 88], [17.6, 96], [17.4, 105], [16.3, 114], [14.9, 121], [14.5, 126], [14.9, 131], [15.9, 137.5], [15.7, 144], [14.2, 153], [12.7, 161], [12.3, 166.5]],
    dentro: [[7.9, 166.5], [7.5, 160], [6.3, 151], [5.1, 142], [5, 135], [5.8, 128], [5.7, 122], [4.6, 113], [2.9, 103], [1.4, 96], [0.4, 92.6]],
  },
  f: {
    fuori: [[4.2, 13], [4.5, 24.5], [5.6, 28], [9.4, 30.8], [14, 32.6], [17, 36], [16, 42], [15.4, 48], [13.4, 55.5], [11.2, 62], [10.7, 66], [12, 72], [14.6, 78.5], [16.7, 86], [17.7, 94], [17.2, 103], [15.7, 112], [14, 120], [13.4, 126], [13.6, 131], [14.5, 137.5], [14.2, 144], [12.8, 153], [11.4, 161], [11.1, 166.5]],
    dentro: [[7.4, 166.5], [7, 160], [5.9, 151], [4.7, 142], [4.6, 135], [5.3, 128], [5, 122], [3.5, 113], [1.8, 103], [0.8, 97], [0.3, 94]],
  },
};
// Braccio: spalla, gomito, polso; g = grossezza
const BRACCIO = {
  m: { S: [18.6, 35.6], E: [25.4, 66.5], W: [30.6, 91.5], g: 1 },
  f: { S: [15.2, 36], E: [21.2, 66], W: [26.6, 90.5], g: 0.8 },
};

function figura(cx, sex, retro, mus, zone) {
  const fem = sex === 'f', oy = 6, sg = SAGOMA[sex], br = BRACCIO[sex];
  let out = '';
  // larghezza del corpo a una certa altezza: i muscoli della donna seguono la sua sagoma
  const largo = (lista, y) => { for (let i = 1; i < lista.length; i++) { const [a, b] = [lista[i - 1], lista[i]]; if ((y - a[1]) * (y - b[1]) <= 0) return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1); } return lista[lista.length - 1][0]; };
  const adatta = ([x, y]) => {
    if (!fem) return [x, y];
    const om = largo(SAGOMA.m.fuori, y), of = largo(sg.fuori, y);
    if (y < 95) return [(x * of) / om, y];
    const im = largo(SAGOMA.m.dentro, y), id = largo(sg.dentro, y);
    return [id + ((x - im) * (of - id)) / (om - im), y];
  };
  const M = (g) => ([x, y]) => [cx + g * x, oy + y];
  const lati = [-1, 1];
  // muscolo dato dai due bordi; con le zone porta la sua chiave
  const mu = (k, map, e1, e2, o = {}) => {
    const s = muscle(mus(k), e1.map(map), e2.map(map), o);
    return zone && !o.muto ? `<g data-mus="${k}">${s}</g>` : s;
  };
  const neutro = (map, e1, e2, o) => muscle(0, e1.map(map), e2.map(map), o);
  const ombra = (map, e1, e2, op = 0.5) => fill(between(e1.map(map), e2.map(map)), C4.skinD, ` fill-opacity="${op}"`);
  const contorno = (d, c = C4.skin, w = 1.3) => `<path d="${d}" fill="${c}" stroke="${C4.line}" stroke-width="${w}" stroke-linejoin="round"/>`;
  // più sagome unite: prima tutti i contorni, poi i riempimenti, così le giunture spariscono
  const insieme = (forme) => forme.map((d) => contorno(d, C4.skin, 2.6)).join('') + forme.map((d) => fill(d, C4.skin)).join('');

  const piede = retro ? [[7.7, 162], [12.5, 162], [13.1, 169], [13.7, 173.6], [12.8, 176.2], [8.2, 176.2], [7.1, 173.6], [7.4, 169]]
    : [[7.7, 162], [12.5, 162], [13.4, 168.5], [16.2, 173.4], [15.8, 175.8], [13, 176.6], [8.8, 176.4], [7.2, 174.6], [7.2, 169.5]];
  const T = M(1), k = fem ? 0.95 : 1, H = (x, y) => T([x * k, 11.4 + (y - 11.4) * k]);
  // ---- sagoma unica di busto, gambe e piedi
  const dx = sg.fuori.map(M(1)), ix = sg.dentro.map(M(1)), dsx = sg.fuori.map(M(-1)), isx = sg.dentro.map(M(-1));
  out += insieme([...lati.map((g) => closedPath(piede.map(adatta).map(M(g)))), closedPath([...dx, ...ix, ...[...isx].reverse(), ...[...dsx].reverse()])]);
  if (!retro) for (const g of lati) for (const d of [[[14.8, 176], [14.4, 174.2]], [[13.1, 176.3], [12.8, 174.3]], [[11.5, 176.3], [11.3, 174.2]]]) out += line(open(d.map(adatta).map(M(g))));

  for (const g of lati) {
    const m = M(g), a = (p) => m(adatta(p)), L = (l, w, op, c) => line(open(l.map(a)), c, w, op);
    // ombre leggere: collo e interno coscia
    out += ombra(a, [[0, 23.5], [3, 23], [5.6, 20.5]], [[0, 26.5], [3.4, 26], [5.7, 24]], 0.6);
    if (!retro) {
      // ---- gambe davanti
      out += neutro(a, [[1.2, 95], [2.4, 102], [4, 111], [5, 117]], [[8.4, 85], [7.6, 98], [6.6, 109], [5.2, 117]], { fibers: 2 }); // adduttori
      out += mu('quadricipiti', a, [[14.6, 85], [16.9, 96], [16.6, 106], [15.2, 116], [13.6, 121.5]], [[13.2, 86], [13.2, 97], [13, 107], [12.6, 116], [12.4, 121.5]], { fibers: 3 });
      out += mu('quadricipiti', a, [[6.9, 104], [5.4, 112], [5.6, 119], [7.6, 123]], [[7.6, 104], [8.6, 112], [9, 118], [8.6, 122]], { fibers: 3 });
      out += mu('quadricipiti', a, [[11.6, 83], [8.2, 95], [7.8, 106], [9, 116], [10, 121]], [[12.6, 83], [13.2, 96], [13, 107], [12, 116], [10.6, 121]], { fibers: 4, split: [0.5] });
      out += mu('abduttori', a, [[13.4, 75.5], [15, 81.5], [16.5, 89], [16.9, 95]], [[12.4, 78.5], [12.3, 84], [13.6, 90], [15.8, 95]], { fibers: 3 });
      L([[11.8, 80], [8, 92], [5.6, 104], [5, 116]]);
      // ginocchio
      out += line(open([[7.6, 124.6], [10, 122.8], [12.5, 124.6], [12.4, 128], [10.2, 130.4], [7.8, 128], [7.6, 124.6]].map(a)), C4.def, 0.8, 0.8);
      // ---- stinco
      out += mu('polpacci', a, [[13.4, 130.5], [15.5, 137.5], [15, 146], [12.7, 157]], [[12.2, 131], [12.4, 139], [12.1, 147], [11.9, 157]], { fibers: 2 });
      out += mu('polpacci', a, [[6.2, 131], [5.3, 137], [5.7, 144], [7.2, 152]], [[7.4, 131.5], [7.8, 138], [7.9, 145], [7.8, 152]], { fibers: 2 });
      out += L([[10.4, 131], [9.7, 142], [9.2, 154], [9, 164]]) + L([[11.6, 133], [11.2, 145], [10.4, 156], [9.8, 165]]);
    } else {
      // ---- gambe dietro
      out += neutro(a, [[1, 98], [1.8, 103], [3.4, 111]], [[2.4, 98], [3.6, 104], [3.7, 111]], { fibers: 0 });
      out += neutro(a, [[16.8, 95], [17, 104], [15.8, 113], [14.5, 119]], [[14.6, 96], [15, 105], [14.4, 113], [14.2, 119]], { fibers: 1 });
      out += mu('femorali', a, [[14.2, 97], [15, 105], [14.3, 115], [13.7, 124.5]], [[8.6, 99], [9.4, 108], [11.2, 117], [12.8, 125]], { fibers: 4 });
      out += mu('femorali', a, [[2.6, 98.5], [3.8, 108], [5.2, 117], [6.4, 125]], [[8.4, 99], [9.2, 108], [9, 117], [7.4, 125]], { fibers: 4, split: [0.45] });
      L([[9.2, 118], [10, 122.5], [11, 118]]);
      out += mu('polpacci', a, [[12.8, 128], [15.3, 136], [15, 144], [11.8, 149.5]], [[10.6, 128.5], [10.3, 136], [10.3, 143], [10.6, 148.5]], { fibers: 4 });
      out += mu('polpacci', a, [[7, 128], [5.5, 136], [5.7, 145], [8.6, 152]], [[9.8, 128.5], [10, 136], [10, 144], [9.8, 150]], { fibers: 4 });
      out += L([[13.2, 150], [11.4, 158], [11, 168]]) + L([[8, 153], [9.2, 160], [9.4, 168]]);
    }
    // ---- busto
    if (!retro) {
      out += mu('dorso', a, [[18.2, 44], [17.4, 50], [15.8, 57.5]], [[16.6, 47.5], [15.6, 52], [15.4, 57]], { fibers: 1, muto: true });
      out += neutro(a, [[15.6, 50.6], [15.2, 53.6], [12.6, 54.6]], [[12, 52], [12, 53.6], [12.4, 54.4]], { fibers: 0 }) + neutro(a, [[15.2, 54.6], [14.8, 57.4], [12, 58.4]], [[11.4, 55.4], [11.3, 57], [11.8, 58.2]], { fibers: 0 }); // dentato
      out += mu('trapezi', a, [[5.5, 22.5], [6.8, 27], [11.4, 30.2], [16.6, 32]], [[4, 27.4], [5.6, 30.4], [10.4, 31.8], [16, 33.2]], { fibers: 2 });
      out += L([[4.6, 21.6], [2.6, 26.6], [1, 31]], 0.8); // sternocleidomastoideo
      out += L([[1.2, 32], [6, 31.8], [12, 33], [17, 33.6]], 0.9, 0.9);
      // obliqui e retto
      out += mu('addome', a, [[14.6, 60], [13.3, 67], [13.4, 73.5], [12.6, 78.5]], [[7.4, 58.5], [7.2, 67], [7, 75], [8.4, 81]], { fibers: 4 });
      const righe = [[54.2, 60.4, 6.4], [61, 67, 6.5], [67.6, 73.8, 6.3]];
      for (const [y0, y1, w] of righe) out += mu('addome', a, [[0.5, y0], [0.4, (y0 + y1) / 2], [0.5, y1]], [[w - 0.5, y0 + 0.5], [w, (y0 + y1) / 2], [w - 0.5, y1 - 0.2]], { fibers: 1 });
      out += mu('addome', a, [[0.5, 74.4], [0.4, 81], [0.5, 87.5]], [[6, 74.6], [5.4, 81], [1.8, 87.5]], { fibers: 2 });
      out += L([[13.4, 76], [9, 82.5], [4.4, 88.5], [1, 91.4]], 0.9, 0.9); // inguine
      out += fem
        ? mu('petto', a, [[1.2, 35.4], [8, 33.8], [14, 36], [17.6, 41.6]], [[1.4, 48], [5.4, 52.4], [11.8, 52.6], [16.8, 45.6]], { fibers: 5 }) + line(open([[1.4, 47.6], [4.6, 51.8], [9, 53.4], [13.8, 51.4], [17, 45.4]].map(a)), C4.line, 1, 0.8)
        : mu('petto', a, [[0.7, 34.4], [7, 33.4], [13.4, 34.6], [18, 40]], [[0.7, 50], [5.4, 52], [12, 50.6], [17.2, 44.6]], { fibers: 6 });
    } else {
      out += neutro(a, [[13.4, 61], [13.2, 68], [13.6, 74]], [[11.4, 64], [9.6, 70], [8, 75.4]], { fibers: 2 });
      out += neutro(a, [[8.6, 41], [13.4, 38.6], [17.6, 39.6], [18.2, 43]], [[7.4, 47], [11.6, 47.4], [15.6, 47], [18.1, 44]], { fibers: 3 }); // infraspinato e rotondi
      out += mu('dorso', a, [[18, 45.4], [16.2, 55], [13.2, 64], [7.4, 71.5], [1.2, 78]], [[8, 47.6], [6.4, 53.5], [4, 60], [2.4, 66], [1, 77]], { fibers: 6 });
      out += mu('lombari', a, [[4.2, 61.6], [5.4, 67], [5.6, 73], [3.4, 80.4]], [[0.5, 60], [0.5, 67], [0.5, 74], [0.6, 81]], { fibers: 3 });
      out += mu('trapezi', a, [[4.8, 21], [6.2, 27], [11, 30.4], [18, 33], [12, 38.2], [7.4, 44], [3.6, 54], [0.5, 63]], [[0.5, 21.5], [0.5, 27], [0.5, 32], [0.5, 37], [0.5, 42], [0.5, 48], [0.5, 56], [0.5, 63]], { fibers: 5 });
      out += mu('abduttori', a, [[12.8, 75.4], [14.9, 80], [16.3, 87], [16.6, 92]], [[4.4, 77.6], [9.6, 79.6], [13.8, 84.5], [16, 91.6]], { fibers: 4 });
      out += mu('glutei', a, [[2.4, 78.6], [8.6, 79.8], [13.6, 84.6], [15.8, 91.4], [13.6, 97.4]], [[0.6, 81], [0.6, 87], [1, 93], [4.4, 98], [9.6, 99]], { fibers: 6 });
      out += L([[1, 95.4], [5, 99.2], [10, 99.8], [14.6, 97]], 1, 0.9, C4.line);
    }
  }
  if (!retro) out += line(open([[0, 52], [0, 70], [0, 86]].map(M(1))), C4.def, 0.8, 0.8) + line(open([[-1, 71.4], [0, 72.4], [1, 71.4]].map(M(1))), C4.line, 0.9, 0.9);
  else out += line(open([[0, 27], [0, 60], [0, 79]].map(M(1))), C4.def, 0.9, 0.9) + line(open([[0, 80], [0, 94]].map(M(1))), C4.line, 1.1, 0.9);

  // ---- testa
  const giro = (l) => closedPath([...l.map(([x, y]) => H(x, y)), ...l.slice().reverse().filter(([x]) => x).map(([x, y]) => H(-x, y))]);
  const orecchio = (g) => contorno(closedPath([H(g * 7.7, 10), H(g * 9.2, 9.6), H(g * 9.1, 13), H(g * 7.9, 15)]), C4.skin, 1);
  out += orecchio(-1) + orecchio(1) + contorno(giro(fem ? [[0, 0], [4.4, 0.9], [7.4, 4.6], [7.8, 10], [6.9, 15.6], [4, 20.6], [1.6, 22.5], [0, 22.7]] : [[0, 0], [4.4, 0.9], [7.5, 4.6], [8, 10], [7.5, 15.4], [5, 20.6], [2.2, 22.6], [0, 22.8]]));
  const LH = (l, w = 0.7, op = 0.8, c = C4.def) => line(open(l.map(([x, y]) => H(x, y))), c, w, op);
  if (!retro) {
    for (const g of lati) out += LH([[g * 5.4, 9.6], [g * 3.8, 8.9], [g * 2, 9.5]], 0.8) + LH([[g * 5, 11.6], [g * 3.6, 11], [g * 2.2, 11.7]]) + LH([[g * 0.9, 11.4], [g * 1.2, 14.6], [0, 15.2]]);
    out += LH([[-2.3, 18.1], [0, 18.5], [2.3, 18.1]]);
  }
  if (fem) {
    out += retro
      ? contorno(giro([[0, -1], [5.4, 0], [8.5, 5], [8.3, 11], [5.6, 16.2], [0, 17.6]]), C4.hair, 1.1) + contorno(closedPath([H(-2, 6), H(2, 6), H(3.3, 11), H(3.2, 20), H(1.6, 27.4), H(0, 28.4), H(-1.6, 27.4), H(-3.2, 20), H(-3.3, 11)]), C4.hair, 0.9) + LH([[0, 8], [0.4, 17], [0, 25]], 0.7, 0.9, C4.hairL) + LH([[-2.1, 6.6], [0, 7.2], [2.1, 6.6]], 1.3, 1, C4.hairL)
      : contorno(`M${[H(-8.3, 12)]} Q${[H(-10, 2.4)]} ${[H(-4.4, -0.6)]} Q${[H(0, -2.4)]} ${[H(4.4, -0.6)]} Q${[H(10, 2.4)]} ${[H(8.3, 12)]} Q${[H(7, 6.2)]} ${[H(1.4, 3)]} Q${[H(-6.6, 5.4)]} ${[H(-8.3, 12)]}Z`, C4.hair, 1.1) + LH([[1.4, 3], [4.8, 1.8], [7.6, 6.4]], 0.7, 0.9, C4.hairL) + LH([[1.4, 3], [-3.2, 1.8], [-7, 6.4]], 0.7, 0.9, C4.hairL);
  } else if (retro) out += LH([[-6.8, 15.4], [-3.4, 17.6], [0, 17], [3.4, 17.6], [6.8, 15.4]], 0.8);

  // ---- braccia
  for (const g of lati) {
    const m = M(g), U = bone(br.S, br.E, -1), F = bone(br.E, br.W, -1), q = br.g;
    const u = ([t, o]) => m(U.at(t, o * q)), f = ([t, o]) => m(F.at(t, o * q));
    const dir = F.d, W = br.W, n = [dir[1], -dir[0]], h = ([x, y]) => m([W[0] + dir[0] * y + n[0] * x * (fem ? 0.86 : 1), W[1] + dir[1] * y + n[1] * x * (fem ? 0.86 : 1)]);
    // mano rilassata: pollice verso il corpo davanti
    const mano = [[2.3, -1.5], [2.9, 2], [3.6, 5.5], [3.4, 9], [2.8, 13.5], [1.6, 16.6], [-0.4, 17], [-1.8, 14.6], [-2.4, 10], [-3.2, 7], [-4.6, 9.4], [-5.2, 7.6], [-4.4, 4], [-2.8, 1], [-2.3, -1.5]];
    const dita = line(open([[1.4, 9.4], [1.3, 13], [0.8, 16]].map(h))) + line(open([[-0.3, 9.4], [-0.3, 13], [-0.4, 16.4]].map(h))) + line(open([[-2.6, 7.4], [-2, 5], [-1.8, 3]].map(h)));
    // sagoma del braccio
    const est = [[-0.13, 0.6], [-0.06, 4.6], [0.08, 6.3], [0.24, 6.1], [0.42, 4.7], [0.62, 4.8], [0.82, 4], [0.98, 3.6]].map(u), est2 = [[0.1, 4.5], [0.26, 5], [0.45, 4.1], [0.7, 2.9], [0.94, 2.4], [1.02, 2.4]].map(f);
    const int2 = [[1.02, -2.3], [0.94, -2.3], [0.7, -2.7], [0.45, -3.7], [0.24, -4.3], [0.08, -3.7]].map(f), int = [[0.95, -3.4], [0.8, -3.9], [0.6, -4.8], [0.42, -4.9], [0.26, -4.4], [0.1, -4.4], [-0.02, -3.6], [-0.11, -1.8]].map(u);
    // il contorno interno si ferma all'ascella: sopra, la spalla si unisce al petto
    const tutto = closedPath([...est, ...est2, ...int2, ...int]);
    out += contorno(closedPath(mano.map(h)), C4.skin, 2.6) + `<path d="${open([...est, ...est2])} M${open([...int2, ...int.slice(0, 4)]).slice(1)}" fill="none" stroke="${C4.line}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` +
      fill(tutto, C4.skin) + fill(closedPath(mano.map(h)), C4.skin) + dita;
    // avambraccio
    out += mu('avambracci', f, [[-0.1, 2.6], [0.1, 4], [0.28, 4.5], [0.5, 3.4], [0.84, 1.7]], [[0.04, -0.2], [0.16, 0.3], [0.32, 0.5], [0.55, 0.4], [0.84, 0.3]], { fibers: 3 });
    out += mu('avambracci', f, [[0.04, -3], [0.16, -3.6], [0.3, -3.7], [0.52, -2.9], [0.84, -1.6]], [[0.06, -0.6], [0.18, -0.1], [0.34, 0.1], [0.56, 0], [0.84, -0.1]], { fibers: 3 });
    if (retro) {
      out += mu('tricipiti', u, [[0.3, 4.2], [0.48, 4.3], [0.66, 4], [0.86, 1.6]], [[0.26, 0.6], [0.46, 0.2], [0.66, 0.2], [0.86, 0.4]], { fibers: 3 });
      out += mu('tricipiti', u, [[0.2, -3.4], [0.42, -4.3], [0.62, -4], [0.86, -1.4]], [[0.2, -0.2], [0.44, -0.1], [0.66, -0.2], [0.86, 0]], { fibers: 3 });
      out += line(open([[0.92, -1.6], [0.98, 0], [0.92, 1.6]].map(u)), C4.def, 0.9, 0.9);
    } else {
      out += mu('tricipiti', u, [[0.34, 4.6], [0.55, 4.4], [0.74, 3.9], [0.9, 3]], [[0.4, 3.2], [0.56, 2.9], [0.74, 2.6], [0.9, 2.4]], { fibers: 1, muto: true });
      out += mu('tricipiti', u, [[0.24, -4], [0.44, -4.5], [0.64, -4.2], [0.84, -3.4]], [[0.26, -3], [0.46, -2.9], [0.66, -2.6], [0.84, -2.6]], { fibers: 1, muto: true });
      out += mu('bicipiti', u, [[0.24, -2.6], [0.44, -3.1], [0.66, -2.7], [0.94, -0.8]], [[0.3, 2.2], [0.48, 3], [0.68, 2.6], [0.94, 0.6]], { fibers: 3, split: [0.5] });
    }
    // deltoide: davanti (o dietro) e laterale
    out += mu(retro ? 'deltoidi-post' : 'deltoidi-ant', u, [[-0.1, -1.4], [0, -3.8], [0.14, -4.1], [0.3, -2.6], [0.48, 1.4]], [[-0.11, 0.4], [0, 1], [0.16, 1.4], [0.32, 1.8], [0.48, 2]], { fibers: 3 });
    out += mu('deltoidi', u, [[-0.11, 0.4], [0, 1], [0.16, 1.4], [0.32, 1.8], [0.48, 2]], [[-0.1, 1.2], [-0.03, 4.8], [0.1, 5.9], [0.26, 5.5], [0.48, 2.8]], { fibers: 3 });
  }
  return out;
}

// opts.sex   'f' = donna, altrimenti uomo
// opts.vista 'fronte' o 'retro' = una figura sola, più grande; senza, le due affiancate
// opts.zone  true = ogni muscolo porta data-mus con la sua chiave di MUSCLES (vedi muscoloAt)
export function bodyMapSVG(primary = [], secondary = [], opts = {}) {
  const sex = opts.sex === 'f' ? 'f' : 'm', mus = (k) => (primary.includes(k) ? 1 : secondary.includes(k) ? 2 : 0);
  const una = (x, retro) => figura(x, sex, retro, mus, opts.zone) + (opts.vista ? '' : // con una figura sola l'etichetta la mette la pagina
    `<text x="${x}" y="195.5" text-anchor="middle" font-size="9.5" font-weight="600" fill="${C4.ink}" font-family="'Public Sans',system-ui,sans-serif">${retro ? 'Retro' : 'Fronte'}</text>`);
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
