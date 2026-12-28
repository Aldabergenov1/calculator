// How many different answers a model has on given points. A coloring is a list of answers ±1; a model paints it if some hypothesis gives exactly these answers.
// Kinds of models: 1 rays (+1 to the right of a threshold), 2 intervals (+1 inside), both look at x alone; 3 lines; 4 rectangles with sides along
// the axes (+1 inside); 5 convex sets (+1 inside).
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number, pair } from '../../engine/values.js';
import { mark, mistake, seen } from './sample.js';

const RAYS = 1, INTERVALS = 2, LINES = 3, BOXES = 4, CONVEX = 5;
const kindOf = (k) => { if (![1, 2, 3, 4, 5].includes(number(k))) throw new Error(T`Модель: 1 лучи, 2 интервалы, 3 прямые, 4 прямоугольники, 5 выпуклые множества`); return k; };
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export function hullOf(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const half = (list) => { const out = []; for (const q of list) { while (out.length > 1 && cross(out.at(-2), out.at(-1), q) <= 1e-12) out.pop(); out.push(q); } out.pop(); return out; };
  return [...half(p), ...half(p.reverse())];
}
const inHull = (hull, q) => (hull.length > 2 ? hull.every((a, k) => cross(a, hull[(k + 1) % hull.length], q) >= -1e-9)
  : hull.length === 2 ? Math.abs(cross(hull[0], hull[1], q)) < 1e-9 && (q[0] - hull[0][0]) * (q[0] - hull[1][0]) + (q[1] - hull[0][1]) * (q[1] - hull[1][1]) <= 1e-9 : hull.length === 1 && Math.hypot(q[0] - hull[0][0], q[1] - hull[0][1]) < 1e-9);

/** All ways in which lines divide the points: coloring as a number -> weights of a line. For a direction between two critical ones the points stand in a definite order, and a line cuts off a beginning of it. */
function byLines(points) {
  const n = points.length, found = new Map(), critical = [0, Math.PI];
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { let t = Math.atan2(points[i][1] - points[j][1], points[i][0] - points[j][0]) + Math.PI / 2; t = ((t % Math.PI) + Math.PI) % Math.PI; critical.push(t); }
  critical.sort((a, b) => a - b);
  for (let k = 0; k + 1 < critical.length; k++) {
    if (critical[k + 1] - critical[k] < 1e-9) continue;
    const t = (critical[k] + critical[k + 1]) / 2, u = [Math.cos(t), Math.sin(t)], order = points.map((p, i) => [p[0] * u[0] + p[1] * u[1], i]).sort((a, b) => a[0] - b[0]);
    for (let cut = 0; cut <= n; cut++) {
      if (cut && cut < n && order[cut][0] - order[cut - 1][0] < 1e-9) continue;
      const at = cut === 0 ? order[0][0] - 1 : cut === n ? order[n - 1][0] + 1 : (order[cut - 1][0] + order[cut][0]) / 2, right = order.slice(cut).reduce((s, [, i]) => s | (1 << i), 0), all = (1 << n) - 1;
      if (!found.has(right)) found.set(right, [-at, ...u]);
      if (!found.has(all ^ right)) found.set(all ^ right, [at, -u[0], -u[1]]);
    }
  }
  return found;
}
/** For every coloring 0 … 2ⁿ − 1 (bit i is the answer of the point i) what paints it: { box }, { line }, { hull } or null. */
export function paintings(kind, points) {
  const n = points.length, lines = kind === LINES ? byLines(points) : null, xs = points.map((p) => p[0]);
  return Array.from({ length: 2 ** n }, (_, c) => {
    const yes = points.filter((_, i) => c & (1 << i)), no = points.filter((_, i) => !(c & (1 << i)));
    if (kind === LINES) return lines.has(c) ? { line: lines.get(c) } : null;
    if (!yes.length) return { empty: true };
    if (kind === CONVEX) { const hull = hullOf(yes); return no.some((q) => inHull(hull, q)) ? null : { hull }; }
    const [x0, x1] = [Math.min(...yes.map((p) => p[0])), Math.max(...yes.map((p) => p[0]))], [y0, y1] = [Math.min(...yes.map((p) => p[1])), Math.max(...yes.map((p) => p[1]))];
    if (kind === RAYS) { const left = no.map((p) => p[0]); return left.every((x) => x < x0) ? { from: left.length ? (Math.max(...left) + x0) / 2 : x0 - 1 } : null; }
    if (no.some((p) => p[0] >= x0 && p[0] <= x1 && (kind === INTERVALS || (p[1] >= y0 && p[1] <= y1)))) return null;
    const gap = (edge, sign) => { const other = xs.filter((x) => sign * (x - edge) > 0); return other.length ? Math.min(...other.map((x) => Math.abs(x - edge))) / 2 : 0.5; };
    return kind === INTERVALS ? { from: x0 - gap(x0, -1), to: x1 + gap(x1, 1) } : { box: [x0, x1, y0, y1] };
  });
}
const choose = (n, k) => { let c = 1; for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1); return k > n ? 0 : Math.round(c); };
/** C(n, 0) + … + C(n, d) */
export const sumOfChoices = (n, d) => { let s = 0; for (let k = 0; k <= Math.min(d, n); k++) s += choose(n, k); return s; };
const whole = (n, from, to) => { if (!Number.isInteger(number(n)) || n < from || n > to) throw new Error(T`Нужно целое число от ${from} до ${to}`); return n; };
const placed = (list) => { const p = list.map(pair); if (p.some((a, i) => p.slice(0, i).some((b) => a[0] === b[0] && a[1] === b[1]))) throw new Error(T`Точки должны быть разными`); return p; };
/** The bar of the Vapnik–Chervonenkis bound for a model whose growth is at most (2N)^d + 1. */
const bar = (N, d, delta) => Math.sqrt((8 / N) * (Math.log(4 / delta) + Math.log((2 * N) ** d + 1)));
const risk = (delta) => { if (!(number(delta) > 0 && delta < 1)) throw new Error(T`Риск лежит между 0 и 1`); return delta; };

