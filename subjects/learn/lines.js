// Hypotheses that are straight lines: w = (w₀, w₁, w₂) says +1 where w₀ + w₁x + w₂y > 0. Their errors on a sample and in the world.
// Other models will answer the same two questions: is an example answered right, and how often is the answer wrong in the world.
import { T } from '../../engine/i18n.js';
import { isHidden, number, pair } from '../../engine/values.js';
import { drawScore, shareOf } from './regions.js';
import { coefficients, missOn } from './curves.js';
import { WORLD, beyond, current, examplesOf, isClasses, isTable, mistake, scoreAt, seen, weights } from './sample.js';

/** Zero is no answer, so it counts as an error. */
export const isWrong = (w, [x, y, answer]) => answer * scoreAt(w, x, y) <= 0;
/** The part of a convex polygon where the score is positive. */
export function clip(polygon, w) {
  const out = [];
  polygon.forEach((p, k) => {
    const q = polygon[(k + 1) % polygon.length], [a, b] = [scoreAt(w, ...p), scoreAt(w, ...q)];
    if (a > 0) out.push(p);
    if (a > 0 !== b > 0 && a !== b) out.push(p.map((x, i) => x + ((q[i] - x) * a) / (a - b)));
  });
  return out;
}
const areaOf = (polygon) => Math.abs(polygon.reduce((s, [x, y], k) => { const [u, v] = polygon[(k + 1) % polygon.length]; return s + x * v - u * y; }, 0)) / 2;
const box = ([x0, x1, y0, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], WHOLE = box([-WORLD, WORLD, -WORLD, WORLD]), minus = (w) => w.map((x) => -x);
const isZero = (w) => w.every((x) => x === 0);
/** How often two lines disagree in the world. */
const apart = (g, f) => (isZero(g) ? 1 : (areaOf(clip(clip(WHOLE, g), minus(f))) + areaOf(clip(clip(WHOLE, minus(g)), f))) / (4 * WORLD ** 2));

export const LINES = {
  through: { // the side on the left of the way from p to q is +1
    args: 2,
    f(p, q) {
      const [a, b] = pair(p), [c, d] = pair(q);
      if (a === c && b === d) throw new Error(T`Нужны две разные точки`);
      return [a * d - b * c, b - d, c - a].map((x) => x + 0);
    },
  },
  score: { args: 2, f: (w, p) => scoreAt(weights(w), ...pair(p)) },
  wrong: { args: 2, f: (w, D) => examplesOf(D).filter((e) => isWrong(weights(w), e)).length },
  Ein: { args: 2, f: (w, D) => (isTable(D) ? missOn(coefficients(w), D.m) : examplesOf(D).filter((e) => isWrong(weights(w), e)).length / D.m.length) }, // for points (x, y) the mean square of the miss
  Eout: { // a share ν of the answers is turned over
    args: [2, 3],
    f(g, f, noise = 0) {
      if (!(number(noise) >= 0 && noise <= 1)) throw new Error(T`Доля лежит от 0 до 1`);
      const share = weights(g).score || g.length + weights(f).length > 6 ? shareOf((x, y) => scoreAt(g, x, y) * scoreAt(f, x, y) <= 0, g.score ? 40 : 120) : apart(g, f);
      return share + noise * (1 - 2 * share);
    },
  },
};

/** The line itself inside the view, or null: weights (w₀, 0, 0) have no line. */
function lineIn(plane, w) {
  const [, a, b] = w, n = a * a + b * b;
  if (!n) return null;
  const [x0, x1, y0, y1] = plane.bounds, far = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(plane.view.x, plane.view.y) + Math.abs(w[0]) / Math.sqrt(n), foot = [(-w[0] * a) / n, (-w[0] * b) / n], u = [-b, a].map((x) => (x * far) / Math.sqrt(n));
  return { foot, points: [[foot[0] - u[0], foot[1] - u[1]], [foot[0] + u[0], foot[1] + u[1]]], along: [a, b].map((x) => x / Math.sqrt(n)) };
}
export function drawSide(plane, w, { color = seen(), width = 3, dash, tint = 0.13, alpha = 1 } = {}) {
  if (w.score || w.length > 3) { drawScore(plane, (x, y) => scoreAt(w, x, y), { color, width, dash, tint, alpha }); return null; }
  const line = lineIn(plane, w);
  if (tint && !isZero(w)) { const part = clip(box(plane.bounds), w); if (part.length) plane.line(part, { closed: true, fill: color, width: 0, alpha: tint }); }
  if (line) plane.line(line.points, { color, width, dash, alpha });
  return line;
}
/** Rings around the examples of all visible samples that the line answers wrong. */
export function ringWrong(plane, w, { items, options }) {
  for (const it of items) { const D = current(it.value, options); if (isClasses(D)) for (const e of D.m) if (isWrong(w, e)) plane.dot(e, D.m.length > 40 ? 9 : 13, 'transparent', mistake(), 2.6); }
}
const show3 = (w) => (isHidden(w) || w?.score ? w : weights(w));

export const LINE_SHAPES = {
  target: { // the rule of the world, and the square from which the inputs come
    args: 1, color: beyond, fixed: true,
    make: ([f]) => ({ f: weights(isHidden(f) ? [] : f) }),
    under(plane, { f }) { plane.line(WHOLE, { closed: true, color: beyond(), width: 1.2, dash: [2, 5] }); drawSide(plane, f, { color: beyond(), tint: 0 }); },
  },
  border: { // the boundary alone, in the color of its row: to compare it with another one
    args: 1, fixed: true,
    make([w]) { show3(w); return { w }; },
    draw(plane, { w }, { item, options }) { const at = current(w, options); if (at) drawSide(plane, at, { color: item.color, tint: 0, width: 2.6 }); },
  },
  side: {
    args: 1, color: seen, fixed: true,
    make([w]) {
      show3(w);
      const n = isHidden(w) || w.score || w.length > 3 ? 0 : w[1] ** 2 + w[2] ** 2;
      return { w, handles: n ? [{ arg: 0, part: 0, at: [(-w[0] * w[1]) / n, (-w[0] * w[2]) / n], value: (z) => -(w[1] * z[0] + w[2] * z[1]) }] : [] };
    },
    describe({ w }) { return isHidden(w) || w.score || w.length > 3 || w[1] || w[2] ? [] : [T`прямой нет: оба веса при входах нулевые`]; },
    under(plane, { w }, now) { const at = current(w, now.options); if (at) drawSide(plane, at); },
    draw(plane, { w }, now) {
      const at = current(w, now.options), line = at?.length === 3 && !at.score && lineIn(plane, at);
      if (line) plane.arrow(line.foot, line.foot.map((x, i) => x + 42 * plane.view.scale * line.along[i]), { color: seen(), width: 2.4 }); // it looks where the answer is +1
    },
    over(plane, { w }, now) { const at = current(w, now.options); if (at) ringWrong(plane, at, now); },
  },
};
