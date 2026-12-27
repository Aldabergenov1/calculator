// Nonlinear flows on the plane: the glass over an equilibrium, lines of zero velocity, functions along the flow, fences, closed orbits, a pendulum.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { blend, colors, css } from '../../engine/theme.js';
import { matrix, number, pair, show } from '../../engine/values.js';
import { between, body, drawRest, only, rate } from './base.js';
import { contour } from './line.js';
import { apply, jacobian, roots2 } from './linear.js';
import { streams } from './linearity.js';
import { equilibria, pathPoints, stable } from './planar.js';
import { trace, valueAt } from './solver.js';

/** The equilibrium nearest to p. */
function nearest(system, p) {
  const all = [1, 4].flatMap((r) => equilibria(system.still, [p[0] - r, p[0] + r, p[1] - r, p[1] + r], 7)), far = (q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (!all.length) throw new Error(T`Рядом с этой точкой нет равновесия`);
  return all.sort((a, b) => far(a) - far(b))[0];
}

/** The closed orbit that the motion from p comes to: { path, period, gap }, gap is how far it is from being closed. null if it leaves or stops. */
export function closedOrbit(system, p) {
  let best = null;
  for (const wait of [0, 12, 60]) { const found = turnFrom(system, p, wait); if (found?.gap < 1e-7) return found; if (found) best = found; } // most orbits are there at once
  return best;
}
function turnFrom({ F, still }, p, wait) {
  const first = trace(F, 0, p, wait, 1e-9); if (['infinity', 'wall'].includes(first.end) || Math.max(...first.ys.at(-1).map(Math.abs)) > 1e5) return null;
  const a = first.ys.at(-1), v = still(a), speed = Math.hypot(...v); if (speed < 1e-5) return null;
  const path = trace(F, 0, a, 40, 1e-10), side = (z) => (z[0] - a[0]) * v[0] + (z[1] - a[1]) * v[1], size = Math.max(...path.ys.map((z) => Math.hypot(z[0] - a[0], z[1] - a[1])));
  if (size < 1e-4) return null;
  for (let k = 2; k < path.ts.length; k++) {
    if (!(side(path.ys[k - 1]) < 0 && side(path.ys[k]) >= 0)) continue;
    let [lo, hi] = [path.ts[k - 1], path.ts[k]]; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (side(valueAt(path, m)) < 0) lo = m; else hi = m; }
    const z = valueAt(path, hi), gap = Math.hypot(z[0] - a[0], z[1] - a[1]); if (gap < 0.3 * size) return { path, period: hi, gap: gap / size, size };
  }
  return null;
}

export const NONLINEAR = {
  functions: {
    jacobian: { args: 1, field: true, f(system, p) { if (system.kind !== 'plane') throw new Error(T`Нужны два уравнения: x' = … и y' = ….`); return matrix(jacobian(system.still, pair(p)).map((row) => row.map((x) => (Math.abs(x - Math.round(1e6 * x) / 1e6) < 1e-8 ? Math.round(1e6 * x) / 1e6 : x)))); } },
    period: { args: 1, field: true, f(system, p) { const found = system.kind === 'plane' && !system.moving ? closedOrbit(system, pair(p)) : null; if (!found) throw new Error(T`Отсюда точка не приходит на замкнутую кривую`); return found.period; } },
  },
  shapes: {
    grows: only('plane', { // where V(x, y) grows along the flow
      args: 1, bind: ['x', 'y'], color: rate, make: ([V], { still }) => ({ rate: (x, y) => { const [u, v] = still([x, y]), h = 1e-4; return ((V(x + h, y) - V(x - h, y)) * u + (V(x, y + h) - V(x, y - h)) * v) / (2 * h); }, V }),
      draw(plane, { rate: along }) {
        const { ctx } = plane, cell = plane.rough ? 14 : 8; ctx.save(); ctx.globalAlpha = 0.9 * plane.fade; ctx.fillStyle = css(blend(colors.paper, rate(), 0.24)); ctx.beginPath();
        for (let i = 0; i < plane.w; i += cell) for (let j = 0; j < plane.h; j += cell) if (along(...plane.at(i + cell / 2, j + cell / 2)) > 1e-9) ctx.rect(i, j, cell + 0.5, cell + 0.5);
        ctx.fill(); ctx.restore();
      },
    }),
    nullcline: only('plane', { // where x' = 0 (1) or y' = 0 (2)
      args: 1, make([n], system) { const k = number(n); if (k !== 1 && k !== 2) throw new Error(T`nullcline(1) — где x' = 0, nullcline(2) — где y' = 0`); return { k, f: (x, y) => system.still([x, y])[k - 1] }; },
      draw(plane, { k, f }, { item }) {
        const line = contour(plane, f, 0, 5), ticks = [], taken = [], half = 7;
        plane.line(line, { color: item.color, width: 2.4 });
        for (const p of line) if (p) { const [i, j] = plane.px(p); if (taken.every(([a, b]) => Math.hypot(a - i, b - j) > 26)) { taken.push([i, j]); ticks.push(plane.at(i - (k === 2 ? half : 0), j - (k === 1 ? half : 0)), plane.at(i + (k === 2 ? half : 0), j + (k === 1 ? half : 0)), null); } }
        plane.line(ticks, { color: item.color, width: 1.8 }); // the direction in which the flow crosses it
      },
    }),
    fence: only('plane', { // a circle and the way the flow crosses it
      args: 2, color: () => colors.ink,
      make([p, r], { still }) { const c = pair(p), R = number(r), all = Array.from({ length: 180 }, (_, k) => { const n = [Math.cos((Math.PI * k) / 90), Math.sin((Math.PI * k) / 90)], z = [c[0] + R * n[0], c[1] + R * n[1]], v = still(z); return { z, v, out: v[0] * n[0] + v[1] * n[1] }; }), most = Math.max(...all.map((a) => Math.abs(a.out)), 1e-12); return { c, R, all, says: all.every((a) => a.out < 1e-9 * most) ? 'in' : all.every((a) => a.out > -1e-9 * most) ? 'out' : 'both', handles: [{ arg: 1, at: [c[0] + R, c[1]], value: (z) => Math.max(0.05, Math.hypot(z[0] - c[0], z[1] - c[1])) }] }; },
      describe: ({ says }) => ({ in: T`поток всюду идёт внутрь`, out: T`поток всюду идёт наружу`, both: T`где-то внутрь, где-то наружу` })[says],
      draw(plane, { all }) {
        plane.line(all.map((a) => a.z), { closed: true, color: colors.ink, width: 2 });
        all.forEach(({ z, v, out }, k) => { if (k % 9) return; const size = Math.hypot(v[0] / plane.view.scale, v[1] / plane.scaleY); if (size > 0) plane.arrow(z, [z[0] + (v[0] / size) * 24, z[1] + (v[1] / size) * 24], { color: out > 0 ? rate() : body(), width: 2.4 }); });
      },
    }),
    cycle: only('plane', { // the closed orbit to which the motion from p comes
      args: 1, color: () => colors.series[3], make([p], system) { const at = pair(p); return { found: system.moving ? null : closedOrbit(system, at) }; },
      describe: ({ found }) => (!found ? T`замкнутой кривой нет` : found.gap < 1e-3 ? T`замкнутая кривая, период ${show(found.period, 5)}` : T`кривая ещё не замкнулась`),
      draw(plane, { found }, { item }) { if (found) plane.line(pathPoints(plane, found.path, found.period), { color: item.color, width: 5, alpha: 0.75 }); },
    }),
    lens: only('plane', { // the surroundings of the equilibrium nearest to p, see lensPanel
      args: 2, color: () => colors.ink, make([p, m], system) { const at = nearest(system, pair(p)), J = jacobian(system.still, at); return { at, J, m: Math.max(1, number(m)), system, runs: false }; },
      describe({ at, J }) { const [[a, b], [c]] = roots2(J), r = (x) => show(+x.toFixed(5), 3), where = `(${at.map(r).join(', ')})`; return Math.abs(b) > 1e-9 ? T`равновесие ${where}, λ = ${r(a)} ± ${r(Math.abs(b))}i` : T`равновесие ${where}, λ = ${r(a)} и ${r(c)}`; },
      draw(plane, { at, m }, { view }) { const half = (0.8 * view.size) / m; plane.line([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [at[0] + a * half, at[1] + b * half]), { closed: true, color: colors.ink, width: 2 }); },
    }),
  },
};

