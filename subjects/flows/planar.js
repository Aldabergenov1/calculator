// Two equations x' = f(x, y, t), y' = g(x, y, t), or one of the second order, x'' = f(x, x', t), in the plane (x, x').
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number, pair, show } from '../../engine/values.js';
import { between, body, drawRest, only, rate, whole } from './base.js';
import { apply, det2, expm, jacobian, roots2, scaled } from './linear.js';
import { inside, reach, trace, valueAt, told } from './solver.js';

const LONG = 12;

/** Arrows of a field over the plane; the longest ones are as long as the step between them. */
export function drawArrows(plane, F, { gap = 42, color = rate(), alpha = 0.72 } = {}) {
  const all = [];
  for (let i = (plane.w % gap) / 2; i <= plane.w; i += gap) for (let j = (plane.h % gap) / 2; j <= plane.h; j += gap) { const p = plane.at(i, j), [u, v] = F(p); if (Number.isFinite(u) && Number.isFinite(v)) all.push([p, u / plane.view.scale, v / plane.scaleY]); }
  const sizes = all.map(([, u, v]) => Math.hypot(u, v)).sort((a, b) => a - b), most = sizes[Math.floor(0.9 * (sizes.length - 1))] || 1, stems = [];
  const { ctx } = plane;
  ctx.save(); ctx.globalAlpha = alpha * plane.fade; ctx.fillStyle = color; ctx.beginPath();
  for (const [p, u, v] of all) {
    const size = Math.hypot(u, v); if (size < 1e-12) continue;
    const long = gap * 0.82 * Math.max(0.2, Math.min(1, (size / most) ** 0.6)), [x, y] = plane.px(p), [a, b] = [u / size, -v / size], [ex, ey] = [x + (a * long) / 2, y + (b * long) / 2], tip = Math.min(8, 0.5 * long);
    stems.push(plane.at(x - (a * long) / 2, y - (b * long) / 2), plane.at(ex - a * tip * 0.8, ey - b * tip * 0.8), null);
    ctx.moveTo(ex, ey); ctx.lineTo(ex - tip * (a + 0.42 * b), ey - tip * (b - 0.42 * a)); ctx.lineTo(ex - tip * (a - 0.42 * b), ey - tip * (b + 0.42 * a)); ctx.closePath();
  }
  ctx.fill(); ctx.restore();
  plane.line(stems, { color, width: 1.5, alpha });
}

/** Equilibria in a rectangle: Newton's method from the nodes of a grid. */
export function equilibria(F, [x0, x1, y0, y1], n = 13) {
  const out = [], size = Math.max(x1 - x0, y1 - y0);
  for (const a of between(x0, x1, n)) for (const b of between(y0, y1, n)) {
    let p = [a + 1e-3 * size, b - 7e-4 * size], ok = false;
    for (let k = 0; k < 24; k++) {
      const v = F(p), J = jacobian(F, p), d = det2(J); if (!v.every(Number.isFinite) || Math.abs(d) < 1e-12) break;
      const step = [(J[1][1] * v[0] - J[0][1] * v[1]) / d, (J[0][0] * v[1] - J[1][0] * v[0]) / d]; p = [p[0] - step[0], p[1] - step[1]];
      if (!(Math.hypot(...p) < 1e6)) break;
      if (Math.hypot(...step) < 1e-10 * (1 + Math.hypot(...p))) { ok = true; break; }
    }
    if (ok && p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 && out.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-5 * size)) out.push(p.map((x) => (Math.abs(x) < 1e-9 ? 0 : x)));
    if (out.length > 60) return out;
  }
  return out;
}
/** true, false or 'half' for a center, where the linear part does not decide. */
export function stable(F, p) { const [[a], [b]] = roots2(jacobian(F, p)); return Math.abs(Math.max(a, b)) < 1e-6 ? 'half' : Math.max(a, b) < 0; }

