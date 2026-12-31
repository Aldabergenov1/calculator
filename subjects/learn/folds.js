// Data that did not take part in learning: a sample cut into parts, cross-validation, and errors averaged over many samples against any number t.
import { T } from '../../engine/i18n.js';
import { isHidden, isNumber, lift, matrix, number, show } from '../../engine/values.js';
import { acrossAll, beyond, current, farApart, isTable, mark, median, remember, seen, tableOf } from './sample.js';
import { order, powers, unscaled, missOn } from './curves.js';
import { ridgeOn } from './tame.js';

const rowsOf = (D) => { if (!D?.m) throw new Error(T`Нужны точки (x, y): D = [1, 2; 2, 3; 3, 5]`); return D.m; };
/** The example number i (from zero) belongs to the part i mod V + 1. */
function cut(D, v, V, inside) {
  const m = rowsOf(D);
  if (!Number.isInteger(number(V)) || V < 2 || V > m.length) throw new Error(T`Частей должно быть от 2 до числа примеров`);
  if (!Number.isInteger(number(v)) || v < 1 || v > V) throw new Error(T`Нужно целое число от ${1} до ${V}`);
  return matrix(m.filter((_, i) => (i % V === v - 1) === inside));
}
const take = (D, a, b) => { const m = rowsOf(D); if (!Number.isInteger(number(a)) || !Number.isInteger(number(b)) || a < 1 || b > m.length || a > b) throw new Error(T`Номера примеров идут от 1 до ${m.length}`); return matrix(m.slice(a - 1, b)); };
/** Mean over the parts of the error on a part of the polynomial learned without it. */
function crossed(D, k, V, l = 0) {
  let sum = 0; order(k); tableOf(D);
  for (let v = 1; v <= V; v++) { const rest = cut(D, v, V, false).m, held = cut(D, v, V, true).m; sum += held.length * missOn(unscaled(ridgeOn(rest.map(([x]) => powers(x, k)), rest.map((r) => r[1]), l)), held); }
  return sum / D.m.length;
}
const span = (a, b, h = 1) => { if (!(number(h) > 0) || !(number(b) >= number(a)) || (b - a) / h > 200) throw new Error(T`Границы и шаг: от меньшего к большему, не больше 200 шагов`); return Array.from({ length: Math.floor((b - a) / h + 1e-9) + 1 }, (_, j) => +(a + j * h).toFixed(9)); };
/** All values of f, those that cannot be computed are left out; pick(values, places) makes the answer. */
const over = (pick) => (f, a, b, h) => { const ts = span(a, b, h), all = []; for (const t of ts) { try { all.push([t, f(t)]); } catch { /* too few examples for so many weights */ } } if (!all.length) throw new Error(T`Значение не определено`); return lift((...v) => pick(v, all.map((r) => r[0])), all.map((r) => r[1])); };
const lowest = (v) => v.reduce((b, x, j) => (x < v[b] ? j : b), 0);
export const FOLDS = {
  part: { args: 3, f: remember((D, v, V) => cut(D, v, V, true)) },
  without: { args: 3, f: remember((D, v, V) => cut(D, v, V, false)) },
  take: { args: 3, f: remember(take) },
  Ecv: { args: [3, 4], f: remember(crossed) },
  least: { args: [3, 4], bind: 't', f: over((v) => Math.min(...v)) },
  place: { args: [3, 4], bind: 't', f: over((v, ts) => ts[lowest(v)]) },
};

const SAMPLES = 100;
/** The mean over a hundred samples of E(t) for every t, drawn as a curve; its lowest place is under the row. */
const sweep = (color) => ({
  args: [3, 4], bind: 't', ...(color ? { color } : {}), fixed: true,
  make([f, a, b, h]) { const ts = span(a, b, h); f(ts[0]); return { f, ts, kept: {} }; },
  describe(shape, item, scene, options) { const all = averaged(shape, options); if (!all.length) return [T`Значение не определено`]; const [t, y] = all.reduce((b, r) => (r[1] < b[1] ? r : b)); return [T`ниже всего при t = ${show(t, 4)}: ${show(y, 3)}`]; },
  draw(plane, shape, { options, item }) { const all = averaged(shape, options), paint = color?.() ?? item.color; if (all.some((r) => farApart(r[1], r[2]))) plane.line(all.map((r) => [r[0], r[2]]), { color: paint, width: 1.6, dash: [2, 6] }); // a few samples decide the mean: a half of them lies below the dots
    plane.line(all, { color: paint, width: 2.8, dash: color ? undefined : [7, 5] }); if (all.length <= 41) for (const [t, y] of all) plane.dot([t, y], 4, paint); },
});
function averaged(shape, options) {
  const seed = options.seed ?? 1; if (shape.kept.seed === seed) return shape.kept.all;
  const all = [], values = shape.ts.map((t) => { try { return shape.f(t); } catch { return null; } }), thrown = values.filter(isHidden), lists = acrossAll(thrown, options, SAMPLES); let next = 0;
  values.forEach((v, j) => { const list = isHidden(v) ? lists[next++] : v === null ? null : [v]; if (!list?.every(isNumber)) return; const y = list.reduce((s, x) => s + x, 0) / list.length; if (Number.isFinite(y)) all.push([shape.ts[j], y, median(list)]); }); // no answer at some t: no point there
  shape.kept = { seed, all }; return all;
}
export const inside = sweep(seen);
export const outside = sweep(beyond);
export const average = sweep(null); // it has the color of its row
/** A sample that the program has not seen: orange. */
export const fresh = {
  args: 1, color: beyond, fixed: true, make([D]) { if (!isHidden(D)) rowsOf(D); return { D }; },
  describe({ D }, item, scene, options) { const now = current(D, options); return now ? T`точек ${now.m.length}` : []; },
  over(plane, { D }, { options }) { const now = current(D, options); if (!now) return; const r = now.m.length > 150 ? 3 : now.m.length > 40 ? 4.5 : 6; for (const p of now.m) { if (isTable(now)) plane.dot(p, r, beyond()); else { plane.dot(p, r + 5, 'transparent', beyond(), 2); mark(plane, p, p[2], r); } } },
};
