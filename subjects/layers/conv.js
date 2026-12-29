// Convolutions: a window that slides along a row or over a picture, what a unit sees, and a small network that reads digits, trained in advance.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, isVector, matrix, number, show } from '../../engine/values.js';
import { afford, whole } from './net.js';
import { ahead, back } from './wires.js';
import { DIGITS } from './data-digits.js';
import { CONV } from './data-conv.js';

const HUES = [2, 3, 4, 6, 7]; // colors of the shared weights: blue and orange are taken
const tint = (k) => colors.series[HUES[k % HUES.length]];
const rowOf = (v) => { if (!isVector(v) || v.length < 1) throw new Error(T`Нужен ряд чисел: (1, 2, 0, 3)`); return v; };
const picture = (M) => { if (!isMatrix(M)) throw new Error(T`Нужна картинка или таблица: pic(1)`); return M.m; };

// ---------- the window ----------

const settings = (stride, pad, gap) => { whole(stride, 1, 8); whole(pad, 0, 20); whole(gap, 1, 8); };
/** How many places a window of the size k has in a row of n numbers. gap: the distance between its cells. */
export const places = (n, k, stride = 1, pad = 0, gap = 1) => Math.max(0, Math.floor((n + 2 * pad - gap * (k - 1) - 1) / stride) + 1);
const slideRow = (k, v, stride, pad, gap) => Array.from({ length: places(v.length, k.length, stride, pad, gap) }, (_, j) => k.reduce((s, w, i) => s + w * (v[j * stride - pad + i * gap] ?? 0), 0));
/** The window K over the picture M, or a row over a row. The window is not turned over, as in all programs for networks. */
export function slide(K, M, stride = 1, pad = 0, gap = 1) {
  settings(stride, pad, gap);
  if (isVector(M)) { const out = slideRow(rowOf(K), M, stride, pad, gap); if (!out.length) throw new Error(T`Окно не помещается`); return out.length > 1 ? out : out[0]; }
  const k = picture(K), m = picture(M), rows = places(m.length, k.length, stride, pad, gap), cols = places(m[0].length, k[0].length, stride, pad, gap);
  afford(rows * cols * k.length * k[0].length, 4e7);
  if (!rows || !cols) throw new Error(T`Окно не помещается`);
  return matrix(Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (__, c) => k.reduce((s, line, i) => s + line.reduce((t, w, j) => t + w * (m[r * stride - pad + i * gap]?.[c * stride - pad + j * gap] ?? 0), 0), 0))));
}
const pooled = (M, n, most) => { const m = picture(M); whole(n, 1, 8); if (n > m.length || n > m[0].length) throw new Error(T`Окно не помещается`); return matrix(Array.from({ length: Math.floor(m.length / n) }, (_, r) => Array.from({ length: Math.floor(m[0].length / n) }, (__, c) => { const cell = m.slice(r * n, (r + 1) * n).flatMap((l) => l.slice(c * n, (c + 1) * n)); return most ? Math.max(...cell) : cell.reduce((a, b) => a + b, 0) / cell.length; }))); };
const stretched = (M, n) => { whole(n, 1, 8); afford(picture(M).length * M.m[0].length * n * n, 3e5); return matrix(picture(M).flatMap((l) => Array.from({ length: n }, () => l.flatMap((v) => Array(n).fill(v))))); };
const shifted = (M, dx, dy) => { const m = picture(M); whole(dx, -8, 8); whole(dy, -8, 8); return matrix(m.map((l, r) => l.map((_, c) => m[r + dy]?.[c - dx] ?? 0))); };

/** A picture for the filters, 48 by 48: a house, the sun, a fence. */
const TOWN = matrix(Array.from({ length: 48 }, (_, r) => Array.from({ length: 48 }, (__, c) => {
  if (Math.hypot(c - 38, r - 9) < 5) return 1;
  if (r > 17 && r < 38 && c > 7 && c < 28) return r > 24 && r < 31 && ((c > 11 && c < 17) || (c > 19 && c < 25)) ? 0.95 : 0.35;
  if (r >= 8 && r <= 17 && Math.abs(c - 17.5) < (r - 7) * 1.25) return 0.7;
  if (r >= 38) return r > 40 && c % 4 < 2 ? 0.8 : 0.15;
  return 0.08;
})));

