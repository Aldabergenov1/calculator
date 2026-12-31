// Figures of the plane. Rows are drawn in their own order, and a visible matrix carries typed figures along.
// draw(plane, shape, now) paints a figure that does not consist of plain points and lines; now is { color, thick, m, go }:
//   m the matrix that has moved the plane by now, go(z) the place of a point after it, thick the factor for the width of lines.
// The other figures give their geometry and are drawn by drawItems():
//   points, arrow?, closed?     a broken line, an arrow or a polygon
//   through, along, beads?      a line; beads are marks one step apart that show how it falls together
//   spots, named?               separate points
//   still                       the figure does not travel with the plane;  note: the line under the row
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { niceStep } from '../../engine/plane.js';
import * as V from '../../engine/values.js';
import { isSolid, solidImage, solidKernel } from './solid.js';
import { cloud, integral, misses, sines } from './data.js';
import { PICTURE, layers, shadows } from './svd.js';
import { eigen, orbit } from './spaces.js';

/** A point of the plane or of space; the figure is drawn where it belongs. */
const point = (v) => { if (!V.isVector(v) || v.length > 3) throw new Error(T`Нужна точка: (1, 2) или (1, 2, 3)`); return v; };
const points = (all) => { if (new Set(all.map((p) => point(p).length)).size > 1) throw new Error(T`У точек разное число координат`); return all; };
const around = (c, r) => Array.from({ length: 97 }, (_, k) => [c[0] + r * Math.cos((2 * Math.PI * k) / 96), c[1] + r * Math.sin((2 * Math.PI * k) / 96)]);


// ---------- lines, equations, solutions ----------

/** ax + by = c, typed as three numbers or as one vector (a, b, c). Without x and y there is no line: 0 = c. */
function equation(args) {
  const all = args.length === 1 ? args[0] : args, [a, b, c] = all, n = a * a + b * b, vector = args.length === 1;
  if (!V.isVector(all) || all.length !== 3 || !all.every(V.isNumber)) throw new Error(T`Нужны три числа a, b, c из ax + by = c`);
  if (n < 1e-12) return { equation: all };
  const foot = [(a * c) / n, (b * c) / n]; // the point of the line nearest to zero; dragging it shifts the line
  return { equation: all, through: foot, along: [-b, a], handles: [{ arg: vector ? 0 : 2, part: vector ? 2 : undefined, at: foot, value: (z) => a * z[0] + b * z[1] }] };
}
/** The equation as it is written by hand: 3x − y = 5. */
export function written([a, b, c]) {
  const n = (x) => String(Math.abs(V.round(x, 2))), term = (k, name) => (V.round(k, 2) === 0 ? null : [k < 0, `${n(k) === '1' ? '' : n(k)}${name}`]);
  const terms = [term(a, 'x'), term(b, 'y')].filter(Boolean);
  const left = terms.map(([minus, text], k) => (k ? (minus ? ' − ' : ' + ') : minus ? '−' : '') + text).join('') || '0';
  return `${left} = ${V.round(c, 2) < 0 ? '−' : ''}${n(c)}`;
}
/** Where two equations agree, or null for parallel lines. */
export function meeting([a, b, c], [p, q, r]) {
  const d = a * q - b * p;
  return Math.abs(d) < 1e-9 ? null : [(c * q - b * r) / d, (a * r - c * p) / d];
}

/** Direction of the line a singular 2x2 matrix folds the plane into and the row that makes it zero; null for an invertible or zero one. */
function folded(a) {
  if (!V.isMatrix(a) || V.shapeOf(a) !== '2x2') throw new Error(T`Нужна матрица 2×2`);
  const longer = (list) => list.reduce((p, q) => (V.length(q) > V.length(p) ? q : p)), size = Math.max(...V.flat(a).map(Math.abs));
  if (!size || Math.abs(V.det(a)) > 1e-9 * size * size) return null;
  const row = longer(a.m);
  return { row, k: a.m.indexOf(row), column: longer(V.columns(a)) };
}
const isZero = (a) => V.flat(a).every((x) => x === 0);

