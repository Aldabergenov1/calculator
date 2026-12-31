// Linear models with a smooth loss: logistic regression, squares on the answers ±1, and the losses themselves as functions of the margin y·s.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isHidden, isNumber, isVector, number, show } from '../../engine/values.js';
import { current, degree, degreeOf, examplesOf, featuresOf, isTable, remember, scoreAt, seen, weights } from './sample.js';
import { drawCurve } from './curves.js';
import { drawChance } from './regions.js';
import { across, dot, lsq, solve } from './solve.js';

export const sigma = (s) => 1 / (1 + Math.exp(-s));
/** ln(1 + e^−m) without overflow. */
export const soft = (m) => (m > 0 ? Math.log1p(Math.exp(-m)) : -m + Math.log1p(Math.exp(m)));
/** Rows of features and answers ±1: of two classes in the plane, or of a table (x, 0 or 1). */
export function designOf(D, q = 1) {
  if (isTable(D)) { if (D.m.some(([, y]) => y !== 0 && y !== 1)) throw new Error(T`Ответы здесь 0 или 1: noisy(r, 30)`); return { rows: D.m.map(([x]) => Array.from({ length: q + 1 }, (_, j) => x ** j)), y: D.m.map((r) => 2 * r[1] - 1) }; }
  const all = examplesOf(D);
  return { rows: all.map(([x, y]) => featuresOf(x, y, q)), y: all.map((e) => e[2]) };
}
const lossOf = ({ rows, y }, w) => { let s = 0; for (let n = 0; n < rows.length; n++) s += soft(y[n] * dot(w, rows[n])); return s / rows.length; };
const slopeOf = ({ rows, y }, w) => { const pull = new Float64Array(rows.length); for (let n = 0; n < rows.length; n++) pull[n] = (-y[n] * sigma(-y[n] * dot(w, rows[n]))) / rows.length; return across(rows, pull); };
/** Newton's method with halving; the penalty ridge·|w|²/2 is for the mean loss, the bias is free of it. */
export function logistic(design, ridge = 0) {
  const { rows, y } = design, size = rows.length, d = rows[0].length, flat = Float64Array.from(rows.flat()), pull = new Float64Array(size), dense = new Float64Array(size);
  const scores = (w) => { const s = new Float64Array(size); for (let n = 0, at = 0; n < size; n++) { let sum = 0; for (let j = 0; j < d; j++) sum += w[j] * flat[at++]; s[n] = sum; } return s; };
  const fine = (w, s) => { let sum = 0; for (let n = 0; n < size; n++) sum += soft(y[n] * s[n]); return sum / size + (ridge * w.slice(1).reduce((q, v) => q + v * v, 0)) / 2; };
  let w = Array(d).fill(0), at = scores(w), now = fine(w, at); // at: scores of all examples with the weights w
  for (let step = 0; step < 100; step++) {
    const g = Array(d).fill(0), bend = Array.from({ length: d }, () => Array(d).fill(0));
    for (let n = 0; n < size; n++) { const m = y[n] * at[n], e = Math.exp(-Math.abs(m)), q = (m > 0 ? e : 1) / (1 + e); pull[n] = (-y[n] * q) / size; dense[n] = (q * (1 - q)) / size; } // q: the probability given to the wrong answer
    for (let i = 0; i < d; i++) for (let j = 0; j <= i; j++) { let s = 0; for (let n = 0, own = 0; n < size; n++, own += d) s += dense[n] * flat[own + i] * flat[own + j]; bend[i][j] = s; } // sum by sum: short loops inside would cost more than the numbers
    for (let i = 0; i < d; i++) { let s = 0; for (let n = 0, own = i; n < size; n++, own += d) s += flat[own] * pull[n]; g[i] = s; }
    for (let i = 0; i < d; i++) { if (i) g[i] += ridge * w[i]; for (let j = 0; j < i; j++) bend[j][i] = bend[i][j]; }
    if (Math.max(...g.map(Math.abs)) < 1e-10) break;
    for (let j = 0; j < d; j++) bend[j][j] += j ? ridge : 0;
    let move; try { move = solve(bend, g); } catch { move = null; }
    if (!move || (!ridge && at.every((s, n) => y[n] * s > 6))) throw new Error(T`Точки разделимы: веса растут без конца, минимума нет`);
    let t = 1, next, there, value;
    do { next = w.map((v, j) => v - t * move[j]); there = scores(next); value = fine(next, there); t /= 2; } while (!(value <= now + 1e-14) && t > 1e-9);
    if (!(value < now - 1e-15)) break;
    [w, at, now] = [next, there, value];
  }
  return w;
}
const designFor = (w, D) => { if (!isVector(w)) throw new Error(T`Нужны три веса: (w₀, w₁, w₂)`); return designOf(D, isTable(D) ? w.length - 1 : degreeOf(weights(w))); };
const steps = (n) => { if (!Number.isInteger(number(n)) || n < 0 || n > 20000) throw new Error(T`Нужно целое число от ${0} до ${20000}`); return n; };

