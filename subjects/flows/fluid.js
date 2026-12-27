// A warm plate, the mean over a circle, a liquid in a pipe and a particle of a liquid.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, pair, show } from '../../engine/values.js';
import { between, body, only, rate } from './base.js';
import { jacobian } from './linear.js';
import { onPlate, pipeOf, plateOf } from './pde.js';
import { lay, sheetOf } from './rod.js';
import { reach } from './solver.js';

const above = (v, what) => { const x = number(v); if (!(x > 0)) throw new Error(what); return x; };
const circle = ([x, y], r, n = 90) => between(0, 2 * Math.PI, n).map((a) => [x + r * Math.cos(a), y + r * Math.sin(a)]);
const mean = (f, p, r, n = 360) => { let s = 0; for (let k = 0; k < n; k++) s += f(p[0] + r * Math.cos((2 * Math.PI * k) / n), p[1] + r * Math.sin((2 * Math.PI * k) / n)); return s / n; };
/** Lines of a smooth function at several heights at once, by squares of a grid. */
function levels(plane, F, heights, cell = 9) {
  const nx = Math.ceil(plane.w / cell), ny = Math.ceil(plane.h / cell), row = nx + 1, v = new Float64Array(row * (ny + 1)), out = [], edge = (i, j, a, k, m, b, c) => { const s = (c - a) / (b - a); out.push(plane.at((i + s * k) * cell, (j + s * m) * cell)); };
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) v[j * row + i] = F(...plane.at(i * cell, j * cell));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = v[j * row + i], b = v[j * row + i + 1], c = v[(j + 1) * row + i + 1], d = v[(j + 1) * row + i], low = Math.min(a, b, c, d), high = Math.max(a, b, c, d); if (!(high - low < Infinity)) continue;
    for (const h of heights) {
      if (h <= low || h > high) continue; const from = out.length;
      if (a < h !== b < h) edge(i, j, a, 1, 0, b, h); if (b < h !== c < h) edge(i + 1, j, b, 0, 1, c, h); if (d < h !== c < h) edge(i, j + 1, d, 1, 0, c, h); if (a < h !== d < h) edge(i, j, a, 0, 1, d, h);
      if (out.length - from === 4) out.splice(from + 2, 0, null); out.push(null);
    }
  }
  return out;
}
const speed = (v) => `(${v.map((x) => show(+x.toFixed(6), 3)).join(', ')})`;