/** Points of a path up to the moment t, close enough to look smooth. */
export function pathPoints(plane, path, until, from = 0) {
  const { ts, ys } = path, out = [], pixel = Math.min(plane.view.scale, plane.scaleY);
  for (let k = 0; k < ts.length; k++) {
    if (Math.abs(ts[k]) > Math.abs(until)) break;
    if (Math.abs(ts[k]) >= Math.abs(from)) out.push(ys[k].slice(0, 2));
    if (k + 1 === ts.length) break;
    const far = Math.hypot(ys[k + 1][0] - ys[k][0], ys[k + 1][1] - ys[k][1]) / pixel, n = Math.min(24, Math.max(2, Math.ceil(far / 5)));
    for (let j = 1; j < n; j++) { const t = ts[k] + ((ts[k + 1] - ts[k]) * j) / n; if (Math.abs(t) <= Math.abs(until) && Math.abs(t) >= Math.abs(from)) out.push(inside(path, k, t).slice(0, 2)); }
  }
  const end = valueAt(path, until); if (end) out.push(end.slice(0, 2));
  return out;
}

const makePlane = (names, order2) => ({
  vars: names,
  build(rates) {
    const f = order2 ? null : rates["x'"], g = order2 ? rates["x''"] : rates["y'"], F = order2 ? (t, [x, v]) => [v, g(x, v, t)] : (t, [x, y]) => [f(x, y, t), g(x, y, t)];
    const probes = [[0.3, 0.7], [-1.1, 0.4], [1.7, -0.6]], moving = probes.some((p) => [1.3, 2.9].some((t) => { const [a, b] = [F(0, p), F(t, p)]; return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 1e-9; }));
    let found = null;
    const system = {
      kind: 'plane', order2, moving, F, still: (p) => F(0, p),
      /** The equilibria in the view, kept until the view changes. */
      rests(plane) { const box = plane.bounds, key = box.map((x) => x.toPrecision(6)).join(); if (found?.key !== key) found = { key, all: moving ? [] : equilibria(system.still, box) }; return found.all; },
      draw(plane, now) {
        plane.axes({ grid: false });
        const T1 = now.items.map((it) => it.shape?.time?.T ?? it.shape?.long).find(Boolean) ?? LONG, t = moving ? T1 * now.s : 0;
        drawArrows(plane, (p) => F(t, p));
        for (const p of system.rests(plane)) drawRest(plane, p, stable(system.still, p));
        const name = order2 ? "x'" : 'y', [, , , top] = plane.bounds, [ox] = plane.px([0, 0]);
        plane.tag(name, [plane.at(Math.max(4, Math.min(plane.w - 40, ox)), 0)[0], top], 8, 14); plane.tag('x', plane.at(plane.w - 22, Math.max(18, Math.min(plane.h - 8, plane.px([0, 0])[1]))), 0, -12);
      },
      flow: (p, t) => reach(F, 0, pair(p), number(t)),
      readout(z) { const v = F(0, z), at = `(${z.map((x) => show(x, 3)).join(', ')})`; return v.every(Number.isFinite) ? T`${at}  скорость ${`(${v.map((x) => show(x, 3)).join(', ')})`}` : at; },
      figures: {
        orbit([p, time]) {
          const long = time === undefined ? LONG : number(time), path = trace(F, 0, pair(p), long, 1e-8), end = path.ts.at(-1), at = (k) => (t) => valueAt(path, t)?.[k] ?? NaN;
          return {
            path, p, runs: true, at: (t) => valueAt(path, t), end, long,
            lines: () => (path.end === 'infinity' ? T`уходит в бесконечность при t = ${show(+end.toFixed(4))}` : told(path, T`при t = ${show(end, 3)} точка в ${`(${path.ys.at(-1).map((x) => show(+x.toFixed(6), 3)).join(', ')})`}`)),
            time: { T: long, lines: order2 ? [{ at: at(1), color: rate(), name: "x'", width: 1.6 }, { at: at(0), color: body(), name: 'x' }] : [{ at: at(0), color: body(), name: 'x' }, { at: at(1), color: colors.series[2], name: 'y' }] },
            draw(plane, { s }) {
              const now = end * s;
              if (s < 1) plane.line(pathPoints(plane, path, end, now), { color: body(), width: 1.4, alpha: 0.25 });
              plane.line(pathPoints(plane, path, now), { color: body(), width: 2.8 });
              const z = valueAt(path, now); if (!z) return;
              if (s < 1) { const v = F(now, z), size = Math.hypot(v[0] / plane.view.scale, v[1] / plane.scaleY); if (size > 0) plane.arrow(z, [z[0] + (v[0] / size) * 46, z[1] + (v[1] / size) * 46], { color: rate(), width: 3 }); }
              plane.dot(z, 6, body());
            },
          };
        },
      },
    };
    return system;
  },
});
export const planar = makePlane(['x', 'y', 't'], false);
export const second = makePlane(['x', "x'", 't'], true);

