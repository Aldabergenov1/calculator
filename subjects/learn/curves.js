// Regression over a line: points (x, y), a polynomial c = (c₀, c₁, …) fitted to them, and its mean squared errors, on the sample and in the world.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isHidden, isNumber, isVector, number, show } from '../../engine/values.js';
import { WORLD, beyond, current, isTable, remember, seen, tableOf } from './sample.js';
import { lsq } from './solve.js';

export const valueAt = (c, x) => { if (c.line) return c.line(x); let y = 0; for (let k = c.length - 1; k >= 0; k--) y = y * x + c[k]; return y; };
export const coefficients = (c) => { if (isNumber(c)) return [c]; if (!isVector(c)) throw new Error(T`Нужны коэффициенты многочлена: (1, 2, 0.5)`); return c; };
export const order = (k, most = 15) => { if (!Number.isInteger(number(k)) || k < 0 || k > most) throw new Error(T`Нужно целое число от ${0} до ${most}`); return k; };
/** Powers of x/4: they stay between −1 and 1, and the fit is stable. */
export const powers = (x, k) => { const out = [1]; for (let j = 1; j <= k; j++) out.push((out[j - 1] * x) / WORLD); return out; };
export const unscaled = (c) => c.map((v, j) => v / WORLD ** j);
export const fitted = (rows, k) => unscaled(lsq(rows.map(([x]) => powers(x, k)), rows.map(([, y]) => y)));

/** Mean over the world, by the Gauss rule on its pieces. */
const NODES = [[-0.9061798459, 0.2369268851], [-0.5384693101, 0.4786286705], [0, 0.5688888889], [0.5384693101, 0.4786286705], [0.9061798459, 0.2369268851]];
export function overWorld(f, pieces = 16) {
  const h = WORLD / pieces;
  let s = 0;
  for (let k = 0; k < pieces; k++) for (const [t, w] of NODES) s += w * f(-WORLD + h * (2 * k + 1 + t));
  return s / (2 * pieces);
}
export const missOn = (c, rows) => { let s = 0; for (let i = 0; i < rows.length; i++) { const d = valueAt(c, rows[i][0]) - rows[i][1]; s += d * d; } return s / rows.length; };

export const CURVES = {
  poly: { args: 2, f: remember((D, k) => { const c = fitted(tableOf(D), order(k)); return c.length > 1 ? c : c[0]; }) },
  value: { args: 2, f: (c, x) => valueAt(coefficients(c), number(x)) },
  Eworld: { args: [2, 3], bind: 'x', f: (f, c, s = 0) => { const at = coefficients(c); return s ** 2 + overWorld((x) => (f(x) - valueAt(at, x)) ** 2); } }, // new x, new noise
  Eagain: { args: 4, bind: 'x', f: (f, c, D, s) => s ** 2 + tableOf(D).reduce((sum, [x]) => sum + (f(x) - valueAt(coefficients(c), x)) ** 2, 0) / D.m.length }, // the same x, new noise
};

/** pieces: fewer of them for a smooth curve that is dear to compute. */
export function drawCurve(plane, f, { pieces, ...style }) {
  const [x0, x1] = plane.bounds, n = pieces ?? Math.max(60, Math.round(plane.w / (plane.rough ? 6 : 3)));
  plane.line(Array.from({ length: n + 1 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / n; return [x, f(x)]; }), style);
}
export const CURVE_SHAPES = {
  truth: { args: 1, bind: 'x', color: beyond, make: ([f]) => ({ f }), draw(plane, { f }) { drawCurve(plane, f, { color: beyond(), width: 3 }); } },
  gaps: { // from the points to the curve
    args: 2, fixed: true,
    make([c, D]) { if (!isHidden(D)) tableOf(D); if (!isHidden(c)) coefficients(c); return { c, D }; },
    describe({ c, D }, item, scene, options) { const [a, b] = [current(c, options), current(D, options)]; return a === null || !isTable(b) ? [] : [T`средний квадрат ошибки ${show(missOn(coefficients(a), b.m), 4)}`]; },
    draw(plane, { c, D }, { options }) { const [a, b] = [current(c, options), current(D, options)]; if (a !== null && isTable(b)) for (const [x, y] of b.m) plane.line([[x, y], [x, valueAt(coefficients(a), x)]], { color: colors.series[5], width: 1.8 }); },
  },
  curve: {
    args: 1, color: seen, fixed: true,
    make([c]) { if (!isHidden(c)) coefficients(c); return { c }; },
    draw(plane, { c }, { options }) { const at = current(c, options); if (at !== null) { const all = coefficients(at); drawCurve(plane, (x) => valueAt(all, x), { color: seen(), width: 3 }); } },
  },
};
