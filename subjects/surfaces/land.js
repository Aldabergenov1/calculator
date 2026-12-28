// Figures that stand on a land f(x, y): slopes, level lines, cuts, paths, the tangent plane.
// draw() paints a figure on the map. lift() paints it on the surface in the second plane, there `now` has also
//   f           the land that is shown; a figure of another function is not on it
//   region      [x0, x1, y0, y1], the visible square; inside(p) is p in it; half: half of its side
//   look(p3)    a point of space -> the plane;  over(p) the point of the land above p
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { derivative } from '../../engine/scene.js';
import { colors } from '../../engine/theme.js';
import { isVector, number, pair, show } from '../../engine/values.js';
import { climbFrom, gradientAt, levelLine, mainRange, sample } from './terrain.js';
import { drawGlass, drawLandNear, levelStepOn, strokes } from './relief.js';
import { drawWarpNear, isMap } from './warp.js';
import { BIND, add, compass, direction, ink, rate, size, walk } from './vector.js';

/** At a crease or at the tip of a cone the slopes ahead and behind stay different however small the step is. */
function flat(f, [x, y]) {
  const unit = Math.max(1, Math.abs(x), Math.abs(y)), bend = ([a, b], h) => Math.abs(f(x + h * a, y + h * b) - 2 * f(x, y) + f(x - h * a, y - h * b)) / h;
  for (const way of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const [far, near] = [1e-4, 1e-5].map((h) => bend(way, h * unit));
    if (near > 1e-3 && near > 0.5 * far) throw new Error(T`Касательной плоскости нет: в этой точке излом`);
  }
}

/** Gradient at a point where the function has a value. */
function slopes(f, p) {
  const g = gradientAt(f, pair(p));
  if (![f(...p), ...g].every(Number.isFinite)) throw new Error(T`В этой точке функция не определена`);
  return g;
}
/** Slope along the direction with the angle a. */
const slopeAlong = (g, a) => g[0] * Math.cos(a) + g[1] * Math.sin(a);
const samples = ({ from, to }, n = 160) => Array.from({ length: n + 1 }, (_, k) => from + ((to - from) * k) / n);

/** Level line f = c across the whole plane. */
const levelOn = (plane, f, c) => levelLine(sample(f, plane.bounds, Math.ceil(plane.w / 6), Math.ceil(plane.h / 6)), c);
const drawLevel = (plane, { f, height }) => strokes(plane, levelOn(plane, f, height), { color: ink(), width: 2.8 });
/** On the surface a level lies at its height; a condition g = c on another function goes over the land. */
function liftLevel(plane, { f: g, height }, { f, region, look, over }) {
  const pieces = levelLine(sample(g, region, 60, 60), height), own = g === f;
  strokes(plane, pieces.map((piece) => piece.map((p) => (own ? look([...p, height]) : over(p)))), { color: ink(), width: own ? 2.5 : 3 });
}
/** An arrow on the surface: v on the map, rise along it. */
const rise = (plane, { f, look, over }, p, v, up, style) => plane.arrow(over(p), look([...add(p, v), f(...p) + up]), style);

/** The part of a way that lies on the visible land. */
const visibleWay = (shape, { f, inside }) => samples(shape, 240).map(shape.way).filter((p) => inside(p) && Number.isFinite(f(...p)));

// trail((t, t^2), f, -1, 1): a path on the map and the height along it; on a ride a point runs along the same path
const path = {
  args: 4, bind: ['t', 's'], functions: 2, color: ink,
  make: ([way, f, from, to]) => { pair(way(number(from))); number(to); return { f, way, height: (t) => f(...way(t)), from, to }; },
  draw(plane, shape) { plane.line(samples(shape).map(shape.way), { color: ink(), width: 3 }); },
  lift(plane, shape, now) { if (shape.f === now.f) plane.line(visibleWay(shape, now).map(now.over), { color: ink(), width: 3 }); },
};
/** The point of a ride at the moment s: its place, velocity on the map, the gradient under it and how fast the height changes. */
function rider({ way, f, from, to }, s) {
  const t = from + (to - from) * s, at = way(t), velocity = derivative(way, t), gradient = gradientAt(f, at);
  return { t, at, velocity, gradient, rate: velocity[0] * gradient[0] + velocity[1] * gradient[1] };
}

