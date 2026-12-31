// A sample with answers: a matrix, one example in a row, the answer in the last column. (x, y, ±1) are two classes, (x, y) are numbers over a line.
// It is typed point by point, yes(a, b) and no(c), or thrown: classes(20, f), noisy(p, 20). A thrown sample is a hidden value, as in the mode
// "Chance": the picture shows it in the world number one of the seed, and "Another sample" takes the next seed. What is learned from it is hidden
// too, so any later figure may ask how it changes from sample to sample.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { Hidden, isHidden, isMatrix, isVector, matrix, number, pair } from '../../engine/values.js';
import { experiment, hash, inWorld, seedOf } from '../chance/trials.js';

export const WORLD = 4; // inputs are thrown evenly: |x| and |y| up to this number
export const seen = () => colors.series[1];     // blue: the sample and what is learned from it
export const beyond = () => colors.series[0];   // orange: the world the program has not seen
export const mistake = () => colors.series[5];

let worlds = { seed: null, list: [] }; // of the last seed: every row asks for the same samples
const worldOf = (seed, trial) => { if (worlds.seed !== seed) worlds = { seed, list: [] }; return (worlds.list[trial] ??= experiment(seed, trial)); };
/** f(D, …) that is dear to compute is computed once for the same sample and the same other arguments. */
export function remember(f) {
  const kept = new WeakMap();
  return (D, ...rest) => {
    const key = JSON.stringify(rest), of = kept.get(D) ?? new Map();
    kept.set(D, of);
    if (!of.has(key)) { if (of.size > 300) of.clear(); of.set(key, f(D, ...rest)); }
    return of.get(key);
  };
}
/** Things grown one after another, such as trees: next(D, list, …rest) makes one more, null if there are no more. A longer list is a continuation of the kept one. */
export function series(next) {
  const kept = new WeakMap();
  return (D, n, ...rest) => {
    const of = kept.get(D) ?? new Map(), key = JSON.stringify(rest), list = of.get(key) ?? [];
    kept.set(D, of); of.set(key, list);
    while (list.length < n && !list.ended) { const one = next(D, list, ...rest); if (one === null) list.ended = true; else list.push(one); }
    return list.slice(0, n); // a copy: the kept list will grow
  };
}
/** The value in the sample that is on the screen, or null if there is none, for instance when learning does not end. */
export function current(value, options) { try { return inWorld(value, worldOf(seedOf(options), 1)); } catch { return null; } }
let until = Infinity; // when the time for a rough answer is over
const ROUGH = 12, SLICE = 3, LEAST = 3; // ms for a frame, ms that every mean has all the same, and samples that it takes in any case
/** A hand is moving something: means are taken over as many samples as there is time for. */
export const hasten = (on) => { until = on ? performance.now() + ROUGH : Infinity; };
export const hurried = () => until !== Infinity;
/** The values of all the list in the samples 1, 2, …, n of this seed, or in fewer of them while a hand is moving something: the same number for each. null in place of a value that cannot be computed somewhere. */
export function acrossAll(values, options, n) {
  const seed = seedOf(options), end = Math.max(until, performance.now() + SLICE), out = values.map(() => []);
  for (let k = 0; k < n && (k < LEAST || until === Infinity || performance.now() < end); k++) values.forEach((v, j) => { if (out[j]) try { out[j].push(inWorld(v, worldOf(seed, k + 1))); } catch { out[j] = null; } });
  return out;
}
/** The same for one value; what goes wrong is thrown. */
export function across(value, options, n) {
  const seed = seedOf(options), end = Math.max(until, performance.now() + SLICE), out = [];
  for (let k = 0; k < n && (k < LEAST || until === Infinity || performance.now() < end); k++) out.push(inWorld(value, worldOf(seed, k + 1)));
  return out;
}