export const lensPanel = {
  label: 'Лупа', title: 'Окрестность равновесия и её линейное приближение', when: (items) => ofType(items, 'lens').some((o) => o.system),
  draw(plane, { items, view }) {
    const [shape] = ofType(items, 'lens');
    if (!shape) return { empty: T`Напиши lens(p, 10), и здесь появится окрестность равновесия.` };
    const { at, J, m, system } = shape, key = [m, plane.w, plane.h, view.size, plane.rough].join();
    plane.view = { x: at[0], y: at[1], scale: (1.6 * view.size) / m / Math.min(plane.w, plane.h) };
    if (shape.kept?.key !== key) { const room = plane.rough ? 80 : 50; shape.kept = { key, true: streams(plane, system.still, room), linear: streams(plane, (p) => apply(J, [p[0] - at[0], p[1] - at[1]]), room) }; }
    plane.axes({ grid: false });
    plane.line(shape.kept.linear, { color: colors.label, width: 1.4, dash: [5, 5] }); plane.line(shape.kept.true, { color: body(), width: 2 });
    drawRest(plane, at, stable(system.still, at));
    return { title: T`Увеличение ${show(m, 3)}: синее — поток, штрих — линейная система` };
  },
};
export const pendulumPanel = {
  label: 'Маятник', title: 'Маятник с тем же углом x', when: (items) => items.some((it) => it.kind === 'rate' && /sin\s*\(?\s*x/.test(it.text)) && items.some((it) => it.shape?.path),
  draw(plane, { items, s }) {
    const all = ofType(items, 'orbit').filter((o) => o.path && o.at);
    if (!all.length) return { empty: T`Напиши orbit((1, 0)), и здесь появится маятник.` };
    plane.view = { x: 0, y: 0, scale: 3 / Math.min(plane.w, plane.h) };
    plane.line(between(0, 2 * Math.PI, 90).map((a) => [Math.sin(a), -Math.cos(a)]), { color: colors.grid, width: 2 });
    all.forEach((o, k) => {
      const z = o.at(o.end * s); if (!z) return;
      const at = [Math.sin(z[0]), -Math.cos(z[0])], along = [Math.cos(z[0]), Math.sin(z[0])], color = k ? colors.series[1 + k] : body();
      plane.line([[0, 0], at], { color: colors.ink, width: 3 }); if (Math.abs(z[1]) > 0.03) plane.arrow(at, [at[0] + 0.3 * z[1] * along[0], at[1] + 0.3 * z[1] * along[1]], { color: rate(), width: 3 }); plane.dot(at, 13, color);
    });
    plane.dot([0, 0], 4, colors.ink);
    const z = all[0].at(all[0].end * s) ?? [0, 0]; return { title: T`угол ${show(z[0], 3)}, скорость ${show(z[1], 3)}` };
  },
};
