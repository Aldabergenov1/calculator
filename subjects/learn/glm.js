// Generalized linear models over a line: the score s = w₀ + w₁x, the mean of the answer is a function of it, and the answer is spread around the mean
// by its own law. Kind 1 is the normal law (μ = s), 2 is a coin (μ = σ(s)), 3 is the Poisson law (μ = e^s).
import { T } from '../../engine/i18n.js';
import { isHidden, isVector, number, show } from '../../engine/values.js';
import { current, remember, seen, tableOf } from './sample.js';
import { drawCurve } from './curves.js';
import { sigma } from './linear.js';
import { across, dot, gram, solve } from './solve.js';

export const KINDS = [
  { mean: (s) => s, spread: () => 1 },
  { mean: sigma, spread: (m) => m * (1 - m) },
  { mean: (s) => Math.exp(Math.min(s, 50)), spread: (m) => m },
];
const kindOf = (k) => { if (![1, 2, 3].includes(number(k))) throw new Error(T`Вид ответа: 1 число, 2 да или нет, 3 счётчик`); return KINDS[k - 1]; };
const two = (w) => { if (!isVector(w) || w.length !== 2) throw new Error(T`Нужны веса: (w₀, w₁)`); return w; };
const design = (D) => ({ rows: tableOf(D).map(([x]) => [1, x]), y: D.m.map((r) => r[1]) });

/** Newton's method: with the canonical link the slope of the likelihood is Xᵀ(y − μ), and its bend is Xᵀ·diag(spread)·X. */
export function fitGlm(kind, { rows, y }) {
  let w = [0, 0];
  if (kind === KINDS[2]) { const m = y.reduce((a, b) => a + b, 0) / y.length; if (!(m > 0)) throw new Error(T`Все счётчики нулевые: минимума нет`); w = [Math.log(m), 0]; }
  for (let t = 0; t < 60; t++) {
    const mu = rows.map((r) => kind.mean(dot(w, r))), g = across(rows, y.map((v, n) => v - mu[n])), move = solve(gram(rows, mu.map(kind.spread)), g), size = Math.max(...move.map(Math.abs)), k = Math.min(1, 2 / size);
    w = w.map((v, j) => v + k * move[j]);
    if (size < 1e-11) break;
    if (Math.max(...w.map(Math.abs)) > 500) throw new Error(T`Точки разделимы: веса растут без конца, минимума нет`);
  }
  return w;
}
const fitted = remember((D, k) => fitGlm(kindOf(k), design(D)));
export const GLM = {
  mean: { args: 3, f: (k, w, x) => kindOf(k).mean(dot(two(w), [1, number(x)])) },
  pull: { args: 3, f(k, w, D) { const kind = kindOf(k), { rows, y } = design(D); return across(rows, y.map((v, n) => v - kind.mean(dot(two(w), rows[n])))); } },
  glm: { args: 2, f: (k, D) => fitted(D, k) },
};
export const link = { // the mean, and one deviation around it
  args: 2, color: seen, fixed: true,
  make([k, w]) { const kind = kindOf(k); if (!isHidden(w)) two(w); return { kind, k, w }; },
  describe({ kind, w }, item, scene, options) { const at = current(w, options); return at ? [T`при x = 0 среднее ${show(kind.mean(at[0]), 4)}, разброс ${show(Math.sqrt(kind.spread(kind.mean(at[0]))), 4)}`] : []; },
  draw(plane, { kind, w }, { options }) {
    const at = current(w, options);
    if (!at) return;
    const mean = (x) => kind.mean(at[0] + at[1] * x), [x0, x1] = plane.bounds, n = 80, side = (sign) => Array.from({ length: n + 1 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / n, m = mean(x); return [x, m + sign * Math.sqrt(kind.spread(m))]; });
    plane.line([...side(1), ...side(-1).reverse()], { closed: true, fill: seen(), width: 0, alpha: 0.16 });
    drawCurve(plane, mean, { color: seen(), width: 3 });
  },
};