/** The middle one of the numbers. Errors have heavy tails: a few samples may decide the mean. */
export const median = (list) => { const s = [...list].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
export const farApart = (mean, middle) => mean > 0 && middle > 0 && mean > 1.3 * middle;
export const isClasses = (v) => isMatrix(v) && v.m[0].length === 3 && v.m.every((row) => Math.abs(row[2]) === 1);
export const isTable = (v) => isMatrix(v) && v.m[0].length === 2;
/** Points with the number of their class, 1, 2, 3, … */
export const isGroups = (v) => isMatrix(v) && v.m[0].length === 3 && !isClasses(v) && v.m.every((row) => Number.isInteger(row[2]) && row[2] >= 1 && row[2] <= 9);
export const tableOf = (v) => { if (!isTable(v)) throw new Error(T`Нужны точки (x, y): D = [1, 2; 2, 3; 3, 5]`); return v.m; };
/** A number of the normal law made of two even ones. */
export const bell = (a, b) => Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b);
export const spread = (s) => { if (!(number(s) >= 0)) throw new Error(T`Разброс не бывает отрицательным`); return s; };
/** The rows of a sample with two classes. */
export const examplesOf = (v) => { if (!isClasses(v)) throw new Error(T`Нужна выборка с двумя классами: data(yes(a, b), no(c))`); return v.m; };
export const size = (n, most) => { if (!Number.isInteger(number(n)) || n < 1 || n > most) throw new Error(T`Нужно целое число от ${1} до ${most}`); return n; };
const share = (p) => { if (!(number(p) >= 0 && p <= 1)) throw new Error(T`Доля лежит от 0 до 1`); return p; };
export const known = (v) => { if (isHidden(v)) throw new Error(T`Мир задают числами: f = (1, −2, 1)`); return v; };

const keep = (map, key, value) => { map.set(key, value); return value; };
/** A thrown sample; row(u) makes an example out of u(j), random numbers of its own. The example number j is the same for every size of the sample. */
export function thrown(label, n, row) {
  const name = hash(label), kept = new WeakMap();
  return new Hidden((world) => kept.get(world) ?? keep(kept, world, matrix(Array.from({ length: n }, (_, k) => row((j) => world.u(name, 4 * k + j), k)))));
}

const TOP = 6, xs = new Float64Array(TOP + 1).fill(1), ys = new Float64Array(TOP + 1).fill(1); // powers of the point that is asked about
const raise = (x, y, q) => { for (let d = 1; d <= q; d++) { xs[d] = xs[d - 1] * x; ys[d] = ys[d - 1] * y; } };
/** Features of a point up to the degree q: 1, x, y, x², xy, y², x³, … */
export function featuresOf(x, y, q) { const out = []; raise(x, y, q); for (let d = 0; d <= q; d++) for (let k = 0; k <= d; k++) out.push(xs[d - k] * ys[k]); return out; }
const DEGREE = { 3: 1, 6: 2, 10: 3, 15: 4, 21: 5, 28: 6 }; // by the number of weights
export const weights = (w) => { if (w?.score) return w; if (!isVector(w) || !(w.length in DEGREE)) throw new Error(T`Нужны три веса: (w₀, w₁, w₂)`); return w; };
export const degreeOf = (w) => DEGREE[w.length];
export const degree = (q) => { if (!Number.isInteger(number(q)) || q < 1 || q > 6) throw new Error(T`Нужно целое число от ${1} до ${6}`); return q; };
/** The score w₀ + w₁x + w₂y + w₃x² + w₄xy + w₅y² + …: its sign is the answer. */
export function scoreAt(w, x, y) {
  if (w.score) return w.score(x, y); // a model with a rule of its own, see model() in wide.js
  let s = w[0] + w[1] * x + w[2] * y;
  if (w.length > 3) { const q = DEGREE[w.length]; raise(x, y, q); for (let d = 2, at = 3; d <= q; d++) for (let k = 0; k <= d; k++) s += w[at++] * (xs[d - k] * ys[k]); }
  return s;
}

