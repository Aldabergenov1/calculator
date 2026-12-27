// y'' = g(x, y, y'): solutions as graphs over x, and the approximations of Picard, which are polynomials for a linear equation with polynomial coefficients.
import { T } from '../../engine/i18n.js';
import { number, pair, show, triple } from '../../engine/values.js';
import { between, body, whole } from './base.js';
import { reach, trace, valueAt } from './solver.js';

export const curve = {
  vars: ['x', 'y', "y'"],
  build(rates) {
    const g = rates["y''"], F = (x, [y, v]) => [v, g(x, y, v)];
    return {
      kind: 'curve', g,
      draw: (plane) => plane.axes(),
      flow(p, x) { const [a, y, v] = triple(p); return reach(F, a, [y, v], number(x))[0]; }, // p = (x0, y0, slope)
      figures: {
        orbit([p, slope = 0]) {
          const [a, y] = pair(p), arms = [-24, 24].map((d) => trace(F, a, [y, number(slope)], a + d, 1e-9)), at = (x) => valueAt(arms[+(x >= a)], x)?.[0] ?? NaN;
          return { at, lines: () => T`наклон в начале ${show(slope, 3)}`, draw(plane) { const [x0, x1] = plane.bounds; plane.line(between(x0, x1, Math.ceil(plane.w / 1.5)).map((x) => [x, at(x)]), { color: body(), width: 2.8 }); } };
        },
        picard([p, slope, n]) {
          const [a, y] = pair(p), count = whole(n, 14); number(slope);
          return {
            draw(plane, { item }) {
              const [x0, x1] = plane.bounds, low = Math.min(a, x0), high = Math.max(a, x1), h = (high - low) / 600, left = Math.round((a - low) / h), xs = between(a - left * h, a + (600 - left) * h, 600);
              let now = xs.map((x) => y + slope * (x - a)), speed = xs.map(() => slope);
              const show1 = (ys, last) => plane.line(xs.map((x, i) => (Math.abs(ys[i]) < 1e6 ? [x, ys[i]] : null)), { color: item.color, width: last ? 2.8 : 1.3, alpha: last ? 1 : 0.35 });
              show1(now, count === 0);
              for (let k = 1; k <= count; k++) {
                const force = xs.map((x, i) => g(x, now[i], speed[i])), v = new Array(601).fill(0), z = new Array(601).fill(0); v[left] = slope; z[left] = y;
                for (const way of [1, -1]) for (let i = left; way > 0 ? i < 600 : i > 0; i += way) { v[i + way] = v[i] + (way * h * (force[i] + force[i + way])) / 2; z[i + way] = z[i] + way * h * v[i] + ((h * h) / 6) * (2 * force[i] + force[i + way]); }
                now = z; speed = v; show1(now, k === count);
              }
            },
          };
        },
      },
    };
  },
};
