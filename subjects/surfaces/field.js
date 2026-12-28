// Vector fields: arrows, work along a path, whirls in cells, a drop carried by the flow, the flux through a surface.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { blend, colors, css } from '../../engine/theme.js';
import { derivative } from '../../engine/scene.js';
import { isVector, number, pair, show } from '../../engine/values.js';
import { gauss } from './gauss.js';
import { landOf } from './relief.js';
import { BIND, body, cross, dot, ink, rate } from './vector.js';

const whole = (v, most) => Math.max(1, Math.min(most, Math.round(number(v))));
/** The field at a point; the numbers of coordinates have to agree. */
function at(F, p) {
  const v = F(...p);
  if (!isVector(v) || v.length !== p.length) throw new Error(p.length === 2 ? T`Нужно поле на плоскости: F(x, y) = (−y, x)` : T`Нужно поле в пространстве: F(x, y, z) = (−y, x, 0)`);
  return v;
}
const plane2 = (F) => { try { at(F, [0.37, 0.61]); } catch { throw new Error(T`Нужно поле на плоскости: F(x, y) = (−y, x)`); } return F; };

// ---------- numbers ----------

const GAUSS = gauss(28);
const integral = (f, a, b) => ((b - a) / 2) * GAUSS.reduce((s, [x, w]) => s + w * f((a + b) / 2 + ((b - a) / 2) * x), 0);
/** Integral of F . dr along r(t), a < t < b, in two or three dimensions. */
const power = (r, F) => (t) => dot(at(F, r(t)), derivative(r, t));
export function workOf(r, F, a, b) { const f = power(r, F), m = (number(a) + number(b)) / 2, h = (b - a) / 2, g = (u) => f(m + h * Math.sin(u)) * h * Math.cos(u), q = Math.PI / 4; return [-2, -1, 0, 1].reduce((s, k) => s + integral(g, k * q, (k + 1) * q), 0); } // the velocity may be infinite at an end, as for (t, sqrt(t))
const partial = (F, p, k) => { const q = [...p]; return derivative((x) => { q[k] = x; return at(F, q); }, p[k]); }; // of all components in the variable k
const spot = (p) => { if (!isVector(p) || p.length < 2 || p.length > 3) throw new Error(T`Нужна точка: (1, 2) или (1, 2, 3)`); return p; };
export const div = (F, p) => spot(p).reduce((s, _, k) => s + partial(F, p, k)[k], 0);
/** The point itself, if the field exists there: around a hole the differences give something huge and meaningless. */
const inField = (F, p) => { if (!at(F, spot(p)).every(Number.isFinite)) throw new Error(T`В этой точке функция не определена`); return p; };
/** A number on the plane, a vector in space. */
export function curl(F, p) {
  const d = spot(p).map((_, k) => partial(F, p, k));
  return p.length === 2 ? d[0][1] - d[1][0] : [d[1][2] - d[2][1], d[2][0] - d[0][2], d[0][1] - d[1][0]];
}
/** r_u x r_v: across the surface, as long as the cell is large. */
function normal(r, u, v) {
  const p = r(u, v);
  if (!isVector(p) || p.length !== 3) throw new Error(T`Нужна поверхность: r(u, v) = (u, v, u^2)`);
  return cross(derivative((x) => r(x, v), u), derivative((x) => r(u, x), v));
}
const FEW = gauss(6), SOME = gauss(10);
const CELLS = 120; // a pole near the surface needs from thirty to a hundred
/**
 * Over a rectangle. A smooth surface needs few nodes: if two rules agree, that is all. Otherwise the worst cell is divided into four
 * until the errors are small. NaN if they do not get small: a pole on the surface itself.
 */
