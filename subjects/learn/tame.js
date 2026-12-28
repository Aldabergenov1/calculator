// Keeping weights small: a penalty for squares or absolute values, stopping early. The features are powers of x/4, so all of them are of one size,
// and the constant is not penalized. The loss is always the sum of squares over the sample, not the mean.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isHidden, number, pair, show } from '../../engine/values.js';
import { mistake, remember, seen, current, tableOf } from './sample.js';
import { order, powers, unscaled } from './curves.js';
import { across, cholesky, forward, gram, lsq } from './solve.js';
import { tintOf } from './regions.js';

const price = (l) => { if (!(number(l) >= 0)) throw new Error(T`Множитель штрафа не меньше нуля`); return l; };
const one = (c) => (c.length > 1 ? c : c[0]);
/** Weights of the features with the penalty λ·(sum of squares): the penalty is a few more examples that ask for zeros. */
export function ridgeOn(rows, y, l) {
  if (!l) return lsq(rows, y);
  const d = rows[0].length, more = Array.from({ length: d - 1 }, (_, j) => rows[0].map((__, i) => (i === j + 1 ? Math.sqrt(l) : 0)));
  return lsq([...rows, ...more], [...y, ...more.map(() => 0)]);
}
/** The penalty λ·(sum of absolute values), one weight after another. */
export function lassoOn(rows, y, l, start) {
  const g = gram(rows), b = across(rows, y), d = b.length, w = start ? [...start] : Array(d).fill(0);
  for (let turn = 0; turn < 5000; turn++) {
    let moved = 0;
    for (let j = 0; j < d; j++) {
      let r = b[j]; for (let i = 0; i < d; i++) if (i !== j) r -= g[j][i] * w[i];
      const v = j ? (Math.sign(r) * Math.max(0, Math.abs(r) - l / 2)) / g[j][j] : r / g[j][j];
      moved = Math.max(moved, Math.abs(v - w[j])); w[j] = v;
    }
    if (moved < 1e-9) break;
  }
  return w;
}
/** Gradient descent on the squares from zero weights; the step is the largest one that never jumps over the bottom. at(n, w) sees every step. */
export function descend(rows, y, steps, at) {
  const g = gram(rows), b = across(rows, y), d = b.length;
  let v = Array(d).fill(1), top = 1;
  for (let t = 0; t < 60; t++) { v = g.map((r) => r.reduce((s, x, j) => s + x * v[j], 0)); top = Math.hypot(...v); v = v.map((x) => x / top); }
  const w = Array(d).fill(0); at?.(0, w);
  for (let n = 1; n <= steps; n++) { const pull = b.map((x, i) => { let s = x; for (let j = 0; j < d; j++) s -= g[i][j] * w[j]; return s; }); for (let i = 0; i < d; i++) w[i] += pull[i] / top; at?.(n, w); }
  return w;
}
const table = (D, k) => { const m = tableOf(D); return [m.map(([x]) => powers(x, order(k))), m.map((r) => r[1])]; };
const steps = (n) => { if (!Number.isInteger(number(n)) || n < 0 || n > 20000) throw new Error(T`Нужно целое число от ${0} до ${20000}`); return n; };
/** How many weights are left: the trace of the matrix that turns the answers into the predictions. */
const freedom = (D, k, l) => {
  const [rows] = table(D, k), g = gram(rows), a = g.map((r, i) => r.map((x, j) => x + (i === j && i ? price(l) : 0))), f = cholesky(a);
  if (!f) throw new Error(T`Данных мало для стольких весов: решений много`);
  return rows.reduce((s, r) => s + forward(f, r).reduce((q, x) => q + x * x, 0), 0);
};
const shrunk = (c, s, l, q) => {
  if (q !== 1 && q !== 2) throw new Error(T`Степень штрафа: 1 модуль, 2 квадрат`);
  pair(s).forEach((x) => { if (!(x > 0)) throw new Error(T`Это число должно быть больше нуля`); }); price(l);
  return pair(c).map((x, j) => (q === 2 ? (s[j] * x) / (s[j] + l) : Math.sign(x) * Math.max(0, Math.abs(x) - l / (2 * s[j]))) + 0);
};
export const TAME = {
  ridge: { args: 3, f: remember((D, k, l) => { const [rows, y] = table(D, k); return one(unscaled(ridgeOn(rows, y, price(l)))); }) },
  lasso: { args: 3, f: remember((D, k, l) => { const [rows, y] = table(D, k); return one(unscaled(lassoOn(rows, y, price(l)))); }) },
  early: { args: 3, f: remember((D, k, n) => { const [rows, y] = table(D, k); return one(unscaled(descend(rows, y, steps(n)))); }) },
  freedom: { args: 3, f: remember(freedom) },
  shrunk: { args: 4, f: shrunk },
};

