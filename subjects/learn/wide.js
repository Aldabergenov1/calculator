// A model that is not a list of coefficients: its value is the vector of its weights with a rule beside it, line(x) for a regression over a line.
// wide(D, p) has p cosines of growing frequency and may have more weights than there are examples: then the shortest answer without errors is taken.
import { T } from '../../engine/i18n.js';
import { isNumber } from '../../engine/values.js';
import { WORLD, remember, tableOf } from './sample.js';
import { backward, cholesky, dot, forward, lsq } from './solve.js';

/** about() is what the row says about the model instead of its numbers. */
export const model = (weights, rules) => Object.assign([...weights], rules);
const waves = (x, p) => Array.from({ length: p }, (_, j) => Math.cos((j * Math.PI * (x + WORLD)) / (2 * WORLD)) / (j || 1)); // a fast wave is worth less, so it costs more
/** The shortest weights with rows·w = y when there are fewer rows than weights. */
export function shortest(rows, y) {
  const g = rows.map((a) => rows.map((b) => dot(a, b))), top = Math.max(...g.map((r, i) => r[i]));
  let f = null; for (let e = 0; !f && e <= 1e-8; e = e ? e * 10 : 1e-12) f = cholesky(g.map((r, i) => r.map((x, j) => (i === j ? x + e * top : x)))); // two inputs almost at one place
  if (!f) throw new Error(T`Такие условия вместе не выполнить`);
  const k = backward(f, forward(f, y)); return rows[0].map((_, j) => rows.reduce((s, r, i) => s + r[j] * k[i], 0));
}
export const WIDE = {
  wide: { args: 2, f: remember((D, p) => {
    if (!isNumber(p) || !Number.isInteger(p) || p < 1 || p > 400) throw new Error(T`Нужно целое число от ${1} до ${400}`);
    const m = tableOf(D), rows = m.map(([x]) => waves(x, p)), y = m.map((r) => r[1]), w = p <= m.length ? lsq(rows, y) : shortest(rows, y), size = Math.hypot(...w);
    return model(w, { line: (x) => dot(waves(x, p), w), about: () => T`весов ${p}, длина их вектора ${+size.toPrecision(3)}` });
  }) },
};
