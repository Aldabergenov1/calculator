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
  if (isClasses(D)) return model([k], { about, score: polling(m, k) });
  if (!isGroups(D)) throw new Error(T`Нужны точки с ответами: D = classes(40, (0, 1, 1), 0.1)`);
  const classes = Math.max(...m.map((r) => r[2])); return model([k], { about, classes, scores: (x, y) => { const v = Array(classes).fill(0); near(m, k, x, y).forEach(([, r], i) => { v[r[2] - 1] += 1 - i * 1e-3; }); return v; } });
}
/** The error of the k nearest among d features when only the first two decide the answer: 100 new points against N remembered ones. */
const NEW = 60;
function drowned(world, name, N, d, k) {
  const at = (i) => Array.from({ length: d }, (_, j) => 2 * world.u(name + (j >> 6), 64 * i + (j & 63)) - 1), answer = (p) => (p[0] + p[1] > 0 ? 1 : -1), kept = Array.from({ length: N }, (_, i) => at(i)); let miss = 0;
  for (let t = 0; t < NEW; t++) { const q = at(N + t), all = nearest(kept, k, (p) => { let s = 0; for (let j = 0; j < d; j++) s += (p[j] - q[j]) ** 2; return s; }), vote = all.reduce((s, [, p]) => s + answer(p), 0) || answer(all[0][1]); if (vote * answer(q) < 0) miss++; }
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