function over(f, a, b, c, d, enough = 1e-2) {
  [a, b, c, d].forEach(number);
  const cell = (a, b, c, d) => {
    const [m, h, n, k] = [(a + b) / 2, (b - a) / 2, (c + d) / 2, (d - c) / 2], by = (rule) => h * k * rule.reduce((s, [x, w]) => s + w * rule.reduce((t, [y, q]) => t + q * f(m + h * x, n + k * y), 0), 0);
    const value = by(SOME);
    return { box: [a, b, c, d], value, miss: Math.abs(by(FEW) - value) };
  };
  const cells = [cell(a, b, c, d)], sum = (key) => cells.reduce((s, x) => s + x[key], 0);
  if (cells[0].miss <= 1e-9 * Math.max(1, Math.abs(cells[0].value))) return cells[0].value;
  const good = (share) => sum('miss') <= share * Math.max(1, Math.abs(sum('value')));
  while (cells.length < CELLS && !good(3e-4)) {
    const worst = cells.reduce((k, x, i) => (x.miss > cells[k].miss ? i : k), 0), [{ box: [p, q, r, s] }] = cells.splice(worst, 1), [x, y] = [(p + q) / 2, (r + s) / 2];
    cells.push(cell(p, x, r, y), cell(x, q, r, y), cell(p, x, y, s), cell(x, q, y, s));
  }
  return good(enough) ? sum('value') : NaN;
}
const found = (value) => { if (!Number.isFinite(value)) throw new Error(T`Интеграл не сходится или функция не определена`); return value; };
/** The same with nodes that crowd at the border, where a surface may stand upright, as the hemisphere (r cos(t), r sin(t), sqrt(1 - r^2)) at r = 1. */
const upright = (f, a, b, c, d) => { const [m, h, n, k] = [(a + b) / 2, (b - a) / 2, (c + d) / 2, (d - c) / 2], q = Math.PI / 2; return over((x, y) => f(m + h * Math.sin(x), n + k * Math.sin(y)) * h * k * Math.cos(x) * Math.cos(y), -q, q, -q, q); };
const surely = (f, box) => { const value = over(f, ...box, 3e-4); return found(Number.isFinite(value) ? value : upright(f, ...box)); };
const areaOf = (r, ...box) => surely((u, v) => Math.hypot(...normal(r, u, v)), box);
const fluxOf = (r, F, ...box) => surely((u, v) => dot(at(F, r(u, v)), normal(r, u, v)), box);

/** Where the flow brings a point in the time t, Runge and Kutta's steps. */
function carried(F, p, t, n = 40) {
  const h = t / n, step = (q, v, k) => [q[0] + k * v[0], q[1] + k * v[1]];
  for (let k = 0; k < n; k++) { const a = at(F, p), b = at(F, step(p, a, h / 2)), c = at(F, step(p, b, h / 2)), d = at(F, step(p, c, h)); p = [0, 1].map((i) => p[i] + (h / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i])); if (!p.every((x) => Math.abs(x) < 1e4)) break; }
  return p;
}
const areaInside = (ps) => Math.abs(ps.reduce((s, p, k) => { const q = ps[(k + 1) % ps.length]; return s + p[0] * q[1] - p[1] * q[0]; }, 0)) / 2;
const drop = ({ F, at: c, radius, time }, s, n = 72) => Array.from({ length: n }, (_, k) => carried(F, [c[0] + radius * Math.cos((2 * Math.PI * k) / n), c[1] + radius * Math.sin((2 * Math.PI * k) / n)], s * time));

const TWO = { bind: ['x', 'y', 'z'], functions: 2 }, MESH = 26;
const mesh = (r, F, [a, b, c, d]) => {
  const cells = [], nodes = Array.from({ length: MESH + 1 }, (_, i) => Array.from({ length: MESH + 1 }, (__, j) => r(a + ((b - a) * i) / MESH, c + ((d - c) * j) / MESH))); // neighbours share them
  for (let i = 0; i < MESH; i++) for (let j = 0; j < MESH; j++) {
    const [u, v, p, q] = [a + ((b - a) * i) / MESH, c + ((d - c) * j) / MESH, (b - a) / MESH, (d - c) / MESH], middle = r(u + p / 2, v + q / 2), n = normal(r, u + p / 2, v + q / 2), size = Math.hypot(...n) || 1, unit = n.map((x) => x / size);
    cells.push({ i, j, corners: [nodes[i][j], nodes[i + 1][j], nodes[i + 1][j + 1], nodes[i][j + 1]], middle, unit, field: F && at(F, middle), through: F ? dot(at(F, middle), unit) : 0 });
  }
  return cells;
};
/** The border that does not close up with itself and is not a single point, in the direction agreed with the normal. */
function rim(r, [a, b, c, d]) {
  const side = (f) => Array.from({ length: 49 }, (_, k) => f(k / 48)), same = (p, q) => p.every((x, k) => Math.hypot(...x.map((y, i) => y - q[k][i])) < 1e-6), mix = (x, y, t) => x + (y - x) * t;
  const [bottom, right, top, left] = [side((t) => r(mix(a, b, t), c)), side((t) => r(b, mix(c, d, t))), side((t) => r(mix(b, a, t), d)), side((t) => r(a, mix(d, c, t)))], flip = (x) => [...x].reverse();
  const seam = [same(bottom, flip(top)), same(left, flip(right))], open = [[bottom, seam[0]], [right, seam[1]], [top, seam[0]], [left, seam[1]]];
  return open.filter(([line, closed]) => !closed && line.some((p) => Math.hypot(...p.map((x, i) => x - line[0][i])) > 1e-6)).map(([line]) => line);
}

