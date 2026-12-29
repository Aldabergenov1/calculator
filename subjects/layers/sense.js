// Representations: words as arrows, a digit squeezed into two numbers, pairs that find each other on a circle, corrections of low rank,
// messages along the edges of a graph, and weights that a symmetry makes equal.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, isVector, matrix, number, show } from '../../engine/values.js';
import { whole } from './net.js';
import { dice } from './train.js';
import { ahead, back } from './wires.js';
import { softmax } from './conv.js';
import { SQUEEZER } from './data-squeezer.js';
import { DIGITS } from './data-digits.js';

const hue = (k) => colors.series[k % colors.series.length];
const label = (plane, text, at, color = colors.ink) => { const { ctx } = plane; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; plane.write(text, ...plane.px(at), color); };

// ---------- words ----------

const NAMES = () => [T`король`, T`королева`, T`мужчина`, T`женщина`, T`мальчик`, T`девочка`];
/** How often out of a hundred "he", "she", "crown", "school" stand next to each of the six words. The numbers are made up. */
const BESIDE = [[40, 10, 40, 10], [10, 40, 40, 10], [40, 10, 25, 25], [10, 40, 25, 25], [40, 10, 10, 40], [10, 40, 10, 40]];
/** Two numbers for every word after n steps: an arrow of the word times an arrow of the neighbor gives the score of the neighbor. */
function words(n, seed = 1) {
  whole(n, 0, 2000); whole(seed, 1, 9999);
  const roll = dice(seed), small = () => [0, 0].map(() => 0.6 * roll() - 0.3), E = BESIDE.map(small), F = BESIDE[0].map(small);
  for (let t = 0; t < n; t++) {
    const g = E.map(() => [0, 0]), q = F.map(() => [0, 0]);
    E.forEach((e, i) => softmax(F.map((f) => e[0] * f[0] + e[1] * f[1])).forEach((p, j) => { const miss = p - BESIDE[i][j] / 100; for (const k of [0, 1]) { g[i][k] += miss * F[j][k]; q[j][k] += miss * e[k]; } }));
    E.forEach((e, i) => { e[0] -= g[i][0] / 4; e[1] -= g[i][1] / 4; }); F.forEach((f, j) => { f[0] -= q[j][0] / 4; f[1] -= q[j][1] / 4; });
  }
  return E;
}
const table = (E) => { if (!isMatrix(E) || E.m.length !== 6 || E.m[0].length !== 2) throw new Error(T`Нужна таблица слов: words(300)`); return E.m; };
const near = (E, v) => { if (!isVector(v) || v.length !== 2) throw new Error(T`Нужна стрелка из двух чисел: (1, 0)`); const far = table(E).map((e) => Math.hypot(e[0] - v[0], e[1] - v[1])); return far.indexOf(Math.min(...far)); };
const lexicon = {
  args: [1, 2], color: ahead,
  make([E, v]) { return { E: table(E), v, k: v === undefined ? -1 : near(E, v) }; },
  describe: ({ k }) => (k < 0 ? [NAMES().map((w, j) => `${j + 1} ${w}`).join(', ')] : [T`ближе всего ${k + 1}: ${NAMES()[k]}`]),
  draw(plane, { E, v }) { E.forEach((e) => plane.arrow([0, 0], e, { color: ahead(), width: 2 })); if (v) plane.arrow([0, 0], v, { color: back(), width: 2.6 }); },
  over(plane, { E }) { const words = NAMES(); E.forEach((e, k) => { const r = Math.hypot(...e) || 1, off = 18 * plane.view.scale; label(plane, words[k], [e[0] + (1.8 * off * e[0]) / r, e[1] + (off * e[1]) / r]); }); },
};
const alike = (a, b) => { if (!isVector(a) || !isVector(b) || a.length !== b.length) throw new Error(T`Нужны два ряда одной длины`); const dot = (u, v) => u.reduce((s, x, k) => s + x * v[k], 0); return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b)); };

// ---------- a digit in two numbers ----------