/** All x with A x = b. The point of the line nearest to zero comes first in through. */
export function solutions(a, b) {
  const fold = folded(a);
  V.pair(b);
  if (isZero(a)) return { note: b.every((x) => x === 0) ? T`вся плоскость` : T`решений нет` };
  if (!fold) { const p = V.mul(V.inverse(a), b); return { spots: [p], note: T`одна точка ${V.show(p, 4)}` }; }
  const { row, k, column: [x, y] } = fold, size = Math.hypot(x, y) * Math.max(1, V.length(b));
  if (Math.abs(x * b[1] - y * b[0]) > 1e-9 * size) return { note: T`решений нет` };
  const p = V.mul(b[k] / V.dot(row, row), row);
  return { through: p, along: [-row[1], row[0]], beads: true, note: T`прямая` };
}
function image(a) {
  const fold = folded(a);
  if (isZero(a)) return { spots: [[0, 0]], still: true, note: T`только ноль` };
  return fold ? { through: [0, 0], along: fold.column, still: true, note: T`прямая` } : { note: T`вся плоскость` };
}

/** Projection of v onto the line of u: the point of this line nearest to v. */
export function projection(v, u) {
  if (!V.isVector(u) || !V.dot(u, u)) throw new Error(T`Проецировать можно на ненулевой вектор`);
  return V.mul(V.dot(v, u) / V.dot(u, u), u);
}

// ---------- graphs ----------

/** Points of the graph of f. */
const samples = (f, from, to, n = 240) => Array.from({ length: n + 1 }, (_, k) => { const x = from + ((to - from) * k) / n; return [x, V.number(f(x))]; });
/** A function known only at n points: [{ x, y, width }]. */
function heights(f, from, to, n) {
  const count = Math.max(1, Math.min(200, Math.round(n))), width = (to - from) / count;
  return Array.from({ length: count }, (_, k) => { const x = from + (k + 0.5) * width; return { x, y: V.number(f(x)), width }; });
}

/** What the row of eigen(A) says. */
function eigenText({ values, all, pair }) {
  const n = (x) => V.show(V.round(x, 4), 4);
  if (pair) return T`λ = ${n(pair[0])} ± ${n(pair[1])}i, вещественных направлений нет`;
  if (all) return T`λ = ${n(values[0])}, годится любое направление`;
  return values.length === 1 ? T`λ = ${n(values[0])}, направление одно` : `λ = ${n(values[0])}, λ = ${n(values[1])}`;
}

// ---------- painters ----------

/** The visible piece of the line through p along d and its point for a label, at the side where d looks. */
function across(plane, p, d) {
  const n = V.dot(d, d), { x, y, scale } = plane.view, small = 0.34 * Math.min(plane.w, plane.h) * scale, wide = (plane.w + plane.h) * scale;
  if (!n) return { points: [p, p], label: p };
  const near = V.add(p, V.mul(V.dot(V.sub([x, y], p), d) / n, d)), step = (r) => V.add(near, V.mul(r / Math.sqrt(n), d));
  return { points: [step(-wide), step(wide)], label: step(small) };
}

/** A set of points that may fall together: a piece of a line with beads one step apart, so that the fall is seen. */
function drawBeads(plane, { through: p, along: d }, m, color, width, ghost) {
  const go = (z) => V.mul(m, z), step = V.div(d, V.length(d)), reach = 0.5 * Math.hypot(plane.w, plane.h) * plane.view.scale, n = Math.min(30, Math.floor(reach));
  const at = (t) => V.add(p, V.mul(t, step)), ends = [at(-reach), at(reach)];
  if (ghost) plane.line(ends, { color, width: 1.5, alpha: 0.35, dash: [5, 5] });
  plane.line(ends.map(go), { color, width });
  for (let k = -n; k <= n; k++) plane.dot(go(at(k)), 4.5, color);
}

