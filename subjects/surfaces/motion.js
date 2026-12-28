// A point that moves along a curve r(t): its velocity, acceleration and the length of the way.
import { T } from '../../engine/i18n.js';
import { derivative } from '../../engine/scene.js';
import { colors } from '../../engine/theme.js';
import { isVector, number, show } from '../../engine/values.js';
import { add, body, ink, rate, size } from './vector.js';

/** r(t) with two or three coordinates; a curve on the map lies on the floor. */
const spatial = (r) => (t) => { const p = r(t); if (!isVector(p) || p.length < 2 || p.length > 3) throw new Error(T`Нужна точка, которая зависит от t: (cos(t), sin(t), t)`); return p.length === 3 ? p : [...p, 0]; };

export const velocity = (r, t) => derivative(r, number(t));
export const acceleration = (r, t) => derivative((u) => derivative(r, u), number(t));
/**
 * Length of the way from a to b: chords, twice as many until the length settles. The points crowd at the ends, where the speed may be infinite,
 * as on (t, sqrt(1 - t^2)). A chord is shorter than its arc by the square of the step, so two sums together give a much better one.
 */
export function arc(r, a, b) {
  const middle = (number(a) + number(b)) / 2, half = (b - a) / 2, at = (u) => r(u === -1 ? a : u === 1 ? b : middle + half * Math.sin((u * Math.PI) / 2));
  const chords = (n) => { let sum = 0, p = at(-1); for (let k = 1; k <= n; k++) { const q = at((2 * k) / n - 1); sum += Math.hypot(...q.map((x, i) => x - p[i])); p = q; } return sum; };
  let n = 256, sum = chords(n), last = NaN;
  for (;;) {
    n *= 2;
    const finer = chords(n), better = (4 * finer - sum) / 3, miss = Math.abs(better - last);
    if (!(miss > 1e-9 * better) && !Number.isNaN(miss)) return Math.sign(b - a) * better;
    if (n >= 131072 || !Number.isFinite(finer)) return miss <= 1e-3 * better ? Math.sign(b - a) * better : NaN;
    sum = finer; last = better;
  }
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
