// Peaks, pits and saddles: where the gradient vanishes, how the land curves there, the way down by steps and a line through points.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { det, inverse, isMatrix, matrix, mul, number, pair, show } from '../../engine/values.js';
import { gradientAt, levelLine, mainRange, sample } from './terrain.js';
import { landOf, levelStepOn, strokes } from './relief.js';
import { BIND, add, between, body, compass, direction, dot, ink, rate, walk } from './vector.js';
/** Second derivatives, central differences of the fourth order. The mixed one is taken once and used twice. */
export function hessian(f, p) {
  const [x, y] = pair(p), h = 4e-3 * Math.max(1, Math.abs(x), Math.abs(y)), middle = f(x, y);
  const second = (g) => (16 * (g(h) + g(-h)) - g(2 * h) - g(-2 * h) - 30 * middle) / (12 * h * h);
  const mixed = (d) => (f(x + d, y + d) - f(x + d, y - d) - f(x - d, y + d) + f(x - d, y - d)) / (4 * d * d);
  const xy = (4 * mixed(h) - mixed(2 * h)) / 3, out = matrix([[second((t) => f(x + t, y)), xy], [xy, second((t) => f(x, y + t))]]);
  if (!out.m.flat().every(Number.isFinite)) throw new Error(T`В этой точке функция не определена`);
  return out;
}
/** The function of the second degree that agrees with f at p up to the second derivatives. */
export function quadratic(f, p) {
  const [a, b] = gradientAt(f, p), { m: [[xx, xy], [, yy]] } = hessian(f, p), z = f(...p);
  return (x, y) => { const [u, v] = [x - p[0], y - p[1]]; return z + a * u + b * v + (xx * u * u + 2 * xy * u * v + yy * v * v) / 2; };
}
/** 'peak', 'pit', 'saddle' or '' if the second derivatives do not tell. */
export function kindOf({ m: [[a, b], [, c]] }) {
  const d = a * c - b * b, size = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), 1e-9);
  return Math.abs(d) < 1e-5 * size * size ? '' : d < 0 ? 'saddle' : a > 0 ? 'pit' : 'peak';
}
/** Points of the rectangle where the gradient vanishes, found by Newton's method from the nodes of a grid. */
export function criticalPoints(f, [x0, x1, y0, y1], n = 14) {
  const found = [], far = Math.hypot(x1 - x0, y1 - y0);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    let p = [x0 + ((x1 - x0) * (i + 0.31)) / (n + 0.6), y0 + ((y1 - y0) * (j + 0.27)) / (n + 0.6)];
    try {
      for (let k = 0; k < 25; k++) { const s = mul(inverse(hessian(f, p)), gradientAt(f, p)), long = Math.hypot(...s), cut = Math.min(1, (0.15 * far) / (long || 1)); p = [p[0] - cut * s[0], p[1] - cut * s[1]]; if (long < 1e-9 * far) break; }
      const inside = p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
      if (inside && Math.hypot(...gradientAt(f, p)) < 1e-6 && !found.some((q) => Math.hypot(q.at[0] - p[0], q.at[1] - p[1]) < 1e-3 * far)) found.push({ at: p, kind: kindOf(hessian(f, p)) });
    } catch { /* a place where the matrix has no inverse or f no value */ }
    if (found.length > 40) return found;
  }
  return found;
}

/** Points of gradient descent: every step is -step * gradient. */
export function descent(f, start, step, count) {
  const path = [start];
  while (path.length <= count) { const p = path.at(-1), g = gradientAt(f, p), next = [p[0] - step * g[0], p[1] - step * g[1]]; if (!next.every((x) => Math.abs(x) < 1e6)) break; path.push(next); }
  return path;
}

const table = (d) => { if (!isMatrix(d) || d.m[0].length !== 2) throw new Error(T`Точки пишутся строками таблицы: [0, 1; 1, 2; 2, 4]`); return d.m; };
/** Mean square of the misses of the line y = kx + b. */
export const missOf = (d, [k, b]) => table(d).reduce((s, [x, y]) => s + (k * x + b - y) ** 2, 0) / d.m.length;

