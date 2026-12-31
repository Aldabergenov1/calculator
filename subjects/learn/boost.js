// Models added one after another, every next one learns the mistakes of the sum. AdaBoost: stumps on examples with weights. Gradient boosting: small
// trees on what the sum has not explained yet, taken with a short step.
import { T } from '../../engine/i18n.js';
import { isHidden, number, show } from '../../engine/values.js';
import { colors } from '../../engine/theme.js';
import { current, examplesOf, isClasses, isTable, mistake, remember, scoreAt, seen, series } from './sample.js';
import { sigma } from './linear.js';
import { drawSide } from './lines.js';
import { model } from './wide.js';
import { columnsOf, grow, leafAt, ordersOf, rowsFor } from './trees.js';

const rounds = (n) => { if (!Number.isInteger(number(n)) || n < 0 || n > 500) throw new Error(T`Нужно целое число от ${0} до ${500}`); return n; };
/** The best single cut for the weights p: { w: (w₀, w₁, w₂), miss }. */
function stump(m, p, orders) {
  let best = { miss: 2 };
  orders.forEach((order, j) => {
    let miss = 0; m.forEach((r, i) => { if (r[2] < 0) miss += p[i]; }); // all to the right of the cut are +1, the cut stands before everybody
    const offer = (t, wrong) => { const e = Math.min(wrong, 1 - wrong); if (e < best.miss - 1e-12) { const s = wrong <= 0.5 ? 1 : -1; best = { miss: e, w: j ? [-s * t, 0, s] : [-s * t, s, 0] }; } };
    order.forEach((i, k) => { miss += m[i][2] > 0 ? p[i] : -p[i]; const next = order[k + 1]; if (next === undefined || m[next][j] > m[i][j]) offer(next === undefined ? m[i][j] + 1 : (m[i][j] + m[next][j]) / 2, miss); });
  });
  return best;
}
/** One more round: { w, miss, power, before, after }, where before and after are the weights of the examples around it. */
const round = series((D, list) => {
  const m = examplesOf(D), last = list.at(-1); if (last && last.miss < 1e-6) return null;
  const orders = D.orders ??= [0, 1].map((j) => m.map((_, i) => i).sort((a, b) => m[a][j] - m[b][j])), p = last?.after ?? m.map(() => 1 / m.length), s = stump(m, p, orders), e = Math.max(s.miss, 1e-6);
  if (e > 0.5 - 1e-9) return null;
  const power = 0.5 * Math.log((1 - e) / e), q = p.map((v, i) => v * Math.exp(-power * m[i][2] * (scoreAt(s.w, m[i][0], m[i][1]) > 0 ? 1 : -1))), sum = q.reduce((x, y) => x + y, 0);
  return { ...s, power, before: p, after: q.map((v) => v / sum) };
});
/** All rounds up to n: { stumps, p } where p are the weights of the examples after the last one. */
const course = (D, n) => { const stumps = round(D, n); return { stumps, p: stumps.at(-1)?.after ?? examplesOf(D).map(() => 1 / D.m.length) }; };
const summed = (stumps) => (x, y) => stumps.reduce((s, h) => s + h.power * (h.w[0] + h.w[1] * x + h.w[2] * y > 0 ? 1 : -1), 0) || 1e-9;
const wide = (h) => { if (!(number(h) > 0 && h <= 1)) throw new Error(T`Шаг лежит между 0 и 1`); return h; };
/** What stays the same from tree to tree: the rows, their answers, their order by every input, and the first constant. */
const rest = remember((D) => { const { rows, sides } = rowsFor(D), two = isClasses(D), xs = columnsOf(rows, sides); return { rows, sides, two, xs, y: rows.map((r) => (two ? +!r.y : r.y)), orders: ordersOf(xs), list: Int32Array.from(rows, (_, i) => i), start: startOf(D) }; });
/** One more small tree on what the sum has not explained: numbers with the squared loss, two classes with the logarithmic one. */
const step = series((D, list, h, depth) => {
  const { rows, sides, two, xs, y, orders, list: every, start } = rest(D), sum = list.at(-1)?.sum ?? y.map(() => start);
  const n = y.length, left = new Float64Array(n); for (let i = 0; i < n; i++) left[i] = y[i] - (two ? sigma(sum[i]) : sum[i]); const tree = grow({ rows, kinds: 0, sides, xs, y: left }, depth, { orders, list: every }), leaves = rows.map((r) => leafAt(tree, r.x));
  if (two) { const parts = new Map(); leaves.forEach((leaf, i) => { const a = parts.get(leaf) ?? [0, 0], q = sigma(sum[i]); a[0] += left[i]; a[1] += q * (1 - q); parts.set(leaf, a); }); for (const [leaf, [a, b]] of parts) leaf.mean = Math.max(-4, Math.min(4, a / Math.max(b, 1e-6))); } // one Newton step in every leaf
  return { tree, sum: sum.map((v, i) => v + h * leaves[i].mean) };
});
const startOf = (D) => { const n = D.m.length; if (isTable(D)) return D.m.reduce((s, r) => s + r[1], 0) / n; const q = D.m.filter((r) => r[2] > 0).length / n; return Math.log(Math.max(q, 1e-3) / Math.max(1 - q, 1e-3)); };
const sumsOf = remember(() => new Map());
function gradient(D, n, h, depth = 1) {
  rounds(n); wide(h); if (!Number.isInteger(number(depth)) || depth < 1 || depth > 6) throw new Error(T`Нужно целое число от ${1} до ${6}`);
  if (!isTable(D) && !isClasses(D)) throw new Error(T`Нужны точки с ответами: D = classes(40, (0, 1, 1), 0.1)`);
  const trees = step(D, n, h, depth), { start } = rest(D), at = (x) => { let s = start; for (const t of trees) s += h * leafAt(t.tree, x).mean; return s; }, sums = sumsOf(D, h, depth), line = (x) => { // a longer sum goes on from the shorter one asked about at the same place
    let was = sums.get(x); if (!was || was[0] > n) sums.set(x, was = [0, start]); let s = was[1]; for (let t = was[0]; t < trees.length; t++) s += h * leafAt(trees[t].tree, [x]).mean; was[0] = trees.length; was[1] = s; return s; }, about = () => T`деревьев ${n}, шаг ${show(h, 3)}`;
  return isClasses(D) ? model([n], { about, score: (a, b) => at([a, b]) || 1e-9 }) : model([n], { about, line });
}
export const BOOST = {
  adaboost: { args: 2, f: remember((D, n) => { const { stumps } = course(D, rounds(n)); return model([stumps.length], { about: () => T`пней ${stumps.length}`, score: summed(stumps) }); }) },
  missof: { args: 2, f: remember((D, n) => { const { stumps } = course(D, rounds(n)); if (!stumps[n - 1]) throw new Error(T`Столько пней не понадобилось`); return stumps[n - 1].miss; }) },
  powerof: { args: 2, f: remember((D, n) => { const { stumps } = course(D, rounds(n)); if (!stumps[n - 1]) throw new Error(T`Столько пней не понадобилось`); return stumps[n - 1].power; }) },
  gradboost: { args: [3, 4], f: remember(gradient) },
};
/** Round n: circles as large as the weights that the stump number n sees, its cut, and rings around its mistakes. */
export const boosting = {
  args: 2, color: seen, fixed: true,
  make([D, n]) { if (!isHidden(D)) examplesOf(D); rounds(n); return { D, n }; },
  describe({ D, n }, item, scene, options) { const now = current(D, options), s = now && n && course(now, n).stumps[n - 1]; return s ? [T`пень ${n} ошибается на ${show(s.miss, 3)} веса, его голос ${show(s.power, 3)}`] : [T`веса всех примеров равны`]; },
  under(plane, { D, n }, { options }) {
    const now = current(D, options); if (!now) return; const { stumps, p } = course(now, n), s = n ? stumps[n - 1] : null, before = s?.before ?? p, scale = 260 / Math.sqrt(now.m.length);
    now.m.forEach((r, i) => plane.dot(r, Math.min(60, 4 + scale * Math.sqrt(before[i] / 3)), 'transparent', colors.label, 1.6));
    if (s) { drawSide(plane, s.w, { color: colors.ink, tint: 0, dash: [8, 6], width: 2.6 }); now.m.forEach((r) => { if (r[2] * scoreAt(s.w, r[0], r[1]) <= 0) plane.dot(r, 13, 'transparent', mistake(), 2.4); }); }
  },
};