// ---------- pictures of all this ----------

const box = (x, y, w = 1, h = 1) => [[x, y], [x + w, y], [x + w, y - h], [x, y - h]];
function cells(plane, m, x0, y0, side, numbers) {
  const most = Math.max(1e-9, ...m.flat().map(Math.abs)), signed = Math.min(...m.flat()) < -0.1 * most, // a trace of minus does not turn a picture into a map of signs
    { ctx } = plane, size = side / plane.view.scale;
  ctx.save();
  m.forEach((l, r) => l.forEach((v, c) => { const [x, y] = plane.px([x0 + c * side, y0 - r * side]).map(Math.round), [u, w] = plane.px([x0 + (c + 1) * side, y0 - (r + 1) * side]).map(Math.round); ctx.globalAlpha = plane.fade * (0.04 + (0.92 * Math.abs(v)) / most); ctx.fillStyle = signed ? (v < 0 ? back() : ahead()) : colors.ink; ctx.fillRect(x, y, u - x, w - y); }));
  ctx.restore();
  plane.line(box(x0, y0, m[0].length * side, m.length * side), { color: colors.axis, width: 1, closed: true });
  if (numbers && size > 34) m.forEach((l, r) => l.forEach((v, c) => { const [x, y] = plane.px([x0 + (c + 0.5) * side, y0 - (r + 0.5) * side]); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; plane.write(show(Math.round(100 * v) / 100 || 0, 2), x, y, colors.ink); }));
}
const image = { // a table of numbers as a picture, its upper left corner at (x, y), the width is 8
  args: [1, 3], color: ahead, fixed: true,
  make([M, x = 0, y = 0]) { picture(M); number(x); number(y); return { M, x, y }; },
  describe: ({ M }) => [T`${M.m.length} × ${M.m[0].length}, от ${show(Math.min(...M.m.flat()), 3)} до ${show(Math.max(...M.m.flat()), 3)}`],
  under(plane, { M, x, y }) { cells(plane, M.m, x, y, 8 / M.m[0].length, M.m[0].length <= 8); },
};
const strip = { // a window over a row: the input below, the output above, wires of one color carry one weight
  args: [3, 6], color: ahead, fixed: true,
  make([K, v, j, stride = 1, pad = 0, gap = 1]) { rowOf(K); rowOf(v); settings(stride, pad, gap); const out = [slide(K, v, stride, pad, gap)].flat(); whole(j, 1, out.length); return { K, v, j, stride, pad, gap, out }; },
  describe: ({ v, out }) => [T`вход ${v.length}, выход ${out.length}: ${out.map((x) => show(x, 3)).join(', ')}`],
  draw(plane, { K, v, j, stride, pad, gap, out }) {
    const n = v.length + 2 * pad, up = 2.4, { ctx } = plane, half = (gap * (K.length - 1)) / 2, center = (k) => -pad + k * stride + half + 0.5, text = (t, x, y, color) => { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; plane.write(t, ...plane.px([x, y]), color); };
    out.forEach((_, k) => K.forEach((w, i) => { const from = [-pad + k * stride + i * gap + 0.5, 0], now = k === j - 1; if (w) plane.line([from, [center(k), up - 0.9]], { color: tint(i), width: now ? 1.6 + 1.6 * Math.min(2, Math.abs(w)) : 1, alpha: now ? 1 : 0.22, dash: w < 0 ? [6, 5] : [] }); }));
    for (let i = 0; i < n; i++) { const real = i >= pad && i < n - pad; plane.line(box(i - pad, 0), { color: real ? ahead() : colors.axis, width: 1.6, dash: real ? [] : [3, 3], fill: colors.paper, closed: true }); text(real ? show(v[i - pad], 2) : '0', i - pad + 0.5, -0.5, real ? ahead() : colors.label); }
    out.forEach((x, k) => { plane.line(box(center(k) - 0.45, up, 0.9, 0.9), { color: k === j - 1 ? colors.ink : ahead(), width: k === j - 1 ? 2.6 : 1.6, fill: colors.paper, closed: true }); text(show(x, 2), center(k), up - 0.45, ahead()); });
    K.forEach((w, i) => text(show(w, 2), -pad + (j - 1) * stride + i * gap + 0.5, 0.36, tint(i)));
  },
};
/** What one unit sees after layers with the windows k and the steps s: size of the piece of the input, and the step between neighbors. */
export function field(k, s) { let size = 1, step = 1; k.forEach((w, l) => { size += (w - 1) * step; step *= s[l]; }); return { size, step }; }
const list = (v) => [v].flat();
const both = (k, s) => { const [a, b] = [list(k), list(s)]; if (a.length !== b.length || a.length > 5) throw new Error(T`Нужны размеры окон и шаги, поровну и не больше пяти слоёв`); a.forEach((x) => whole(x, 1, 9)); b.forEach((x) => whole(x, 1, 4)); return [a, b]; };
const cone = { // all the wires that lead to one unit of the last layer
  args: 2, color: ahead,
  make([k, s]) { const [a, b] = both(k, s); return { k: a, s: b }; },
  describe({ k, s }) { const f = field(k, s); return [T`узел видит ${f.size} точек входа, соседний узел сдвинут на ${f.step}`]; },
  draw(plane, { k, s }) {
    const L = k.length, steps = [1]; s.forEach((v) => steps.push(steps.at(-1) * v)); let now = [0]; const rows = [now]; // places of the seen units, from the last layer to the input, in units of their own layer
    for (let l = L - 1; l >= 0; l--) { const next = new Set(); for (const p of now) for (let i = 0; i < k[l]; i++) next.add(p * s[l] + i); now = [...next].sort((x, y) => x - y); rows.push(now); }
    const { size } = field(k, s), first = [0]; for (let l = 0; l < L; l++) first.push(first[l] + ((k[l] - 1) / 2) * steps[l]); // place of the unit 0 of every layer above the input
    const at = (l, p) => [first[l] + p * steps[l] - (size - 1) / 2, l * 1.6];
    rows.forEach((row, d) => { const l = L - d; if (l) for (const p of row) for (let i = 0; i < k[l - 1]; i++) plane.line([at(l, p), at(l - 1, p * s[l - 1] + i)], { color: ahead(), width: 1, alpha: 0.4 }); });
    rows.forEach((row, d) => { const l = L - d; for (const p of row) plane.dot(at(l, p), 4.6, ahead()); });
  },
};
const overlap = { // two rectangles (x, y, width, height), y is the upper side
  args: 2, color: ahead,
  make([a, b]) { for (const r of [a, b]) if (!isVector(r) || r.length !== 4 || r[2] <= 0 || r[3] <= 0) throw new Error(T`Нужен прямоугольник: (x, y, ширина, высота)`); return { a, b }; },
  describe({ a, b }) { const c = common(a, b); return [T`общая часть ${show(c, 4)}, вместе ${show(a[2] * a[3] + b[2] * b[3] - c, 4)}, отношение ${show(iou(a, b), 3)}`]; },
  draw(plane, { a, b }) { for (const [r, color] of [[a, ahead()], [b, back()]]) plane.line(box(...r), { color, width: 2.6, fill: color, closed: true, alpha: 0.28 }); for (const [r, color] of [[a, ahead()], [b, back()]]) plane.line(box(...r), { color, width: 2.6, closed: true }); },
};
const common = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1], b[1]) - Math.max(a[1] - a[3], b[1] - b[3]));
const iou = (a, b) => { const c = common(a, b); return c / (a[2] * a[3] + b[2] * b[3] - c); };

