// Training of small networks right in the scene, by Adam on all examples at once, in typed loops: thousands of steps have to fit between two frames.
// Examples (x, y) are taught by the mean square, examples (x₁, x₂, ±1) by the logarithmic loss.
import { T } from '../../engine/i18n.js';
import { isMatrix, isVector, matrix, number } from '../../engine/values.js';
import { afford, around, forward, hand, netOf, network, oneToOne, quickly, tableOf, twoToOne, valueOf, whole } from './net.js';

export const isClasses = (v) => isMatrix(v) && v.m[0].length === 3 && v.m.every((r) => Math.abs(r[2]) === 1);
/** Random numbers that are the same in every browser: mulberry32. */
export function dice(seed) { let t = seed * 7919 + 17; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
const bell = (u) => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());

/** One hidden layer whose bends are thrown over the picture; the network number seed. */
function beginning(h, seed) {
  const u = dice(seed), units = Array.from({ length: h }, () => { const w = (u() < 0.5 ? -1 : 1) * (0.5 + u()), at = -4 + 8 * u(); return [w, -w * at, 0.6 * (2 * u() - 1)]; });
  return network([units.map(([w]) => [w]), [units.map(([, , v]) => v)]], [units.map(([, c]) => c), [0]]);
}
/** Any number of layers: weights of He, the bends of the first layer pass through random places of the picture. */
export function deepOf(sizes, seed, skip = false, share = 1) {
  if (!isVector(sizes) || sizes.length < 3 || sizes.length > 36) throw new Error(T`Нужны размеры слоёв: (1, 8, 8, 1)`);
  sizes.forEach((n) => whole(n, 1, 32));
  const u = dice(seed), W = sizes.slice(1).map((n, k) => Array.from({ length: n }, () => Array.from({ length: sizes[k] }, () => bell(u) * Math.sqrt((k === sizes.length - 2 ? 1 : 2) / sizes[k]))));
  if (share !== 1) W.forEach((w, k) => { if (k && k < W.length - 1) w.forEach((row, i) => { row.forEach((x, j) => { row[j] = x * share; }); }); });
  return network(W, W.map((w, k) => w.map((row) => (k === 0 ? -row.reduce((s, v) => s + v * (6 * u() - 3), 0) : k === W.length - 1 ? 0 : 0.4 * (u() - 0.5)))), skip);
}