const decode = ([scale, text]) => Float64Array.from(atob(text), (c) => { const v = c.charCodeAt(0); return scale * (v > 127 ? v - 256 : v); });
let layers = null, codes = null;
const layer = (l, x) => { layers ??= SQUEEZER.weights.map(decode); const [w, b] = [layers[2 * l], layers[2 * l + 1]]; return Array.from(b, (s, i) => { for (let j = 0; j < x.length; j++) s += w[i * x.length + j] * x[j]; return s; }); };
const squeeze = (x) => layer(1, layer(0, x).map(Math.tanh));
const unfold = (z) => layer(3, layer(2, z).map(Math.tanh)).map((v) => Math.min(1, Math.max(0, v)));
const flat = (M) => { if (!isMatrix(M) || M.m.length !== 8 || M.m[0].length !== 8) throw new Error(T`Нужна картинка 8 × 8: pic(1)`); return M.m.flat(); };
const pair = (z) => { if (!isVector(z) || z.length !== 2) throw new Error(T`Нужны два числа: (1, 0)`); return z; };
const square8 = (x) => matrix(Array.from({ length: 8 }, (_, r) => x.slice(8 * r, 8 * r + 8)));
const atlas = { // two hundred digits at the places of their two numbers, and the picture that comes back from the point z
  args: 1, color: back, fixed: true,
  make([z]) { return { z: pair(z), x: unfold(z) }; },
  draw(plane, { z, x }) {
    codes ??= DIGITS.map((d) => squeeze([...d].map((c) => parseInt(c, 16) / 15)));
    codes.forEach((c, k) => label(plane, String(k % 10), c, hue(k % 10)));
    const { ctx } = plane, side = 0.8, [x0, y0] = [5.2, 4.1];
    x.forEach((v, k) => { const [u, w] = plane.px([x0 + side * (k % 8), y0 - side * (k >> 3)]).map(Math.round), [p, q] = plane.px([x0 + side * ((k % 8) + 1), y0 - side * ((k >> 3) + 1)]).map(Math.round); ctx.globalAlpha = 0.05 + 0.85 * v; ctx.fillStyle = colors.ink; ctx.fillRect(u, w, p - u, q - w); }); ctx.globalAlpha = 1;
  },
  over(plane, { z }) { plane.dot(z, 8, back()); },
};

// ---------- pairs on a circle ----------

const warm = (t) => { if (!(number(t) > 0)) throw new Error(T`Температура должна быть больше нуля`); return t; };
/** The loss of a choice: the first number is the likeness of the true pair, the rest are the likenesses of strangers. */
const match = (s, t = 1) => { if (!isVector(s)) throw new Error(T`Нужен ряд чисел: (1, 2, 0, 3)`); warm(t); const top = Math.max(...s); return (top - s[0]) / t + Math.log(s.reduce((a, v) => a + Math.exp((v - top) / t), 0)); };
const N = 6;
/** Angles of six pairs after n steps: each point is drawn to its own pair and pushed away from the others. */
const walks = new Map();
function pairsAfter(n, t, seed) {
  whole(n, 0, 2000); warm(t); whole(seed, 1, 9999);
  const key = [n, t, seed].join();
  if (walks.has(key)) return walks.get(key);
  if (walks.size > 100) walks.clear();
  const roll = dice(seed), a = Array.from({ length: N }, () => 2 * Math.PI * roll()), b = a.map(() => 2 * Math.PI * roll());
  for (let step = 0; step < n; step++) {
    const da = a.map(() => 0), db = a.map(() => 0);
    const pull = (from, to, df, dt) => from.forEach((u, i) => softmax(to.map((v) => Math.cos(u - v) / t)).forEach((p, j) => { const g = (-(p - (i === j ? 1 : 0)) * Math.sin(u - to[j])); df[i] += g; dt[j] -= g; }));
    pull(a, b, da, db); pull(b, a, db, da);
    a.forEach((_, i) => { a[i] -= 0.05 * da[i]; b[i] -= 0.05 * db[i]; });
  }
  walks.set(key, { a, b });
  return walks.get(key);
}
const apart = (u, v) => Math.acos(Math.max(-1, Math.min(1, Math.cos(u - v))));
const met = ({ a, b }) => a.filter((u, i) => apart(u, b[i]) < 0.2).length;
/** The smallest angle between points of different pairs. */
const room = ({ a, b }) => Math.min(...a.flatMap((u, i) => a.flatMap((v, j) => (i === j ? [] : [apart(u, v), apart(u, b[j]), apart(b[i], b[j])]))));
const at = (u) => [Math.cos(u), Math.sin(u)];
const pairs = {
  args: [2, 3], color: ahead, fixed: true,
  make([n, t, seed = 1]) { return pairsAfter(n, t, seed); },
  describe: (now) => [T`пар рядом: ${met(now)} из ${N}`, T`наименьший угол между чужими: ${show((180 * room(now)) / Math.PI, 3)}°`],
  draw(plane, { a, b }) { plane.line(Array.from({ length: 97 }, (_, k) => at((k * Math.PI) / 48)), { color: colors.axis, width: 1.4 }); a.forEach((u, i) => plane.line([at(u), at(b[i])], { color: hue(i), width: 2, alpha: 0.6 })); },
  over(plane, { a, b }) { a.forEach((u, i) => { for (const v of [u, b[i]]) plane.dot(at(v), 7, hue(i)); label(plane, String(i + 1), at(u).map((v) => 1.14 * v)); }); },
};

