// The subject in space: the same rules as on the plane (see subject.js), drawn with engine/space.js.
// The columns of a 3x3 matrix are blue, orange and purple; the floor z = 0 plays the part of the grid.
import { T } from '../../engine/i18n.js';
import { blend, colors, css } from '../../engine/theme.js';
import { Space } from '../../engine/space.js';
import * as V from '../../engine/values.js';
import { imageBasis, kernelBasis } from './spaces.js';

const { triple } = V;
const O = [0, 0, 0], sum = (...all) => all.reduce(V.add), UNIT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** A point of the plane is a point of the floor. */
const lift = (p) => (p.length === 2 ? [...p, 0] : p);

export const fromColumns = (...v) => V.fromColumns(v.map(triple));
export const cross = (u, v) => { const [a, b, c] = triple(u), [d, e, f] = triple(v); return [b * f - c * e, c * d - a * f, a * e - b * d]; };
const unit = (v) => V.div(v, V.length(v) || 1);
/** Rotation about an axis by an angle, counterclockwise if the axis looks at you. */
export function spin(axis, angle) {
  if (!V.isNumber(angle) || !V.length(triple(axis))) throw new Error(T`Нужны ось и угол: spin((0, 0, 1), a)`);
  const n = unit(axis), c = Math.cos(angle);
  return fromColumns(...UNIT.map((e) => sum(V.mul(c, e), V.mul(Math.sin(angle), cross(n, e)), V.mul((1 - c) * V.dot(n, e), n))));
}
/** The nearest point to p where n x = d; a line on the plane, a plane in space. */
export function foot(p, n, d) {
  if (!V.isNumber(d) || !V.dot(n, n)) throw new Error(T`Нужны точка, нормаль и число: foot(p, n, d)`);
  return V.sub(p, V.mul((V.dot(n, p) - d) / V.dot(n, n), n));
}
/** The shortest segment between the lines p + t a and q + t b. */
export function bridge(p, a, q, b) {
  const between = V.sub(q, p), c = cross(a, b), n = V.dot(c, c);
  if (n < 1e-12 * V.dot(a, a) * V.dot(b, b)) return [p, V.sub(q, V.mul(V.dot(between, a) / V.dot(a, a), a))]; // parallel lines: any place will do
  return [V.add(p, V.mul(V.dot(cross(between, b), c) / n, a)), V.add(q, V.mul(V.dot(cross(between, a), c) / n, b))];
}