const RATE = 0.03, STAY = 20, runs = new Map(); // STAY: every so many steps the state is kept, the steps between are made again
/** The network after n steps. */
export function trained(f, D, n, rate = RATE, off = 0) {
  const net = netOf(f), classes = isClasses(D), rows = classes ? D.m : tableOf(D), { sizes } = classes ? twoToOne(f) : oneToOne(f), round = sizes.map((_, k) => around(net, k)), key = JSON.stringify([f, sizes, rows, net.skip, rate, off]), d = sizes[0];
  if (!(number(off) >= 0 && off < 1)) throw new Error(T`Доля выключенных узлов от 0 до 1`);
  if (!(number(rate) > 0)) throw new Error(T`Шаг должен быть больше нуля`);
  whole(n, 0, 5000);
  afford(n * rows.length * f.length);
  if (!runs.has(key)) { if (runs.size > 40) runs.clear(); runs.set(key, [{ w: Float64Array.from(f), m: new Float64Array(f.length), v: new Float64Array(f.length) }]); }
  const kept = runs.get(key);
  if (hand.quick) { const step = rows.length * f.length, most = (kept.length - 1) * STAY + Math.max(STAY, Math.floor(hand.left / step)); hand.left -= Math.max(0, Math.min(n, most) - (kept.length - 1) * STAY) * step; n = Math.min(n, most); } // the rest of the way is made when the hand stops
  const from = Math.min(kept.length - 1, Math.floor(n / STAY)), at = kept[from], w = at.w.slice(), m = at.m.slice(), v = at.v.slice(), g = new Float64Array(w.length);
  const L = sizes.length - 1, a = sizes.map((s) => new Float64Array(s)), back = sizes.map((s) => new Float64Array(s)), on = sizes.map((s) => new Uint8Array(s)), live = sizes.map((s) => new Float64Array(s)), start = [0];
  for (let k = 0; k < L; k++) start.push(start[k] + sizes[k + 1] * (sizes[k] + 1));
  for (let t = from * STAY + 1; t <= n; t++) {
    g.fill(0);
    const luck = off && dice(t);
    for (const row of rows) {
      for (let j = 0; j < d; j++) a[0][j] = row[j];
      for (let k = 0; k < L; k++) for (let i = 0, c = start[k], p = sizes[k]; i < sizes[k + 1]; i++, c += p + 1) { let s = w[c + p]; for (let j = 0; j < p; j++) s += w[c + j] * a[k][j]; a[k + 1][i] = (k < L - 1 && s < 0 ? 0 : s) + (round[k + 1] ? a[k][i] : 0); on[k + 1][i] = s > 0 ? 1 : 0; if (off && k < L - 1) { live[k + 1][i] = luck() < off ? 0 : 1 / (1 - off); a[k + 1][i] *= live[k + 1][i]; } }
      const out = a[L][0], y = row[d];
      back[L][0] = (classes ? -y / (1 + Math.exp(y * out)) : 2 * (out - y)) / rows.length;
      for (let k = L - 1; k >= 0; k--) {
        back[k].fill(0); if (round[k + 1]) back[k].set(back[k + 1]);
        for (let i = 0, p = sizes[k], c = start[k]; i < sizes[k + 1]; i++, c += p + 1) { const e = back[k + 1][i] * (off && k < L - 1 ? live[k + 1][i] : 1); if (!e || (k < L - 1 && !on[k + 1][i])) continue; g[c + p] += e; for (let j = 0; j < p; j++) { g[c + j] += e * a[k][j]; back[k][j] += e * w[c + j]; } }
      }
    }
    const cm = 1 - 0.9 ** t, cv = 1 - 0.999 ** t;
    for (let j = 0; j < w.length; j++) { m[j] = 0.9 * m[j] + 0.1 * g[j]; v[j] = 0.999 * v[j] + 0.001 * g[j] * g[j]; w[j] -= (rate * m[j]) / cm / (Math.sqrt(v[j] / cv) + 1e-8); }
    if (t % STAY === 0 && kept.length === t / STAY) kept.push({ w: w.slice(), m: m.slice(), v: v.slice() });
  }
  let c = 0;
  const W = [], b = [];
  for (let k = 0; k < L; k++) { W.push([]); b.push([]); for (let i = 0; i < sizes[k + 1]; i++) { W[k].push([...w.subarray(c, c + sizes[k])]); b[k].push(w[c + sizes[k]]); c += sizes[k] + 1; } }
  return n ? network(W, b, net.skip) : network(net.W, net.b, net.skip);
}
export function lossOn(net, rows) { const run = quickly(net), out = (x, y) => run.at(x, y)[run.count]; return rows.reduce((s, r) => s + (r.length === 3 ? Math.log1p(Math.exp(-r[2] * out(r[0], r[1]))) : (out(r[0]) - r[1]) ** 2), 0) / rows.length; }
export const wrongOn = (net, rows) => rows.filter(([x, y, c]) => c * valueOf(net, x, y) <= 0).length;

/** n points of two classes that no line divides, the set number seed. kind(u) makes one point (x, y, ±1). */
const thrown = (kind) => ({ args: [1, 2], f: (n, seed = 1) => { const u = dice(seed + 500); whole(n, 2, 300); whole(seed, 1, 999); return matrix(Array.from({ length: n }, (_, k) => kind(u, k))); } });
export const TRAIN = {
  start: { args: [1, 2], f: (h, seed = 1) => beginning(whole(h, 1, 30), whole(seed, 1, 999)) },
  deep: { args: [1, 2], f: (sizes, seed = 1) => deepOf(sizes, whole(seed, 1, 999)) },
  skips: { args: [1, 3], f: (sizes, seed = 1, share = 1) => deepOf(sizes, whole(seed, 1, 999), true, number(share)) },
  trained: { args: [3, 5], f: trained },
  silent: { args: 2, f: (f, D) => { const net = netOf(f); if (!isClasses(D)) tableOf(D); const all = D.m.map((r) => forward(net, r.slice(0, net.sizes[0])).z.slice(1, -1)); return all[0].reduce((s, layer, k) => s + layer.filter((_, i) => all.every((z) => !(z[k][i] > 0))).length, 0); } },
  loss: { args: 2, f: (f, D) => (isClasses(D) ? lossOn(twoToOne(f), D.m) : lossOn(oneToOne(f), tableOf(D))) },
  wrong: { args: 2, f: (f, D) => { if (!isClasses(D)) throw new Error(T`Нужны точки двух классов: rings(60)`); return wrongOn(twoToOne(f), D.m); } },
  rings: thrown((u, k) => { const r = k % 2 ? 1.3 * Math.sqrt(u()) : 2.1 + u(), a = 2 * Math.PI * u(); return [r * Math.cos(a), r * Math.sin(a), k % 2 ? 1 : -1]; }),
  spirals: thrown((u, k) => { const c = k % 2 ? 1 : -1, t = 0.4 + 2.6 * Math.sqrt(u()), a = 1.9 * t + (c > 0 ? Math.PI : 0); return [t * Math.cos(a) + 0.12 * bell(u), t * Math.sin(a) + 0.12 * bell(u), c]; }),
};