let known = { f: null, key: '', points: [] }; // the search is dear, and both pictures and every frame of a motion need the same points
/** Critical points on the visible part of the map. */
function criticalOn({ bounds }, f) {
  const key = bounds.join();
  if (known.f !== f || known.key !== key) known = { f, key, points: criticalPoints(f, bounds) };
  return known.points;
}

// ---------- drawing ----------

/** A peak is a triangle, a pit an upturned one, a saddle a cross, an unknown one a circle. at: a point -> the plane of the picture. */
function markCritical(plane, points, at) {
  const { ctx } = plane, r = 9;
  ctx.save(); ctx.lineWidth = 2.4; ctx.strokeStyle = colors.ink; ctx.fillStyle = colors.paper; ctx.lineJoin = 'round';
  for (const { at: p, kind } of points) {
    const [x, y] = plane.px(at(p)), up = kind === 'peak' ? 1 : -1;
    ctx.beginPath();
    if (kind === 'saddle') { ctx.arc(x, y, r + 1, 0, 2 * Math.PI); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 6, y + 6); ctx.moveTo(x + 6, y - 6); ctx.lineTo(x - 6, y + 6); ctx.stroke(); continue; }
    if (kind) { ctx.moveTo(x, y - up * r); ctx.lineTo(x + r, y + up * 0.75 * r); ctx.lineTo(x - r, y + up * 0.75 * r); ctx.closePath(); } else ctx.arc(x, y, r - 2, 0, 2 * Math.PI);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
/** Steps of the descent up to the share s of the way, the last one may be unfinished. */
function gonePath(path, s) {
  const gone = s * (path.length - 1), whole = Math.floor(gone + 1e-9), part = gone - whole, points = path.slice(0, whole + 1);
  if (part > 1e-6 && path[whole + 1]) points.push(between(path[whole], path[whole + 1], part));
  return points;
}
function drawDescent(plane, { path }, { s }, at = (p) => p) {
  const points = gonePath(path, s);
  plane.line(points.map(at), { color: rate(), width: 2.4 });
  points.forEach((p, k) => plane.dot(at(p), k === points.length - 1 ? 6 : 3.4, rate()));
}

// ---------- figures ----------

const countOf = (n) => Math.max(0, Math.min(300, Math.round(number(n))));
const saidDescent = ({ path, f }) => T`шагов ${path.length - 1}, высота в конце ${show(f(...path.at(-1)), 4)}`;

export const EXTREMA = {
  functions: {
    hessian: { args: 2, bind: BIND, f: hessian },
    miss: { args: 2, f: (d, q) => missOf(d, pair(q)) },
    after: { args: 4, bind: BIND, f: (f, p, step, n) => descent(f, pair(p), number(step), Math.min(1000, Math.round(number(n)))).at(-1) }, // where n steps of the descent lead
  },
  shapes: { // draw() paints on the map, lift() on the surface, see land.js
    taylor: { // the function of the second degree that touches f at p: its level lines and a net over a patch around the point
      args: 2, bind: BIND, color: rate, make: ([f, p]) => ({ f, at: pair(p), near: quadratic(f, p), matrix: hessian(f, p) }),
      describe: ({ matrix: h }) => T`гессиан ${show(h, 3)}, определитель ${show(det(h), 4)}`,
      draw(plane, { at, near }) {
        const r = 0.315 * plane.view.scale * Math.min(plane.w, plane.h), grid = sample(near, [at[0] - r, at[0] + r, at[1] - r, at[1] + r], 60, 60), [low, high] = mainRange(grid.z, 0), step = levelStepOn(plane);
        for (let k = Math.ceil(low / step), last = Math.min(k + 40, high / step); k <= last; k++) strokes(plane, levelLine(grid, k * step), { color: rate(), width: 2 });
        plane.dot(at, 5, rate());
      },
      lift(plane, { f: g, at, near }, { f, half, look, over }) {
        if (g !== f) return;
        const r = 0.42 * half, on = ([a, b]) => { const p = [at[0] + a * r, at[1] + b * r]; return look([...p, near(...p)]); };
        for (let k = -6; k <= 6; k += 2) for (const ends of [[[k / 6, -1], [k / 6, 1]], [[-1, k / 6], [1, k / 6]]]) plane.line(walk(...ends, 24).map(on), { color: rate(), width: 1.8 });
        plane.dot(over(at), 5, rate());
      },
    },
    bend: { // the line through p at the angle a and how the land curves along it
      args: 3, bind: BIND, color: ink, make: ([f, p, a]) => { const h = hessian(f, p), along = (t) => dot(direction(t), mul(h, direction(t))); return { f, at: p, angle: number(a), along, curve: along(a), handles: [compass(2, p, a)] }; },
      describe: ({ curve }) => T`изгиб ${show(curve, 4)}`,
      draw(plane, { at, angle }) { plane.line([-1.6, 1.6].map((k) => add(at, direction(angle), k)), { color: ink(), width: 2.5 }); },
    },
    normal: { // the gradient of the condition g = c
      args: 2, bind: BIND, color: ink, make: ([g, p]) => { const v = gradientAt(g, pair(p)); if (!v.every(Number.isFinite)) throw new Error(T`В этой точке функция не определена`); return { at: p, vector: v }; },
      draw(plane, { at, vector }) { plane.arrow(at, add(at, vector), { color: ink(), width: 3.5 }); },
    },
    descend: {
      args: 4, bind: BIND, color: rate, make: ([f, p, step, n]) => ({ f, path: descent(f, pair(p), number(step), countOf(n)) }),
      describe: saidDescent, draw: drawDescent,
      lift(plane, { f, path }, now) { if (f === now.f) drawDescent(plane, { path: path.filter(now.inside) }, now, now.over); },
    },
    learn: { // the descent of the error of a line through points; the line in the panel follows it
      args: 4, color: rate, make: ([d, p, step, n]) => { const f = (k, b) => missOf(d, [k, b]); return { f, data: table(d), path: descent(f, pair(p), number(step), countOf(n)) }; },
      describe: saidDescent, draw: drawDescent,
    },
    fit: { args: 2, color: body, make: ([d, q]) => ({ data: table(d), line: pair(q), miss: missOf(d, q) }), describe: ({ miss }) => T`средний квадрат ошибки ${show(miss, 4)}` },
    critical: {
      args: 1, bind: BIND, color: ink, make: ([f]) => ({ f }),
      draw(plane, { f }, { items }) { if (landOf(items)) markCritical(plane, criticalOn(plane, f), (p) => p); },
      lift(plane, { f }, { f: land, main, inside, over }) { if (f === land) markCritical(plane, criticalOn(main, f).filter(({ at }) => inside(at)), over); },
    },
  },
};

export const dataPanel = {
  label: 'Данные', title: 'Точки и прямая с наклоном k и сдвигом b', when: (items) => items.some((it) => it.shape?.data),
  draw(plane, { items, s }) {
    const shape = items.find((it) => it.shape?.data)?.shape;
    if (!shape) return { empty: T`Напиши fit(D, p), и здесь появятся точки и прямая.` };
    const { data } = shape, [k, b] = shape.line ?? gonePath(shape.path, s).at(-1), miss = missOf({ m: data }, [k, b]), xs = data.map((p) => p[0]), ys = data.map((p) => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    plane.view = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale: Math.max((1.5 * (x1 - x0)) / plane.w, (1.9 * (y1 - y0)) / plane.h) || 0.02 };
    plane.axes();
    const [left, right] = plane.bounds;
    for (const [x, y] of data) plane.line([[x, y], [x, k * x + b]], { color: colors.series[0], width: 2.6 });
    plane.line([[left, k * left + b], [right, k * right + b]], { color: colors.series[1], width: 3 });
    for (const p of data) plane.dot(p, 5.5, colors.ink);
    return { title: T`y = ${show(k, 3)}x ${b < 0 ? '−' : '+'} ${show(Math.abs(b), 3)}, ошибка ${show(miss, 4)}` };
  },
};
