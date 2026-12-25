// A point that moves along a curve r(t): its velocity, acceleration and the length of the way.
import { T } from '../../engine/i18n.js';
import { derivative } from '../../engine/scene.js';
import { colors } from '../../engine/theme.js';
import { isVector, length, number, show } from '../../engine/values.js';
import { add, body, ink, rate, size } from './vector.js';

/** r(t) with two or three coordinates; a curve on the map lies on the floor. */
const spatial = (r) => (t) => { const p = r(t); if (!isVector(p) || p.length < 2 || p.length > 3) throw new Error(T`Нужна точка, которая зависит от t: (cos(t), sin(t), t)`); return p.length === 3 ? p : [...p, 0]; };

export const velocity = (r, t) => derivative(r, number(t));
export const acceleration = (r, t) => derivative((u) => derivative(r, u), number(t));
/** Length of the way from a to b, by Simpson's rule for the speed. */
export function arc(r, a, b, n = 400) {
  const h = (number(b) - number(a)) / n, speed = (k) => length(derivative(r, a + k * h));
  return (h / 3) * Array.from({ length: n + 1 }, (_, k) => (k === 0 || k === n ? 1 : k % 2 ? 4 : 2) * speed(k)).reduce((s, x) => s + x, 0);
}

/** Where the point is at the share s of its time and how it moves. */
export function moment({ way, from, to }, s) {
  const t = from + (to - from) * s;
  return { t, at: way(t), velocity: velocity(way, t), acceleration: acceleration(way, t) };
}
/** The curve, the point on it, its velocity (orange) and acceleration. at: a point of space -> the plane. */
function drawCurve(plane, shape, s, at) {
  const { from, to, way } = shape, now = moment(shape, s);
  plane.line(Array.from({ length: 241 }, (_, k) => at(way(from + ((to - from) * k) / 240))), { color: body(), width: 2.8 });
  for (const [name, vector, color] of [['a', now.acceleration, colors.ink], ['v', now.velocity, rate()]]) {
    if (size(vector) < 1e-6) continue;
    const tip = at(add(now.at, vector));
    plane.arrow(at(now.at), tip, { color, width: 3.5 }); plane.tag(name, tip, 10, -12, color);
  }
  plane.dot(at(now.at), 6, ink());
}

export const MOTION = {
  functions: {
    velocity: { args: 2, bind: 't', f: velocity },
    acceleration: { args: 2, bind: 't', f: acceleration },
    arc: { args: 3, bind: 't', f: (r, a, b) => arc(r, a, b) },
  },
  shapes: { // painters as in space.js
    curve: {
      args: 3, bind: 't', color: body, make: ([r, from, to]) => { const way = spatial(r); way(number(from)); way(number(to)); return { space: true, way, from, to, length: arc(way, from, to) }; },
      describe: ({ length: long }) => T`длина ${show(long, 4)}`,
      draw(plane, shape, { s }) { drawCurve(plane, shape, s, ([x, y]) => [x, y]); },
      stand(plane, shape, { s, at }) { drawCurve(plane, shape, s, at); },
    },
  },
};