/** The matrix of the linear part at the equilibrium nearest to zero; for an equation with a force, of its free part. */
export function matrixOf(system) {
  const at = system.moving ? [0, 0] : equilibria(system.still, [-1, 1, -1, 1], 5).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0] ?? [0, 0];
  return jacobian(system.still, at);
}

// ---------- figures ----------

const isPlane = (items) => items.some((it) => it.kind === 'rate' && it.name === "x''") || ["x'", "y'"].every((name) => items.some((it) => it.kind === 'rate' && it.name === name));
export const PLANE = {
  area: only('plane', { // two solutions and the parallelogram between them
    args: 3, color: () => colors.series[3],
    make([p, q, time], { F }) {
      const long = number(time), two = [p, q].map((z) => trace(F, 0, pair(z), long, 1e-9)), at = (t) => two.map((path) => valueAt(path, t)), size = (t) => { const [a, b] = at(t); return a && b ? a[0] * b[1] - a[1] * b[0] : NaN; };
      return { at, size, long, runs: true };
    },
    describe: ({ size, long }) => T`площадь: сначала ${show(size(0), 4)}, при t = ${show(long, 3)} уже ${show(size(long), 4)}`,
    draw(plane, { at, long }, { s, item }) { const [a, b] = at(long * s); if (!a || !b) return; plane.line([[0, 0], a, [a[0] + b[0], a[1] + b[1]], b], { closed: true, fill: item.color, color: item.color, width: 1.4, alpha: 0.35 }); plane.arrow([0, 0], a, { color: body(), width: 3 }); plane.arrow([0, 0], b, { color: colors.series[2], width: 3 }); },
  }),
  response: only('plane', { // how strongly x'' = -k x - c x' + cos(w t) answers to the frequency w
    args: 1, color: rate, make([w], system) {
      const [[, one], [k, c]] = jacobian(system.still, [0, 0]); number(w);
      const size = (v) => 1 / Math.hypot(-k - v * v, c * v); if (!system.order2 || Math.abs(one - 1) > 1e-6) throw new Error(T`Отклик считается для x'' = -k x - c x' + cos(w t)`);
      return { w, k: -k, c: -c, size, lag: Math.atan2(-c * w, -k - w * w), aside: true };
    },
    describe: ({ w, size, lag }) => (Number.isFinite(size(w)) ? T`амплитуда ${show(size(w), 4)}, отставание ${show(lag, 3)}` : T`амплитуда растёт без предела`),
  }),
  kicks: only('plane', { // the force f(t) cut into n kicks for the time T
    args: 3, bind: 't', color: body, make([f, n, time], system) {
      const [[, one], [k, c]] = jacobian(system.still, [0, 0]), long = number(time), count = whole(n, 200, 1), h = long / count; if (!system.order2 || Math.abs(one - 1) > 1e-6) throw new Error(T`Толчки складываются для x'' = -k x - c x' + f(t)`);
      const A = [[0, 1], [k, c]], fine = 600, table = between(0, long, fine).map((t) => apply(expm(scaled(A, t)), [0, 1])[0]), answer = (t) => { if (t < 0) return 0; const x = (t / long) * fine, i = Math.min(fine - 1, Math.floor(x)); return table[i] + (table[i + 1] - table[i]) * (x - i); };
      const all = Array.from({ length: count }, (_, i) => { const t = (i + 0.5) * h; return { t, size: f(t) * h }; }), exact = trace((t, [x, v]) => [v, k * x + c * v + f(t)], 0, [0, 0], long, 1e-8);
      return { f, h, all, long, answer, sum: (t, until) => all.reduce((s, a) => (a.t <= until ? s + a.size * answer(t - a.t) : s), 0), exact: (t) => valueAt(exact, t)?.[0] ?? NaN, runs: true, aside: true };
    },
    describe: ({ sum, exact, long }) => T`в конце сумма ${show(sum(long, long), 4)}, решение ${show(exact(long), 4)}`,
  }),
};

// ---------- the second plane ----------

