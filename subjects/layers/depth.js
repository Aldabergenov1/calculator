// What a signal goes through in a deep network: its size layer by layer, the slopes of bends, broken gradients, paths around layers, normalization.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, isNumber, isVector, matrix, number, show } from '../../engine/values.js';
import { hand, netOf, network, relu, tableOf, whole } from './net.js';
import { dice, isClasses, lossOn, trained } from './train.js';
import { ahead, back } from './wires.js';

const bell = (u) => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
const phi = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2), z = x * x / 2, tail = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z) / 2; return x >= 0 ? 1 - tail : tail; };
const one = (f) => ({ args: 1, f: (x) => (isVector(x) ? x.map((v) => f(number(v))) : f(number(x))) });

// ---------- the size of a signal ----------

const WAYS = 4, BATCH = 4, sizes = new Map();
/**
 * Mean squares of the values and of the derivatives at every layer of a random network with n layers of m units and relu, in powers of two;
 * a / m is the variance of the weights. way: 0 plain, x → relu(W x); 1 with wires around, x → x + W relu(x); 2 the same with x normalized over the
 * batch before relu; 3 the same as 1 with every sum divided by √2.
 */
export function sizesOf(n, a, m, way, seed) {
  const key = [n, a, m, way, seed].join();
  if (sizes.has(key)) return sizes.get(key);
  if (sizes.size > 60) sizes.clear();
  const u = dice(seed), B = way === 2 ? 16 : BATCH, s = Math.sqrt(a / m), W = [], x = [new Float64Array(B * m).map(() => bell(u))], on = [], scale = [], squares = (v) => Math.log2(v.reduce((t, w) => t + w * w, 0) / v.length + 1e-300);
  const shrink = way === 3 ? Math.SQRT1_2 : 1;
  for (let k = 0; k < n; k++) {
    const w = new Float64Array(m * m).map(() => s * bell(u)), h = x[k], out = new Float64Array(B * m), mask = new Uint8Array(B * m), sd = new Float64Array(m).fill(1), mean = new Float64Array(m);
    if (way === 2) for (let j = 0; j < m; j++) { let p = 0, q = 0; for (let b = 0; b < B; b++) { p += h[b * m + j]; q += h[b * m + j] ** 2; } mean[j] = p / B; sd[j] = Math.sqrt(q / B - mean[j] ** 2) + 1e-9; }
    const into = way ? h.map((v, t) => { const c = way === 2 ? (v - mean[t % m]) / sd[t % m] : v; mask[t] = c > 0 ? 1 : 0; return relu(c); }) : h;
    for (let b = 0; b < B; b++) for (let i = 0; i < m; i++) { let z = 0; for (let j = 0; j < m; j++) z += w[i * m + j] * into[b * m + j]; if (!way) mask[b * m + i] = z > 0 ? 1 : 0; out[b * m + i] = way ? shrink * (z + h[b * m + i]) : relu(z); }
    W.push(w); on.push(mask); scale.push({ mean, sd }); x.push(out);
  }
  const g = Array(n + 1); g[n] = new Float64Array(B * m).map(() => bell(u));
  for (let k = n - 1; k >= 0; k--) {
    const d = new Float64Array(B * m);
    for (let b = 0; b < B; b++) for (let i = 0; i < m; i++) if (way || on[k][b * m + i]) { const e = g[k + 1][b * m + i]; for (let j = 0; j < m; j++) d[b * m + j] += e * W[k][i * m + j]; }
    if (way) for (let t = 0; t < d.length; t++) d[t] *= on[k][t];
    if (way === 2) for (let j = 0; j < m; j++) { const { mean, sd } = scale[k]; let p = 0, q = 0; for (let b = 0; b < B; b++) { p += d[b * m + j]; q += (d[b * m + j] * (x[k][b * m + j] - mean[j])) / sd[j]; } for (let b = 0; b < B; b++) d[b * m + j] = (d[b * m + j] - p / B - (((x[k][b * m + j] - mean[j]) / sd[j]) * q) / B) / sd[j]; }
    g[k] = d.map((v, t) => shrink * (v + (way ? g[k + 1][t] : 0)));
  }
  const all = { ahead: x.map(squares), back: g.map(squares) }, base = [all.ahead[0], all.back[n]], out = { ahead: all.ahead.map((v) => v - base[0]), back: all.back.map((v) => v - base[1]) };
  sizes.set(key, out);
  return out;
}
const seeds = () => (hand.quick ? 1 : 4);
const signal = {
  args: [3, 4], color: ahead,
  make([n, a, m, way = 0]) { whole(n, 1, 60); whole(m, 2, 128); whole(way, 0, WAYS - 1); if (!(number(a) > 0)) throw new Error(T`Разброс весов должен быть больше нуля`); return { n, a, m, way }; },
  describe({ n, a, m, way }) { const all = Array.from({ length: seeds() }, (_, k) => sizesOf(n, a, m, way, k + 1)), mean = (f) => all.reduce((s, r) => s + f(r), 0) / all.length; return [T`за ${n} слоёв средний квадрат: вперёд в 2^${show(mean((r) => r.ahead[n]), 3)} раз, назад в 2^${show(mean((r) => r.back[0]), 3)}`]; },
  draw(plane, { n, a, m, way }) {
    for (let k = seeds(); k >= 1; k--) { const r = sizesOf(n, a, m, way, k); for (const [list, color] of [[r.ahead, ahead()], [r.back, back()]]) { plane.line(list.map((v, j) => [j, v]), { color, width: k === 1 ? 3 : 1.2, alpha: k === 1 ? 1 : 0.6 }); if (k === 1 && n <= 30) for (const [j, v] of list.entries()) plane.dot([j, v], 3, color, null); } }
  },
};

