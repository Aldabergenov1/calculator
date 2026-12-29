// A network: its weights, the way forward, the way back, what can be made of it. A value of the language is the list of all weights with the
// network itself in `net`, so rows, links and checks see plain numbers. Training is in train.js, nothing here draws.
import { T } from '../../engine/i18n.js';
import { isMatrix, matrix, number, triple, pair } from '../../engine/values.js';

/** A hand moves a heavy scene: answers may be rougher until it stops, see hasten in engine/workbench.js. */
export const hand = { quick: false, left: 0 }; // left: additions that training may still spend in this rough scene
/** Every argument may be within its bounds while all of them together would stop the page for a minute. n: additions, about; a second does 4·10⁸. */
export const afford = (n, most = 6e8) => { if (n > most) throw new Error(T`Слишком долгий счёт, возьми числа поменьше`); };

export const relu = (t) => Math.max(t, 0);
/** W[k][i][j] goes from the unit j of the layer k to the unit i of the next one, b[k][i] is the shift; every layer but the last one is bent by relu.
 * skip: a hidden layer of the same size as the one before it adds its input to what it says: a[k] = a[k - 1] + relu(z[k]). */
export function network(W, b, skip = false) {
  const flat = W.flatMap((w, k) => w.flatMap((row, i) => [...row, b[k][i]])), sizes = [W[0][0].length, ...W.map((w) => w.length)];
  return Object.assign(flat, { net: { W, b, sizes, skip }, about: () => (skip ? T`слои ${sizes.join(' → ')} с обходами, весов ${flat.length}` : T`слои ${sizes.join(' → ')}, весов ${flat.length}`) });
}
export const netOf = (f) => { if (!f?.net) throw new Error(T`Нужна сеть: shallow(0, (1, 0, 1))`); return f.net; };
export const oneToOne = (f) => { const net = netOf(f); if (net.sizes[0] !== 1 || net.sizes.at(-1) !== 1) throw new Error(T`Нужна сеть с одним входом и одним выходом`); return net; };
export const twoToOne = (f) => { const net = netOf(f); if (net.sizes[0] !== 2 || net.sizes.at(-1) !== 1) throw new Error(T`Нужна сеть с двумя входами и одним выходом: sheet(0, (1, 0, 0, 1))`); return net; };

/** Is there a wire around the layer k? */
export const around = ({ sizes, skip }, k) => Boolean(skip) && k > 1 && k < sizes.length - 1 && sizes[k] === sizes[k - 1];

/** Values on the way forward: a[0] is the input, z[k] and a[k] are before and after the bend. */
export function forward(net, x) {
  const { W, b } = net, a = [x], z = [x];
  W.forEach((w, k) => { z.push(w.map((row, i) => row.reduce((s, v, j) => s + v * a[k][j], b[k][i]))); a.push(k === W.length - 1 ? z[k + 1] : around(net, k + 1) ? z[k + 1].map((t, i) => a[k][i] + relu(t)) : z[k + 1].map(relu)); });
  return { a, z };
}
/** Derivatives of the loss on the way back, by the derivative at the output: at every z and at every a. */
export function backward(net, { a, z }, out) {
  const { W } = net, last = W.length, dz = Array(last + 1), da = Array(last + 1);
  da[last] = dz[last] = out;
  for (let k = last - 1; k >= 0; k--) { da[k] = a[k].map((_, j) => W[k].reduce((s, row, i) => s + row[j] * dz[k + 1][i], 0)); if (k < last - 1 && around(net, k + 1)) da[k].forEach((_, j) => { da[k][j] += da[k + 1][j]; }); dz[k] = k ? da[k].map((d, j) => (z[k][j] > 0 ? d : 0)) : da[k]; }
  return { dz, da };
}
export const valueOf = (net, ...x) => forward(net, x).a.at(-1)[0];

/** The way forward without new arrays, for many points in a row. at(x, y): what all the hidden units get before the bend, one list for all calls, and the
 * answer after it; key(): which of the units are on, as a number: the same number means the same linear function. */