const labelled = (answer) => ({ args: [1, 40], f: (...points) => matrix(points.map((p) => [...pair(p), answer])) });
export const SAMPLE = {
  yes: labelled(1), no: labelled(-1),
  points: { args: [1, 40], f: (...all) => matrix(all.map((p) => [...pair(p)])) },
  kind: { args: [2, 40], f: (k, ...points) => { if (!Number.isInteger(number(k)) || k < 1 || k > 5) throw new Error(T`Нужно целое число от ${1} до ${5}`); return matrix(points.map((p) => [...pair(p), k])); } },
  data: { args: [1, 9], f: (...parts) => matrix(parts.flatMap((v) => (isGroups(v) || (isMatrix(v) && v.m[0].length === 3) ? v.m : examplesOf(v)))) },
  classes: {
    args: [2, 3], source: true,
    f([n, f, noise = 0], label) {
      size(known(n), 1000); weights(known(f)); share(known(noise));
      return thrown(label, n, (u) => {
        const x = WORLD * (2 * u(0) - 1), y = WORLD * (2 * u(1) - 1), right = scoreAt(f, x, y) > 0 ? 1 : -1;
        return [x, y, u(2) < noise ? -right : right];
      });
    },
  },
  clouds: { // round clouds with the deviation s around the centers; two of them are the classes +1 and −1, more are numbered
    args: [3, 7], source: true,
    f([n, s, ...centers], label) {
      size(known(n), 1000); spread(known(s)); centers.forEach((c) => pair(known(c)));
      return thrown(label, n, (u, k) => { const c = k % centers.length, [x, y] = centers[c]; return [x + s * bell(u(0), u(1)), y + s * bell(u(2), u(3)), centers.length === 2 ? 1 - 2 * c : c + 1]; });
    },
  },
  around: { // y = f(x) with a normal noise of the deviation s
    args: 3, bind: 'x', source: true,
    f([f, n, s], label) { size(known(n), 1000); spread(known(s)); return thrown(label, n, (u) => { const x = WORLD * (2 * u(0) - 1); return [x, f(x) + s * bell(u(1), u(2))]; }); },
  },
  counts: { // y is a Poisson number with the mean m(x)
    args: 2, bind: 'x', source: true,
    f([m, n], label) { size(known(n), 1000); return thrown(label, n, (u) => { const x = WORLD * (2 * u(0) - 1), mean = m(x); let p = Math.exp(-mean), k = 0, sum = p; while (sum < u(1) && k < 500) { k++; p *= mean / k; sum += p; } return [x, k]; }); },
  },
  noisy: { // the answer is 1 with the probability p(x), otherwise 0
    args: 2, bind: 'x', source: true,
    f([p, n], label) { size(known(n), 1000); return thrown(label, n, (u) => { const x = WORLD * (2 * u(0) - 1); return [x, +(u(1) < p(x))]; }); },
  },
};

/** A circle for +1 and a cross for −1. They are wider than the handles of points that can be dragged. */
export function mark(plane, [x, y], answer, r = 9) {
  const { scale } = plane.view, [a, b] = [r * scale, r * plane.scaleY];
  if (answer > 2) { // the third class is a triangle, the fourth a square
    const n = answer === 3 ? 3 : 4, turn = n === 3 ? Math.PI / 2 : Math.PI / 4;
    plane.line(Array.from({ length: n }, (_, k) => { const t = turn + (2 * Math.PI * k) / n; return [x + 1.25 * a * Math.cos(t), y + 1.25 * b * Math.sin(t)]; }), { closed: true, fill: colors.paper, width: 2.4 });
    return;
  }
  if (answer === 1) { plane.dot([x, y], r, colors.paper, colors.ink, 2.4); return; }
  const arm = r > 8 ? 1.15 : 0.8; // out of the white handle of a point that can be dragged
  for (const k of [1, -1]) plane.line([[x - arm * a, y - arm * k * b], [x + arm * a, y + arm * k * b]], { width: 2.6 });
}
export const drawSample = (plane, { m }) => {
  const r = m.length > 150 ? 4 : m.length > 40 ? 6 : m.length > 20 ? 7.5 : 9, coded = m[0].length === 2 && m.every(([, y]) => y === 0 || y === 1) && m.some(([, y]) => y === 1); // points on the axis are only points
  for (const row of m) if (row.length === 3) mark(plane, row, row[2], r); else if (coded) mark(plane, row, row[1] || -1, r); else plane.dot(row, Math.min(r, 6), seen());
};