// ---------- bends and slopes ----------

const curveOf = (plane, f) => { const [x0, x1] = plane.bounds, n = Math.max(120, Math.round(plane.w / 2)); return Array.from({ length: n + 1 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / n; let y = NaN; try { y = f(x); } catch { /* the graph has a gap where the formula cannot be computed */ } return [x, y]; }); };
const plot = { args: 1, bind: 'x', color: ahead, make: ([g]) => ({ g }), draw(plane, { g }) { plane.line(curveOf(plane, g), { color: ahead(), width: 3 }); } };
const tilt = { args: 1, bind: 'x', color: back, make: ([g]) => ({ g }), draw(plane, { g }) { const h = 1e-4, [x0, x1] = plane.bounds, step = (x1 - x0) / Math.max(200, plane.w), line = curveOf(plane, (x) => (g(x + h) - g(x - h)) / (2 * h)); plane.line(line.flatMap((p, k) => (k && Math.abs(p[1] - line[k - 1][1]) > 40 * step ? [null, p] : [p])), { color: back(), width: 2.4 }); } };

/** The slope of a random network with one input, at 401 inputs from −2 to 2. */
const slopes = new Map();
export function slopesOf(n, m, skip, seed) {
  const key = [n, m, skip, seed].join();
  if (slopes.has(key)) return slopes.get(key);
  if (slopes.size > 40) slopes.clear();
  const u = dice(seed), W = [Array.from({ length: m }, () => [bell(u)]), ...Array.from({ length: n - 1 }, () => Array.from({ length: m }, () => Array.from({ length: m }, () => bell(u) * Math.sqrt(2 / m)))), [Array.from({ length: m }, () => bell(u) / Math.sqrt(m))]], b = W.map((w, k) => w.map(() => (k === W.length - 1 ? 0 : bell(u) * (k ? 0.3 : 1))));
  const flat = W.map((w) => Float64Array.from(w.flat())), out = Array.from({ length: 401 }, (_, k) => { // the value and its slope go forward together
    let a = Float64Array.of(-2 + k / 100), d = Float64Array.of(1);
    for (let l = 0; l < flat.length; l++) {
      const w = flat[l], p = a.length, q = b[l].length, end = l === flat.length - 1, add = skip && l > 0 && !end, c = add ? Math.SQRT1_2 : 1, up = new Float64Array(q), dup = new Float64Array(q);
      for (let i = 0; i < q; i++) { let z = b[l][i], dz = 0; for (let j = 0; j < p; j++) { z += w[i * p + j] * a[j]; dz += w[i * p + j] * d[j]; } up[i] = c * ((end ? z : relu(z)) + (add ? a[i] : 0)); dup[i] = c * ((end || z > 0 ? dz : 0) + (add ? d[i] : 0)); }
      a = up; d = dup;
    }
    return d[0];
  });
  slopes.set(key, out);
  return out;
}
/** How alike the slopes are at inputs that are a step apart: 1 the same, 0 nothing in common. */
export const alike = (list, step = 10) => { const mean = list.reduce((a, b) => a + b, 0) / list.length, c = list.map((v) => v - mean), top = c.slice(step).reduce((s, v, k) => s + v * c[k], 0) / (c.length - step), all = c.reduce((s, v) => s + v * v, 0) / c.length; return all ? top / all : 1; };
const shatter = {
  args: [2, 3], color: back,
  make([n, skip, seed = 1]) { whole(n, 1, 40); whole(skip, 0, 1); whole(seed, 1, 999); return { n, skip, seed }; },
  describe: ({ n, skip, seed }) => [T`сходство наклонов на расстоянии 0.1: ${show(alike(slopesOf(n, 32, skip, seed)), 2)}`],
  draw(plane, { n, skip, seed }) { const list = slopesOf(n, 32, skip, seed), size = Math.sqrt(list.reduce((s, v) => s + v * v, 0) / list.length) || 1; plane.line(list.map((v, k) => [-2 + k / 100, v / size]), { color: back(), width: 1.8 }); },
};