export const FIELD = {
  functions: {
    work: { args: 4, ...TWO, bind: ['t', 's', 'w'], f: workOf }, // work(r, F, a, b)
    curl: { args: 2, bind: ['x', 'y', 'z'], f: (F, p) => curl(F, inField(F, p)) },
    div: { args: 2, bind: ['x', 'y', 'z'], f: (F, p) => div(F, inField(F, p)) },
    area: { args: 5, bind: ['u', 'v'], f: areaOf },
    flux: { args: 6, ...TWO, f: fluxOf }, // flux(r, F, a, b, c, d): through the surface r(u, v)
  },
  shapes: {
    whirls: { // cells of a rectangle, each with the circulation around it
      args: 6, bind: BIND, color: rate, describe: ({ sum, edge }) => T`сумма по клеткам ${show(sum, 4)}, обход края ${show(edge, 4)}`, draw: drawWhirls,
      make: ([F, a, b, c, d, n]) => {
        const N = whole(n, 14), [p, q] = [(number(b) - number(a)) / N, (number(d) - number(c)) / N], cells = [];
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const corner = [a + i * p, c + j * q]; cells.push({ i, j, corner, curl: curl(plane2(F), [corner[0] + p / 2, corner[1] + q / 2]) }); }
        const edge = [[[a, c], [b, c]], [[b, c], [b, d]], [[b, d], [a, d]], [[a, d], [a, c]]].reduce((s, [u, v]) => s + workOf((t) => [u[0] + t * (v[0] - u[0]), u[1] + t * (v[1] - u[1])], F, 0, 1), 0);
        return { F, cells, count: N, sides: [p, q], box: [a, b, c, d], edge, sum: cells.reduce((s, x) => s + x.curl * p * q, 0) };
      },
    },
    field: { args: 1, bind: BIND, color: body, make: ([F]) => ({ F: plane2(F) }), draw(plane, { F }, { items }) { drawArrows(plane, F, landOf(items) ? rate() : body()); } },
    stream: { args: 2, bind: BIND, color: ink, make: ([F, p]) => ({ F: plane2(F), at: pair(p) }), draw: drawStream }, // the line of the field through p
    drift: { // a drop with the center p and the radius r goes with the flow for the time t
      args: 4, bind: BIND, color: body, describe: ({ before, after }) => T`площадь капли ${show(before, 3)}, в конце ${show(after, 3)}`, draw: drawDrop,
      make: ([F, p, radius, time]) => { const shape = { F: plane2(F), at: pair(p), radius: number(radius), time: number(time) }; return { ...shape, before: areaInside(drop(shape, 0)), after: areaInside(drop(shape, 1)) }; },
    },
    carry: { // a point goes along r(t) and the field works on it
      args: 4, ...TWO, bind: ['t', 's'], color: ink, describe: ({ total }) => T`работа ${show(total, 4)}`, draw: drawCarry,
      make: ([r, F, a, b]) => { pair(r(number(a))); plane2(F); return { F, way: r, from: a, to: number(b), power: power(r, F), total: found(workOf(r, F, a, b)) }; },
    },
    sheet: { // painters as in space.js
      args: 5, bind: ['u', 'v'], color: body, describe: ({ area }) => T`площадь ${show(area, 4)}`, draw: drawSheetFromAbove, stand: drawSheet,
      make: ([r, ...box]) => { box.forEach(number); return { space: true, sheet: mesh(r, null, box), rim: rim(r, box), area: areaOf(r, ...box) }; },
    },
    flood: { // a surface and the flow through it
      args: 6, ...TWO, color: rate, describe: ({ flux }) => T`поток ${show(flux, 4)}`, draw: drawSheetFromAbove, stand: drawSheet,
      make: ([r, F, ...box]) => { box.forEach(number); return { space: true, sheet: mesh(r, F, box), rim: rim(r, box), flux: fluxOf(r, F, ...box) }; },
    },
  },
};

// ---------- drawing ----------

/** Along the field, out of the surface or against the clock: orange; the other way: gray. */
const signed = (t) => blend(colors.paper, t >= 0 ? colors.series[0] : colors.label, 0.12 + 0.6 * Math.min(1, Math.abs(t)));

