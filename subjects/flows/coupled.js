// Two bodies at once: x'' = f(x, y, x', y', t), y'' = g(…). The plane shows the pair of positions (x, y), the motion begins from rest.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number, pair, show } from '../../engine/values.js';
import { body, rate } from './base.js';
import { pathPoints } from './planar.js';
import { reach, trace, valueAt, told } from './solver.js';

export const coupled = {
  vars: ['x', 'y', "x'", "y'", 't'],
  build(rates) {
    const f = rates["x''"], g = rates["y''"], F = (t, [x, y, u, v]) => [u, v, f(x, y, u, v, t), g(x, y, u, v, t)];
    return {
      kind: 'coupled', F,
      draw(plane) { plane.axes(); const [, x1, , y1] = plane.bounds; plane.tag('x', [x1, 0], -18, -12); plane.tag('y', [0, y1], 8, 14); },
      flow: (p, t) => reach(F, 0, [...pair(p), 0, 0], number(t)).slice(0, 2),
      figures: {
        orbit([p, time = 20, v = [0, 0]]) {
          const long = number(time), path = trace(F, 0, [...pair(p), ...pair(v)], long, 1e-8), at = (k) => (t) => valueAt(path, t)?.[k] ?? NaN;
          return {
            path, bodies: (t) => valueAt(path, t), long, runs: true, lines: () => told(path, T`при t = ${show(path.ts.at(-1), 3)} точка в ${`(${path.ys.at(-1).slice(0, 2).map((x) => show(+x.toFixed(6), 3)).join(', ')})`}`),
            time: { T: long, lines: [{ at: at(0), color: body(), name: 'x' }, { at: at(1), color: colors.series[2], name: 'y' }] },
            draw(plane, { s }) { const now = long * s; if (s < 1) plane.line(pathPoints(plane, path, long, now), { color: body(), width: 1.3, alpha: 0.2 }); plane.line(pathPoints(plane, path, now), { color: body(), width: 2.4 }); const z = valueAt(path, now); if (z) plane.dot(z.slice(0, 2), 6, body()); },
          };
        },
      },
    };
  },
};

export const bodiesPanel = {
  label: 'Два тела', title: 'Два маятника, связанные пружиной', when: (items) => items.some((it) => it.shape?.bodies),
  draw(plane, { items, s }) {
    const shape = ofType(items, 'orbit').find((o) => o.bodies);
    if (!shape) return { empty: T`Напиши x'' = … и y'' = …, потом orbit((1, 0)).` };
    const z = shape.bodies(shape.long * s); if (!z) return {};
    plane.view = { x: 0, y: 0, scale: 1 / Math.min(plane.w / 5.2, plane.h / 3.6) };
    const size = 2, spots = [[-1, 1.35], [1, 1.35]], tip = (k) => { const a = 0.42 * z[k]; return [spots[k][0] + size * Math.sin(a), spots[k][1] - size * Math.cos(a)]; }, [a, b] = [tip(0), tip(1)];
    plane.line([[-2, 1.35], [2, 1.35]], { color: colors.label, width: 4 });
    const n = 26, d = [b[0] - a[0], b[1] - a[1]], far = Math.hypot(...d) || 1, side = [-d[1] / far, d[0] / far];
    plane.line(Array.from({ length: n + 1 }, (_, k) => { const u = k / n, w = k < 3 || k > n - 3 ? 0 : (k % 2 ? 0.09 : -0.09); return [a[0] + u * d[0] + w * side[0], a[1] + u * d[1] + w * side[1]]; }), { color: rate(), width: 1.8 });
    [[a, body()], [b, colors.series[2]]].forEach(([p, color], k) => { plane.line([spots[k], p], { color: colors.ink, width: 2 }); plane.dot(p, 13, color); });
    return { title: T`x = ${show(z[0], 3)}, y = ${show(z[1], 3)}` };
  },
};
