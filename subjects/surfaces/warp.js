// Maps of the plane into itself, g(x, y) = (…, …): the bent grid, the Jacobian matrix as columns, a small cell and its image.
import { T } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { det, fromColumns, isVector, number, pair, show } from '../../engine/values.js';
import { derivative } from '../../engine/scene.js';
import { niceStep } from '../../engine/plane.js';
import { BIND, between, body, rate, walk } from './vector.js';

/** Does the function give a point of the plane? */
export const isMap = (g) => { try { const v = g(0.37, 0.61); return isVector(v) && v.length === 2; } catch { return false; } };
const map = (g) => { if (!isMap(g)) throw new Error(T`Нужно отображение плоскости: g(x, y) = (x + y, x y)`); return g; };

/** The matrix whose columns are the derivatives of g in x and in y. */
export function jacobian(g, p) {
  const [x, y] = pair(p);
  return fromColumns([derivative((u) => pair(g(u, y)), x), derivative((u) => pair(g(x, u)), y)]);
}

const kinds = () => [colors.series[1], colors.label]; // lines x = const and y = const
const known = (p) => (p.every(Number.isFinite) ? p : null);

/** Lines of the grid with the step d: [points, kind]. */
function lines([a, b, c, e], dx, dy) {
  const all = [], start = (from, d) => Math.ceil(from / d - 1e-9);
  for (let k = start(a, dx); k * dx <= b + 1e-9; k++) all.push([walk([k * dx, c], [k * dx, e]), 0]);
  for (let k = start(c, dy); k * dy <= e + 1e-9; k++) all.push([walk([a, k * dy], [b, k * dy]), 1]);
  return all;
}
/** A rectangle is divided into 12 parts, the plane into halves of a unit. */
function gridOf(plane, region) {
  if (region) { const [a, b, c, d] = region, shift = lines([0, b - a, 0, d - c], (b - a) / 12, (d - c) / 12); return shift.map(([ps, kind]) => [ps.map(([x, y]) => [x + a, y + c]), kind]); }
  const d = plane.view.scale * Math.min(plane.w, plane.h) > 14 ? Math.max(1, niceStep(plane.view.scale, 25)) : 0.5; // far away the lines would merge
  return lines(plane.bounds.map((v) => Math.sign(v) * Math.ceil(Math.abs(v))), d, d);
}
const paintGrid = (plane, grid, to = (p) => p) => { for (const [ps, kind] of grid) plane.line(ps.map((p) => known(to(p))), { color: kinds()[kind], width: 1.3, alpha: 0.75 }); };
const box = ([x, y], w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], square = (p, h) => box(p, h, h);
const edge = (corners, n = 16) => corners.flatMap((p, k) => walk(p, corners[(k + 1) % 4], n));
/** Cells grow and get deeper together: at s = 0 they are all alike. */
const paintTiles = (plane, { map: g, cells, sides, most }, s) => { for (const { corner, growth } of cells) { const rim = edge(box(corner, ...sides), 5).map((p) => known(s ? between(p, g(...p), s) : p)); if (rim.every(Boolean)) { plane.line(rim, { closed: true, fill: colors.series[1], color: colors.series[1], width: 0, alpha: 0.12 + 0.68 * (s * (growth / most) + (1 - s) * 0.3) }); plane.line(rim, { closed: true, color: colors.ink, width: 0.9, alpha: 0.7 }); } } };

/** Part of the way of every point to its image. While a glass is being turned the plane stays bent. */
const share = ({ items, s }) => (ofType(items, 'lens').length ? 1 : s);

