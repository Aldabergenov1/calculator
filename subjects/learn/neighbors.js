// Models that only remember: the answer of the k nearest examples. And what becomes of nearness when there are many features.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { Hidden, isHidden, number, pair, show } from '../../engine/values.js';
import { current, isClasses, isGroups, isTable, known, remember, seen, size } from './sample.js';
import { model } from './wide.js';
import { hash } from '../chance/trials.js';

const count = (k, most) => { if (!Number.isInteger(number(k)) || k < 1 || k > most) throw new Error(T`Соседей от ${1} до ${most}`); return k; };
/** The k rows nearest to the point, by the squared distance. A few of many: no need to sort them all. */
export function nearest(rows, k, far) {
  const best = [];
  for (const r of rows) { const d = far(r); if (best.length < k || d < best[best.length - 1][0]) { let i = best.length; while (i && best[i - 1][0] > d) i--; best.splice(i, 0, [d, r]); if (best.length > k) best.pop(); } }
  return best;
}
const CLOSE = 64, PLACES = 1500;
/** What models with different k ask about the same sample and the same places: sums over 1, 2, …, 64 nearest examples, computed once for a place. A place where two examples are equally far is left to polling. */
const tallies = new WeakMap();
function tallyOf(m) {
  let kept = tallies.get(m); if (kept) return kept;
  const n = m.length, xs = Float64Array.from(m, (r) => r[0]), ys = Float64Array.from(m, (r) => r[1]), answers = Float64Array.from(m, (r) => r[2]), far = new Float64Array(n), order = new Int32Array(n), box = new Int32Array(n), count = new Int32Array(n + 1), places = new Map();
  const at = (x, y) => {
    const row = places.get(x)?.get(y); if (row !== undefined) return row;
    if (places.size >= PLACES) return null;
    let high = 0; for (let i = 0; i < n; i++) { const a = xs[i] - x, b = ys[i] - y, d = far[i] = a * a + b * b; if (d > high) high = d; }
    const most = Math.min(CLOSE, n), scale = high ? (n - 1e-6) / high : 0; count.fill(0); // squared distances are spread about evenly: they are put into n boxes, and only neighbors in a box are to be compared
    for (let i = 0; i < n; i++) { box[i] = far[i] * scale; count[box[i] + 1]++; }
    for (let i = 0; i < n; i++) count[i + 1] += count[i];
    for (let i = 0; i < n; i++) order[count[box[i]]++] = i;
    const last = count[box[order[most - 1]]]; // the end of the box where the place number most is
    for (let i = 1; i < last; i++) { const t = order[i], d = far[t]; let j = i; while (j && far[order[j - 1]] > d) { order[j] = order[j - 1]; j--; } order[j] = t; }
    const sums = new Float64Array(most + 1); let even = false;
    for (let i = 0; i < most; i++) { sums[i + 1] = sums[i] + answers[order[i]]; if (i && far[order[i]] === far[order[i - 1]]) even = true; }
    if (most < n && last > most && far[order[most]] === far[order[most - 1]]) even = true;
    if (!places.has(x)) places.set(x, new Map());
    places.get(x).set(y, even ? null : sums); return even ? null : sums;
  };
  tallies.set(m, kept = at); return kept;
}
/** The sum of the answers of the k nearest, for pictures and errors that ask thousands of times. xs, ys, answers: columns of the sample. */
function polling(m, k) {
  const n = m.length, xs = Float64Array.from(m, (r) => r[0]), ys = Float64Array.from(m, (r) => r[1]), answers = Float64Array.from(m, (r) => r[2]), far = new Float64Array(n), order = new Int32Array(n);
  return (x, y) => {
    let first = 0;
    for (let i = 0; i < n; i++) { const a = xs[i] - x, b = ys[i] - y; far[i] = a * a + b * b; order[i] = i; if (far[i] < far[first]) first = i; }
    for (let low = 0, high = n - 1; low < high && k < n;) { // the k nearest come first, in any order
      const middle = far[order[(low + high) >> 1]]; let i = low, j = high;
      while (i <= j) { while (far[order[i]] < middle) i++; while (far[order[j]] > middle) j--; if (i <= j) { const t = order[i]; order[i++] = order[j]; order[j--] = t; } }
      if (k - 1 <= j) high = j; else if (k - 1 >= i) low = i; else break;
    }
    let sum = 0; for (let i = 0; i < k; i++) sum += answers[order[i]];
    return sum || answers[first] * 1e-3; // an even vote is decided by the nearest one
  };
}
const near = (m, k, x, y) => nearest(m, k, (r) => (r[0] - x) ** 2 + (r[1] - y) ** 2);
function knn(D, k) {
  if (!D?.m) throw new Error(T`Нужны точки с ответами: D = classes(40, (0, 1, 1), 0.1)`);
  const { m } = D; count(k, m.length); const about = () => T`помнит примеров ${m.length}, спрашивает ${k}`;
  if (isTable(D)) return model([k], { about, line: (x) => nearest(m, k, (r) => Math.abs(r[0] - x)).reduce((s, [, r]) => s + r[1], 0) / k });
  if (isClasses(D)) { const poll = polling(m, k), of = tallyOf(m); return model([k], { about, score: k <= CLOSE && m.length <= 1000 ? (x, y) => { const sums = of(x, y); return sums ? sums[k] || sums[1] * 1e-3 : poll(x, y); } : poll }); }
  if (!isGroups(D)) throw new Error(T`Нужны точки с ответами: D = classes(40, (0, 1, 1), 0.1)`);
  const classes = Math.max(...m.map((r) => r[2])); return model([k], { about, classes, scores: (x, y) => { const v = Array(classes).fill(0); near(m, k, x, y).forEach(([, r], i) => { v[r[2] - 1] += 1 - i * 1e-3; }); return v; } });
}
/** The points of drowned() in this world and the squared distances from the new ones to the old ones for the first d features. More features are added to what is there. */
const crowds = new WeakMap();
function crowd(world, name, N, d) {
  let c = crowds.get(world);
  if (c?.N !== N || c.d > d) crowds.set(world, c = { N, d: 0, columns: [], far: new Float64Array(N * NEW), of: (i, j) => c.columns[j][i] });
  for (; c.d < d; c.d++) {
    const j = c.d, name_ = name + (j >> 6), column = c.columns[j] ??= Float64Array.from({ length: N + NEW }, (_, i) => 2 * world.u(name_, 64 * i + (j & 63)) - 1);
    for (let t = 0; t < NEW; t++) { const q = column[N + t]; for (let i = 0; i < N; i++) { const a = column[i] - q; c.far[t * N + i] += a * a; } }
  }
  return c;
}
/** The error of the k nearest among d features when only the first two decide the answer: 100 new points against N remembered ones. */
const NEW = 60;
function drowned(world, name, N, d, k) {
  const { of, far } = crowd(world, name, N, d), answer = (i) => (of(i, 0) + of(i, 1) > 0 ? 1 : -1), rows = Array.from({ length: N }, (_, i) => i); let miss = 0;
  for (let t = 0; t < NEW; t++) { const q = N + t, all = nearest(rows, k, (i) => far[t * N + i]), vote = all.reduce((s, [, p]) => s + answer(p), 0) || answer(all[0][1]); if (vote * answer(q) < 0) miss++; }
  return miss / NEW;
}
/** The nearest of n points against the farthest one, seen from one more point, in the cube of d dimensions. */
function apart(world, name, n, d) {
  let low = Infinity, high = 0;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < d; j++) s += (world.u(name + (j >> 6), 64 * (i + 1) + (j & 63)) - world.u(name + (j >> 6), j & 63)) ** 2; low = Math.min(low, s); high = Math.max(high, s); }
  return Math.sqrt(low / high);
}
const features = (d) => { if (!Number.isInteger(number(d)) || d < 1 || d > 1000) throw new Error(T`Нужно целое число от ${1} до ${1000}`); return d; };
export const NEIGHBORS = {
  knn: { args: 2, f: remember(knn) },
  drowned: { args: 3, source: true, f([N, d, k]) { size(known(N), 500); if (features(known(d)) < 2) throw new Error(T`Нужно целое число от ${2} до ${1000}`); count(known(k), N); return new Hidden((world) => drowned(world, hash('drowned'), N, d, k)); } },
  nearfar: { args: 2, source: true, f([n, d]) { size(known(n), 1000); features(known(d)); return new Hidden((world) => apart(world, hash('nearfar'), n, d)); } },
};
/** Whom the model asks about the point p: lines to the k nearest examples and the circle that holds them. */
export const asked = {
  args: 3, color: seen,
  make([D, k, p]) { if (!isHidden(D) && !D?.m) throw new Error(T`Нужны точки с ответами: D = classes(40, (0, 1, 1), 0.1)`); number(k); return { D, k, p: pair(p) }; },
  describe({ D, k, p }, item, scene, options) { const now = current(D, options); if (!now || now.m[0].length !== 3) return []; const all = near(now.m, count(k, now.m.length), ...p), yes = all.filter(([, r]) => r[2] === 1).length; return [isClasses(now) ? T`за +1: ${yes} из ${k}, радиус ${show(Math.sqrt(all.at(-1)[0]), 3)}` : T`радиус ${show(Math.sqrt(all.at(-1)[0]), 3)}`]; },
  under(plane, { D, k, p }, { options }) {
    const now = current(D, options); if (!now || now.m[0].length !== 3) return; const all = near(now.m, Math.min(k, now.m.length), ...p), r = Math.sqrt(all.at(-1)[0]);
    plane.line(Array.from({ length: 73 }, (_, i) => [p[0] + r * Math.cos((Math.PI * i) / 36), p[1] + r * Math.sin((Math.PI * i) / 36)]), { color: colors.ink, width: 1.6, dash: [5, 5] });
    for (const [, e] of all) plane.line([p, e], { color: seen(), width: 2 });
  },
};