export function quickly(net) {
  const { W, b, sizes } = net, L = W.length, flat = W.map((w) => Float64Array.from(w.flat())), count = sizes.slice(1, -1).reduce((s, n) => s + n, 0), all = new Float64Array(count + 1), a = sizes.map((n) => new Float64Array(n)), round = sizes.map((_, k) => around(net, k));
  return {
    count,
    at(x, y = 0) { a[0][0] = x; if (sizes[0] > 1) a[0][1] = y; for (let k = 0, c = 0; k < L; k++) { const from = a[k], p = from.length, w = flat[k], end = k === L - 1; for (let i = 0; i < (end ? 1 : sizes[k + 1]); i++, c++) { let z = b[k][i]; for (let j = 0; j < p; j++) z += w[i * p + j] * from[j]; all[c] = z; a[k + 1][i] = (z > 0 || end ? z : 0) + (round[k + 1] ? from[i] : 0); } } return all; },
    key() { let h = 7, g = 11; for (let c = 0; c < count; c++) { const on = all[c] > 0 ? 49 : 48; h = (Math.imul(h, 31) + on) >>> 0; g = (Math.imul(g, 16777619) ^ on) >>> 0; } return h + 2 ** 32 * (g & 0xfffff); },
  };
}

const MANY = 5000; // bends that still can be counted between two frames
const cache = new WeakMap(); // network -> its bends
/** Places on the line where the graph changes its slope, for any number of layers. Between two such places every unit is a straight line, so a new one is where a unit passes zero. */
export function kinks(net) {
  if (cache.has(net)) return cache.get(net);
  let cuts = [], first = 0; // first: where the units of the layer begin in the list
  const run = quickly(net), answer = (x) => run.at(x)[run.count];
  const spots = (list) => list.length ? [[list[0] - 2, list[0] - 1], ...list.slice(1).map((q, k) => [list[k] + (q - list[k]) / 3, list[k] + (2 * (q - list[k])) / 3]), [list.at(-1) + 1, list.at(-1) + 2]] : [[-1, 1]];
  for (let k = 1; k < net.sizes.length - 1; k++) {
    const found = [...cuts];
    spots(cuts).forEach(([p, q], n) => {
      const from = cuts[n - 1] ?? -Infinity, to = cuts[n] ?? Infinity, u = run.at(p).slice(first, first + net.sizes[k]), v = run.at(q);
      u.forEach((at, i) => { const slope = (v[first + i] - at) / (q - p), x = p - at / slope; if (Math.abs(slope) > 1e-12 && x > from && x < to) found.push(x); });
    });
    first += net.sizes[k];
    cuts = found.sort((x, y) => x - y).filter((x, n, all) => !n || x - all[n - 1] > 1e-9);
    if (cuts.length > MANY) throw new Error(T`Изломов больше ${MANY}, столько здесь не сосчитать`);
  }
  const slopes = spots(cuts).map(([p, q]) => (answer(q) - answer(p)) / (q - p)), out = cuts.filter((_, n) => Math.abs(slopes[n + 1] - slopes[n]) > 1e-7 * (1 + Math.abs(slopes[n])));
  cache.set(net, out);
  return out;
}

/** Pieces of the plane made by the lines of one hidden layer: one, one more for every line, one more for every line but the first through a crossing. */
export function piecesOfPlane({ W, b, sizes }) {
  if (sizes.length !== 3) throw new Error(T`Точное число кусков считается для одного скрытого слоя`);
  const all = []; // units with a common line change the slope across it together, sometimes by nothing: relu(x) − relu(−x) = x
  W[0].forEach(([p, q], j) => { const l = Math.hypot(p, q); if (!l || !W[1][0][j]) return; const s = p < -1e-12 || (Math.abs(p) <= 1e-12 && q < 0) ? -1 : 1, one = [p, q, b[0][j]].map((v) => (s * v) / l), same = all.find((m) => m.one.every((v, i) => Math.abs(v - one[i]) < 1e-9)), jump = W[1][0][j] * l; if (same) same.jump += jump; else all.push({ one, jump }); });
  const lines = all.filter((m) => Math.abs(m.jump) > 1e-9).map((m) => m.one);
  const crossings = [];
  lines.forEach(([a, c, d], i) => lines.slice(0, i).forEach(([p, q, r]) => { const det = a * q - c * p; if (Math.abs(det) < 1e-9) return; const z = [(c * r - d * q) / det, (d * p - a * r) / det]; if (!crossings.some((o) => Math.hypot(o[0] - z[0], o[1] - z[1]) < 1e-7)) crossings.push(z); }));
  return 1 + lines.length + crossings.reduce((s, [x, y]) => s + lines.filter(([a, c, d]) => Math.abs(a * x + c * y + d) < 1e-7).length - 1, 0);
}