export const WARP = {
  functions: { jacobian: { args: 2, bind: BIND, f: (g, p) => jacobian(map(g), p) } },
  shapes: { // before() paints a figure in the panel where the plane has not moved yet
    warp: { // the grid of the plane or, with four numbers, of the rectangle a < x < b, c < y < d
      args: [1, 5], bind: BIND, color: body,
      make: ([g, ...region]) => { if (region.length && region.length !== 4) throw new Error(T`Прямоугольник задают четыре числа: warp(g, 0, 1, 0, 2)`); return { map: map(g), region: region.length ? region.map(number) : null }; },
      draw(plane, { map: g, region }, now) { const s = share(now); paintGrid(plane, gridOf(plane, region), (p) => between(p, g(...p), s)); },
      before(plane, { region }) { paintGrid(plane, gridOf(plane, region)); },
    },
    tiles: { // the same rectangle in 10 x 10 cells, the deeper the blue, the more a cell has grown
      args: 5, bind: BIND, color: body,
      make: ([g, ...region]) => {
        const [a, b, c, d] = region.map(number), n = 10, [p, q] = [(b - a) / n, (d - c) / n], cells = [];
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const corner = [a + i * p, c + j * q]; cells.push({ corner, growth: Math.abs(det(jacobian(map(g), [corner[0] + p / 2, corner[1] + q / 2]))) }); }
        return { map: g, region, cells, sides: [p, q], most: Math.max(...cells.map((x) => x.growth)) || 1, area: cells.reduce((s, x) => s + x.growth * p * q, 0) };
      },
      describe: ({ area }) => T`площадь образа ${show(area, 4)}`,
      draw(plane, shape, now) { paintTiles(plane, shape, share(now)); },
      before(plane, shape) { paintTiles(plane, shape, 0); },
    },
    cell: { // the square with the corner p, its image and the parallelogram that the matrix makes of it
      args: [2, 3], bind: BIND, color: rate, make: ([g, p, side = 1]) => { const matrix = jacobian(map(g), p); return { map: g, at: p, side: number(side), matrix, det: det(matrix) }; },
      describe: ({ matrix, det: d }) => T`матрица ${show(matrix, 3)}, определитель ${show(d, 4)}`,
      draw(plane, { map: g, at, side, matrix: { m } }, now) {
        const s = share(now), from = between(at, g(...at), s), column = (j) => [0, 1].map((i) => from[i] + side * ((1 - s) * (i === j) + s * m[i][j]));
        const [u, v] = [column(0), column(1)], far = [0, 1].map((i) => u[i] + v[i] - from[i]);
        plane.line([at, from], { color: colors.ink, width: 1.2, dash: [4, 5], alpha: 0.7 }); // where the corner has gone
        plane.line(edge(square(at, side)).map((p) => known(between(p, g(...p), s))), { closed: true, fill: body(), color: body(), width: 2, alpha: 0.5 });
        plane.line([from, u, far, v], { closed: true, color: rate(), width: 1.6, dash: [6, 4] });
        for (const to of [u, v]) plane.arrow(from, to, { color: rate(), width: 3.2 });
        plane.dot(from, 4.5, rate());
      },
      before(plane, { at, side }) {
        plane.line(square(at, side), { closed: true, fill: body(), color: body(), width: 2, alpha: 0.5 });
        for (const [dx, dy] of [[side, 0], [0, side]]) plane.arrow(at, [at[0] + dx, at[1] + dy], { color: rate(), width: 3 });
      },
    },
  },
};

/** Under the glass there is a finer grid around p. Its step follows the magnification, so only the bends disappear. */
export function drawWarpNear(glass, { map: g, from }) {
  const half = (glass.w / 2) * glass.view.scale, cols = jacobian(g, from).m, d = (0.32 * half) / (Math.max(Math.hypot(cols[0][0], cols[1][0]), Math.hypot(cols[0][1], cols[1][1])) || 1);
  const grid = lines([-12 * d, 12 * d, -12 * d, 12 * d], d, d);
  paintGrid(glass, grid.map(([ps, kind]) => [ps.map(([x, y]) => [x + from[0], y + from[1]]), kind]), (p) => g(...p));
}

export const sourcePanel = {
  label: 'До', title: 'Плоскость до отображения', when: (items) => items.some((it) => it.shape?.map),
  draw(plane, now) {
    const { items, view } = now, shapes = ofType(items, ...Object.keys(WARP.shapes)), region = shapes.find((x) => x.region)?.region;
    if (!shapes.length) return { empty: T`Напиши warp(g), и здесь появится плоскость до отображения.` };
    const [a, b, c, d] = region ?? [view.x - view.size, view.x + view.size, view.y - view.size, view.y + view.size];
    plane.view = { x: (a + b) / 2, y: (c + d) / 2, scale: Math.max((b - a) / plane.w, (d - c) / plane.h) * (region ? 1.3 : 1) };
    plane.axes({ grid: false });
    paint(plane, WARP.shapes, now, 'before');
    for (const it of items) if (it.kind === 'point' && it.value.length === 2) { plane.dot(it.value, 5.5, it.color); plane.tag(it.name, it.value); }
    return { title: T`До отображения` };
  },
};