/** A covector f as the lines f x = 0, 1, 2, …: its value on an arrow is how many of them the arrow crosses. The lines travel with the plane. */
function drawCovector(plane, { covector: f }, { m, color, thick }) {
  if (Math.abs(V.det(m)) < 1e-9 || !V.length(f)) return;
  const [a, b] = V.mul(V.transpose(V.inverse(m)), f), n = a * a + b * b, corners = [[0, 2], [0, 3], [1, 2], [1, 3]].map(([i, j]) => a * plane.bounds[i] + b * plane.bounds[j]);
  const lowest = Math.ceil(Math.min(...corners)), highest = Math.floor(Math.max(...corners)), every = Math.max(1, Math.ceil((highest - lowest) / 40));
  for (let k = Math.ceil(lowest / every) * every; k <= highest; k += every) {
    const at = [(a * k) / n, (b * k) / n], piece = across(plane, at, [-b, a]);
    plane.line(piece.points, { color, width: (k ? 1.4 : 3) * thick, alpha: k < 0 ? 0.45 : 0.9, dash: k < 0 ? [6, 6] : [] });
    if (Math.abs(k) <= 6 * every) plane.tag(String(k).replace('-', '−'), piece.label, 4, -8, color);
  }
}

/** The shadow of v on the line of u: a thread down, a right angle and the shadow itself. */
function drawShadow(plane, { shadow: [v, u, p] }, { color, thick }) {
  plane.line(across(plane, [0, 0], u).points, { color: colors.axis, width: 1.5 });
  plane.line([v, p], { color, width: 1.8, dash: [5, 5] });
  const along = V.mul(-(V.dot(u, p) < 0 ? -1 : 1) / V.length(u), u), up = V.sub(v, p), h = V.length(up), side = 11 * plane.view.scale;
  if (h > 2 * side) { const a = V.mul(side, along), b = V.mul(side / h, up); plane.line([V.add(p, a), V.add(V.add(p, a), b), V.add(p, b)], { color, width: 1.5 }); }
  plane.line([[0, 0], p], { color, width: 6 * thick, alpha: 0.75 });
}

/** Brightnesses 0..1 as square pixels: black and white stay so in both themes. */
function drawPicture(plane, { picture: rows }) {
  const h = rows.length, w = rows[0].length, sheet = Object.assign(document.createElement('canvas'), { width: w, height: h }), ink = sheet.getContext('2d'), data = ink.createImageData(w, h);
  rows.flat().forEach((x, k) => { const tone = 255 * Math.max(0, Math.min(1, x)); data.data.set([tone, tone, tone, 255], 4 * k); });
  ink.putImageData(data, 0, 0);
  const [x0, y0] = plane.px([-PICTURE.x, PICTURE.y]), [x1, y1] = plane.px([PICTURE.x, -PICTURE.y]);
  plane.ctx.save();
  plane.ctx.globalAlpha = plane.fade; plane.ctx.imageSmoothingEnabled = false;
  plane.ctx.drawImage(sheet, x0, y0, x1 - x0, y1 - y0);
  plane.ctx.restore();
}