const GRID = Array.from({ length: 71 }, (_, j) => -4 + j / 10);
function pathsOf(D, k, kind) {
  const [rows, y] = table(D, k);
  if (kind === 3) { const at = new Map(GRID.filter((t) => t >= 0).map((t) => [Math.round(10 ** t), t])), out = []; descend(rows, y, 1000, (n, w) => { if (at.has(n)) out.push([at.get(n), [...w]]); }); return out; }
  let last; return GRID.toReversed().map((t) => [t, last = kind === 2 ? ridgeOn(rows, y, 10 ** t) : lassoOn(rows, y, 10 ** t, last)]).reverse();
}
const nearest = (list, t) => list.reduce((b, r) => (Math.abs(r[0] - t) < Math.abs(b[0] - t) ? r : b));
export const paths = { // every weight against the logarithm of λ (1 absolute values, 2 squares) or of the number of steps (3)
  args: 4, color: seen,
  make([D, k, kind, t]) {
    if (!isHidden(D)) tableOf(D);
    order(k, 9); number(t);
    if (![1, 2, 3].includes(kind)) throw new Error(T`Вид пути: 1 модуль, 2 квадрат, 3 ранняя остановка`);
    const kept = new WeakMap();
    return { of(options) { const now = current(D, options); if (!now) return null; if (!kept.has(now)) kept.set(now, pathsOf(now, k, kind)); return kept.get(now); }, t, kind, handles: [{ arg: 3, at: [t, 0], value: (z) => Math.round(z[0] * 10) / 10 }] };
  },
  describe(shape, item, scene, options) { const all = shape.of(options); if (!all) return []; const w = nearest(all, shape.t)[1]; return [T`веса ${show(w, 3)}`, T`не ноль: ${w.filter((x) => Math.abs(x) > 1e-9).length} из ${w.length}`]; },
  draw(plane, shape, { options }) {
    const all = shape.of(options); if (!all) return;
    const [, , y0, y1] = plane.bounds, now = nearest(all, shape.t)[1]; plane.line([[shape.t, y0], [shape.t, y1]], { color: colors.label, width: 1.4, dash: [4, 5] });
    for (let j = 1; j < now.length; j++) { plane.line(all.map(([t, w]) => [t, w[j]]), { color: tintOf(j), width: 2.6 }); plane.dot([nearest(all, shape.t)[0], now[j]], 5, tintOf(j)); }
  },
};
/** Two weights: rings of the loss s₁(w₁ − c₁)² + s₂(w₂ − c₂)² and the penalty as a circle or a square on its corner, touching at the answer. */
export const valley = {
  args: 4, color: seen,
  make([c, s, l, q]) { return { fixed: true, c, s, l, q, w: shrunk(c, s, l, q) }; },
  describe: ({ c, s, w, q }) => [T`веса ${show(w, 4)}`, T`потеря ${show(w.reduce((a, x, j) => a + s[j] * (x - c[j]) ** 2, 0), 4)}, штраф ${show(w.reduce((a, x) => a + Math.abs(x) ** q, 0), 4)}`],
  draw(plane, { c, s, w, q }) {
    const round = (r) => Array.from({ length: 97 }, (_, k) => { const t = (2 * Math.PI * k) / 96; return [c[0] + Math.sqrt(r / s[0]) * Math.cos(t), c[1] + Math.sqrt(r / s[1]) * Math.sin(t)]; });
    const here = w.reduce((a, x, j) => a + s[j] * (x - c[j]) ** 2, 0), size = q === 2 ? Math.hypot(...w) : Math.abs(w[0]) + Math.abs(w[1]);
    for (const part of [0.3, 1.8, 3]) plane.line(round((here || 1) * part), { color: colors.label, width: 1.3 });
    if (here) plane.line(round(here), { color: seen(), width: 2.4 });
    const ball = q === 2 ? Array.from({ length: 97 }, (_, k) => [size * Math.cos((2 * Math.PI * k) / 96), size * Math.sin((2 * Math.PI * k) / 96)]) : [[size, 0], [0, size], [-size, 0], [0, -size], [size, 0]];
    plane.line(ball, { closed: true, fill: mistake(), width: 0, alpha: 0.14 }); plane.line(ball, { color: mistake(), width: 2.4 });
    plane.dot(c, 4, colors.label); plane.dot(w, 7, seen());
  },
};