export const LAND = {
  functions: {
    grad: { args: 2, bind: BIND, f: slopes }, // grad(f, p) = (df/dx, df/dy)
    height: { args: 2, bind: BIND, f: (f, p) => f(...pair(p)) }, // f at a point that has a name
    slope: { args: 3, bind: BIND, f: (f, p, a) => slopeAlong(slopes(f, p), number(a)) }, // along the direction with the angle a
    implicit: { args: 2, bind: BIND, f: (f, p) => { const [a, b] = slopes(f, p); if (Math.abs(b) <= 1e-9 * Math.max(1, Math.abs(a))) throw new Error(T`Касательная вертикальна, наклона нет`); return -a / b; } }, // slope of the level line through p
  },
  shapes: {
    level: { // the line f = c or the one through the point
      args: 2, bind: BIND, color: ink, make: ([f, c]) => ({ f, height: isVector(c) ? f(...pair(c)) : c }),
      describe: ({ height }) => T`высота ${show(height, 4)}`, draw: drawLevel, lift: liftLevel,
    },
    water: { args: 2, bind: BIND, color: () => colors.label, make: ([f, h]) => ({ f, height: number(h) }), draw: drawLevel, lift(plane, shape, now) { if (shape.f === now.f) liftLevel(plane, shape, now); } }, // everything below h is flooded
    segment: {
      args: 2, make: (ends) => ({ points: ends.map(pair) }),
      draw(plane, { points }, { item }) { plane.line(points, { color: item.color }); },
      lift(plane, { points: [a, b] }, { item, inside, over }) { plane.line(walk(a, b).map((p) => (inside(p) ? over(p) : null)), { color: item.color }); },
    },
    climb: { // the steepest path up
      args: 2, bind: BIND, color: rate, make: ([f, p]) => { slopes(f, p); return { f, from: p }; },
      draw(plane, { f, from }) { plane.line(climbFrom(f, from, 3 * plane.view.scale), { color: rate(), width: 3.5 }); },
      lift(plane, { f: g, from }, { f, half, inside, over }) { if (g === f) plane.line(climbFrom(f, from, half / 150).map((p) => (inside(p) ? over(p) : null)), { color: rate(), width: 3.5 }); },
    },
    slice: { // a vertical cut through p in the direction with the angle a
      args: 3, bind: BIND, color: ink,
      make: ([f, p, a]) => {
        const u = direction(number(a)), way = (t) => add(p, u, t);
        const slope = Number.isFinite(f(...pair(p))) ? slopeAlong(slopes(f, p), a) : null; // the point itself may be missing
        return { f, at: p, slope, way, height: (t) => f(...way(t)) };
      },
      describe: ({ slope }) => (slope === null ? [] : T`наклон ${show(slope, 4)}`),
      draw(plane, { way, at }) { plane.line([way(-100), way(100)], { color: ink(), width: 2.2, dash: [9, 6] }); plane.dot(at, 4.5, ink()); },
      lift(plane, shape, now) {
        const { f, half, low, look, over } = now;
        if (shape.f !== f) return;
        const points = visibleWay({ ...shape, from: -3 * half, to: 3 * half }, now);
        if (points.length > 1) plane.line([...points.map(over), look([...points.at(-1), low]), look([...points[0], low])], { closed: true, fill: rate(), width: 0, alpha: 0.22 });
        plane.line(points.map(over), { color: ink(), width: 3 });
      },
    },
    trail: path,
    ride: {
      ...path,
      draw(plane, shape, now) {
        const { at, velocity, gradient } = rider(shape, now.s);
        path.draw(plane, shape);
        strokes(plane, levelOn(plane, shape.f, shape.f(...at)), { color: ink(), width: 1.4 }); // the level line the point is crossing now
        plane.arrow(at, add(at, gradient), { color: rate(), width: 3.5 }); plane.arrow(at, add(at, velocity), { color: ink(), width: 3.5 }); plane.dot(at, 6, rate());
      },
      lift(plane, shape, now) {
        if (shape.f !== now.f) return;
        const { at, velocity, rate: up } = rider(shape, now.s);
        path.lift(plane, shape, now);
        rise(plane, now, at, velocity, up, { color: ink(), width: 3 }); plane.dot(now.over(at), 6, rate());
      },
    },
    tangent: { // the tangent plane
      args: 2, bind: BIND, color: rate, make: ([f, p]) => { flat(f, pair(p)); return { f, at: p, height: f(...p), vector: slopes(f, p) }; },
      describe({ at, height, vector }) {
        const term = (c, name, a) => `${c < 0 ? '−' : '+'} ${show(Math.abs(c), 4)}(${name} ${a < 0 ? '+' : '−'} ${show(Math.abs(a), 4)})`;
        return `z = ${show(height, 4)} ${term(vector[0], 'x', at[0])} ${term(vector[1], 'y', at[1])}`;
      },
      draw(plane, { at, height, vector }) { // its level lines at the heights of the map: straight, parallel, at equal distances
        const steep = size(vector), half = 0.35 * plane.view.scale * Math.min(plane.w, plane.h), step = levelStepOn(plane);
        if (steep > 1e-9) {
          const across = [-vector[1] / steep, vector[0] / steep], first = Math.ceil((height - steep * half) / step), last = Math.min(first + 24, (height + steep * half) / step);
          for (let k = first; k <= last; k++) { const c = add(at, vector, (k * step - height) / steep ** 2); plane.line([add(c, across, -half), add(c, across, half)], { color: rate(), width: 2.2 }); }
        }
        plane.dot(at, 5, rate());
      },
      lift(plane, { f: g, at, height, vector }, { f, half, look, over }) {
        if (g !== f) return;
        const r = 0.42 * half, corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => look([at[0] + a * r, at[1] + b * r, height + vector[0] * a * r + vector[1] * b * r]));
        plane.line(corners, { closed: true, fill: rate(), width: 0, alpha: 0.4 }); plane.line(corners, { closed: true, color: rate(), width: 2 }); plane.dot(over(at), 5, rate());
      },
    },
    gradient: {
      args: 2, bind: BIND, color: rate, make: ([f, p]) => { const vector = slopes(f, p); flat(f, p); return { f, at: p, vector }; },
      describe: ({ vector }) => T`${show(vector, 4)}, крутизна ${show(size(vector), 4)}`,
      draw(plane, { at, vector }) { plane.arrow(at, add(at, vector), { color: rate(), width: 3.5 }); },
      lift(plane, { f, at, vector }, now) { if (f === now.f) { rise(plane, now, at, vector, size(vector) ** 2, { color: rate(), width: 3.5 }); plane.dot(now.over(at), 5, rate()); } },
    },
    along: { // a unit step from p at the angle a
      args: 3, bind: BIND, color: ink, make: ([f, p, a]) => { const vector = slopes(f, p); return { f, at: p, angle: number(a), vector, slope: slopeAlong(vector, a), handles: [compass(2, p, a)] }; },
      describe: ({ slope }) => T`наклон ${show(slope, 4)}`,
      draw(plane, { at, angle }) { plane.arrow(at, add(at, direction(angle)), { color: ink(), width: 3 }); },
      lift(plane, { f, at, angle, slope }, now) { if (f === now.f) { rise(plane, now, at, direction(angle), slope, { color: ink(), width: 3 }); plane.dot(now.over(at), 5, ink()); } },
    },
    lens: { // a glass over the map that magnifies more and more while s grows
      args: [2, 3], bind: BIND, color: ink,
      make: ([f, p, power = 40]) => { const most = Math.max(1, number(power)); if (isMap(f)) return { map: f, from: pair(p), at: f(...p), power: most }; slopes(f, p); return { f, at: p, power: most }; },
      over(plane, lens, { s, options }) { drawGlass(plane, lens.at, lens.power ** s, (glass) => { if (lens.map) drawWarpNear(glass, lens); else drawLandNear(glass, lens.f, options); }); },
    },
  },
};