// ---------- paths around the layers ----------

const choose = (n, k) => { let c = 1; for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1); return c; };
const paths = { // a bar for every length of a path: how many of them there are, and orange, how much of the gradient goes along them
  args: [1, 2], color: ahead,
  make([n, s = 1]) { whole(n, 1, 60); if (!(number(s) >= 0)) throw new Error(T`Наклон блока не меньше нуля`); return { n, s }; },
  describe({ n, s }) { return [T`дорог ${2 ** n}, самая частая длина ${Math.floor(n / 2)}`, T`средняя длина дороги с учётом веса ${show((n * s) / (1 + s), 3)}`]; },
  draw(plane, { n, s }) { const top = choose(n, n >> 1) / 2 ** n, share = (k) => (choose(n, k) * s ** k) / (1 + s) ** n, bar = (x, v, color, w) => plane.line([[x - w, 0], [x - w, v], [x + w, v], [x + w, 0]], { color, width: 0, fill: color, closed: true, alpha: 0.75 }); for (let k = 0; k <= n; k++) { bar(k, (choose(n, k) / 2 ** n / top) * 5, ahead(), 0.42); bar(k, (share(k) / top) * 5, back(), 0.2); } },
};
/** The network without the units of its hidden layer k: with a wire around it the signal goes on, without one nothing is left but the shifts. */
function without(f, k) { const { W, b, skip, sizes: s } = netOf(f); whole(k, 1, s.length - 2); return network(W.map((w, j) => (j === k - 1 ? w.map((r) => r.map(() => 0)) : w)), b.map((c, j) => (j === k - 1 ? c.map(() => 0) : c)), skip); }

// ---------- normalization ----------

