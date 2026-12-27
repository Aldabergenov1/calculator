// Three equations in space, two close motions, a section once in a period, and maps x -> f(x).
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { flat } from '../../engine/space.js';
import { colors } from '../../engine/theme.js';
import { number, pair, show, triple } from '../../engine/values.js';
import { between, body, drawRest, graph, only, rate, whole } from './base.js';
import { jacobian } from './linear.js';
import { inside, reach, trace, valueAt, told } from './solver.js';

const det3 = ([[a, b, c], [d, e, f], [g, h, i]]) => a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
/** Equilibria in space near the center of the view, by Newton's method. */
function restsIn(F, far) {
  const out = [], seeds = [-0.7, -0.2, 0.25, 0.8];
  for (const a of seeds) for (const b of seeds) for (const c of seeds) {
    let p = [a * far, b * far, c * far], ok = false;
    for (let k = 0; k < 40; k++) {
      const v = F(p), J = jacobian(F, p), d = det3(J); if (!v.every(Number.isFinite) || Math.abs(d) < 1e-12) break;
      const step = [0, 1, 2].map((n) => det3(J.map((row, i) => row.map((x, j) => (j === n ? v[i] : x)))) / d); p = p.map((x, i) => x - step[i]);
      if (!(Math.hypot(...p) < 1e5)) break; if (Math.hypot(...step) < 1e-10 * (1 + Math.hypot(...p))) { ok = true; break; }
    }
    if (ok && out.every((q) => Math.hypot(...q.map((x, i) => x - p[i])) > 1e-4 * (1 + far))) out.push(p.map((x) => (Math.abs(x) < 1e-8 ? 0 : x)));
  }
  return out;
}
/** All three eigenvalues to the left of the imaginary axis (Routh and Hurwitz). */
export function stable3(J) { const t = J[0][0] + J[1][1] + J[2][2], m = [[0, 1], [0, 2], [1, 2]].reduce((s, [i, j]) => s + J[i][i] * J[j][j] - J[i][j] * J[j][i], 0), d = det3(J); return t < 0 && d < 0 && -t * m > -d; }

/** Points of a path in space, as they are seen. see: a point of space -> the plane. */
function seen(plane, path, until, see, from = 0) {
  const { ts, ys } = path, out = [];
  for (let k = 0; k < ts.length && ts[k] <= until; k++) {
    if (ts[k + 1] < from) continue;
    out.push(see(ys[k])); if (k + 1 === ts.length) break;
    const [a, b] = [see(ys[k]), see(ys[k + 1])], n = Math.min(12, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / plane.view.scale / 7));
    for (let j = 1; j < n; j++) { const t = ts[k] + ((ts[k + 1] - ts[k]) * j) / n; if (t <= until) out.push(see(inside(path, k, t))); }
  }
  const end = valueAt(path, until); if (end) out.push(see(end));
  return out;
}
const eye = ({ options, turn }) => (options.space ? (p) => flat(turn, p) : ([x, , z]) => [x, z]);