function drawArrows(plane, F, color) {
  const gap = Math.max(34, Math.min(48, Math.min(plane.w, plane.h) / 9)), all = [];
  for (let x = (plane.w % gap) / 2; x <= plane.w; x += gap) for (let y = (plane.h % gap) / 2; y <= plane.h; y += gap) { const p = plane.at(x, y), v = F(...p); if (v.every(Number.isFinite)) all.push([p, v, Math.hypot(...v)]); }
  const sizes = all.map((a) => a[2]).sort((a, b) => a - b), most = sizes[Math.floor(0.92 * (sizes.length - 1))] || 1;
  for (const [p, v, size] of all) {
    if (size < 1e-9) { plane.dot(p, 1.6, color); continue; }
    const long = (0.86 * gap * plane.view.scale * Math.max(0.16, Math.min(1.15, size / most))) / size, half = v.map((x) => (x * long) / 2);
    plane.arrow([p[0] - half[0], p[1] - half[1]], [p[0] + half[0], p[1] + half[1]], { color, width: 1.7, alpha: 0.8 });
  }
}
function drawStream(plane, { F, at: start }) {
  const step = 4 * plane.view.scale, [x0, x1, y0, y1] = plane.bounds, unit = (p) => { const v = F(...p), n = Math.hypot(...v); return n > 1e-6 && Number.isFinite(n) ? v.map((x) => x / n) : null; };
  for (const way of [1, -1]) {
    const line = [start];
    for (let k = 0; k < 900; k++) { const p = line.at(-1), a = unit(p), b = a && unit([p[0] + (way * step * a[0]) / 2, p[1] + (way * step * a[1]) / 2]); if (!b) break; const q = [p[0] + way * step * b[0], p[1] + way * step * b[1]]; line.push(q); if (q[0] < x0 || q[0] > x1 || q[1] < y0 || q[1] > y1 || (k > 8 && Math.hypot(q[0] - start[0], q[1] - start[1]) < 0.7 * step)) break; }
    plane.line(line, { color: colors.ink, width: 2.8 });
    if (way === 1 && line.length > 12) plane.arrow(line[8], line[12], { color: colors.ink, width: 2.8 });
  }
}
const samples = (shape, to = shape.to, n = 160) => Array.from({ length: n + 1 }, (_, k) => shape.from + ((to - shape.from) * k) / n);
function drawCarry(plane, shape, { s }) {
  const now = shape.from + (shape.to - shape.from) * s, p = shape.way(now), v = derivative(shape.way, now), f = shape.F(...p);
  plane.line(samples(shape).map(shape.way), { color: colors.ink, width: 2.6, alpha: 0.55 });
  const gone = samples(shape, now, 90); // where the field helped and where it hindered
  for (let k = 1; k < gone.length; k++) plane.line([shape.way(gone[k - 1]), shape.way(gone[k])], { color: shape.power((gone[k - 1] + gone[k]) / 2) >= 0 ? colors.series[0] : colors.label, width: 5 });
  plane.arrow(p, [p[0] + v[0], p[1] + v[1]], { color: colors.ink, width: 3 });
  plane.arrow(p, [p[0] + f[0], p[1] + f[1]], { color: colors.series[1], width: 4 });
  plane.dot(p, 6.5, colors.ink);
}
/** At s = 0 every cell turns on its own, at s = 1 the cells touch: common sides are passed both ways and vanish, the border is left. */
function drawWhirls(plane, { cells, sides: [p, q], count }, { s }) {
  const most = Math.max(...cells.map((x) => Math.abs(x.curl)), 1e-9), shrink = 0.74 + 0.26 * s;
  for (const { i, j, corner, curl: c } of cells) {
    const middle = [corner[0] + p / 2, corner[1] + q / 2], put = (a, b) => [middle[0] + (a * p * shrink) / 2, middle[1] + (b * q * shrink) / 2], ring = [put(-1, -1), put(1, -1), put(1, 1), put(-1, 1)];
    plane.line(ring, { closed: true, fill: css(signed(c / most)), width: 0, alpha: 0.75 });
    const outer = [j === 0, i === count - 1, j === count - 1, i === 0];
    if (Math.abs(c) < 1e-9 * most && s < 1) continue;
    ring.forEach((a, k) => { const b = ring[(k + 1) % 4], alpha = outer[k] ? 1 : 1 - s; if (alpha > 0.02) { const width = outer[k] ? 1.8 + 1.8 * s : 1.8; plane.line([a, b], { color: colors.ink, width, alpha }); plane.arrow([a[0] + 0.35 * (b[0] - a[0]), a[1] + 0.35 * (b[1] - a[1])], [a[0] + 0.62 * (b[0] - a[0]), a[1] + 0.62 * (b[1] - a[1])], { color: colors.ink, width, alpha }); } });
  }
}
function drawDrop(plane, shape, { s }) {
  const now = drop(shape, s), c = carried(shape.F, shape.at, s * shape.time);
  plane.line(drop(shape, 0), { closed: true, color: colors.ink, width: 1.6, dash: [5, 5] });
  plane.line(Array.from({ length: 41 }, (_, k) => carried(shape.F, shape.at, (s * shape.time * k) / 40, 12)), { color: colors.ink, width: 1.4, alpha: 0.6 });
  plane.line(now, { closed: true, fill: colors.series[1], color: colors.series[1], width: 2.4, alpha: 0.55 });
  for (const k of [0, 18, 36, 54]) plane.line([c, now[k]], { color: k ? colors.paper : colors.series[0], width: k ? 1.6 : 3 }); // one spoke is marked: it shows the turn
  plane.dot(c, 4, colors.ink);
}
export const workPanel = {
  label: 'Работа', title: 'Проекция силы на скорость, площадь под графиком — работа', when: (items) => ofType(items, 'carry').length > 0,
  draw(plane, { items, s }) {
    const [shape] = ofType(items, 'carry');
    if (!shape) return { empty: T`Напиши carry(r, F, 0, 1), и здесь появится работа поля.` };
    const { from, to, power: f } = shape, now = from + (to - from) * s, ts = samples(shape), ys = ts.map(f), high = Math.max(0.2, ...ys), low = Math.min(-0.2, ...ys), scale = (1.3 * Math.abs(to - from)) / plane.w || 0.01;
    plane.view = { x: (from + to) / 2, y: (low + high) / 2, scale, tall: (0.7 * plane.h * scale) / (high - low) };
    plane.axes();
    const gone = samples(shape, now);
    for (const [sign, color] of [[1, colors.series[0]], [-1, colors.label]]) plane.line([[from, 0], ...gone.map((t) => [t, sign * Math.max(0, sign * f(t))]), [now, 0]], { closed: true, fill: color, color, width: 0, alpha: 0.4 });
    plane.line(ts.map((t, k) => [t, ys[k]]), { color: colors.ink, width: 2.8 });
    plane.dot([now, f(now)], 6, colors.ink);
    return { title: T`t = ${show(now, 3)}, работа ${show(s ? workOf(shape.way, shape.F, from, now) : 0, 4)}` };
  },
};

