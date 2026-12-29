// Attention: every token asks, all the others answer with shares that depend on what they are. Tokens are rows of a table; places as hands of clocks;
// a small transformer that reads a digit as sixteen patches, trained in advance.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, isVector, matrix, number, show } from '../../engine/values.js';
import { whole } from './net.js';
import { ahead, back } from './wires.js';
import { bars, best, softmax, truth } from './conv.js';
import { PATCHES } from './data-patches.js';

const rowsOf = (X) => { if (!isMatrix(X)) throw new Error(T`Нужна таблица токенов, по строке на каждый: [1, 0; 0, 1; 1, 1]`); return X.m; };
const times = (a, b) => { if (a[0].length !== b.length) throw new Error(T`Размеры не сходятся: ${a[0].length} и ${b.length}`); return a.map((r) => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0))); };

const through = (X, W) => (W === undefined || W === 1 ? rowsOf(X) : times(rowsOf(X), rowsOf(W)));
const NO = 1e9;
/** Shares: row i says how much the token i takes from every token of the other table. veil: 1 closes everything that comes later. */
export function shares(q, k, veil = 0) {
  const d = Math.sqrt(q[0].length);
  if (q[0].length !== k[0].length) throw new Error(T`Размеры не сходятся: ${q[0].length} и ${k[0].length}`);
  return q.map((r, i) => softmax(k.map((c, j) => (veil && j > i ? -NO : r.reduce((s, v, l) => s + v * c[l], 0) / d))));
}
const veiled = (v) => whole(v, 0, 1);
const heed = (X, Q, K, veil = 0) => shares(through(X, Q), through(X, K), veiled(veil));
const mixed = (X, Q, K, V, veil = 0) => times(heed(X, Q, K, veil), through(X, V));

const flatOnly = (X) => { const m = rowsOf(X); if (m[0].length !== 2) throw new Error(T`На плоскости видны токены из двух чисел: [1, 0; 0, 1]`); return m; };
const letter = (k) => String.fromCharCode(97 + k);
const listen = { // the token number j on the plane: wires as thick as the shares, and the point where the mixture lies
  args: [2, 6], color: ahead,
  make([X, j, Q = 1, K = 1, V = 1, veil = 0]) { const m = flatOnly(X); whole(j, 1, m.length); const w = heed(X, Q, K, veil), out = mixed(X, Q, K, V, veil); if (out[0].length !== 2) throw new Error(T`На плоскости видны токены из двух чисел: [1, 0; 0, 1]`); return { m, j: j - 1, w, out }; },
  describe({ j, w, out }) { return [T`токен ${letter(j)} слушает: ${w[j].map((v, k) => `${letter(k)} ${show(v, 3)}`).join(', ')}`, T`новое значение (${out[j].map((v) => show(v, 3)).join(', ')})`]; },
  draw(plane, { m, j, w, out }) { m.forEach((z, k) => plane.line([m[j], z], { color: ahead(), width: 0.6 + 9 * w[j][k], alpha: 0.55 })); plane.arrow(m[j], out[j], { color: back(), width: 2.4 }); },
  over(plane, { m, j, out }) { m.forEach((z, k) => { plane.dot(z, k === j ? 8 : 6, colors.ink); plane.tag(letter(k), z); }); plane.dot(out[j], 6, back()); },
};
/** A square of shares, one row for every token that asks. */
function square(plane, w, x0, y0, side, mark = -1) {
  const n = w.length, cell = side / Math.max(n, w[0].length), size = cell / plane.view.scale, { ctx } = plane;
  w.forEach((r, i) => r.forEach((v, j) => { const box = [[x0 + j * cell, y0 - i * cell], [x0 + (j + 1) * cell, y0 - i * cell], [x0 + (j + 1) * cell, y0 - (i + 1) * cell], [x0 + j * cell, y0 - (i + 1) * cell]]; plane.line(box, { color: colors.grid, width: 1, fill: ahead(), closed: true, alpha: 0.05 + 0.9 * v }); if (size > 34) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; plane.write(show(v, 2), ...plane.px([x0 + (j + 0.5) * cell, y0 - (i + 0.5) * cell]), colors.ink); } }));
  if (size > 14) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; w.forEach((_, i) => plane.write(letter(i), ...plane.px([x0 - 0.35 * Math.min(cell, 1), y0 - (i + 0.5) * cell]), colors.label)); w[0].forEach((_, j) => plane.write(letter(j), ...plane.px([x0 + (j + 0.5) * cell, y0 + 0.35 * Math.min(cell, 1)]), colors.label)); }
  if (mark >= 0) plane.line([[x0, y0 - mark * cell], [x0 + w[0].length * cell, y0 - mark * cell], [x0 + w[0].length * cell, y0 - (mark + 1) * cell], [x0, y0 - (mark + 1) * cell]], { color: colors.ink, width: 2.4, closed: true });
}
export const sharesPanel = {
  label: 'Внимание', title: 'Кто кого слушает: в строке доли одного токена, вместе они дают единицу', when: (items) => ofType(items, 'listen').length > 0,
  draw(plane, { items }) { const [shape] = ofType(items, 'listen'); if (!shape) return { empty: T`Напиши listen(X, 1), и здесь появится таблица долей.` }; plane.view = { x: 1.9, y: -2, scale: 5 / Math.min(plane.w, plane.h) }; square(plane, shape.w, 0, 0, 4, shape.j); return { title: T`Строка — кто слушает, столбец — кого` }; },
};
const table = { // any square of shares
  args: 1, color: ahead, fixed: true,
  make([w]) { rowsOf(w); return { w: w.m }; },
  describe: ({ w }) => [T`${w.length} × ${w[0].length}`],
  draw(plane, { w }) { square(plane, w, 0, 0, 8); },
};

