// The widest road between two classes: the support vector machine, by its dual problem. K holds dot products of all pairs, or any kernel in their place.
import { T } from '../../engine/i18n.js';
import { tick } from '../../engine/patience.js';
import { colors } from '../../engine/theme.js';
import { isHidden, number, show } from '../../engine/values.js';
import { current, examplesOf, mistake, remember, scoreAt, seen } from './sample.js';
import { model } from './wide.js';
import { drawScore } from './regions.js';

const HARD = 1e6; // a price at which no violation pays off
const positive = (x) => { if (!(number(x) > 0)) throw new Error(T`Это число должно быть больше нуля`); return x; };
export const bellOf = (s) => (d2) => Math.exp(-d2 / (2 * s * s));
/** What stands in place of the dot product: nothing (plain), a bell of the width s, or (1 + x·z/16)^q: coordinates in units of the half-side of the world, 4, or high powers explode at its edge. */
const kernelOf = (kind, v) => (kind === 'bell' ? ((k) => (a, b) => k((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2))(bellOf(v)) : kind === 'power' ? (a, b) => (1 + (a[0] * b[0] + a[1] * b[1]) / 16) ** v : (a, b) => a[0] * b[0] + a[1] * b[1]);
/** Multipliers 0 ≤ a ≤ C with Σ a y = 0 that maximize Σ a − ½ Σ a a y y K, two of them at a time: one breaks the conditions most, the other gives the largest gain with it. */
function dual(K, y, C) {
  let b = 0; const n = y.length, a = new Float64Array(n), v = Float64Array.from(y); // v is the slope of the function to be maximized times the answer: how much an example would pull the boundary to its side
  for (let turn = 0; turn < 200 * n + 20000; turn++) {
    tick();
    let i = -1, j = -1, up = -Infinity, low = Infinity, gain = 0;
    for (let t = 0; t < n; t++) if (v[t] > up && (y[t] > 0 ? a[t] < C : a[t] > 0)) { up = v[t]; i = t; }
    const I = i < 0 ? 0 : i * n, own = K[I + (i < 0 ? 0 : i)];
    for (let t = 0; t < n; t++) { if (!(y[t] > 0 ? a[t] > 0 : a[t] < C)) continue; const d = up - v[t]; if (v[t] < low) low = v[t]; if (d > 0 && i >= 0) { const bend = own + K[t * n + t] - 2 * K[I + t]; if (d * d > gain * (bend > 1e-12 ? bend : 1e-12)) { gain = (d * d) / (bend > 1e-12 ? bend : 1e-12); j = t; } } } // the partner with whom the function gains the most
    if (i < 0 || j < 0 || up - low < 1e-6) return { a, b: i < 0 ? low : low === Infinity ? up : (up + low) / 2 };
    b = (up + low) / 2;
    const J = j * n, bend = Math.max(own + K[J + j] - 2 * K[I + j], 1e-12), top = y[i] > 0 ? C - a[i] : a[i], room = y[j] > 0 ? a[j] : C - a[j], t = Math.min((up - v[j]) / bend, top, room);
    a[i] += y[i] * t; a[j] -= y[j] * t; for (let k = 0; k < n; k++) v[k] -= t * (K[I + k] - K[J + k]);
  }
  return { a, b }; // a hard case: close to the answer, though not to the last digit
}
/** The widest road for a few points, found directly: it is held by two points or by a side and a point against it. { a, b } or null. */
function wedge(m, y, all) {
  const fits = (w, b) => all.every((i) => y[i] * (b + w[0] * m[i][0] + w[1] * m[i][1]) >= 1 - 1e-9);
  const road = (foot, q, s) => { const dx = foot[0] - q[0], dy = foot[1] - q[1], size = dx * dx + dy * dy, w = [(2 * s * dx) / size, (2 * s * dy) / size], b = s - w[0] * foot[0] - w[1] * foot[1]; return size && fits(w, b) ? { w, b, pull: 2 / size } : null; };
  for (const j of all) for (const i of all) if (y[i] !== y[j]) {
    const r = y[i] > 0 && road(m[i], m[j], 1); if (r) return { ...r, held: [[i, r.pull], [j, r.pull]] };
    for (const k of all) if (k < i && y[k] === y[i]) { // the foot of the point j on the side from i to k
      const u = m[k][0] - m[i][0], v = m[k][1] - m[i][1], t = ((m[j][0] - m[i][0]) * u + (m[j][1] - m[i][1]) * v) / (u * u + v * v); if (!(t > 0 && t < 1)) continue;
      const e = road([m[i][0] + t * u, m[i][1] + t * v], m[j], y[i]); if (e) return { ...e, held: [[i, (1 - t) * e.pull], [k, t * e.pull], [j, e.pull]] };
    }
  }
  return null;
}
/** A road without violations for many points: a few of them are taken, and those that are in the way join. null if there is no road. */
function clear(m, y) {
  const all = [1, -1].flatMap((s) => m.map((_, i) => i).filter((i) => y[i] === s).slice(0, 2));
  while (all.length < 40) {
    const r = wedge(m, y, all); if (!r) return null; let worst = -1, least = 1 - 1e-9;
    for (let i = 0; i < m.length; i++) { const v = y[i] * (r.b + r.w[0] * m[i][0] + r.w[1] * m[i][1]); if (v < least) { least = v; worst = i; } }
    if (worst < 0) { const a = new Float64Array(m.length); for (const [i, v] of r.held) a[i] = v; return { a, b: r.b }; }
    if (all.includes(worst)) return null; all.push(worst);
  }
  return null;
}
const products = (m, k) => { const n = m.length, K = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) K[i * n + j] = K[j * n + i] = k(m[i], m[j]); return K; };
const learn = remember((D, C, kind, v) => {
  const m = examplesOf(D), y = m.map((r) => r[2]); positive(C); if (kind) positive(v); if (y.every((s) => s === y[0])) throw new Error(T`Нужны ответы обоих классов`);
  if (m.length > 400) throw new Error(T`Нужно целое число от ${2} до ${400}`);
  const k = kernelOf(kind, v), { a, b } = (!kind && C >= HARD && m.length > 20 && clear(m, y)) || dual(products(m, k), y, C);
  return { m, y, a, b, k };
});
const plain = (r) => { const w = [r.b, 0, 0]; r.m.forEach(([x, y, c], i) => { w[1] += r.a[i] * c * x; w[2] += r.a[i] * c * y; }); return w; };
/** The score of a point: a sum over the support points, columns of numbers instead of pairs. */
function scoring(of, r, kind, v) {
  const n = of.length, xs = Float64Array.from(of, ([p]) => p[0]), ys = Float64Array.from(of, ([p]) => p[1]), ws = Float64Array.from(of, ([, w]) => w), z = [0, 0], two = 2 * v * v;
  if (kind === 'bell') return (x, y) => { let s = r.b; for (let i = 0; i < n; i++) { const a = xs[i] - x, b = ys[i] - y; s += ws[i] * Math.exp(-(a * a + b * b) / two); } return s || 1e-12; };
  return (x, y) => { let s = r.b; z[0] = x; z[1] = y; for (const [p, w] of of) s += w * r.k(p, z); return s || 1e-12; };
}
function machine(D, C, kind, v) {
  const r = learn(D, C, kind, v), many = r.a.reduce((s, x) => s + (x > 1e-7), 0);
  if (!kind) return plain(r);
  const of = r.m.map((p, i) => [p, r.a[i] * r.y[i]]).filter(([, w]) => Math.abs(w) > 1e-7); return model([many], { about: () => T`опорных точек ${many}`, score: scoring(of, r, kind, v) });
}
const slackOf = (r, i) => { let s = r.b; for (let j = 0; j < r.m.length; j++) if (r.a[j] > 1e-9) s += r.a[j] * r.y[j] * r.k(r.m[j], r.m[i]); return Math.max(0, 1 - r.y[i] * s); };
const how = (args) => (args.length === 1 ? [args[0], HARD] : args.length === 2 ? args : [args[0], args[1], 'bell', args[2]]);
export const MARGIN = {
  svm: { args: [1, 3], f: remember((D, ...rest) => machine(...how([D, ...rest]))) }, // without C no violation is allowed
  svmpoly: { args: 3, f: remember((D, C, q) => { if (!Number.isInteger(number(q)) || q < 1 || q > 8) throw new Error(T`Нужно целое число от ${1} до ${8}`); return machine(D, C, 'power', q); }) },
  supports: { args: [1, 3], f: remember((D, ...rest) => learn(...how([D, ...rest])).a.reduce((s, x) => s + (x > 1e-7), 0)) },
  slacks: { args: [2, 3], f: remember((D, ...rest) => { const r = learn(...how([D, ...rest])); return r.m.reduce((s, _, i) => s + slackOf(r, i), 0); }) },
};
/** The road: the boundary, its sides where the score is ±1, the examples that hold it, and how far the others have stepped over. */
export const road = {
  args: [1, 3], color: seen, fixed: true,
  make([D, ...rest]) { rest.forEach(positive); if (!isHidden(D)) learn(...how([D, ...rest])); return { D, rest }; },
  describe({ D, rest }, item, scene, options) {
    const now = current(D, options); if (!now) return []; let r; try { r = learn(...how([now, ...rest])); } catch (e) { return [e.message]; }
    const many = r.a.reduce((s, x) => s + (x > 1e-7), 0), off = r.m.reduce((s, _, i) => s + slackOf(r, i), 0);
    if (rest.length < 2) { const w = plain(r); if (!rest.length && off > 1e-3) return [T`дороги нет: классы не разделить прямой`]; return [T`ширина дороги ${show(2 / Math.hypot(w[1], w[2]), 4)}, опорных точек ${many}`, ...(rest.length ? [T`сумма нарушений ${show(off, 3)}`] : [])]; }
    return [T`опорных точек ${many} из ${r.m.length}`, T`сумма нарушений ${show(off, 3)}`];
  },
  under(plane, { D, rest }, { options }) {
    const now = current(D, options); if (!now) return; let r, score; try { r = learn(...how([now, ...rest])); const w = machine(...how([now, ...rest])); score = (x, y) => scoreAt(w, x, y); } catch { return; }
    if (!rest.length && r.m.some((_, i) => slackOf(r, i) > 1e-2)) return;
    drawScore(plane, score, { color: seen(), sides: [1, -1] });
    if (rest.length < 2) { const w = plain(r), n = w[1] ** 2 + w[2] ** 2; r.m.forEach(([x, y, c], i) => { const s = slackOf(r, i); if (s > 1e-3) plane.line([[x, y], [x + (c * s * w[1]) / n, y + (c * s * w[2]) / n]], { color: mistake(), width: 2 }); }); }
    r.m.forEach((p, i) => { if (r.a[i] > 1e-7) plane.dot(p, r.m.length > 40 ? 10 : 14, 'transparent', colors.ink, 2); });
  },
};