/** A ball of flat faces: [{ points, normal, center }], radius 1. */
const BALL = (() => {
  const rings = 7, sectors = 14, at = (i, j) => { const a = (Math.PI * i) / rings, b = (2 * Math.PI * j) / sectors; return [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]; };
  return Array.from({ length: rings * sectors }, (_, k) => {
    const i = Math.floor(k / sectors), j = k % sectors, all = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    const points = i === 0 ? [all[0], all[1], all[2]] : i === rings - 1 ? [all[0], all[1], all[3]] : all, center = V.div(sum(...points), points.length);
    return { points, center, normal: unit(cross(V.sub(points[1], points[0]), V.sub(points[2], points[0]))) };
  });
})();
const RADIUS = 1.5;
/** Normals of the ball moved by m. k = 0: the right ones, by the inverse transpose; k = 1: by m itself, as if they were ordinary arrows. */
const inverseTranspose = (m) => V.transpose(V.inverse(m));
export function movedNormal(m, n, k, back = inverseTranspose(m)) {
  const right = unit(V.mul(back, n));
  return k ? unit(V.add(V.mul(1 - k, right), V.mul(k, unit(V.mul(m, n))))) : right;
}
const square3 = (m) => { if (!V.isMatrix(m) || V.shapeOf(m) !== '3x3') throw new Error(T`Нужна матрица 3×3`); V.inverse(m); return m; };
/** Brightness of a face by Lambert: the cosine of the angle between its normal and the direction to the lamp, zero in the shadow. */
export const brightness = (n, l) => Math.max(0, V.dot(unit(n), unit(l)));
const shaded = (color, b) => css(blend(color, color, 0).map((x) => Math.min(255, x * (0.2 + 0.85 * b) + 70 * b ** 3)));
const sized = (a, size) => { if (!V.isMatrix(a) || V.shapeOf(a) !== size) throw new Error(T`Нужна матрица ${size.replace('x', '×')}`); return a; };
/** A subspace of space as a figure: a point, a line with beads, a plane. still: it does not travel with the matrices. */
export function subspace(basis, still) {
  const figure = [{ spots: [O], note: T`только ноль` }, { through: O, along: basis[0], beads: true, note: T`прямая` }, { span: basis, note: T`плоскость` }, { note: T`всё пространство` }][basis.length];
  return { solid: true, still, ...figure };
}
export const solidKernel = (a) => subspace(kernelBasis(a), false);
export const solidImage = (a) => subspace(imageBasis(a), true);
function planeText(n, d) {
  let text = '';
  n.forEach((x, k) => { const c = V.round(x, 2); if (c) text += `${text ? (c < 0 ? ' − ' : ' + ') : c < 0 ? '−' : ''}${Math.abs(c) === 1 ? '' : Math.abs(c)}${'xyz'[k]}`; });
  return `${text || '0'} = ${String(V.round(d, 2)).replace('-', '−')}`;
}
export const isSolid = (shape) => Boolean(shape && (shape.solid || (shape.points?.[0] ?? shape.through ?? shape.spots?.[0] ?? shape.orbit?.[0])?.length === 3));

const edgeColors = () => [colors.series[1], colors.series[0], colors.series[2]];