/** Shadows of a cloud on a line: threads, feet and the line itself. */
function drawShadows(plane, { shadows: { points: all, feet, mean, along } }, { color, thick }) {
  plane.line(across(plane, mean, along).points, { color, width: 2 * thick, alpha: 0.8 });
  all.forEach((z, k) => { plane.line([z, feet[k]], { color, width: 1.4, alpha: 0.6, dash: [4, 4] }); plane.dot(feet[k], 4.5, color); });
}
/** A square stands on every miss, on the side away from the line. */
function drawSquares(plane, { squares: { points: all, miss, a, b } }, { color, thick }) {
  all.forEach(([x, y], k) => {
    const r = miss[k], side = Math.sign(r * a || 1) * -Math.abs(r);
    plane.line([[x, y], [x, y - r], [x + side, y - r], [x + side, y]], { closed: true, fill: color, color, width: 1.2, alpha: 0.3 });
    plane.line([[x, y], [x, y - r]], { color, width: 2.4 });
  });
  plane.line(plane.bounds.slice(0, 2).map((x) => [x, a * x + b]), { color, width: 3 * thick });
}
const existing = (area) => { if (!Number.isFinite(area)) throw new Error(T`Площадь не определена`); return area; };
/** Green over the axis, pink under it. */
function drawArea(plane, { area }, { color, thick }) {
  for (const [sign, tone] of [[1, colors.series[3]], [-1, colors.series[5]]]) {
    const side = area.map(([x, y]) => [x, sign * y > 0 ? y : 0]);
    plane.line([[side[0][0], 0], ...side, [side.at(-1)[0], 0]], { closed: true, fill: tone, color: tone, width: 0, alpha: 0.4 });
  }
  plane.line(area, { color, width: 2.5 * thick });
}
/** An eigenline slides along itself, so it stays in place. */
function drawEigen(plane, { eigen: { lines, values } }, { color, thick }) {
  lines.forEach((along, k) => {
    const { points: ends, label } = across(plane, [0, 0], along);
    plane.line(ends, { color, width: 2 * thick, alpha: 0.8 });
    plane.tag(`λ = ${V.show(V.round(values[k], 3))}`, label, 10, 12, color);
  });
}
function drawOrbit(plane, { orbit: path }, { color, thick }) {
  plane.line(path, { color, width: 1.4 * thick, alpha: 0.6 });
  path.forEach((z, k) => plane.dot(z, k ? 4 : 6, color));
}

// ---------- the table ----------

