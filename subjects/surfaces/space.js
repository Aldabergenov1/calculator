// Vectors, planes and lines in space, without a land. draw() paints a figure as it is seen from above, on the main plane;
// stand() paints it in the panel, there `now` has also
//   look(p)     a point of space -> [right, up, depth];  at(p) the same without the depth
//   reach       half of the visible part of space
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { show, triple } from '../../engine/values.js';
import { add, body, cross, ink, size, unit } from './vector.js';

const O = [0, 0, 0], flat = ([x, y]) => [x, y];
const fromAbove = (arg, v) => ({ arg, parts: [0, 1], at: flat(v), value: (z) => z }); // dragged on the plane, the height stays
const nameOf = ({ ast: { args: [arg] } }) => (arg.k === 'name' ? arg.name : '');

/** A square piece of the plane through `from` across `normal`. */
function patch({ normal, from }, half) {
  const n = unit(normal), a = unit(cross(n, Math.abs(n[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1])), b = cross(n, a);
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => add(add(from, a, s * half), b, t * half));
}
function polygon(plane, points, color, alpha) {
  plane.line(points, { closed: true, fill: color, width: 0, alpha });
  plane.line(points, { closed: true, color, width: 1.5 });
}

export const SPACE = { // arrows lie above what they span
  product: { // parallelogram and the vector product
    args: 2, color: body, make: ([u, v]) => ({ space: true, u: triple(u), v: triple(v), normal: cross(u, v) }),
    describe: ({ normal }) => T`произведение ${show(normal, 4)}, площадь ${show(size(normal), 4)}`,
    draw(plane, { u, v, normal }) { plane.line([O, u, add(u, v), v].map(flat), { closed: true, fill: body(), color: body(), width: 1.5, alpha: 0.35 }); plane.arrow([0, 0], flat(normal), { color: ink(), width: 2.5 }); },
    stand(plane, { u, v, normal }, { at }) { polygon(plane, [O, u, add(u, v), v].map(at), body(), 0.35); plane.arrow(at(O), at(normal), { color: ink(), width: 3.5 }); },
  },
  plane: { // through p across n
    args: 2, color: () => colors.series[3], make: ([n, p]) => { if (!size(triple(n))) throw new Error(T`Нормаль не может быть нулевой`); return { space: true, normal: n, from: triple(p) }; },
    describe: ({ normal: n, from: p }) => T`${show(n, 4)} · (x, y, z) = ${show(n[0] * p[0] + n[1] * p[1] + n[2] * p[2], 4)}`,
    draw(plane, { from, normal }) { plane.arrow(flat(from), flat(add(from, normal)), { color: ink(), width: 2.5 }); },
    stand(plane, shape, { item, at, reach }) { polygon(plane, patch(shape, 0.75 * reach).map(at), item.color, 0.3); plane.arrow(at(shape.from), at(add(shape.from, shape.normal)), { color: ink(), width: 3 }); },
  },
  line: { // through p along d
    args: 2, make: ([p, d]) => { if (!size(triple(d))) throw new Error(T`Направление не может быть нулевым`); return { space: true, from: triple(p), along: d }; },
    draw(plane, { from, along }, { item }) { plane.line([-100, 100].map((k) => flat(add(from, unit(along), k))), { color: item.color, width: 2.5 }); },
    stand(plane, { from, along }, { item: { color }, at, reach }) {
      plane.line([-3, 3].map((k) => at(add(from, unit(along), k * reach))), { color, width: 2.5 });
      plane.arrow(at(from), at(add(from, along)), { color, width: 3.5 }); plane.dot(at(from), 5, color);
    },
  },
  arrow: {
    args: 1, make: ([v]) => ({ space: true, tip: triple(v), handles: [fromAbove(0, v)] }),
    describe: ({ tip }) => T`длина ${show(size(tip), 4)}`,
    draw(plane, { tip }, { item }) { plane.arrow([0, 0], flat(tip), { color: item.color, width: 3 }); if (nameOf(item)) plane.tag(nameOf(item), flat(tip)); },
    stand(plane, { tip }, { item, at }) {
      plane.line([O, [tip[0], tip[1], 0], tip].map(at), { color: item.color, width: 1.2, dash: [4, 5] }); // the shadow on the floor and the height
      plane.arrow(at(O), at(tip), { color: item.color, width: 3.5 });
      if (nameOf(item)) plane.tag(nameOf(item), at(tip));
    },
  },
};

/** The floor z = 0 and three axes. */
export function drawFrame(plane, at, reach) {
  const n = Math.floor(reach);
  for (let k = -n; k <= n; k++) for (const [a, b] of [[[k, -n, 0], [k, n, 0]], [[-n, k, 0], [n, k, 0]]]) plane.line([at(a), at(b)], { color: colors.grid, width: 1 });
  ['x', 'y', 'z'].forEach((name, k) => {
    const tip = [0, 0, 0], back = k === 2 ? 0.45 : 1;
    tip[k] = 0.92 * reach;
    plane.line([at(tip.map((x) => -x * back)), at(tip)], { color: colors.axis, width: 1.4 }); plane.tag(name, at(tip), 4, -8, colors.label);
  });
}
