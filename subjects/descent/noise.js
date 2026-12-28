// Descent with a noisy gradient: one path or a cloud of them, steps by random batches of a table, methods with a step of its own for each coordinate.
// Every random number comes from the seed of the row, so a scene looks the same each time it is opened.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, number, pair, show } from '../../engine/values.js';
import { missOf } from '../surfaces/extrema.js';
import { BIND, add, rate, ink, size } from '../surfaces/vector.js';
import { count, longestOf, way } from './run.js';
import { slope } from './ways.js';

/** Random numbers from 0 to 1 (mulberry32) and normal ones with the mean 0 and the deviation 1. */
export function dice(seed) {
  let state = (Math.round(seed * 7919) + 1) >>> 0;
  const next = () => { state = (state + 0x6d2b79f5) >>> 0; let z = state; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
  return { next, normal: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) };
}
const FAR = 1e6, fine = (p) => p.every((x) => Math.abs(x) < FAR);
/** Repeats a step n times: move(p, g, k) gives the next point, g is the gradient with noise of the deviation sigma in every coordinate. */
function wander(f, start, n, sigma, seed, move) {
  const path = [start], { normal } = dice(seed);
  for (let k = 0; k < n; k++) { const p = path.at(-1), g = slope(f, p).map((x) => (sigma ? x + sigma * normal() : x)), next = move(p, g, k); if (!fine(next)) return { path, lost: true }; path.push(next); }
  return { path, lost: false };
}
export const sgd = (f, p, h, sigma, n, seed) => wander(f, p, n, sigma, seed, (x, g) => add(x, g, -h));
const cool = (f, p, h, sigma, n, seed) => wander(f, p, n, sigma, seed, (x, g, k) => add(x, g, -h / (1 + k / 10)));

const TINY = 1e-8;
/** Methods that divide the step by the size of the past gradients, in every coordinate separately. */
export function adaptive(name, f, start, h, n, sigma = 0, seed = 1) {
  const [b1, b2] = name === 'adam' ? [0.9, 0.999] : [0, 0.9]; let m = start.map(() => 0), v = start.map(() => 0);
  return wander(f, start, n, sigma, seed, (p, g, k) => {
    if (name === 'adagrad') { v = v.map((x, i) => x + g[i] ** 2); return p.map((x, i) => x - (h * g[i]) / (Math.sqrt(v[i]) + TINY)); }
    m = m.map((x, i) => b1 * x + (1 - b1) * g[i]); v = v.map((x, i) => b2 * x + (1 - b2) * g[i] ** 2);
    const [c1, c2] = name === 'adam' ? [1 - b1 ** (k + 1), 1 - b2 ** (k + 1)] : [1, 1];
    return p.map((x, i) => x - (h * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + TINY));
  });
}
const scaled = (name, color) => way([4, 6], color, (f, p, h, n, sigma, seed) => adaptive(name, f, p, number(h), count(n), sigma, seed));

// ---------- a table of examples: the line y = k x + b, p = (k, b) ----------

const rowsOf = (d) => { if (!isMatrix(d) || d.m[0].length !== 2) throw new Error(T`Точки пишутся строками таблицы: [0, 1; 1, 2; 2, 4]`); return d.m; };
/** The gradient of the square of one miss. */
const pull = ([x, y], [k, b]) => { const miss = k * x + b - y; return [2 * miss * x, 2 * miss]; };
const mean = (list) => list.reduce((s, g) => add(s, g, 1 / list.length), [0, 0]);
/** Batches of an epoch: the table in a random order cut into pieces. */
function* batches(rows, size0, random) {
  for (;;) { const order = rows.map((r) => [random.next(), r]).sort((a, b) => a[0] - b[0]).map((o) => o[1]); for (let k = 0; k < order.length; k += size0) yield order.slice(k, k + size0); }
}

