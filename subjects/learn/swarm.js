// The same model on many samples: the average of the learned curves, how far it is from the truth (bias) and how the curves jump around it (variance);
// and learning curves, both errors against the size of the sample.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isHidden, number, show } from '../../engine/values.js';
import { WORLD, across, beyond, current, hurried, seen } from './sample.js';
import { coefficients, drawCurve, order, overWorld, powers, valueAt } from './curves.js';
import { cholesky, forward, gram, lsq } from './solve.js';

const SAMPLES = 1000, DRAWN = 60, kept = new WeakMap();
/** { all, mean, bias, variance } over a thousand samples of this seed. */
function study(shape, options) {
  const seed = options.seed ?? 1, had = kept.get(shape);
  if (had?.seed === seed) return had.result;
  const all = across(shape.c, options, hurried() ? DRAWN : SAMPLES).map(coefficients), size = Math.max(...all.map((c) => c.length)), known = new Map(), average = (x) => { if (!known.has(x)) known.set(x, all.reduce((s, c) => s + valueAt(c, x), 0) / all.length); return known.get(x); };
  const [bias, variance] = [new Map(), new Map()], at = (x) => { const v = all.map((c) => valueAt(c, x)), m = all[0].line ? v.reduce((s, y) => s + y, 0) / v.length : valueAt(mean, x); known.set(x, m); bias.set(x, (m - shape.f(x)) ** 2); variance.set(x, v.reduce((s, y) => s + (y - m) ** 2, 0) / v.length); return bias.get(x); }; // every curve is asked once at a place
  const mean = all[0].line ? Object.assign([], { line: average }) : Array.from({ length: size }, (_, j) => all.reduce((s, c) => s + (c[j] ?? 0), 0) / all.length);
  const result = { all, mean, bias: overWorld(at), variance: overWorld((x) => variance.get(x)) };
  kept.set(shape, { seed, result });
  return result;
}
export const swarm = {
  args: 2, bind: 'x', color: seen,
  make([f, c]) { if (!isHidden(c)) throw new Error(T`Нужны веса, выученные по случайной выборке: c = poly(around(f, 5, 1), 1)`); return { f, c }; },
  describe(shape, item, scene, options) { try { const { bias, variance } = study(shape, options); return [T`смещение ${show(bias, 3)}, разброс ${show(variance, 3)}`, T`в сумме ${show(bias + variance, 3)}`]; } catch (e) { return [e.message]; } },
  under(plane, shape, { options }) {
    let r; try { r = study(shape, options); } catch { return; }
    for (const c of r.all.slice(1, DRAWN)) drawCurve(plane, (x) => valueAt(c, x), { color: seen(), width: 1, alpha: 0.25 });
  },
  draw(plane, shape, { options }) {
    let r; try { r = study(shape, options); } catch { return; }
    drawCurve(plane, shape.f, { color: beyond(), width: 3 });
    drawCurve(plane, (x) => valueAt(r.mean, x), { color: colors.ink, width: 3, dash: [9, 6], pieces: r.mean.line ? 90 : undefined });
    const mine = current(shape.c, options); if (mine !== null) { const c = coefficients(mine); drawCurve(plane, (x) => valueAt(c, x), { color: seen(), width: 3 }); }
  },
};

/** Exact mean errors of a polynomial of the degree k on n points standing evenly over the world. */
export function evenly(f, k, s, n) {
  const xs = Array.from({ length: n }, (_, j) => WORLD * ((2 * j + 1) / n - 1)), rows = xs.map((x) => powers(x, k)), best = lsq(rows, xs.map(f)), off = (x) => powers(x, k).reduce((sum, v, j) => sum + v * best[j], 0) - f(x), l = cholesky(gram(rows));
  const misfit = xs.reduce((sum, x) => sum + off(x) ** 2, 0) / n, spread = (x) => forward(l, powers(x, k)).reduce((sum, v) => sum + v * v, 0);
  return { inside: misfit + s * s * (1 - (k + 1) / n), outside: overWorld((x) => off(x) ** 2) + s * s * (1 + overWorld(spread)) };
}
export const school = { // against N across: the error on the sample, the error in the world, the noise
  args: 4, bind: 'x', color: beyond,
  make([f, k, s, n]) {
    order(k, 8); if (!(number(s) >= 0)) throw new Error(T`Разброс не бывает отрицательным`);
    if (!Number.isInteger(number(n)) || n < k + 1 || n > 1000) throw new Error(T`Примеров нужно не меньше, чем весов: ${k + 1}`);
    const all = []; for (let m = k + 1; m <= 120; m += m < 40 ? 1 : 4) all.push([m, evenly(f, k, s, m)]);
    return { f, k, s, n, all, here: evenly(f, k, s, n), last: evenly(f, k, s, 1000), handles: [{ arg: 3, at: [n, evenly(f, k, s, n).inside], value: (z) => Math.max(k + 1, Math.round(z[0])) }] };
  },
  describe: ({ here }) => [T`на своей выборке ${show(here.inside, 3)}, в мире ${show(here.outside, 3)}`],
  draw(plane, { all, here, n, s, last }) {
    const [x0, x1] = plane.bounds, flat = (y, style) => plane.line([[Math.max(0, x0), y], [x1, y]], style);
    flat(s * s, { color: colors.label, width: 1.4, dash: [3, 5] }); flat(last.outside, { color: colors.ink, width: 1.4, dash: [8, 5] });
    plane.line(all.map(([m, e]) => [m, e.outside]), { color: beyond(), width: 3 }); plane.line(all.map(([m, e]) => [m, e.inside]), { color: seen(), width: 3 });
    plane.dot([n, here.outside], 5.5, beyond()); plane.dot([n, here.inside], 5.5, seen());
  },
};
export const graph = { args: 1, bind: 'x', make: ([f]) => ({ f }), draw(plane, { f }, { item }) { drawCurve(plane, f, { color: item.color, width: 2.6 }); } };