// ---------- places ----------

const list = (v) => { const l = [v].flat(); if (!l.length || l.length > 8 || !l.every((x) => typeof x === 'number')) throw new Error(T`Нужны частоты: (1, 0.3)`); return l; };
/** Every frequency gives two numbers, the hand of a clock turned by the place times the frequency. */
export const wave = (p, f) => list(f).flatMap((w) => [Math.cos(number(p) * w), Math.sin(p * w)]);
const clocks = {
  args: 2, color: ahead,
  make([n, f]) { whole(n, 1, 24); return { n, f: list(f) }; },
  describe: ({ f }) => [T`у места ${2 * f.length} чисел, часов ${f.length}`],
  draw(plane, { n, f }) { f.forEach((w, r) => { for (let p = 0; p < n; p++) { const c = [p, -1.3 * r]; plane.line(Array.from({ length: 33 }, (_, k) => [c[0] + 0.42 * Math.cos((k * Math.PI) / 16), c[1] + 0.42 * Math.sin((k * Math.PI) / 16)]), { color: colors.axis, width: 1 }); plane.line([c, [c[0] + 0.4 * Math.cos(p * w), c[1] + 0.4 * Math.sin(p * w)]], { color: ahead(), width: 2.6 }); } }); const { ctx } = plane; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; for (let p = 0; p < n; p++) plane.write(String(p), ...plane.px([p, 0.75]), colors.label); },
};
const kinship = (n, f) => { whole(n, 1, 40); return Array.from({ length: n }, (_, p) => Array.from({ length: n }, (__, q) => wave(p, f).reduce((s, v, k) => s + v * wave(q, f)[k], 0) / list(f).length)); };

// ---------- a digit as sixteen patches ----------