export const space = {
  vars: ['x', 'y', 'z', 't'],
  build(rates) {
    const [f, g, h] = ["x'", "y'", "z'"].map((name) => rates[name]), F = (t, [x, y, z]) => [f(x, y, z, t), g(x, y, z, t), h(x, y, z, t)], still = (p) => F(0, p);
    let found = null;
    return {
      kind: 'space', F, still,
      draw(plane, now) {
        const see = eye(now), far = now.view.size;
        if (!now.options.space) { plane.axes({ grid: false }); plane.tag('z', plane.at(plane.px([0, 0])[0], 14), 8, 4); plane.tag('x', plane.at(plane.w - 22, plane.px([0, 0])[1]), 0, -12); } else {
          const long = 0.9 * far, floor = []; for (let k = -4; k <= 4; k++) floor.push([[k * long / 4, -long, 0], [k * long / 4, long, 0]], [[-long, k * long / 4, 0], [long, k * long / 4, 0]]);
          plane.line(floor.flatMap(([a, b]) => [see(a), see(b), null]), { color: colors.grid, width: 1 });
          for (const [name, end] of [['x', [long * 1.1, 0, 0]], ['y', [0, long * 1.1, 0]], ['z', [0, 0, long * 1.5]]]) { plane.line([see([0, 0, 0]), see(end)], { color: colors.axis, width: 1.4 }); plane.tag(name, see(end), 4, -8, colors.label); }
        }
        if (found?.far !== far) found = { far, all: restsIn(still, far) };
        for (const p of found.all) drawRest(plane, see(p), stable3(jacobian(still, p)));
      },
      flow: (p, t) => reach(F, 0, triple(p), number(t)),
      figures: {
        orbit([p, time = 30]) {
          const long = number(time), path = trace(F, 0, triple(p), long, 1e-7), end = path.ts.at(-1), at = (k) => (t) => valueAt(path, t)?.[k] ?? NaN;
          return {
            long, end, runs: true, lines: () => told(path, T`при t = ${show(end, 3)} точка в ${`(${path.ys.at(-1).map((x) => show(+x.toFixed(6), 3)).join(', ')})`}`),
            time: { T: long, lines: [{ at: at(0), color: body(), name: 'x' }] },
            draw(plane, now) { const see = eye(now), t = end * now.s, line = seen(plane, path, t, see); plane.line(line, { color: body(), width: 1.5, alpha: 0.85 }); if (line.length) plane.dot(line.at(-1), 5.5, body()); },
          };
        },
      },
    };
  },
};

export const CHAOS = {
  functions: {
    div: { args: 1, field: true, f(system, p) { const J = system.still && jacobian(system.still, system.kind === 'space' ? triple(p) : pair(p)); if (!J) throw new Error(T`Нужны два или три уравнения`); return +J.reduce((s, row, i) => s + row[i], 0).toFixed(7); } },
  },
  shapes: {
    twins: only(['space', 'plane'], { // two motions whose starts differ by d along x
      args: 3, color: body,
      make([p, d, time], { kind, F }) {
        const a = kind === 'space' ? triple(p) : pair(p), gap = number(d), long = number(time), n = a.length, both = trace((t, z) => [...F(t, z.slice(0, n)), ...F(t, z.slice(n))], 0, [...a, a[0] + gap, ...a.slice(1)], long, 1e-8), two = [0, n].map((k) => ({ ...both, ys: both.ys.map((z) => z.slice(k, k + n)), ds: both.ds.map((z) => z.slice(k, k + n)) })), // one step for both: their errors are alike, and the distance is exact
           far = (t) => { const [u, v] = two.map((path) => valueAt(path, t)); return u && v ? Math.hypot(...u.map((x, k) => x - v[k])) : NaN; };
        const at = (path) => (t) => valueAt(path, t)?.[0] ?? NaN;
        return { two, far, long, kind, both, runs: true, time: { T: long, lines: [{ at: at(two[0]), color: body(), name: 'x' }, { at: at(two[1]), color: rate(), width: 2 }] } };
      },
      describe: ({ far, long, both }) => told(both, T`расстояние: сначала ${far(0).toExponential(1).replace('e-', ' · 10^−').replace('e+0', '')}, при t = ${show(long, 3)} уже ${show(far(Math.min(long, both.ts.at(-1))), 3)}`),
      draw(plane, { two, long, kind }, now) { const see = kind === 'space' ? eye(now) : ([x, y]) => [x, y], t = long * now.s; two.forEach((path, k) => { const line = seen(plane, path, t, see, Math.max(0, t - 6)), color = k ? rate() : body(); plane.line(line, { color, width: 2 }); if (line.length) plane.dot(line.at(-1), 6, color); }); },
    }),
    section: only('plane', { // the state once in the period T1, n times
      args: [3, 4], color: () => colors.ink,
      make([p, period, n, shift = 0], { F, moving }) { if (!moving) throw new Error(T`Сечение нужно, если сила зависит от t`); return { F, p: pair(p), period: number(period), n: whole(n, 6000, 1), shift: number(shift), aside: true }; },
      describe: ({ period, n }) => T`снимков ${n}, каждый через ${show(period, 4)}`,
    }),
    ladder: { // x, f(x), f(f(x)), … as a staircase between the graph and the diagonal
      args: 3, bind: 'x', color: body,
      make([f, x0, n]) { const all = [number(x0)]; for (let k = 0; k < whole(n, 400); k++) { const x = f(all.at(-1)); if (!(Math.abs(x) < 1e6)) break; all.push(x); } const at = (t) => { const k = Math.min(all.length - 1, Math.floor(t)), next = all[Math.min(all.length - 1, k + 1)]; return all[k] + (next - all[k]) * (t - k); }; return { f, all, runs: true, handles: [{ arg: 1, at: [x0, 0], value: (z) => z[0] }], time: { T: all.length - 1 || 1, lines: [{ at, color: body(), name: 'x', width: 1.8 }] } }; },
      describe: ({ all }) => T`после ${all.length - 1} шагов ${show(all.at(-1), 6)}`,
      draw(plane, { f, all }, { s }) {
        const [a, b] = plane.bounds; plane.line([[a, a], [b, b]], { color: colors.axis, width: 1.6 }); plane.line(graph(plane, f), { color: colors.ink, width: 2.4 });
        const steps = Math.round((all.length - 1) * s), line = [[all[0], 0]]; for (let k = 0; k < steps; k++) line.push([all[k], all[k + 1]], [all[k + 1], all[k + 1]]);
        const early = line.slice(0, -40), late = line.slice(-41); plane.line(early, { color: body(), width: 1.2, alpha: 0.35 }); plane.line(late, { color: body(), width: 1.8 }); plane.dot(line.at(-1), 5, body());
      },
    },
    tree: { // where x -> f(x, r) lives after a long time, for all r from a to b
      args: 3, bind: ['x', 'r'], color: () => colors.ink, make: ([f, a, b]) => ({ f, from: number(a), to: number(b), aside: true }),
    },
  },
};