export const tableOf = (D) => { if (!isMatrix(D) || D.m[0].length !== 2) throw new Error(T`Нужны точки (x, y): D = points((1, 2), (2, 3))`); return D.m; };
export const whole = (n, from, to) => { if (!Number.isInteger(number(n)) || n < from || n > to) throw new Error(T`Нужно целое число от ${from} до ${to}`); return n; };

/** The network g after the network f. The output layer of f and the first layer of g are both without a bend, so they become one layer. */
export function then(f, g) {
  const [p, q] = [netOf(f), netOf(g)], last = p.W.length - 1, [U, u] = [p.W[last], p.b[last]];
  if (p.sizes.at(-1) !== q.sizes[0]) throw new Error(T`У первой сети выходов ${p.sizes.at(-1)}, а у второй входов ${q.sizes[0]}`);
  const joint = q.W[0].map((row) => U[0].map((_, j) => row.reduce((s, v, i) => s + v * U[i][j], 0))), shift = q.W[0].map((row, i) => row.reduce((s, v, j) => s + v * u[j], q.b[0][i]));
  return network([...p.W.slice(0, last), joint, ...q.W.slice(1)], [...p.b.slice(0, last), shift, ...q.b.slice(1)]);
}
/** The parabola x² from 0 to 1 made of n folds: x − t(x)/4 − t(t(x))/16 − …, where t is the fold. Three units in a layer: two for the fold, one carries the sum. */
export function parabola(n) {
  const W = [[[1], [1], [1]]], b = [[0, -0.5, 0]];
  for (let k = 1; k < n; k++) { const share = 4 ** -k; W.push([[2, -4, 0], [2, -4, 0], [-2 * share, 4 * share, 1]]); b.push([0, -0.5, 0]); }
  return network([...W, [[-2 * 4 ** -n, 4 * 4 ** -n, 1]]], [...b, [0]]);
}
/** One hidden layer that passes through n + 1 points of the graph of g, at equal distances from 0 to 1. */
function broken(g, n) {
  const at = Array.from({ length: n + 1 }, (_, k) => g(k / n)), slopes = Array.from({ length: n }, (_, k) => (at[k + 1] - at[k]) * n);
  return network([slopes.map(() => [1]), [slopes.map((s, k) => s - (k ? slopes[k - 1] : 0))]], [slopes.map((_, k) => -k / n), [at[0]]]);
}
const FINE = 4096;
/** The largest distance between a function and a network from 0 to 1. */
export function worst(g, net) { let most = 0; for (let k = 0; k <= FINE; k++) most = Math.max(most, Math.abs(g(k / FINE) - valueOf(net, k / FINE))); return most; }

export const NET = {
  shallow: { args: [2, 9], f: (c, ...units) => { units.forEach(triple); return network([units.map(([w]) => [w]), [units.map(([, , v]) => v)]], [units.map(([, s]) => s), [number(c)]]); } },
  sheet: { args: [2, 9], f: (c, ...units) => { for (const u of units) if (!Array.isArray(u) || u.length !== 4) throw new Error(T`У узла с двумя входами четыре числа: (w₁, w₂, b, v)`); return network([units.map((u) => u.slice(0, 2)), [units.map((u) => u[3])]], [units.map((u) => u[2]), [number(c)]]); } },
  then: { args: 2, f: then },
  times: { args: 2, f: (f, n) => { let out = f; for (let k = 1; k < whole(n, 1, 12); k++) out = then(out, f); netOf(f); return out; } },
  parabola: { args: 1, f: (n) => parabola(whole(n, 1, 12)) },
  broken: { args: 2, bind: 'x', f: (g, n) => broken(g, whole(n, 1, 1024)) },
  worst: { args: 2, bind: 'x', f: (g, f) => worst(g, oneToOne(f)) },
  points: { args: [1, 20], f: (...list) => matrix(list.map(pair)) },
  value: { args: 2, f: (f, x) => { const net = netOf(f), at = [x].flat(); if (net.sizes[0] !== at.length) throw new Error(T`Входов у сети ${net.sizes[0]}`); return valueOf(net, ...at); } },
  parts: { args: 1, f: (f) => (netOf(f).sizes[0] === 2 ? piecesOfPlane(twoToOne(f)) : kinks(oneToOne(f)).length + 1) },
};