export const LINEAR = {
  sigma: { args: 1, f: (s) => sigma(number(s)) },
  prob: { args: 2, f: (w, p) => sigma(isNumber(p) ? w.reduceRight((s, v) => s * p + v, 0) : scoreAt(weights(w), ...p)) },
  logistic: { args: [1, 3], f: remember((D, q = 1, l = 0) => { if (!(number(l) >= 0)) throw new Error(T`Множитель штрафа не меньше нуля`); return logistic(designOf(D, degree(q)), l); }) },
  loss: { args: 2, f: (w, D) => lossOf(designFor(w, D), w) },
  slope: { args: 2, f: (w, D) => slopeOf(designFor(w, D), w) },
  downhill: { // n steps of gradient descent from zero weights
    args: [3, 4],
    f: remember((D, n, h, q = 1) => { const design = designOf(D, degree(q)); let w = design.rows[0].map(() => 0); for (let k = steps(n); k > 0; k--) { const g = slopeOf(design, w); w = w.map((v, j) => v - number(h) * g[j]); } return w; }),
  },
  squares: { args: [1, 2], f: remember((D, q = 1) => { const { rows, y } = designOf(D, degree(q)); return lsq(rows, y); }) }, // least squares on the answers ±1
};

const LOSSES = [ // of the margin m = y·s
  { name: '0/1', color: () => colors.ink, f: (m) => +(m <= 0) },
  { name: 'square', color: () => colors.series[3], f: (m) => (1 - m) ** 2 },
  { name: 'hinge', color: () => colors.series[2], f: (m) => Math.max(0, 1 - m) },
  { name: 'log', color: seen, f: (m) => soft(m) / Math.LN2 },
];
export const LINEAR_SHAPES = {
  soft: { // how certain logistic regression is
    args: 1, color: seen, fixed: true,
    make([w]) { if (!isHidden(w)) weights(w); return { w }; },
    under(plane, { w }, { options }) { const at = current(w, options); if (at) drawChance(plane, (x, y) => sigma(scoreAt(at, x, y)), { color: seen() }); },
  },
  sigmoid: { // the same over a line
    args: 1, color: seen, fixed: true,
    make([w]) { if (!isHidden(w) && !isVector(w)) throw new Error(T`Нужны веса: (w₀, w₁)`); return { w }; },
    draw(plane, { w }, { options }) { const at = current(w, options); if (at) drawCurve(plane, (x) => sigma(at.reduceRight((s, v) => s * x + v, 0)), { color: seen(), width: 3 }); },
  },
  losses: {
    args: 1, color: () => colors.ink,
    make: ([m]) => ({ m: number(m), handles: [{ arg: 0, at: [m, 0], value: (z) => z[0] }] }),
    describe: ({ m }) => [T`0/1: ${LOSSES[0].f(m)}, квадрат: ${show(LOSSES[1].f(m), 4)}`, T`шарнир: ${show(LOSSES[2].f(m), 4)}, логарифм: ${show(LOSSES[3].f(m), 4)}`],
    draw(plane, { m }) {
      const [x0, x1] = plane.bounds;
      plane.line([[x0, 1], [0, 1], null, [0, 0], [x1, 0]], { width: 3 });
      for (const { f, color } of LOSSES.slice(1)) drawCurve(plane, f, { color: color(), width: 2.6 });
      plane.line([[m, 0], [m, Math.max(...LOSSES.map(({ f }) => f(m)))]], { color: colors.label, width: 1.4, dash: [4, 4] });
      for (const { f, color } of LOSSES) plane.dot([m, f(m)], 5, color());
    },
  },
};