export const FLUID = {
  functions: {
    curl: { args: 1, field: true, f(system, p) { if (system.kind !== 'plane') throw new Error(T`Эта фигура для других уравнений`); const J = jacobian(system.still, pair(p)); return +(J[1][0] - J[0][1]).toFixed(7); } },
  },
  shapes: {
    plate: only('flowing', { // a square with the edges held at f; inside it starts from f too
      args: 4, bind: ['x', 'y'], color: body,
      make([f, L, time, p], { plate: F }) {
        const long = above(L, T`Длина должна быть больше нуля`), end = above(time, T`Время должно быть больше нуля`), G = F(0, 0, 0, 0, 0, 0, 0), kx = F(0, 0, 1, 0, 0, 0, 0) - G, ky = F(0, 0, 0, 1, 0, 0, 0) - G, near = Math.abs(F(0.4, 0.7, 1.3, -0.6, 0.2, 0.9, 0.5) - G - 1.3 * kx + 0.6 * ky) < 1e-7;
        if (!near || !(kx > 0) || !(ky > 0)) throw new Error(T`Пластинке нужно уравнение u_t = k (u_xx + u_yy)`);
        const own = plateOf(f, long, kx, ky, G), at = pair(p).map((x) => Math.max(0.02 * long, Math.min(0.98 * long, x))), radius = 0.96 * Math.min(...at, long - at[0], long - at[1]), value = (q, t) => onPlate(own.at(t), own.h, q), all = own.at(0).flatMap((row) => [...row]), high = Math.max(1e-9, ...all.map(Math.abs), ...own.at(end).flatMap((row) => [...row]).map(Math.abs));
        const slow = own.probe(at);
        const around = (t) => { const u = own.at(t); return mean((x, y) => onPlate(u, own.h, [x, y]), at, radius); };
        return { own, L: long, end, at, radius, high, around, value, runs: true, store: {}, time: { T: end, lines: [{ at: slow, color: body(), name: 'u' }] } };
      },
      describe: ({ value, at, end, around }) => [0, end].map((t) => T`при t = ${show(t, 3)} в точке ${show(value(at, t), 4)}, в среднем по окружности ${show(around(t), 4)}`),
      draw(plane, { own, L, end, at, radius, high, store }, { s }) {
        const u = own.at(end * s), n = own.n; lay(plane, sheetOf(store, s.toFixed(4), n, n, (i, j) => u[i][j] / high), [0, L, 0, L]);
        const inside = (x, y) => (x < 0 || y < 0 || x > L || y > L ? NaN : onPlate(u, own.h, [x, y])); plane.line(levels(plane, inside, [-7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7].map((k) => (k * high) / 8)), { color: colors.ink, width: 1, alpha: 0.4 });
        plane.line([[0, 0], [L, 0], [L, L], [0, L]], { closed: true, color: colors.ink, width: 2.2 });
        plane.line(circle(at, radius), { color: rate(), width: 2 }); plane.dot(at, 6, rate());
      },
    }),
    mean: { // the value of F in the center of a circle and its mean over the circle
      args: 3, bind: ['x', 'y'], color: () => colors.series[3],
      make([F, p, r]) { const at = pair(p), R = above(r, T`Радиус должен быть больше нуля`); return { F, at, R, center: F(...at), all: mean(F, at, R) }; },
      describe: ({ center, all }) => T`в центре ${show(+center.toFixed(7), 4)}, в среднем по окружности ${show(+all.toFixed(7), 4)}`,
      draw(plane, { F, at, R, center }, { item }) {
        const far = Math.max(...circle(at, R, 24).map((q) => Math.abs(F(...q) - center)), 1e-9); plane.line(levels(plane, F, [-8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => center + (k * far) / 4)), { color: colors.axis, width: 1.1 }); plane.line(levels(plane, F, [center]), { color: colors.ink, width: 2 });
        plane.line(circle(at, R), { color: item.color, width: 2.4 }); for (const q of circle(at, R, 24)) { const v = F(...q) - center; if (Number.isFinite(v)) plane.dot(q, 2.5 + (5 * Math.min(far, Math.abs(v))) / far, v > 0 ? body() : colors.series[2], null); } plane.dot(at, 6, item.color);
      },
    },
    pipe: { // a pipe of the radius R along x, pressure drop G per unit of length, viscosity m; the liquid starts from rest
      args: 4, color: body,
      make([G, m, R, time]) {
        const g = number(G), nu = above(m, T`Вязкость должна быть больше нуля`), r = above(R, T`Радиус должен быть больше нуля`), long = above(time, T`Время должно быть больше нуля`), own = pipeOf(g, nu, r, long);
        return { own, r, long, top: (g * r * r) / (4 * nu), all: (Math.PI * g * r ** 4) / (8 * nu), runs: true, time: { T: long, lines: [{ at: (t) => own.at(t)[0], color: body(), name: 'v' }] } };
      },
      describe: ({ top, all, own, long }) => [T`установится: на оси ${show(top, 4)}, расход ${show(all, 4)}`, T`при t = ${show(long, 3)}: на оси ${show(own.at(long)[0], 4)}, расход ${show(own.flux(long), 4)}`],
      draw(plane, { own, r, long, top }, { s }) {
        const [x0, x1] = plane.bounds, v = own.at(long * s), gone = own.gone(long * s), n = v.length - 1, ys = between(-n, n, 2 * n), wall = r + 9 * plane.scaleY;
        for (const y of [r, -r]) plane.line([[x0, y], [x1, y], [x1, Math.sign(y) * wall], [x0, Math.sign(y) * wall]], { closed: true, width: 0, fill: colors.axis, alpha: 0.6 });
        for (let x = 0; x < x1; x += Math.max(0.6, 90 * plane.view.scale)) plane.line(ys.map((k) => [x + gone[Math.abs(k)], k * own.h]), { color: body(), width: 2, alpha: 0.4 }); // threads of dye that stood upright at first
        const k0 = (0.42 * (x1 - Math.max(0, x0))) / Math.max(Math.abs(top), 1e-9), k = Math.min(1, k0), at = Math.max(x0, 0); for (let i = -n + 4; i < n; i += 8) { const y = i * own.h, w = v[Math.abs(i)] * k; if (Math.abs(w) > 6 * plane.view.scale) plane.arrow([at, y], [at + w, y], { color: rate(), width: 2.2 }); }
        plane.line(ys.map((i) => [at + v[Math.abs(i)] * k, i * own.h]), { color: rate(), width: 2.6 });
      },
    },
    parcel: only('plane', { // a small cube of liquid that starts at p: its velocity and its acceleration
      args: 2, color: body,
      make([p, time], { F }) {
        const at = pair(p), long = number(time), way = between(0, long, 120).reduce((out, t, k, ts) => [...out, k ? reach(F, ts[k - 1], out.at(-1), t) : at], []), push = (t, z) => { const v = F(t, z), h = 1e-4, J = jacobian((q) => F(t, q), z), [a, b] = [F(t + h, z), F(t - h, z)]; return [0, 1].map((i) => J[i][0] * v[0] + J[i][1] * v[1] + (a[i] - b[i]) / (2 * h)); };
        return { F, at, long, way, push, runs: true };
      },
      describe: ({ F, at, push }) => T`в начале: скорость ${speed(F(0, at))}, ускорение ${speed(push(0, at))}`,
      draw(plane, { F, long, way, push }, { s }) {
        const k = Math.round(120 * s), z = way[k], t = long * s, v = F(t, z), a = push(t, z), J = jacobian((q) => F(t, q), z), size = 15 * plane.view.scale; plane.line(way, { color: body(), width: 1.3, alpha: 0.35 }); plane.line(way.slice(0, k + 1), { color: body(), width: 2.4 });
        const m = 0.4 / Math.max(1, Math.hypot(...J.flat())), box = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [z[0] + size * (x + m * (J[0][0] * x + J[0][1] * y)), z[1] + size * (y + m * (J[1][0] * x + J[1][1] * y))]);
        plane.line(box, { closed: true, fill: body(), color: body(), width: 2, alpha: 0.6 });
        const scale = (70 * plane.view.scale) / Math.max(1e-9, ...way.filter((_, i) => i % 10 === 0).map((q, i) => Math.max(Math.hypot(...F((i * long) / 12, q)), Math.hypot(...push((i * long) / 12, q))))), arrow = (d, color, name) => { if (Math.hypot(...d) * scale > 4 * plane.view.scale) { const end = [z[0] + d[0] * scale, z[1] + d[1] * scale]; plane.arrow(z, end, { color, width: 3.4 }); plane.tag(name, end, 8, -10, color); } };
        arrow(v, rate(), 'v'); arrow(a, colors.series[2], 'a');
      },
    }),
  },
};