export const FLAT = {
  segment: { args: 2, make: (ends) => ({ points: points(ends) }) },
  arrow: { args: 2, make: (ends) => ({ points: points(ends), arrow: true }) },
  polygon: { args: [3, 40], make: (all) => ({ points: points(all), closed: true }) },
  circle: { args: 2, make: ([c, r]) => ({ points: around(V.pair(c), r), closed: true }) },
  curve: { args: 3, bind: 't', make: ([f, from, to]) => ({ points: Array.from({ length: 401 }, (_, k) => point(f(from + ((to - from) * k) / 400))) }) },
  line: { args: 2, make: ([p, d]) => { points([p, d]); return { through: p, along: d }; } },
  equation: { args: [1, 3], make: equation }, // drawn all together, see drawEquations()
  kernel: { args: 1, make: ([a]) => (V.isMatrix(a) && a.m[0].length === 3 ? solidKernel(a) : solutions(a, [0, 0])) },
  image: { args: 1, make: ([a]) => (V.isMatrix(a) && a.m.length === 3 ? solidImage(a) : image(a)) },
  solutions: { args: 2, make: ([a, b]) => solutions(a, b) },
  mark: { args: 1, make: ([p]) => ({ spots: [point(p)], named: true }) },
  cloud: { args: 1, make: ([p]) => ({ spots: V.isMatrix(p) && p.m.length === 3 ? V.columns(p) : cloud(p) }) },
  shadow: { args: 2, draw: drawShadow, make: ([v, u]) => { const p = projection(V.pair(v), V.pair(u)); return { shadow: [v, u, p], note: T`длина ${V.show((V.dot(v, u) < 0 ? -1 : 1) * V.length(p), 4)}` }; } },
  shadows: { args: 2, draw: drawShadows, make: ([p, d]) => { cloud(p); const found = shadows(p, V.pair(d)); return { shadows: found, note: T`разброс ${V.show(found.spread, 4)}, это ${V.show(V.round(100 * found.share, 1))}% всего` }; } },
  squares: { args: 3, draw: drawSquares, make: ([p, a, b]) => { const miss = misses(p, a, b); return { squares: { points: cloud(p), miss, a, b }, note: T`сумма квадратов ${V.show(V.dot(miss, miss), 4)}` }; } },
  eigen: { args: 1, draw: drawEigen, make: ([a]) => { const found = eigen(a); return { eigen: found, note: eigenText(found) }; } },
  orbit: { args: 3, draw: drawOrbit, make: ([a, p, n]) => ({ orbit: orbit(a, point(p), n), still: true, fixed: true }) },
  covector: { args: 1, draw: drawCovector, make: ([f]) => ({ fixed: true, covector: V.pair(f) }) },
  picture: { args: [1, 2], bind: ['x', 'y'], draw: drawPicture, make: ([f, k]) => { const it = layers(f, k); return { picture: it.pixels, note: k === undefined ? T`ранг ${it.rank}` : T`ошибка ${V.show(V.round(100 * it.error, 1))}%, чисел ${it.numbers} из ${it.of}` }; } },
  area: { args: 3, bind: 'x', draw: drawArea, make: ([f, from, to]) => ({ area: samples(f, from, to), note: T`площадь со знаком ${V.show(V.round(existing(integral(f, from, to)), 6), 4)}` }) },
  bars: {
    args: 4, bind: 'x', make: ([f, from, to, n]) => ({ bars: heights(f, from, to, n) }),
    draw(plane, { bars }, { color }) { for (const { x, y, width } of bars) plane.line([[x - width / 2, 0], [x + width / 2, 0], [x + width / 2, y], [x - width / 2, y]], { closed: true, fill: color, color, width: 1, alpha: 0.4 }); },
  },
  sines: { // f and its projection on sin x, …, sin nx
    args: 2, bind: 'x',
    make: ([f, n]) => { const { sum } = sines(f, n), miss = existing(integral((x) => (f(x) - sum(x)) ** 2, -Math.PI, Math.PI)); return { waves: [f, sum].map((g) => samples(g, -Math.PI, Math.PI, 600)), note: T`квадрат ошибки ${V.show(miss, 3)}` }; },
    draw(plane, { waves: [whole, sum] }, { color, thick }) { plane.line(whole, { color: colors.label, width: 2.4 }); plane.line(sum, { color, width: 2.8 * thick }); },
  },
};

// ---------- the plane with everything on it ----------

export const axisColors = () => [colors.series[1], colors.series[0]]; // everything that comes from e1 is blue, from e2 orange
export const isArrow = (it) => V.isVector(it.value) && it.value.length === 2;

export function drawGrid(plane, m) {
  const unit = 1 / plane.view.scale, step = unit >= 14 && unit < 250 ? 1 : niceStep(plane.view.scale, 40); // cells are unit ones while they can be seen
  const reach = Math.max(...plane.bounds.map(Math.abs)), n = Math.min(60, Math.ceil((1.6 * reach) / step));
  const [blue, orange] = axisColors(), at = (x, y) => V.mul(m, [x, y]);
  for (let k = -n; k <= n; k++) {
    const width = k ? 1 : 2.2, alpha = k ? 0.5 : 0.9;
    plane.line([at(-n * step, k * step), at(n * step, k * step)], { color: blue, width, alpha });
    plane.line([at(k * step, -n * step), at(k * step, n * step)], { color: orange, width, alpha });
  }
}

/** The image of the unit square with its area; pink if the plane has been turned over. */
export function drawCell(plane, m) {
  const area = V.det(m), color = area < 0 ? colors.series[5] : colors.series[3], [a, b] = V.columns(m);
  plane.line([[0, 0], a, V.add(a, b), b], { closed: true, fill: color, color, width: 1.5, alpha: 0.4 });
  plane.tag(V.show(+area.toFixed(3), 3), V.mul(0.5, V.add(a, b)), -10, 0, color);
}