// ---------- low rank ----------

/** The closest table of rank r: the r strongest directions one after another, found by repeated multiplication. */
function trimmed(M, r) {
  if (!isMatrix(M)) throw new Error(T`Нужна картинка или таблица: pic(1)`);
  whole(r, 0, 64); let rest = M.m.map((q) => [...q]); const out = M.m.map((q) => q.map(() => 0));
  for (let k = 0; k < r; k++) {
    let v = rest[0].map((_, j) => 1 + 0.1 * j), u = [], s = 0;
    for (let t = 0; t < 300; t++) { u = rest.map((q) => q.reduce((a, x, j) => a + x * v[j], 0)); const size = Math.hypot(...u); if (size < 1e-9) return { out, rest }; u = u.map((x) => x / size); v = v.map((_, j) => rest.reduce((a, q, i) => a + q[j] * u[i], 0)); s = Math.hypot(...v); if (s < 1e-9) return { out, rest }; v = v.map((x) => x / s); }
    rest = rest.map((q, i) => q.map((x, j) => { const d = s * u[i] * v[j]; out[i][j] += d; return x - d; }));
  }
  return { out, rest };
}
const energy = (m) => m.flat().reduce((s, v) => s + v * v, 0);

// ---------- a graph ----------

function edgesOf(E, n) { if (!isMatrix(E) || E.m[0].length !== 2) throw new Error(T`Рёбра пишут парами вершин: [1, 2; 2, 3]`); E.m.flat().forEach((v) => whole(v, 1, n)); return E.m.map((e) => e.map((v) => v - 1)).filter(([a, b]) => a !== b); }
/** Every vertex takes the mean of itself and its neighbors, n times. */
function spread(E, x, n) {
  if (!isVector(x) || x.length > 12) throw new Error(T`Нужен ряд чисел: (1, 2, 0, 3)`);
  whole(n, 0, 1000); const near = x.map((_, i) => new Set([i])); edgesOf(E, x.length).forEach(([a, b]) => { near[a].add(b); near[b].add(a); });
  let now = [...x]; for (let t = 0; t < n; t++) now = near.map((s) => [...s].reduce((a, j) => a + now[j], 0) / s.size); return now;
}
const place = (k, n) => at(Math.PI / 2 - (2 * Math.PI * k) / n).map((v) => 3 * v);
const mesh = {
  args: 3, color: ahead, fixed: true,
  make([E, x, n]) { return { e: edgesOf(E, x.length), x: spread(E, x, n), top: Math.max(1e-9, ...x.map(Math.abs)) }; },
  describe: ({ x }) => [x.map((v, k) => `${k + 1}: ${show(v, 3)}`).join(', ')],
  draw(plane, { e, x }) { e.forEach(([a, b]) => plane.line([place(a, x.length), place(b, x.length)], { color: colors.label, width: 2 })); },
  over(plane, { x, top }) { x.forEach((v, k) => { const p = place(k, x.length), ring = Array.from({ length: 33 }, (_, j) => at((j * Math.PI) / 16).map((c, i) => p[i] + 0.52 * c)); plane.line(ring, { color: colors.paper, fill: colors.paper, closed: true, width: 0 }); plane.line(ring, { color: ahead(), fill: v < 0 ? back() : ahead(), width: 2, closed: true, alpha: 0.12 + (0.7 * Math.abs(v)) / top }); label(plane, show(v, 2), p); label(plane, String(k + 1), p.map((c) => 1.3 * c), colors.label); }); },
};