/** States of the section: a fixed number of steps of Runge and Kutta in a period, so that the moments are exact. */
export function sectionPoints({ F, p, period, n, shift }, most = n) {
  const M = 48, h = period / M, out = []; let z = [...p], t = 0;
  const step = (dt) => { const a = F(t, z), q = (d, c) => [z[0] + c * d[0], z[1] + c * d[1]], b = F(t + dt / 2, q(a, dt / 2)), c = F(t + dt / 2, q(b, dt / 2)), d = F(t + dt, q(c, dt)); z = [z[0] + (dt / 6) * (a[0] + 2 * b[0] + 2 * c[0] + d[0]), z[1] + (dt / 6) * (a[1] + 2 * b[1] + 2 * c[1] + d[1])]; t += dt; };
  if (shift > 0) for (let i = 0; i < 24; i++) step(shift / 24);
  for (let k = 0; k < Math.min(n, most) + 30; k++) { for (let i = 0; i < M; i++) step(h); if (!(Math.abs(z[0]) < 1e4)) break; if (k >= 30) out.push(z); }
  return out;
}
export const sectionPanel = {
  label: 'Сечение', title: 'Снимки один раз за период силы', when: (items) => ofType(items, 'section').length > 0,
  draw(plane, { items, main }) {
    const [shape] = ofType(items, 'section');
    if (!shape) return { empty: T`Напиши section(p, 2π, 1000), и здесь появятся снимки.` };
    if (!shape.kept || (shape.kept.rough && !plane.rough)) shape.kept = { rough: plane.rough, all: sectionPoints(shape, plane.rough ? 150 : shape.n) };
    const { all } = shape.kept, xs = all.map((z) => z[0]), ys = all.map((z) => z[1]), span = (v) => { const [a, b] = [Math.min(...v), Math.max(...v)], pad = Math.max(0.12 * (b - a), 0.25); return [a - pad, b + pad]; }, [x0, x1] = span(xs), [y0, y1] = span(ys), scale = Math.max((x1 - x0) / plane.w, main.view.scale * 0.05);
    plane.view = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale, tall: (plane.h * scale) / (y1 - y0) };
    plane.axes();
    const { ctx } = plane, together = Math.max((Math.max(...xs) - Math.min(...xs)) / plane.view.scale, (Math.max(...ys) - Math.min(...ys)) / plane.view.tall) < 12, r = together ? 5 : all.length > 400 ? 1.3 : 3; ctx.save(); ctx.globalAlpha = 0.85 * plane.fade; ctx.fillStyle = body(); ctx.beginPath();
    for (const z of all) { const [i, j] = plane.px(z); ctx.moveTo(i + r, j); ctx.arc(i, j, r, 0, 2 * Math.PI); }
    ctx.fill(); ctx.restore();
    return { title: T`Снимков ${all.length}: вправо x, вверх x'` };
  },
};
export const spreadPanel = {
  label: 'Расхождение', title: 'Логарифм расстояния между двумя движениями', when: (items) => ofType(items, 'twins').length > 0,
  draw(plane, { items, s }) {
    const [shape] = ofType(items, 'twins');
    if (!shape) return { empty: T`Напиши twins(p, 0.001, 30), и здесь появится расстояние между двумя движениями.` };
    const { far, long } = shape, line = between(0, long, 500).map((t) => [t, Math.log(Math.max(far(t), 1e-14))]), ys = line.map((p) => p[1]).filter(Number.isFinite), low = Math.min(...ys) - 1, high = Math.max(...ys, 0) + 1, scale = (1.08 * long) / plane.w;
    plane.view = { x: long * 0.48, y: (low + high) / 2, scale, tall: (plane.h * scale) / (high - low) };
    plane.axes(); plane.line(line, { color: body(), width: 2.2 });
    const top = high - 1, first = line[0][1], cut = line.findIndex(([, y]) => y > top - 2.2), part = line.slice(0, cut > 20 ? cut : line.length), n = part.length, mt = part.reduce((a, p) => a + p[0], 0) / n, my = part.reduce((a, p) => a + p[1], 0) / n, slope = part.reduce((a, p) => a + (p[0] - mt) * (p[1] - my), 0) / part.reduce((a, p) => a + (p[0] - mt) ** 2, 0), end = part.at(-1)[0];
    plane.line([[0, my - slope * mt], [end, my + slope * (end - mt)]], { color: rate(), width: 2, dash: [6, 5] });
    const t = long * s, y = Math.log(Math.max(far(t), 1e-14)); if (Number.isFinite(y)) plane.dot([t, y], 5, body());
    return { title: T`Вверх ln расстояния, наклон прямой ${show(slope, 2)}`, first };
  },
};
export const treePanel = {
  label: 'Дерево', title: 'Где отображение живёт после долгого времени', when: (items) => ofType(items, 'tree').length > 0,
  draw(plane, { items, scene, main }) {
    const [shape] = ofType(items, 'tree');
    if (!shape) return { empty: T`Напиши tree(f, 2.8, 4) для f(x, r), и здесь появится дерево.` };
    const { f, from, to } = shape, name = scene.items.find((it) => it.fn === f)?.vars?.[1] ?? 'r', now = scene.byName.get(name)?.value, scale = (to - from) / plane.w, [, , y0, y1] = main.bounds;
    plane.view = { x: (from + to) / 2, y: (y0 + y1) / 2, scale, tall: (plane.h * scale) / (y1 - y0) };
    plane.axes({ grid: false });
    const { ctx } = plane, pixel = plane.rough ? 3 : 1; ctx.save(); ctx.globalAlpha = 0.4 * plane.fade; ctx.fillStyle = colors.ink; ctx.beginPath();
    for (let i = 0; i < plane.w; i += pixel) { const [r] = plane.at(i, 0); let x = 0.37; for (let k = 0; k < 220; k++) x = f(x, r); for (let k = 0; k < (plane.rough ? 50 : 110) && Math.abs(x) < 1e6; k++) { x = f(x, r); const j = plane.px([r, x])[1]; if (j > -2 && j < plane.h + 2) ctx.rect(i, j, pixel, 1.2); } }
    ctx.fill(); ctx.restore();
    if (typeof now === 'number') plane.line([[now, y0], [now, y1]], { color: rate(), width: 1.8, dash: [5, 5] });
    return { title: T`Вправо ${name}, вверх значения x после долгого времени` };
  },
};