function drawBox(space, [a, b, c], { color, alpha = 0.14, width = 2 }) {
  const go = (i, j, k) => sum(V.mul(i, a), V.mul(j, b), V.mul(k, c));
  for (const k of [0, 1]) {
    space.face([go(0, 0, k), go(1, 0, k), go(1, 1, k), go(0, 1, k)], { color, alpha });
    space.face([go(0, k, 0), go(1, k, 0), go(1, k, 1), go(0, k, 1)], { color, alpha });
    space.face([go(k, 0, 0), go(k, 1, 0), go(k, 1, 1), go(k, 0, 1)], { color, alpha });
    for (const l of [0, 1]) { space.line([go(0, k, l), go(1, k, l)], { color, width }); space.line([go(k, 0, l), go(k, 1, l)], { color, width }); space.line([go(k, l, 0), go(k, l, 1)], { color, width }); }
  }
}
/** A piece of the plane of two arrows with the lines of their whole multiples. Dependent arrows give a line by themselves. */
function drawSpan(space, [a, b], reach, color) {
  const n = Math.max(1, Math.min(6, Math.round(reach / Math.max(V.length(a), V.length(b), 1e-9)))), go = (i, j) => V.add(V.mul(i, a), V.mul(j, b));
  space.face([go(-n, -n), go(n, -n), go(n, n), go(-n, n)], { color, alpha: 0.2 });
  for (let k = -n; k <= n; k++) for (const ends of [[go(-n, k), go(n, k)], [go(k, -n), go(k, n)]]) space.line(ends, { color, width: 1, alpha: 0.45 });
}
/** A square piece of the plane n x = d around its point nearest to the given one, with lines one step apart. */
function drawPlane(space, { plane: [normal, d, near] }, { color, size, m }) {
  if (Math.abs(V.det(m)) <= 1e-9 || V.length(normal) < 1e-9) return;
  const n = V.mul(inverseTranspose(m), normal); // a normal is not an arrow: it moves by the inverse transpose
  const at = foot(near, n, d), a = unit(Math.hypot(n[0], n[1]) > 1e-9 ? [-n[1], n[0], 0] : [1, 0, 0]), b = unit(cross(n, a)), r = Math.max(1, Math.round(0.75 * size)), go = (i, j) => sum(at, V.mul(i, a), V.mul(j, b));
  space.face([go(-r, -r), go(r, -r), go(r, r), go(-r, r)], { color, alpha: 0.2 });
  for (let k = -r; k <= r; k++) for (const ends of [[go(-r, k), go(r, k)], [go(k, -r), go(k, r)]]) space.line(ends, { color, width: 1, alpha: 0.35 });
}
/** The ball after m, lit from l. The body is convex, so the faces that look away are simply dropped. */
function drawGem(space, { gem: [l, m, k] }, { color }) {
  const back = inverseTranspose(m), lamp = unit(l);
  for (const { points, normal, center } of BALL) {
    const right = movedNormal(m, normal, 0, back);
    if (V.dot(right, V.mul(m, center)) * space.near(right) <= 0) continue;
    space.solidFace(points.map((p) => V.mul(RADIUS, V.mul(m, p))), shaded(color, brightness(k ? movedNormal(m, normal, k, back) : right, lamp)));
  }
}
function drawNeedles(space, { needles: [m, k] }, { color }) {
  const back = inverseTranspose(m);
  BALL.forEach(({ center, normal }, i) => {
    if (i % 2 || space.near(movedNormal(m, normal, 0, back)) <= 0) return; // every other one is enough, and those behind would show through
    const from = V.mul(RADIUS, V.mul(m, center));
    space.arrow(from, V.add(from, V.mul(0.7, movedNormal(m, normal, k, back))), { color, width: 1.8 });
  });
}
/** The surface z = x S x over a square, as a net: it is seen through, and nothing has to be cut. */
function drawBowl(space, { bowl: s }, { color, thick }) {
  const reach = 1.6, n = 10, m = 20, z = (x, y) => [x, y, s.m[0][0] * x * x + (s.m[0][1] + s.m[1][0]) * x * y + s.m[1][1] * y * y];
  for (let k = -n; k <= n; k += 2) for (const swap of [false, true]) {
    const path = Array.from({ length: m + 1 }, (_, j) => { const u = (reach * k) / n, v = reach * ((2 * j) / m - 1); return swap ? z(u, v) : z(v, u); });
    space.path(path, { color, width: (k ? 1.3 : 2.6) * thick, alpha: k ? 0.7 : 1 });
  }
}
/** The plane laid into space by a 3x2 matrix: the image of its grid. */
function drawSheet(space, { sheet: a }, { size }) {
  const [blue, orange] = edgeColors(), [p, q] = V.columns(a), n = Math.max(1, Math.min(6, Math.round(size / Math.max(V.length(p), V.length(q), 1e-9)))), go = (i, j) => V.add(V.mul(i, p), V.mul(j, q));
  space.face([go(-n, -n), go(n, -n), go(n, n), go(-n, n)], { color: colors.series[3], alpha: 0.12 });
  for (let k = -n; k <= n; k++) { space.line([go(-n, k), go(n, k)], { color: blue, width: k ? 1.2 : 2, alpha: 0.7 }); space.line([go(k, -n), go(k, n)], { color: orange, width: k ? 1.2 : 2, alpha: 0.7 }); }
  space.arrow(O, p, { color: blue, width: 3.5 }); space.arrow(O, q, { color: orange, width: 3.5 });
}
/** A cube over the floor, its image under a 2x3 matrix laid on the floor, and threads from the corners to their images. */
function drawShade(space, { shade: a }, { color }) {
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k & 1, (k >> 1) & 1, 1 + ((k >> 2) & 1)].map((x) => 1.2 * x)), down = corners.map((p) => [...V.mul(a, p), 0]);
  corners.forEach((p, k) => {
    for (const bit of [1, 2, 4]) if (!(k & bit)) { space.line([p, corners[k | bit]], { color, width: 2.2 }); space.line([down[k], down[k | bit]], { color: colors.ink, width: 2 }); }
    space.line([p, down[k]], { color: colors.axis, width: 1.2, dash: [3, 4] });
  });
  for (const face of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) { space.face(face.map((k) => corners[k]), { color, alpha: 0.12 }); space.face(face.map((k) => down[k]), { color: colors.ink, alpha: 0.1 }); }
}
/** The parallelogram of two arrows. */
function drawTile(space, { tile }, { color, thick, go }) {
  const [a, b] = tile.map(go), around = [O, a, V.add(a, b), b];
  space.face(around, { color, alpha: 0.3 }); space.path([...around, O], { color, width: 2 * thick });
}
/** Points with whole coordinates along three arrows; closer ones are larger. */
function drawLattice(space, { lattice }, { color, size, go }) {
  const arrows = lattice.map(go), steps = [-2, -1, 0, 1, 2];
  for (const i of steps) for (const j of steps) for (const k of steps) {
    const p = sum(...[i, j, k].map((x, l) => V.mul(x, arrows[l])));
    space.dot(p, 3.2 * Math.max(0.5, Math.min(1.6, 1 + (0.35 * space.near(p)) / size)), color);
  }
}