/** A surface in space; with a field its cells are colored by the flow through them and carry the arrows of the field. */
function drawSheet(plane, { sheet, rim: edges }, { look, at: flat }) {
  const depth = (p) => look(p)[2], most = Math.max(...sheet.map((x) => Math.abs(x.through)), 1e-9), longest = Math.max(...sheet.map((x) => Math.hypot(...(x.field ?? [0])))) || 1, things = [];
  for (const { i, j, corners, middle, unit, field, through } of sheet) {
    const light = 0.76 + 0.24 * Math.abs(0.4 * unit[0] - 0.3 * unit[1] + 0.86 * unit[2]), color = field ? signed(through / most) : blend(colors.paper, colors.series[1], 0.5);
    things.push([depth(middle), () => plane.line(corners.map(flat), { closed: true, fill: css(color, light), color: css(color, light * 0.86), width: 0.8 })]);
    if (i % 6 !== 3 || j % 6 !== 3) continue;
    const vector = field ? field.map((x) => (0.75 * x) / longest) : unit.map((x) => 0.6 * x), end = middle.map((x, k) => x + vector[k]);
    things.push([depth(middle.map((x, k) => x + vector[k] / 2)) - 1e-3, () => plane.arrow(flat(middle), flat(end), { color: field ? colors.series[1] : colors.ink, width: 2.4 })]);
  }
  things.sort((a, b) => b[0] - a[0]).forEach(([, draw]) => draw());
  for (const line of edges) { plane.line(line.map(flat), { color: colors.ink, width: 3 }); plane.arrow(flat(line[22]), flat(line[27]), { color: colors.ink, width: 3 }); }
}
function drawSheetFromAbove(plane, { sheet, rim: edges }) {
  for (const { corners } of sheet) plane.line(corners.map((p) => p.slice(0, 2)), { closed: true, color: colors.series[1], width: 0.7, alpha: 0.45 });
  for (const line of edges) plane.line(line.map((p) => p.slice(0, 2)), { color: colors.ink, width: 2.6 });
}
