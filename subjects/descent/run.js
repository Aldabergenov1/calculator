// Paths of the methods on the map, on the surface and on the graph of a function of one variable, and the tab with their errors.
// Every method has a color of its own in all scenes, orange is the plain descent. All paths go along s step by step together.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isNumber, number, pair, show } from '../../engine/values.js';
import { fingerprint } from '../surfaces/relief.js';
import { BIND, between } from '../surfaces/vector.js';
import { eigen, bend, bfgs, conjugate, descend, exact, halving, heavy, nesterov, newton, slope } from './ways.js';
import { floorOf } from './search.js';

const MOST = 1000;
/** A start: a point of the plane or a number for a function of one variable. */
export const startOf = (p) => (isNumber(p) ? [p] : pair(p));
export const count = (n) => Math.max(0, Math.min(MOST, Math.round(number(n))));
const flatten = (p) => (p.length === 1 ? p[0] : p);
const color = (k) => () => colors.series[k];

/** Is it a figure with a path? */
export const isWay = (it) => Boolean(it.shape?.path);
export const waysOf = (items) => items.filter(isWay);

/** The part of the path that is gone when the longest one of the scene is at the share s of its way. */
export function gone({ path }, s, longest) {
  const at = Math.min(path.length - 1, s * longest), whole = Math.floor(at + 1e-9), part = at - whole, points = path.slice(0, whole + 1);
  if (part > 1e-6 && path[whole + 1]) points.push(between(path[whole], path[whole + 1], part));
  return points;
}
export const longestOf = (items) => Math.max(1, ...waysOf(items).map((it) => it.shape.path.length - 1));

/** Draws the gone part; at: a point of the path -> the plane. */
function drawPath(plane, shape, { s, items, item }, at) {
  const points = gone(shape, s, longestOf(items)).map(at), dots = points.length < 130;
  plane.line(points, { color: item.color, width: dots ? 2.2 : 1.6 });
  points.forEach((p, k) => { if (p && (dots || k === points.length - 1)) plane.dot(p, k === points.length - 1 ? 6 : 3, item.color, dots || k === points.length - 1 ? colors.paper : null, 1); });
}
/** Level lines of the bowl in which the method believes at the current point: the one through the point and a smaller one. The cross is its bottom. */
function drawModel(plane, shape, { s, items, item }) {
  const k = Math.min(shape.models.length - 1, Math.floor(s * longestOf(items) + 1e-9)), m = shape.models[k], p = shape.path[k];
  if (!m || !p) return;
  if (p.length === 1) { // a parabola over the line
    const [x0, x1] = plane.bounds, y = shape.f(...p), [g] = slope(shape.f, p), pts = Array.from({ length: 121 }, (_, i) => x0 + ((x1 - x0) * i) / 120);
    plane.line(pts.map((x) => [x, y + g * (x - p[0]) + (m[0][0] * (x - p[0]) ** 2) / 2]), { color: item.color, width: 1.8, dash: [7, 5] });
    return;
  }
  const { values: [a, b], vectors: [u, v] } = eigen(m);
  if (!(a > 1e-9)) return; // not a bowl
  const next = shape.goal(k), d = [p[0] - next[0], p[1] - next[1]], level = a * (d[0] * u[0] + d[1] * u[1]) ** 2 + b * (d[0] * v[0] + d[1] * v[1]) ** 2;
  if (!(level > 0)) return;
  for (const share of [1, 0.4]) { const [ra, rb] = [a, b].map((x) => share * Math.sqrt(level / x)); plane.line(Array.from({ length: 97 }, (_, i) => { const t = (2 * Math.PI * i) / 96; return [0, 1].map((c) => next[c] + ra * Math.cos(t) * u[c] + rb * Math.sin(t) * v[c]); }), { color: item.color, width: 1.6, dash: [7, 5] }); }
  const [x, y] = plane.px(next).map((c) => c), arm = 6;
  for (const e of [1, -1]) plane.line([plane.at(x - arm, y - e * arm), plane.at(x + arm, y + e * arm)], { color: item.color, width: 2 });
}

const key = (f) => fingerprint(f, [-3, 3, -3, 3]).join();
/** Error at every step: how much higher than the least value of f, under the conditions G if the method has them. */
export function errorsOf(shape) {
  if (shape.errors) return shape.errors;
  const { f, G, path } = shape, ys = path.map((p) => f(...p)), floor = floorOf(key(f) + (G ? `|${key(G)}` : ''), f, G), low = Math.min(Number.isFinite(floor) ? floor : Infinity, ...ys.filter(Number.isFinite));
  return (shape.errors = ys.map((y) => Math.max(0, y - low)));
}