export const PAINT = {
  colorings: { args: [2, 9], f: (k, ...p) => paintings(kindOf(k), placed(p)).filter(Boolean).length },
  growth: { args: 2, f(k, n) { whole(n, 1, 200); switch (kindOf(k)) { case RAYS: return n + 1; case INTERVALS: return choose(n + 1, 2) + 1; case LINES: return 2 * sumOfChoices(n - 1, 2); case CONVEX: return 2 ** n; default: throw new Error(T`Для прямоугольников простой формулы нет`); } } },
  sauer: { args: 2, f: (n, d) => sumOfChoices(whole(n, 1, 1000), whole(d, 0, 100)) },
  vcbar: { args: 3, f(N, d, delta) { if (!(number(N) >= 1)) throw new Error(T`Число примеров должно быть не меньше 1`); return bar(N, number(d), risk(delta)); } },
  vcneed: { args: 3, f(d, eps, delta) { risk(delta); if (!(number(eps) > 0)) throw new Error(T`Это число должно быть больше нуля`); let N = 10; for (let t = 0; t < 500; t++) N = (8 / eps ** 2) * (Math.log(4 / delta) + number(d) * Math.log(2 * N)); return Math.ceil(N); } },
};

const now = (shape, s) => Math.min(shape.all.length - 1, Math.round(s * (shape.all.length - 1)));
export const paint = {
  args: [2, 7], color: seen,
  make([k, ...p]) { const points = placed(p); return { kind: kindOf(k), points, all: paintings(k, points) }; },
  describe: ({ all }) => T`раскрасок ${all.filter(Boolean).length} из ${all.length}`,
  under(plane, shape, { s }) {
    const by = shape.all[now(shape, s)], [x0, x1, y0, y1] = plane.bounds, color = seen(), soft = (points) => plane.line(points, { closed: true, fill: color, width: 0, alpha: 0.15 });
    if (!by || by.empty) return;
    if (by.line) { const [w, a, b] = by.line, far = 3 * (x1 - x0 + y1 - y0), foot = [-w * a, -w * b], u = [-b * far, a * far], ends = [[foot[0] - u[0], foot[1] - u[1]], [foot[0] + u[0], foot[1] + u[1]]]; soft([...ends, [ends[1][0] + a * far, ends[1][1] + b * far], [ends[0][0] + a * far, ends[0][1] + b * far]]); plane.line(ends, { color, width: 3 }); return; }
    if (by.from !== undefined) { const to = by.to ?? x1; soft([[by.from, y0], [to, y0], [to, y1], [by.from, y1]]); plane.line([[by.from, y0], [by.from, y1], null, ...(by.to === undefined ? [] : [[to, y0], [to, y1]])], { color, width: 3 }); return; }
    if (by.box) { const [a, b, c, d] = by.box, m = 14 * plane.view.scale; soft([[a - m, c - m], [b + m, c - m], [b + m, d + m], [a - m, d + m]]); plane.line([[a - m, c - m], [b + m, c - m], [b + m, d + m], [a - m, d + m]], { closed: true, color, width: 3 }); return; }
    if (by.hull.length > 2) { soft(by.hull); plane.line(by.hull, { closed: true, color, width: 3 }); } else plane.line(by.hull, { color, width: 9, alpha: 0.35 });
  },
  draw(plane, shape, { s }) { const c = now(shape, s), ok = shape.all[c]; shape.points.forEach((p, i) => { mark(plane, p, c & (1 << i) ? 1 : -1); if (!ok) plane.dot(p, 14, 'transparent', mistake(), 2.4); }); },
};
export const paintPanel = {
  label: 'Раскраски', title: 'Все наборы ответов: синие модель умеет, красные нет', when: (items) => ofType(items, 'paint').length > 0,
  draw(plane, { items, s }) {
    const [shape] = ofType(items, 'paint');
    if (!shape) return { empty: T`Напиши paint(3, a, b, c), и здесь появятся все раскраски точек.` };
    const { all, points } = shape, n = points.length, { ctx, w, h } = plane, low = 8, cols = Math.max(1, Math.round(Math.sqrt((all.length * w) / (h * (0.35 * n + 0.5))))), rows = Math.ceil(all.length / cols), cw = (w - 2 * low) / cols, ch = (h - 2 * low) / rows, r = Math.max(2, Math.min(7, 0.32 * Math.min(cw / (n + 0.6), ch / 1.5) * 1.3)), here = now(shape, s);
    all.forEach((by, c) => {
      const x = low + (c % cols) * cw, y = low + Math.floor(c / cols) * ch, color = by ? seen() : mistake();
      if (c === here) { ctx.save(); ctx.strokeStyle = colors.ink; ctx.lineWidth = 1.6; ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2); ctx.restore(); }
      for (let i = 0; i < n; i++) plane.dot(plane.at(x + (cw * (i + 0.8)) / (n + 0.6), y + ch / 2), r, c & (1 << i) ? color : colors.paper, color, 1.6);
    });
    return { title: T`Умеет ${all.filter(Boolean).length} из ${all.length}. Полный кружок +1, пустой −1` };
  },
};
/** Colorings with fewer than k answers −1: the longest list in which no k points show all their 2ᵏ patterns. */
export const longest = {
  args: 2, color: seen, fixed: true,
  make([n, k]) { whole(n, 1, 6); whole(k, 1, n); const list = []; for (let c = 2 ** n - 1; c >= 0; c--) { let minus = 0; for (let i = 0; i < n; i++) if (!(c & (1 << i))) minus++; if (minus < k) list.push([minus, c]); } return { n, k, list: list.sort((a, b) => a[0] - b[0] || b[1] - a[1]).map((r) => r[1]) }; },
  describe: ({ n, k, list }) => T`раскрасок ${list.length} из ${2 ** n}, минусов в каждой меньше ${k}`,
  draw(plane, { n, list }) {
    const cols = list.length, cell = Math.min((plane.w - 40) / cols, (plane.h - 70) / (n + 1), 34), left = (plane.w - cell * cols) / 2, top = Math.max(10, (plane.h - 50 - cell * n) / 2);
    list.forEach((c, j) => { for (let i = 0; i < n; i++) plane.dot(plane.at(left + cell * (j + 0.5), top + cell * (i + 0.5)), Math.max(3, 0.32 * cell), c & (1 << i) ? seen() : colors.paper, seen(), 1.8); });
  },
};
/** Numbers of colorings against N, by the logarithm to the base 2: everything, the sum of choices and the power. */
export const rise = {
  args: 2, color: seen,
  make([d, n]) { whole(d, 1, 10); whole(n, 1, 200); return { d, n, handles: [{ arg: 1, at: [n, Math.log2(sumOfChoices(n, d))], value: (z) => Math.max(1, Math.round(z[0])) }] }; },
  describe: ({ d, n }) => [T`всего 2^${n}, при d = ${d} не больше ${sumOfChoices(n, d)}`],
  draw(plane, { d, n }) {
    const to = Math.min(400, Math.ceil(plane.bounds[1])), at = (f) => Array.from({ length: Math.max(0, to) }, (_, k) => [k + 1, Math.log2(f(k + 1))]);
    plane.line([[1, 1], [to, to]], { color: mistake(), width: 2.6 });
    plane.line(at((m) => m ** d + 1), { color: colors.label, width: 1.8, dash: [5, 5] });
    plane.line(at((m) => sumOfChoices(m, d)), { color: seen(), width: 3 });
    plane.dot([n, n], 4.5, mistake()); plane.dot([n, Math.log2(sumOfChoices(n, d))], 5, seen());
  },
};