/** Figures of space. stand(space, shape, now) paints them, now is { color, thick, size, m, go } as in flat.js; size is half of the visible part. */
export const solidShapes = {
  box: { args: 3, stand(space, { box }, { color, thick, go }) { drawBox(space, box.map(go), { color, width: 2 * thick }); }, make: (v) => ({ solid: true, box: v.map(triple), note: T`объём ${V.show(Math.abs(V.det(fromColumns(...v))), 4)}` }) },
  span: { args: 2, make: (v) => ({ solid: true, span: v.map(triple) }) },
  lattice: { args: 3, stand: drawLattice, make: (v) => ({ solid: true, lattice: v.map(triple) }) },
  tile: { args: 2, stand: drawTile, make: (v) => ({ solid: true, tile: v.map(triple), note: T`площадь ${V.show(V.length(cross(...v)), 4)}` }) },
  plane: { args: [2, 3], stand: drawPlane, make: ([n, d, near = O]) => { triple(near); if (!V.isNumber(d) || !triple(n)) throw new Error(T`Нужны нормаль и число: plane(n, d)`); return { solid: true, fixed: true, plane: [n, d, near], note: planeText(n, d) + (V.length(n) > 1e-9 ? '' : `: ${Math.abs(d) < 1e-9 ? T`подходит любая точка` : T`таких точек нет`}`) }; } },
  sheet: { args: 1, stand: drawSheet, make: ([a]) => ({ solid: true, sheet: sized(a, '3x2') }) },
  shade: { args: 1, stand: drawShade, make: ([a]) => ({ solid: true, shade: sized(a, '2x3') }) },
  bridge: { args: 4, make: (v) => { const ends = bridge(...v.map(triple)); return { points: ends, note: T`длина ${V.show(V.length(V.sub(...ends)), 4)}` }; } },
  bowl: { args: 1, stand: drawBowl, make: ([s]) => ({ solid: true, bowl: sized(s, '2x2') }) },
  gem: { args: [1, 3], stand: drawGem, make: ([l, m = V.identity(3), k = 0]) => ({ solid: true, gem: [triple(l), square3(m), k] }) },
  needles: { args: [0, 2], stand: drawNeedles, make: ([m = V.identity(3), k = 0]) => ({ solid: true, needles: [square3(m), k] }) },
};

/** An arrow from zero with a thread to the floor: without it one cannot tell a far point from a high one. */
function drawVector(space, v, style, name) {
  space.arrow(O, v, style);
  if (Math.abs(v[2]) > 1e-9) { space.line([v, [v[0], v[1], 0]], { color: colors.axis, width: 1.2, dash: [3, 4] }); space.dot([v[0], v[1], 0], 2.5, colors.axis); }
  if (name) space.tag(name, v);
}

