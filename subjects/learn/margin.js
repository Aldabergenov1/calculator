// The widest road between two classes: the support vector machine, by its dual problem. K holds dot products of all pairs, or any kernel in their place.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isHidden, number, show } from '../../engine/values.js';
import { current, examplesOf, mistake, remember, scoreAt, seen } from './sample.js';
import { model } from './wide.js';
import { drawScore } from './regions.js';

const positive = (x) => { if (!(number(x) > 0)) throw new Error(T`Это число должно быть больше нуля`); return x; };
export const bellOf = (s) => (d2) => Math.exp(-d2 / (2 * s * s));
/** What stands in place of the dot product: nothing (plain), a bell of the width s, or (1 + x·z/16)^q: coordinates in units of the half-side of the world, 4, or high powers explode at its edge. */
const kernelOf = (kind, v) => (kind === 'bell' ? ((k) => (a, b) => k((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2))(bellOf(v)) : kind === 'power' ? (a, b) => (1 + (a[0] * b[0] + a[1] * b[1]) / 16) ** v : (a, b) => a[0] * b[0] + a[1] * b[1]);
/** Multipliers 0 ≤ a ≤ C with Σ a y = 0 that maximize Σ a − ½ Σ a a y y K, two of them at a time: one breaks the conditions most, the other gives the largest gain with it. */
function dual(K, y, C) {
  let b = 0; const n = y.length, a = new Float64Array(n), g = new Float64Array(n).fill(-1); // g is the slope of the function to be minimized
  for (let turn = 0; turn < 200 * n + 20000; turn++) {
    let i = -1, j = -1, up = -Infinity, low = Infinity, gain = 0;
    for (let t = 0; t < n; t++) { const v = -y[t] * g[t]; if ((y[t] > 0 ? a[t] < C : a[t] > 0) && v > up) { up = v; i = t; } }
    for (let t = 0; t < n; t++) { const v = -y[t] * g[t]; if (!(y[t] > 0 ? a[t] > 0 : a[t] < C)) continue; if (v < low) low = v; if (i >= 0 && v < up) { const won = (up - v) ** 2 / Math.max(K[i][i] + K[t][t] - 2 * K[i][t], 1e-12); if (won > gain) { gain = won; j = t; } } } // the partner with whom the function falls the most
    if (i < 0 || j < 0 || up - low < 1e-6) return { a, b: i < 0 ? low : low === Infinity ? up : (up + low) / 2 };
    b = (up + low) / 2;
    const bend = Math.max(K[i][i] + K[j][j] - 2 * K[i][j], 1e-12), top = y[i] > 0 ? C - a[i] : a[i], room = y[j] > 0 ? a[j] : C - a[j], t = Math.min((up + y[j] * g[j]) / bend, top, room);
    a[i] += y[i] * t; a[j] -= y[j] * t; for (let k = 0; k < n; k++) g[k] += y[k] * t * (K[k][i] - K[k][j]);
  }
  return { a, b }; // a hard case: close to the answer, though not to the last digit
}
const learn = remember((D, C, kind, v) => {
  const m = examplesOf(D), y = m.map((r) => r[2]); positive(C); if (kind) positive(v); if (y.every((s) => s === y[0])) throw new Error(T`Нужны ответы обоих классов`);
  if (m.length > 400) throw new Error(T`Нужно целое число от ${2} до ${400}`);
  const k = kernelOf(kind, v), K = m.map((p) => m.map((q) => k(p, q))), { a, b } = dual(K, y, C);
  return { m, y, a, b, k };
});
const HARD = 1e6; // a price at which no violation pays off
const plain = (r) => { const w = [r.b, 0, 0]; r.m.forEach(([x, y, c], i) => { w[1] += r.a[i] * c * x; w[2] += r.a[i] * c * y; }); return w; };
function machine(D, C, kind, v) {
  const r = learn(D, C, kind, v), many = r.a.reduce((s, x) => s + (x > 1e-7), 0);
  if (!kind) return plain(r);
  const of = r.m.map((p, i) => [p, r.a[i] * r.y[i]]).filter(([, w]) => Math.abs(w) > 1e-7); return model([many], { about: () => T`опорных точек ${many}`, score: (x, y) => { let s = r.b; for (const [p, w] of of) s += w * r.k(p, [x, y]); return s || 1e-12; } });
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
    drawScore(plane, score, { color: seen() }); for (const side of [1, -1]) drawScore(plane, (x, y) => score(x, y) - side, { color: seen(), tint: 0, width: 1.6 });
    if (rest.length < 2) { const w = plain(r), n = w[1] ** 2 + w[2] ** 2; r.m.forEach(([x, y, c], i) => { const s = slackOf(r, i); if (s > 1e-3) plane.line([[x, y], [x + (c * s * w[1]) / n, y + (c * s * w[2]) / n]], { color: mistake(), width: 2 }); }); }
    r.m.forEach((p, i) => { if (r.a[i] > 1e-7) plane.dot(p, r.m.length > 40 ? 10 : 14, 'transparent', colors.ink, 2); });
  },
};