// ---------- panels ----------

/** Values g(a) for all directions a from 0 to 2π as a graph; the current one is a thick vertical line. */
function drawRound(plane, g, angle, most, color) {
  const scale = 7.2 / plane.w;
  plane.view = { x: Math.PI + 0.1, y: 0, scale, tall: (0.36 * plane.h * scale) / (most || 1) };
  plane.axes();
  plane.line(walk([0], [2 * Math.PI], 120).map(([a]) => [a, g(a)]), { color, width: 3 });
  plane.line([[angle, 0], [angle, g(angle)]], { color: ink(), width: 3.5 });
  plane.dot([angle, g(angle)], 5.5, ink());
}
export const roundPanel = {
  label: 'По кругу', title: 'Наклон или изгиб во всех направлениях из одной точки', when: (items) => ofType(items, 'along', 'bend').length > 0,
  draw(plane, { items }) {
    const [bend] = ofType(items, 'bend'), [step] = ofType(items, 'along');
    if (bend) { // its greatest and least values stand at a right angle
      const zs = walk([0], [2 * Math.PI], 120).map(([a]) => bend.along(a));
      drawRound(plane, bend.along, bend.angle, Math.max(...zs.map(Math.abs)), colors.series[2]);
      return { title: T`Изгиб ${show(bend.curve, 3)}, от ${show(Math.min(...zs), 3)} до ${show(Math.max(...zs), 3)}` };
    }
    if (!step) return { empty: T`Напиши along(f, p, a), и здесь появится наклон во всех направлениях.` };
    const { vector, angle, slope } = step, most = size(vector), best = (Math.atan2(vector[1], vector[0]) + 2 * Math.PI) % (2 * Math.PI);
    drawRound(plane, (a) => slopeAlong(vector, a), angle, most, rate());
    plane.line([[best, plane.bounds[2]], [best, plane.bounds[3]]], { color: rate(), width: 1.5, dash: [4, 5] });
    return { title: T`Угол ${show(angle, 3)}, наклон ${show(slope, 4)}, наибольший ${show(most, 4)}` };
  },
};