/** A figure given by its geometry, see the top of flat.js; span: two arrows of a plane through zero. */
function drawPlain(space, shape, { color, thick, size, go: move }) {
  const { points, arrow, closed, through, along, beads, spots, named, span, orbit, still } = shape, go = still ? lift : move, style = { color, width: 2.5 * thick };
  for (const p of spots || []) { const at = go(p); space.dot(at, 5.5 * thick, color); if (named) space.tag(V.show(at.map((x) => V.round(x, 2))), at, undefined, 12, 16); }
  if (orbit) { const path = orbit.map(go); space.path(path, { color, width: 1.4 * thick, alpha: 0.6 }); path.forEach((p, k) => space.dot(p, k ? 3.6 : 5.5, color)); }
  if (span) drawSpan(space, span.map(go), size, color);
  if (points) { const all = points.map(go); if (arrow) space.arrow(all[0], all[1], style); else space.path(closed ? [...all, all[0]] : all, style); }
  if (!through) return;
  if (beads && !still) { // a finite piece: under a singular matrix it is seen to fall together
    const reach = 1.6 * size, at = (t) => go(V.add(through, V.mul(t, unit(along))));
    space.line([at(-reach), at(reach)], style);
    for (let k = -Math.floor(reach); k <= reach; k++) space.dot(at(k), 4.2, color);
    return;
  }
  const p = go(through), d = unit(go(along));
  space.line([-1.6, 1.6].map((k) => V.add(p, V.mul(k * size, d))), style);
}

/**
 * Space with everything in it. maps: visible 3x3 matrices; m: where they have brought space by now; name: of their product, for the arrows
 * that travel; axes: names of the axes.
 */
export function drawSolid(plane, { items, maps, m, turn, size, options, name = '', axes = ['x', 'y', 'z'] }) {
  const space = new Space(plane, turn), go = (p) => V.mul(m, lift(p)), n = Math.max(2, Math.min(8, Math.round(size))), moves = !V.same(m, V.identity(3), 1e-9), colored = maps.length > 0;
  if (options.grid) {
    const [blue, orange] = colored ? edgeColors() : [colors.grid, colors.grid], look = colored ? { width: 1.2, alpha: 0.55 } : { width: 1, alpha: 1 };
    for (let k = -n; k <= n; k++) { space.line([go([-n, k]), go([n, k])], { ...look, color: blue }); space.line([go([k, -n]), go([k, n])], { ...look, color: orange }); }
  }
  UNIT.forEach((e, k) => { space.line([V.mul(-n, e), V.mul(n, e)], { color: colors.axis, width: 1.2 }); space.tag(axes[k], V.mul(n, e), colors.label, 6, -8); });
  if (options.cell) { const cell = V.columns(m), volume = V.det(m); drawBox(space, cell, { color: colors.series[volume < 0 ? 5 : 3], width: 1.5 }); space.tag(V.show(+volume.toFixed(3), 3), V.mul(0.5, sum(...cell)), colors.ink, -10, 0); }
  if (colored) V.columns(m).forEach((column, k) => space.arrow(O, column, { color: edgeColors()[k], width: 3.5 }));

  for (const it of items) {
    const { color, shape } = it, thick = 1 + 0.6 * it.mark;
    space.fade = it.fade;
    if (shape) { (solidShapes[shape.type]?.stand || drawPlain)(space, shape, { color, thick, size, m, go }); continue; }
    if (!V.isVector(it.value) || it.value.length > 3) continue;
    const typed = it.kind === 'point', v = lift(it.value);
    if (typed && moves && options.ghosts) space.arrow(O, v, { color: colors.axis, width: 1.8, dash: [5, 5] });
    drawVector(space, typed ? go(v) : v, { color, width: (typed ? 3 : 2.4) * thick }, typed && moves ? `${name} ${it.name}` : it.name);
  }
  space.fade = 1;
  space.render();
}