export const NOISE = {
  functions: {
    miss: { args: 2, f: (d, q) => missOf(d, pair(q)) },
    spread: { args: 3, f: (h, sigma, l) => (number(h) * number(sigma) ** 2) / (number(l) * (2 - h * l)) }, // the variance around the bottom of l x²/2 after many steps
  },
  shapes: {
    cloud: { // many runs at once; the points where they are after the same number of steps
      args: 6, bind: BIND, color: rate,
      make([f, p, h, sigma, n, runs]) {
        const steps = Math.min(400, count(n)), many = Math.max(2, Math.min(300, Math.round(number(runs)))), all = Array.from({ length: many }, (_, i) => sgd(f, pair(p), number(h), number(sigma), steps, i + 1).path);
        return { f, all, steps, path: sgd(f, pair(p), h, 0, steps, 1).path, swarm: true };
      },
      describe({ all }) { const last = all.map((w) => w.at(-1)), c = mean(last), v = [0, 1].map((i) => last.reduce((s, p) => s + (p[i] - c[i]) ** 2, 0) / last.length); return T`в конце: среднее ${show(c.map((x) => +x.toFixed(4) + 0), 3)}, дисперсии ${show(v, 3)}`; },
      draw(plane, { all, path }, { s, items }) {
        const k = Math.round(s * longestOf(items)), at = (w) => w[Math.min(w.length - 1, k)];
        for (const w of all) plane.dot(at(w), 2.6, rate(), null);
        plane.line(path.slice(0, k + 1), { color: ink(), width: 2 }); plane.dot(at(path), 5, ink());
      },
    },
    sgd: way(6, 0, (f, p, h, sigma, n, seed) => sgd(f, p, number(h), number(sigma), count(n), number(seed))),
    cool: way(6, 3, (f, p, h, sigma, n, seed) => cool(f, p, number(h), number(sigma), count(n), number(seed))),
    adagrad: scaled('adagrad', 2), rmsprop: scaled('rmsprop', 3), adam: scaled('adam', 4),
    votes: { // where every example pulls, and the mean of a random batch next to the mean of all
      args: [2, 4], color: rate,
      make([d, p, b, seed = 1]) { const rows = rowsOf(d), at = pair(p), all = rows.map((r) => pull(r, at).map((x) => -x)), part = b === undefined ? [] : batches(rows, Math.max(1, Math.min(rows.length, Math.round(number(b)))), dice(number(seed))).next().value; return { at, all, whole: mean(all), part: part.map((r) => pull(r, at).map((x) => -x)) }; },
      describe: ({ whole, part }) => (part.length ? T`все ${show(whole, 3)}, батч ${show(mean(part), 3)}` : T`среднее ${show(whole, 3)}`),
      draw(plane, { at, all, whole, part }) {
        const far = Math.max(1e-9, ...all.map(size)), k = Math.min(1, (0.42 * plane.view.scale * Math.min(plane.w, plane.h)) / far); // long arrows are all made shorter alike
        for (const g of all) plane.arrow(at, add(at, g, k), { color: colors.label, width: 1.4, alpha: 0.7 });
        for (const g of part) plane.arrow(at, add(at, g, k), { color: rate(), width: 1.8, alpha: 0.6 });
        plane.arrow(at, add(at, whole, k), { color: ink(), width: 4 });
        if (part.length) plane.arrow(at, add(at, mean(part), k), { color: rate(), width: 4 });
      },
    },
    learn: { // descent by random batches; the line in the panel follows it
      ...way(6, 0, null), bind: undefined,
      make([d, p, h, b, n, seed]) {
        const rows = rowsOf(d), queue = batches(rows, Math.max(1, Math.min(rows.length, Math.round(number(b)))), dice(number(seed))), f = (k, c) => missOf(d, [k, c]), path = [pair(p)];
        let lost = false;
        for (let k = 0; k < count(n); k++) { const at = path.at(-1), next = add(at, mean(queue.next().value.map((r) => pull(r, at))), -number(h)); if (!fine(next)) { lost = true; break; } path.push(next); }
        return { f, start: path[0], path, lost, data: rows };
      },
    },
  },
};