const decode = ([scale, text]) => Float64Array.from(atob(text), (c) => { const v = c.charCodeAt(0); return scale * (v > 127 ? v - 256 : v); });
let weights = null;
const D = 24, HEADS = 2, H = D / HEADS, N = 16;
const line = (w, b, x, n) => Float64Array.from({ length: n }, (_, i) => { let s = b ? b[i] : 0; for (let j = 0; j < x.length; j++) s += w[i * x.length + j] * x[j]; return s; });
const norm = (x, g, b) => { const m = x.reduce((a, v) => a + v, 0) / x.length, s = Math.sqrt(x.reduce((a, v) => a + (v - m) ** 2, 0) / x.length + 1e-5); return x.map((v, k) => (g[k] * (v - m)) / s + b[k]); };
/** The answer of the transformer to 64 numbers, and for each head who listens to whom. places: false leaves the places out. */
export function readPatches(x, places = true) {
  const w = (weights ??= Object.fromEntries(Object.entries(PATCHES.weights).map(([k, v]) => [k, decode(v)])));
  let a = Array.from({ length: N }, (_, p) => { const r = 2 * (p >> 2), c = 2 * (p % 4), e = line(w['embed.weight'], w['embed.bias'], [x[8 * r + c], x[8 * r + c + 1], x[8 * r + 8 + c], x[8 * r + 9 + c]], D); return places ? e.map((v, k) => v + w.place[p * D + k]) : e; });
  const h = a.map((v) => norm(v, w['n1.weight'], w['n1.bias'])), [q, k, v] = ['q', 'k', 'v'].map((s) => h.map((r) => line(w[`${s}.weight`], null, r, D))), heads = [], gathered = Array.from({ length: N }, () => new Float64Array(D));
  for (let t = 0; t < HEADS; t++) { const cut = (m) => m.map((r) => [...r.slice(t * H, (t + 1) * H)]), s = shares(cut(q), cut(k)); heads.push(s); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let l = 0; l < H; l++) gathered[i][t * H + l] += s[i][j] * v[j][t * H + l]; }
  a = a.map((r, i) => { const o = line(w['o.weight'], null, gathered[i], D); return r.map((u, l) => u + o[l]); });
  a = a.map((r) => { const u = line(w['down.weight'], w['down.bias'], line(w['up.weight'], w['up.bias'], norm(r, w['n2.weight'], w['n2.bias']), 2 * D).map((z) => Math.max(0, z)), D); return r.map((z, l) => z + u[l]); });
  const mean = Float64Array.from({ length: D }, (_, l) => a.reduce((s, r) => s + r[l], 0) / N), score = line(w['out.weight'], w['out.bias'], mean, 10);
  return { heads, score, p: softmax(score) };
}
const digit = (M) => { if (!isMatrix(M) || M.m.length !== 8 || M.m[0].length !== 8) throw new Error(T`Нужна картинка 8 × 8: pic(1)`); return M.m.flat(); };
const patched = { // wires from one patch to the others in one head
  args: 3, color: ahead, fixed: true,
  make([M, j, h]) { const x = digit(M); whole(j, 1, N); whole(h, 1, HEADS); return { x, j: j - 1, h: h - 1, out: readPatches(x) }; },
  describe({ x, out }) { const k = best(out.p); return [T`ответ ${k}, вероятность ${show(out.p[k], 3)}`, ...truth(x)]; },
  under(plane, { x }) { const { ctx } = plane; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const gap = (v) => v + 0.35 * (v >> 1), [u, v] = plane.px([gap(c), -gap(r)]).map(Math.round), [p, q] = plane.px([gap(c) + 1, -gap(r) - 1]).map(Math.round); ctx.globalAlpha = 0.05 + 0.75 * x[8 * r + c]; ctx.fillStyle = colors.ink; ctx.fillRect(u, v, p - u, q - v); } ctx.globalAlpha = 1; },
  draw(plane, { j, h, out }) { const at = (p) => [2.35 * (p % 4) + 1, -2.35 * (p >> 2) - 1]; out.heads[h][j].forEach((w, k) => { if (k !== j && w > 0.02) plane.line([at(j), at(k)], { color: ahead(), width: 1 + 14 * w, alpha: 0.75 }); plane.dot(at(k), 3 + 12 * Math.sqrt(out.heads[h][j][k]), ahead()); }); plane.line([[-1.05, -1.05], [1.05, -1.05], [1.05, 1.05], [-1.05, 1.05]].map(([a, b]) => [at(j)[0] + a, at(j)[1] + b]), { color: back(), width: 3, closed: true }); bars(plane, out.p, 11.2, -0.6); },
};
const mixPatches = (M, k) => { const x = digit(M), out = Array(64).fill(0); whole(k, 0, 9999); const order = Array.from({ length: N }, (_, p) => p); let s = k; for (let i = N - 1; i > 0 && k; i--) { s = (s * 1103515245 + 12345) % 2147483648; const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } order.forEach((from, to) => { for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) out[8 * (2 * (to >> 2) + r) + 2 * (to % 4) + c] = x[8 * (2 * (from >> 2) + r) + 2 * (from % 4) + c]; }); return matrix(Array.from({ length: 8 }, (_, r) => out.slice(8 * r, 8 * r + 8))); };

export const ATTEND = {
  heed: { args: [1, 4], f: (X, Q, K, v) => matrix(heed(X, Q, K, v)) },
  mix: { args: [1, 5], f: (X, Q, K, V, v) => matrix(mixed(X, Q, K, V, v)) },
  cross: { args: 2, f: (X, Y) => matrix(shares(rowsOf(X), rowsOf(Y))) },
  soft: { args: 1, f: (s) => { if (!isVector(s)) throw new Error(T`Нужен ряд чисел: (1, 2, 0, 3)`); return softmax(s); } },
  wave: { args: 2, f: wave }, kinship: { args: 2, f: (n, f) => matrix(kinship(n, f)) },
  block: { args: 2, f: (d, m) => { number(d); number(m); return 4 * d * (d + 1) + m * (d + 1) + d * (m + 1) + 4 * d; } },
  head: { args: 2, f: (M, h) => matrix(readPatches(digit(M)).heads[whole(h, 1, HEADS) - 1]) },
  guess: { args: 1, f: (M) => best(readPatches(digit(M)).p) },
  jumble: { args: 2, f: mixPatches },
};
export const ATTEND_SHAPES = { table, clocks, listen, patched };