export const rootsPanel = {
  label: 'Корни', title: 'Собственные значения на комплексной плоскости', when: isPlane,
  draw(plane, { scene }) {
    const { system } = scene;
    if (system?.kind !== 'plane') return { empty: T`Корни есть у x'' = … и у пары x' = …, y' = ….` };
    const matrix = matrixOf(system);
    if (!matrix.flat(2).every(Number.isFinite)) return { empty: T`В нуле уравнение не определено, и корней там нет.` };
    const all = roots2(matrix), reach1 = 1.35 * Math.max(1.2, ...all.map(([a, b]) => Math.max(Math.abs(a), Math.abs(b)))), wide = 2 ** Math.ceil(Math.log2(reach1) * 2) / 2 ** Math.ceil(Math.log2(reach1));
    plane.view = { x: 0, y: 0, scale: (2 * Math.max(reach1, wide)) / Math.min(plane.w, plane.h) };
    const [x0, , y0, y1] = plane.bounds;
    plane.line([[0, y0], [x0, y0], [x0, y1], [0, y1]], { closed: true, fill: colors.grid, width: 0, alpha: 0.6 }); // here solutions decay
    plane.axes({ grid: false });
    plane.tag('Re λ', plane.at(plane.w - 48, plane.h / 2), 0, 26); plane.tag('Im λ', plane.at(plane.w / 2, 12), 8, 6);
    const twice = all[0][0] === all[1][0] && all[0][1] === all[1][1];
    all.forEach((p) => { if (Math.abs(p[1]) > 1e-9) plane.line([p, [0, p[1]]], { color: colors.label, width: 1, dash: [4, 5] }); plane.dot(p, twice ? 8 : 6.5, rate()); });
    const [[a, b], [c]] = all;
    return { title: Math.abs(b) > 1e-9 ? T`λ = ${show(a, 3)} ± ${show(b, 3)}i` : twice ? T`λ = ${show(a, 3)}, кратный корень` : T`λ = ${show(a, 3)} и ${show(c, 3)}` };
  },
};
export const responsePanel = {
  label: 'Отклик', title: 'Амплитуда установившихся колебаний при каждой частоте силы', when: (items) => ofType(items, 'response').length > 0,
  draw(plane, { items }) {
    const [shape] = ofType(items, 'response');
    if (!shape) return { empty: T`Напиши response(w), и здесь появится амплитуда при каждой частоте.` };
    const { size, w, k, c } = shape, far = Math.max(2.2 * Math.sqrt(Math.max(k, 0.01)), 1.15 * w), peak = Math.max(...between(0.01, far, 200).map(size)), high = Math.min(6 / Math.max(k, 0.2), Math.max(1.2 * peak, 2.5 / Math.max(k, 0.2))), scale = (1.06 * far) / plane.w;
    plane.view = { x: 0.5 * far, y: 0.46 * high, scale, tall: (plane.h * scale) / (1.08 * high) };
    plane.axes();
    plane.line(between(0.001, 1.05 * far, 500).map((v) => [v, Math.min(size(v), 1e4)]), { color: body(), width: 2.8 });
    const best = k - (c * c) / 2; if (best > 0 && Math.abs(c) > 1e-6) { const v = Math.sqrt(best); plane.line([[v, 0], [v, size(v)]], { color: colors.label, width: 1.3, dash: [4, 5] }); }
    if (Number.isFinite(size(w))) { plane.line([[w, 0], [w, size(w)]], { color: rate(), width: 2 }); plane.dot([w, size(w)], 6, rate()); }
    return { title: T`Вправо частота силы, вверх амплитуда; сейчас ${show(size(w), 3)}` };
  },
};
/** A part of a panel with a height of its own; y goes from low to high. */
export function part(plane, top, tall, [x0, x1], [low, high]) {
  const own = Object.assign(Object.create(plane), { h: tall }), scale = (x1 - x0) / plane.w;
  own.view = { x: (x0 + x1) / 2, y: (low + high) / 2, scale, tall: (tall * scale) / Math.max(high - low, 1e-9) };
  return { own, inside(paint) { const { ctx } = plane; ctx.save(); ctx.translate(0, top); ctx.beginPath(); ctx.rect(0, 0, plane.w, tall); ctx.clip(); paint(own); ctx.restore(); } };
}
export const kicksPanel = {
  label: 'Толчки', title: 'Сила нарезана на толчки, отклики складываются', when: (items) => ofType(items, 'kicks').length > 0,
  draw(plane, { items, s }) {
    const [shape] = ofType(items, 'kicks');
    if (!shape) return { empty: T`Напиши kicks(f, 12, 10), и здесь появятся толчки.` };
    const { f, h, all, long, answer, sum, exact } = shape, now = long * s, xs = [-0.03 * long, 1.03 * long], forces = [...between(0, long, 200).map(f), 0], span = (v) => { const [a, b] = [Math.min(...v), Math.max(...v)], pad = 0.15 * (b - a) || 1; return [a - pad, b + pad]; }, third = plane.h * 0.34;
    part(plane, 0, third, xs, span(forces)).inside((p) => {
      p.axes({ grid: false });
      for (const { t, size } of all) if (t <= now) p.line([[t - h / 2, 0], [t - h / 2, size / h], [t + h / 2, size / h], [t + h / 2, 0]], { closed: true, fill: rate(), color: rate(), width: 1, alpha: 0.45 });
      p.line(between(0, long, 300).map((t) => [t, f(t)]), { color: colors.ink, width: 2 }); p.write('f(t)', 12, 18, colors.ink, 'italic 18px "CMU Serif", Georgia, serif');
    });
    const ts = between(0, now, Math.max(2, Math.round(260 * s)));
    part(plane, third, plane.h - third, xs, span(between(0, long, 160).flatMap((t) => [exact(t), sum(t, long)]))).inside((p) => {
      p.axes({ grid: false });
      if (all.length <= 60) for (const a of all) if (a.t <= now) p.line([[a.t, 0], ...ts.filter((t) => t > a.t).map((t) => [t, a.size * answer(t - a.t)])], { color: rate(), width: 1.2, alpha: 0.5 });
      p.line(between(0, long, 300).map((t) => [t, exact(t)]), { color: body(), width: 6, alpha: 0.28 }); p.line(ts.map((t) => [t, sum(t, now)]), { color: body(), width: 2.6 }); p.write('x(t)', 12, 18, colors.ink, 'italic 18px "CMU Serif", Georgia, serif');
    });
    plane.line([plane.at(0, third), plane.at(plane.w, third)], { color: colors.axis, width: 1 });
    return { title: T`Оранжевые отклики на толчки складываются в синее решение` };
  },
};
/** A weight on a spring at the place x(t), under the plane (x, x'). */
export const springPanel = {
  label: 'Груз', title: 'Груз на пружине в том же положении', when: (items) => items.some((it) => it.kind === 'rate' && it.name === "x''") && !items.some((it) => it.name === "y''"), // two bodies have a panel of their own
  draw(plane, { items, main, s }) {
    const all = ofType(items, 'orbit').filter((o) => o.path && o.at);
    if (!all.length) return { empty: T`Напиши orbit((1, 0)), и здесь появится груз.` };
    const [x0, x1] = main.bounds, scale = (x1 - x0) / plane.w; plane.view = { x: (x0 + x1) / 2, y: 0, scale };
    const step = Math.min(120, plane.h / (all.length + 0.6)), { ctx } = plane;
    all.forEach((o, k) => {
      const z = o.at(o.end * s); if (!z) return;
      const y = plane.h / 2 + (k - (all.length - 1) / 2) * step, [i] = plane.px([z[0], 0]), box = Math.min(17, step / 3.4), coils = 14, wall = 10;
      ctx.save(); ctx.globalAlpha = plane.fade; ctx.strokeStyle = colors.label; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(wall, y - 1.7 * box); ctx.lineTo(wall, y + 1.7 * box); ctx.moveTo(0, y + box + 1); ctx.lineTo(plane.w, y + box + 1); ctx.stroke();
      ctx.strokeStyle = colors.ink; ctx.beginPath(); ctx.moveTo(wall, y); for (let n = 0; n <= coils; n++) ctx.lineTo(wall + ((i - box - wall) * (n + 0.5)) / (coils + 1), y + (n % 2 ? 1 : -1) * box * 0.55); ctx.lineTo(i - box, y); ctx.stroke();
      ctx.fillStyle = body(); ctx.fillRect(i - box, y - box, 2 * box, 2 * box); ctx.restore();
      const v = z[1] / main.view.scale; if (Math.abs(v) > 4) plane.arrow(plane.at(i, y), plane.at(i + v * 0.7, y), { color: rate(), width: 3 });
      ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = colors.label; ctx.beginPath(); const [zero] = plane.px([0, 0]); ctx.moveTo(zero, y - 2 * box); ctx.lineTo(zero, y + box); ctx.stroke(); ctx.restore();
    });
    return { title: T`Штрих отмечает положение покоя` };
  },
};