// ---------- a network that reads digits ----------

const decode = ([scale, text]) => Float64Array.from(atob(text), (c) => { const v = c.charCodeAt(0); return scale * (v > 127 ? v - 256 : v); });
const STEPS = Object.keys(CONV).map(Number), ready = new Map();
const weightsAt = (t) => { if (!STEPS.includes(number(t))) throw new Error(T`Сохранены остановки обучения: ${STEPS.join(', ')}`); if (!ready.has(t)) ready.set(t, CONV[t].weights.map(decode)); return ready.get(t); };
/** Both layers of filters with everything in between: maps after relu, after the choice of the largest, and the answer. x: 64 numbers. */
export function read(x, t) {
  const [f1, b1, f2, b2, w, b] = weightsAt(t), one = [], small = [], two = [], mean = new Float64Array(16), score = new Float64Array(10);
  for (let c = 0; c < 8; c++) { const m = new Float64Array(64); for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) { let s = b1[c]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const a = r + i - 1, d = q + j - 1; if (a >= 0 && a < 8 && d >= 0 && d < 8) s += f1[9 * c + 3 * i + j] * x[8 * a + d]; } m[8 * r + q] = s > 0 ? s : 0; } one.push(m); const p = new Float64Array(16); for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) p[4 * r + q] = Math.max(m[16 * r + 2 * q], m[16 * r + 2 * q + 1], m[16 * r + 8 + 2 * q], m[16 * r + 9 + 2 * q]); small.push(p); }
  for (let c = 0; c < 16; c++) { const m = new Float64Array(16); for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) { let s = b2[c]; for (let k = 0; k < 8; k++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const a = r + i - 1, d = q + j - 1; if (a >= 0 && a < 4 && d >= 0 && d < 4) s += f2[72 * c + 9 * k + 3 * i + j] * small[k][4 * a + d]; } m[4 * r + q] = s > 0 ? s : 0; } two.push(m); mean[c] = m.reduce((s, v) => s + v, 0) / 16; }
  for (let k = 0; k < 10; k++) { score[k] = b[k]; for (let c = 0; c < 16; c++) score[k] += w[16 * k + c] * mean[c]; }
  return { one, small, two, mean, score, p: softmax(score) };
}
export const softmax = (s) => { const top = Math.max(...s), e = [...s].map((v) => Math.exp(v - top)), all = e.reduce((a, b) => a + b, 0); return e.map((v) => v / all); };
const eight = (M) => { const m = picture(M); if (m.length !== 8 || m[0].length !== 8) throw new Error(T`Нужна картинка 8 × 8: pic(1)`); return m.flat(); };
export const best = (p) => p.reduce((k, v, j) => (v > p[k] ? j : k), 0);
/** The derivative of the score of the digit against the mean of the others, by every pixel; the networks are small, so differences do. */
export function pull(x, digit, reader) { const h = 1e-3, value = (v) => { const s = reader(v); return s[digit] - (s.reduce((a, b) => a + b, 0) - s[digit]) / 9; }; return x.map((_, k) => { const [a, b] = [[...x], [...x]]; a[k] += h; b[k] -= h; return (value(a) - value(b)) / (2 * h); }); }
const pulls = new Map();
/** The same as pull for the network that reads digits. It does not depend on how far the picture is moved, so a slider finds it ready. */
function pulled(x, digit, t) { const key = [digit, t, ...x].join(); if (!pulls.has(key)) { if (pulls.size > 60) pulls.clear(); pulls.set(key, pull(x, digit, scores(t))); } return pulls.get(key); }
const LAST = STEPS.at(-1), scores = (t) => (v) => [...read(v, t).score], square = (l, n) => matrix(Array.from({ length: l.length / n }, (_, r) => [...l.slice(r * n, (r + 1) * n)]));
export const bars = (plane, p, x0, y0) => p.forEach((v, k) => { const top = y0 - k * 0.8, { ctx } = plane; plane.line(box(x0, top, 3.2 * v + 0.02, 0.56), { color: back(), width: 0, fill: k === best(p) ? back() : colors.label, closed: true, alpha: 0.85 }); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; plane.write(String(k), ...plane.px([x0 - 0.45, top - 0.28]), colors.ink); });
const TRUE = DIGITS.map((d) => [...d].map((c) => parseInt(c, 16) / 15));
/** What a picture really is, if it is one of the digits of the list. */
export const truth = (x) => { const k = TRUE.findIndex((d) => d.every((v, j) => v === x[j])); return k < 0 ? [] : [T`на самом деле ${k % 10}`]; };
const reading = { // a digit on its way through the layers
  args: [1, 2], color: ahead, fixed: true,
  make([M, t = LAST]) { return { M, t, out: read(eight(M), t) }; },
  describe({ M, t, out }) { const k = best(out.p); return [T`ответ ${k}, вероятность ${show(out.p[k], 3)}`, ...truth(M.m.flat()), T`после ${t} шагов ошибок на новых цифрах ${show(100 * CONV[t].new, 3)}%`]; },
  under(plane, { M, out }) {
    cells(plane, M.m, 0, 0, 0.6, false); // 4.8 wide
    out.one.forEach((m, c) => cells(plane, square(m, 8).m, 6 + (c % 2) * 2.3, -(c >> 1) * 2.3 + 2, 0.26, false));
    out.two.forEach((m, c) => cells(plane, square(m, 4).m, 11.4 + (c % 4) * 1.3, -(c >> 2) * 2.3 + 1.6, 0.28, false));
    bars(plane, out.p, 18, 1.6);
  },
};