// ---------- weights made equal by a symmetry ----------

/** Numbers of the weights in a layer from n places to n places; 0 is no wire. kind: 1 nothing is known, 2 a mirror, 3 a shift around, 4 any order; reach: how far a wire goes. */
function tied(n, kind, reach) {
  whole(n, 2, 12); whole(kind, 1, 4); whole(reach, 0, 12);
  const shift = (i) => (i + 1) % n, turn = [[], [(i) => n - 1 - i], [shift], [shift, (i) => (i < 2 ? 1 - i : i)]][kind - 1], id = Array(n * n).fill(0); let last = 0;
  for (let c = 0; c < n * n; c++) if (!id[c]) { last++; const queue = [c]; id[c] = last; while (queue.length) { const q = queue.pop(); for (const g of turn) { const to = n * g(Math.floor(q / n)) + g(q % n); if (!id[to]) { id[to] = last; queue.push(to); } } } }
  const kept = new Map(); // weights left without wires do not count
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => { const far = Math.min(Math.abs(i - j), n - Math.abs(i - j)), w = id[n * i + j]; if (far > reach) return 0; if (!kept.has(w)) kept.set(w, kept.size + 1); return kept.get(w); }));
}
const kinds = (W) => { if (!isMatrix(W)) throw new Error(T`Нужна таблица проводов: tied(6, 3, 1)`); return new Set(W.m.flat().filter((v) => v !== 0)).size; };
const pattern = { // equal colors and numbers are one and the same weight
  args: 1, color: ahead, fixed: true,
  make([W]) { return { W: W.m, n: kinds(W), wires: W.m.flat().filter((v) => v !== 0).length }; },
  describe: ({ n, wires }) => [T`проводов ${wires}, весов ${n}`],
  draw(plane, { W }) {
    const c = 8 / Math.max(W.length, W[0].length), big = c / plane.view.scale > 20;
    W.forEach((r, i) => r.forEach((v, j) => { plane.line([[j, i], [j + 1, i], [j + 1, i + 1], [j, i + 1]].map(([a, b]) => [a * c, -b * c]), { color: colors.grid, width: 1, fill: v ? hue(v - 1) : colors.grid, closed: true, alpha: v ? 0.7 : 0.15 }); if (v && big) label(plane, String(v), [(j + 0.5) * c, -(i + 0.5) * c]); }));
  },
};

export const SENSE = {
  words: { args: [1, 2], f: (n, k) => matrix(words(n, k)) }, word: { args: 2, f: (E, k) => [...table(E)[whole(k, 1, 6) - 1]] }, nearest: { args: 2, f: (E, v) => near(E, v) + 1 }, alike: { args: 2, f: alike },
  squeeze: { args: 1, f: (M) => squeeze(flat(M)) }, unfold: { args: 1, f: (z) => square8(unfold(pair(z))) },
  match: { args: [1, 2], f: match }, met: { args: [2, 3], f: (n, t, k = 1) => met(pairsAfter(n, t, k)) }, room: { args: [2, 3], f: (n, t, k = 1) => room(pairsAfter(n, t, k)) },
  trim: { args: 2, f: (M, r) => matrix(trimmed(M, r).out) }, lost: { args: 2, f: (M, r) => energy(trimmed(M, r).rest) / energy(M.m) },
  spread: { args: 3, f: spread },
  tied: { args: 3, f: (n, k, r) => matrix(tied(n, k, r)) }, kinds: { args: 1, f: kinds },
};
export const SENSE_SHAPES = { lexicon, atlas, pairs, mesh, pattern };
