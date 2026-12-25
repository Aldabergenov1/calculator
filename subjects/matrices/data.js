// Points and functions as vectors: least squares, integrals, sums of sines.
import { T } from '../../engine/i18n.js';
import * as V from '../../engine/values.js';

/** Columns of a 2xn matrix as points. */
export function cloud(p) {
  if (!V.isMatrix(p) || p.m.length !== 2) throw new Error(T`Точки записываются матрицей из двух строк: [x1, x2; y1, y2]`);
  return V.columns(p);
}
/** Slope and height of the line y = a x + b with the least sum of squares. */
export function fit(p) {
  const points = cloud(p), n = points.length, [mx, my] = [0, 1].map((k) => points.reduce((s, z) => s + z[k], 0) / n);
  const xx = points.reduce((s, [x]) => s + (x - mx) ** 2, 0), xy = points.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0);
  if (xx < 1e-12) throw new Error(T`Все точки на одной вертикали`);
  return [xy / xx, my - (xy / xx) * mx];
}
export const misses = (p, a, b) => cloud(p).map(([x, y]) => y - (a * x + b));

/** Simpson's rule with a fixed number of steps; good for smooth functions and enough for ones with a few jumps. */
export function integral(f, from, to) {
  if (!V.isNumber(from) || !V.isNumber(to)) throw new Error(T`Нужны функция и два числа: integral(f, a, b)`);
  const n = 600, h = (to - from) / n;
  let sum = 0;
  for (let k = 0; k <= n; k++) { sum += V.number(f(from + k * h)) * (k === 0 || k === n ? 1 : k % 2 ? 4 : 2); }
  return (sum * h) / 3;
}
/** Projection of f onto sin x, sin 2x, …, sin nx on (-π, π). A part of n is a part of the last sine, so that the sum grows smoothly. */
export function sines(f, n) {
  const count = Math.max(0, Math.min(40, n)), parts = Array.from({ length: Math.ceil(count - 1e-9) }, (_, k) => {
    const share = Math.min(1, count - k);
    return (share * integral((x) => f(x) * Math.sin((k + 1) * x), -Math.PI, Math.PI)) / Math.PI;
  });
  return { parts, sum: (x) => parts.reduce((s, c, k) => s + c * Math.sin((k + 1) * x), 0) };
}