/** Lines of equations with their formulas, and the point that satisfies both if there are two of them. */
function drawEquations(plane, items, m) {
  const lines = items.filter((it) => it.shape?.equation), go = (z) => V.mul(m, z);
  let before = null;
  for (const it of lines) {
    if (!it.shape.through) continue;
    const { points, label } = across(plane, go(it.shape.through), go(it.shape.along));
    plane.fade = it.fade;
    plane.line(points, { color: it.color, width: 2.5 * (1 + 0.8 * it.mark) });
    const [x, y] = plane.px(label), close = before && Math.abs(x - before[0]) < 90 && Math.abs(y - before[1]) < 20; // the lines have merged
    plane.tag(written(it.shape.equation), label, 12, close ? 14 : -14, it.color);
    before = [x, y];
  }
  const z = lines.length === 2 && meeting(...lines.map((it) => it.shape.equation));
  if (z) {
    plane.fade = Math.min(...lines.map((it) => it.fade));
    plane.dot(go(z), 6, colors.ink); plane.tag(V.show(go(z).map((x) => V.round(x, 2))), go(z), 12, 18);
  }
  plane.fade = 1;
}

/** Names next to arrow heads. An arrow that has arrived at its image would cover the name of the image, so names in one place are put one over another. */
function createLabels(plane) {
  const taken = [];
  return (text, z) => {
    const [x, y] = plane.px(z), k = taken.filter(([a, b]) => Math.hypot(a - x, b - y) < 16).length;
    taken.push([x, y]);
    plane.tag(text, z, 10, -12 - 20 * k);
  };
}

/** Figures and vectors; m moves the typed ones. ghosts: leave a pale trace where they were; name: of the product of the matrices that have acted. */
export function drawItems(plane, items, m, { ghosts = false, name = '' } = {}) {
  const go = (z) => V.mul(m, z), moved = !V.same(m, V.identity(2), 1e-9), traces = ghosts && moved, label = createLabels(plane);
  const figure = ({ arrow, closed }, points, style) => { if (arrow) plane.arrow(points[0], points[1], style); else plane.line(points, { ...style, closed }); };
  const vector = (it, thick) => {
    const { color, value } = it;
    if (it.kind !== 'point') { plane.arrow([0, 0], value, { color, width: 2.2 * thick }); if (it.name) label(it.name, value); return; }
    if (traces) plane.arrow([0, 0], value, { color, width: 1.8, alpha: 0.45, dash: [5, 5] });
    plane.arrow([0, 0], go(value), { color, width: 3 * thick });
    if (moved) label(`${name} ${it.name}`, go(value));
  };
  const plain = ({ color, shape }, thick) => {
    const { points: ends, through, along, still, beads, spots = [], named } = shape, style = { color, width: 2.5 * thick }, trace = { color, width: 1.5, alpha: 0.35, dash: [5, 5] };
    for (const z of spots) { const at = still ? z : go(z); plane.dot(at, 5.5, color); if (named) label(V.show(at.map((x) => V.round(x, 2))), at); }
    if (beads) drawBeads(plane, shape, m, color, style.width, traces);
    else if (through) {
      if (traces && !still) figure(shape, across(plane, through, along).points, trace);
      figure(shape, (still ? across(plane, through, along) : across(plane, go(through), go(along))).points, style);
    } else if (ends) {
      if (traces) figure(shape, ends, trace);
      figure(shape, ends.map(go), style);
    }
  };
  for (const it of items) {
    const thick = 1 + 0.6 * it.mark;
    plane.fade = it.fade;
    if (!it.shape) { if (isArrow(it)) vector(it, thick); continue; }
    if (it.shape.equation || isSolid(it.shape)) continue;
    const { draw } = FLAT[it.shape.type] || {};
    if (draw) draw(plane, it.shape, { color: it.color, thick, m, go }); else plain(it, thick);
  }
  plane.fade = 1;
  drawEquations(plane, items, m);
}