export const sectionPanel = {
  label: 'Разрез', title: 'Высота вдоль разреза или тропы', when: (items) => ofType(items, 'slice', 'trail', 'ride').length > 0,
  draw(plane, { items, view, s }) {
    const [slice] = ofType(items, 'slice'), [way] = [...ofType(items, 'trail'), ...ofType(items, 'ride')], shape = slice ?? way;
    if (!shape) return { empty: T`Напиши slice(f, p, 0), и здесь появится разрез поверхности.` };
    const scale = slice ? (2.2 * view.size) / plane.w : (1.25 * Math.abs(way.to - way.from)) / plane.w, reach = plane.w * scale;
    const ts = samples(slice ? { from: -reach, to: reach } : way, 500), ys = ts.map(shape.height), [low, high] = mainRange(ys, 0.05), here = slice ? slice.height(0) : NaN;
    plane.view = { x: slice ? 0 : (way.from + way.to) / 2, y: Number.isFinite(here) ? here : (low + high) / 2, scale };
    plane.axes();
    plane.line(ts.map((t, k) => [t, ys[k]]), { color: ink(), width: 3 });
    /** The tangent of the graph over t and the point on it. */
    const touch = (t, slope, half, r) => { const y = shape.height(t); plane.line([[t - half, y - slope * half], [t + half, y + slope * half]], { color: rate(), width: 2.5 }); plane.dot([t, y], r, rate()); };
    if (!slice) {
      if (way.type !== 'ride') return { title: T`Высота вдоль тропы` };
      const { t, rate: up } = rider(way, s);
      touch(t, up, 0.16 * reach, 6);
      return { title: T`t = ${show(t, 3)}, высота ${show(way.height(t), 3)}, подъём ${show(up, 3)}` };
    }
    plane.line([[0, plane.bounds[2]], [0, plane.bounds[3]]], { color: colors.axis, width: 1, dash: [4, 5] });
    if (slice.slope === null) return { title: T`Разрез, в самой точке значения нет` };
    touch(0, slice.slope, 1.1 * view.size, 5.5);
    return { title: T`Разрез: высота ${show(here, 4)}, наклон ${show(slice.slope, 4)}` };
  },
};