const meanOf = (v) => v.reduce((a, b) => a + b, 0) / v.length, spreadOf = (v) => { const m = meanOf(v); return Math.sqrt(meanOf(v.map((x) => (x - m) ** 2))); };
const list = (v) => { if (!isVector(v) || v.length < 2) throw new Error(T`Нужны хотя бы два числа: (1, 3, 5, 7)`); return v; };
export const normal = (v, g = 1, d = 0) => { const m = meanOf(list(v)), s = spreadOf(v); return v.map((x) => (s ? (number(g) * (x - m)) / s : 0) + number(d)); };
const settle = { // numbers of one unit over a batch above, the same after the normalization below
  args: [1, 3], color: ahead, fixed: true,
  make([v, g = 1, d = 0]) { normal(v, g, d); return { v, g, d }; },
  describe({ v, g, d }) { return [T`до: среднее ${show(meanOf(v), 3)}, отклонение ${show(spreadOf(v), 3)}`, T`после: ${normal(v, g, d).map((x) => show(x, 3)).join(', ')}`]; },
  draw(plane, { v, g, d }) {
    const w = normal(v, g, d), row = (l, y, color) => { const m = meanOf(l), s = spreadOf(l); plane.line([[m - s, y], [m + s, y]], { color, width: 7, alpha: 0.3 }); plane.line([[m, y - 0.18], [m, y + 0.18]], { color, width: 2 }); };
    v.forEach((x, k) => plane.line([[x, 1], [w[k], -1]], { color: colors.label, width: 1, alpha: 0.7 })); row(v, 1, colors.ink); row(w, -1, ahead());
    v.forEach((x, k) => { plane.dot([x, 1], 5.5, colors.ink); plane.dot([w[k], -1], 5.5, ahead()); });
  },
};
const AXES = 3;
const groups = { // a table of examples (rows) and units (columns): which numbers are normalized together
  args: 2, color: ahead, fixed: true,
  make([M, how]) { if (!isMatrix(M)) throw new Error(T`Нужна таблица: [1, 2; 3, 4]`); whole(how, 0, AXES - 1); return { M, how }; },
  describe: ({ how }) => [how === 1 ? T`по столбцу: один узел, все примеры пакета` : how === 2 ? T`по строке: один пример, все узлы слоя` : T`таблица как есть`],
  draw(plane, { M, how }) {
    const rows = tabled(M.m, how), r = rows.length, c = rows[0].length, most = Math.max(...rows.flat().map(Math.abs)) || 1, box = (i, j) => [[j, -i], [j + 1, -i], [j + 1, -i - 1], [j, -i - 1]];
    rows.forEach((row, i) => row.forEach((v, j) => { plane.line(box(i, j), { color: colors.grid, width: 1, fill: v < 0 ? back() : ahead(), closed: true, alpha: 0.12 + (0.6 * Math.abs(v)) / most }); const [x, y] = plane.px([j + 0.5, -i - 0.5]); plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle'; plane.write(show(v, 2), x, y, colors.ink); }));
    if (how === 1) for (let j = 0; j < c; j++) plane.line([[j, 0], [j + 1, 0], [j + 1, -r], [j, -r]], { color: colors.ink, width: 2.4, closed: true }); if (how === 2) for (let i = 0; i < r; i++) plane.line([[0, -i], [c, -i], [c, -i - 1], [0, -i - 1]], { color: colors.ink, width: 2.4, closed: true });
  },
};
const tabled = (m, how) => (how === 2 ? m.map((r) => normal(r)) : how === 1 ? m[0].map((_, j) => normal(m.map((r) => r[j]))).reduce((t, col) => t.map((r, i) => [...r, col[i]]), m.map(() => [])) : m);
/** Steps of descent for a loss that depends on the direction of the weights only, 1 − cos of the angle to the axis x: every step is across the radius. */
export const spiral = (w, rate, n) => { const out = [w]; for (let k = 0; k < n; k++) { const [x, y] = out[k], r = Math.hypot(x, y); out.push([x + (rate * y * y) / r ** 3, y - (rate * x * y) / r ** 3]); } return out; };
const spin = {
  args: 3, color: back,
  make([w, rate, n]) { if (!isVector(w) || w.length !== 2 || !w.every(isNumber)) throw new Error(T`Нужны два веса: (0.2, 1)`); number(rate); whole(n, 0, 500); return { w, rate, n }; },
  describe({ w, rate, n }) { const end = spiral(w, rate, n).at(-1); return [T`длина весов ${show(Math.hypot(...w), 3)} → ${show(Math.hypot(...end), 3)}, угол ${show((Math.atan2(Math.abs(end[1]), end[0]) * 180) / Math.PI, 3)}°`]; },
  draw(plane, { w, rate, n }) { const all = spiral(w, rate, n), [, right] = plane.bounds; plane.line([[0, 0], [Math.max(right, 0), 0]], { color: ahead(), width: 2.5 }); plane.line([[0, 0], all[0]], { color: colors.label, width: 1.4, dash: [4, 4] }); plane.line(all, { color: back(), width: 1.8 }); for (const z of all) plane.dot(z, 2.6, back(), null); plane.arrow([0, 0], all.at(-1), { color: colors.ink, width: 2.4 }); },
};

// ---------- a sick training ----------

const STEP = 20;
const history = { // the loss against the number of steps, the height is a power of ten
  args: [3, 4], color: back, fixed: true,
  make([f, D, n, rate = 0.03]) { netOf(f); if (!isClasses(D)) tableOf(D); whole(n, STEP, 2000); if (!(number(rate) > 0)) throw new Error(T`Шаг должен быть больше нуля`); return { f, D, n, rate }; },
  describe({ f, D, n, rate }) { const at = (t) => lossOn(trained(f, D, t, rate).net, D.m); return [T`потеря в начале ${show(at(0), 3)}, после ${n} шагов ${show(at(n), 3)}`]; },
  draw(plane, { f, D, n, rate }) { const line = []; for (let t = 0; t <= n; t += STEP) line.push([t / 100, Math.log10(Math.max(1e-9, lossOn(trained(f, D, t, rate).net, D.m)))]); plane.line(line, { color: back(), width: 2.6 }); },
};
/** The same network with all weights but the shifts multiplied by c. */
const louder = (f, c) => { const { W, b, skip } = netOf(f); number(c); return network(W.map((w) => w.map((r) => r.map((v) => v * c))), b, skip); };

export const DEPTH = {
  relu: { args: [1, 2], f: (x, t = 0) => { const cut = (v) => relu(number(v) - number(t)); return isMatrix(x) ? matrix(x.m.map((r) => r.map(cut))) : isVector(x) ? x.map(cut) : cut(x); } }, gelu: one((x) => x * phi(x)), leaky: one((x) => (x > 0 ? x : 0.1 * x)), sigmoid: one((x) => 1 / (1 + Math.exp(-x))), tanh: one(Math.tanh),
  grown: { args: [3, 4], f: (n, a, m, way = 0) => { whole(n, 1, 60); whole(m, 2, 128); whole(way, 0, WAYS - 1); return Array.from({ length: 10 }, (_, k) => sizesOf(n, number(a), m, way, k + 1).ahead[n]).reduce((s, v) => s + v, 0) / 10; } },
  without: { args: 2, f: without },
  normal: { args: [1, 3], f: normal },
  louder: { args: 2, f: louder },
};
export const DEPTH_SHAPES = { signal, plot, tilt, shatter, paths, settle, groups, spin, history };