const size = (o, k, i) => { whole(o, 1, 4096); whole(k, 1, 15); whole(i, 1, 4096); return o * (i * k * k + 1); };
export const CONVS = {
  pic: { args: 1, f: (k) => matrix(Array.from({ length: 8 }, (_, r) => [...DIGITS[whole(k, 1, DIGITS.length) - 1].slice(8 * r, 8 * r + 8)].map((c) => parseInt(c, 16) / 15))) },
  town: { args: 1, f: (k) => pooled(TOWN, whole(k, 1, 4), false) },
  slide: { args: [2, 5], f: slide },
  places: { args: [2, 5], f: (n, k, s = 1, p = 0, g = 1) => { settings(s, p, g); return places(whole(n, 1, 9999), whole(k, 1, 99), s, p, g); } },
  pool: { args: 2, f: (M, n) => pooled(M, n, true) }, average: { args: 2, f: (M, n) => pooled(M, n, false) }, stretch: { args: 2, f: stretched }, shift: { args: 3, f: shifted },
  fieldof: { args: 2, f: (k, s) => field(...both(k, s)).size },
  filters: { args: 3, f: (i, o, k) => size(o, k, i) },
  iou: { args: 2, f: (a, b) => iou(a, b) },
  stop: { args: 1, f: (j) => STEPS[whole(j, 0, STEPS.length - 1)] },
  answer: { args: [1, 2], f: (M, t = LAST) => best(read(eight(M), t).p) }, chances: { args: [1, 2], f: (M, t = LAST) => read(eight(M), t).p },
  eye: { args: [1, 2], f: (c, t = LAST) => { whole(c, 1, 8); return square(weightsAt(t)[0].slice(9 * (c - 1), 9 * c), 3); } },
  map: { args: [2, 3], f: (M, c, t = LAST) => { whole(c, 1, 8); return square(read(eight(M), t).one[c - 1], 8); } },
  matters: { args: [1, 3], f: (M, k, t = LAST) => { const x = eight(M), d = k === undefined ? best(read(x, t).p) : whole(k, 0, 9); return square(pulled(x, d, t), 8); } },
  fool: { args: [3, 4], f: (M, k, e, t = LAST) => { const x = eight(M), from = best(read(x, t).p), g = pulled(x, whole(k, 0, 9), t), h = pulled(x, from, t); number(e); return square(x.map((v, j) => v + e * Math.sign(g[j] - h[j])), 8); } },
};
export const CONV_SHAPES = { image, strip, cone, overlap, reading };