/** A figure of a method. args: numbers of arguments; run(f, start, …rest) gives { path, … }; place: number of the color. */
export const way = (args, place, run) => ({
  args, bind: BIND, color: color(place),
  make([f, p, ...rest]) {
    const start = startOf(p), out = run(f, start, ...rest);
    if (!Number.isFinite(f(...start))) throw new Error(T`В этой точке функция не определена`);
    return { f, start, handles: start.length === 1 ? [{ arg: 1, at: [start[0], f(start[0])], value: (z) => z[0] }] : [], ...out };
  },
  describe(shape) {
    const { path, lost } = shape, k = path.length - 1;
    if (lost) return T`на шаге ${k + 1} путь улетел`;
    return T`шагов ${k}, в конце ${show(flatten(path.at(-1).map((x) => +x.toFixed(6) + 0)), 4)}, ошибка ${show(errorsOf(shape).at(-1), 2)}`;
  },
  draw(plane, shape, now) {
    if (shape.models) drawModel(plane, shape, now);
    drawPath(plane, shape, now, (p) => (p.length === 1 ? [p[0], shape.f(p[0])] : p));
  },
  lift(plane, shape, now) { if (shape.f === now.f) drawPath(plane, shape, now, (p) => (now.inside(p) ? now.over(p) : null)); },
});
const after = (args, run) => ({ args, bind: BIND, f: (f, p, ...rest) => flatten(run(f, startOf(p), ...rest).path.at(-1)) });

const RUNS = {
  descend: [4, 0, (f, p, h, n) => descend(f, p, number(h), count(n))],
  exact: [3, 4, (f, p, n) => exact(f, p, Math.min(300, count(n)))],
  halving: [4, 3, (f, p, h, n) => halving(f, p, number(h), count(n))],
  heavy: [5, 2, (f, p, h, b, n) => heavy(f, p, number(h), number(b), count(n))],
  nesterov: [[4, 5], 3, (f, p, h, ...rest) => nesterov(f, p, number(h), rest.length > 1 ? number(rest[0]) : null, count(rest.at(-1)))],
  newton: [4, 5, (f, p, t, n) => { const out = newton(f, p, number(t), count(n)); return { ...out, goal: (k) => { const [a, b] = [out.path[k], out.path[k + 1] ?? out.path[k]]; return a.map((x, i) => x + (b[i] - x) / t); } }; }],
  conjugate: [3, 6, (f, p, n) => conjugate(f, p, Math.min(300, count(n)))],
  bfgs: [3, 7, (f, p, n) => { const out = bfgs(f, p, Math.min(300, count(n))); return { ...out, goal: (k) => { const p0 = out.path[k], g = slope(f, p0), [[a, b], [, c]] = out.models[k].length === 2 ? out.models[k] : [[out.models[k][0][0], 0], [0, 1]], d = a * c - b * b; return p0.length === 1 ? [p0[0] - g[0] / a] : [p0[0] - (c * g[0] - b * g[1]) / d, p0[1] - (a * g[1] - b * g[0]) / d]; } }; }],
};
export const RUN = {
  shapes: Object.fromEntries(Object.entries(RUNS).map(([name, [args, place, run]]) => [name, way(args, place, run)])),
  functions: {
    after: after(4, RUNS.descend[2]), afterheavy: after(5, RUNS.heavy[2]), newtonstep: { args: 2, bind: BIND, f: (f, p) => flatten(newton(f, startOf(p), 1, 1).path.at(-1)) },
    eigenvalues: { args: 2, bind: BIND, f: (f, p) => eigen(bend(f, pair(p))).values }, // of the Hessian, the least one first
    kappa: { args: 2, bind: BIND, f: (f, p) => { const [a, b] = eigen(bend(f, pair(p))).values; if (!(a > 0)) throw new Error(T`Это не чаша: среди собственных значений есть неположительное`); return b / a; } },
  },
};

export const errorPanel = {
  label: 'Ошибка', title: 'Насколько метод ещё выше дна: по горизонтали шаги, по вертикали десятичный логарифм', when: (items) => items.some((it) => isWay(it) && !it.shape.swarm && it.shape.path.length > 1),
  draw(plane, { items, s }) {
    const ways = waysOf(items).filter((it) => !it.shape.swarm);
    if (!ways.length) return { empty: T`Напиши descend(f, p, 0.1, 30), и здесь появится ошибка по шагам.` };
    const longest = longestOf(items), lg = (e) => (e > 1e-15 ? Math.log10(e) : -15), all = ways.map((it) => errorsOf(it.shape).map(lg)), flat = all.flat();
    const high = Math.min(8, Math.max(...flat)) + 0.4, low = Math.max(-15, Math.min(high - 2.5, Math.min(...flat))) - 0.4, scale = (1.16 * longest) / plane.w;
    plane.view = { x: 0.46 * longest, y: (high + low) / 2, scale, tall: (plane.h * scale) / (high - low) / 1.05 };
    plane.axes();
    ways.forEach((it, i) => {
      const k = Math.min(all[i].length - 1, s * longest), whole = Math.floor(k + 1e-9), points = all[i].map((e, j) => [j, e]);
      plane.line(points, { color: it.color, width: 1.4, alpha: 0.35 });
      plane.line(points.slice(0, whole + 1), { color: it.color, width: 2.6 });
      plane.dot(points[whole], 5, it.color);
    });
    return { title: ways.length === 1 ? T`Шаг ${Math.round(s * longest)}, на оси −3 значит 0.001. Ошибка ${show(10 ** all[0][Math.min(all[0].length - 1, Math.round(s * longest))], 2)}` : T`Ошибка f − f*, на оси −3 значит 0.001` };
  },
};
