// One equation without x or t on the right: x' = f(x). The point lives on a line, and the graph of f over it is its velocity.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { attracts, between, body, drawRest, graph, rate, zeros } from './base.js';
import { contour } from './line.js';
import { reach, trace, valueAt, told } from './solver.js';

const LONG = 10; // the usual time of a motion
/** The motion from x0 for the time T: at(t), NaN after it has gone to infinity. */
function motion(f, x0, time) {
  const path = trace((t, [x]) => [f(x)], 0, [x0], time);
  return { time, path, at: (t) => valueAt(path, t)?.[0] ?? NaN, end: path.end ? path.ts.at(-1) : Infinity };
}
const spanOf = (values, usual = LONG) => { const t = values === undefined ? usual : number(values); if (!(t > 0)) throw new Error(T`Время должно быть больше нуля`); return t; };
const lifeLine = ({ path, end, time }) => (path.end === 'infinity' ? T`уходит в бесконечность при t = ${show(+end.toFixed(4))}` : told(path, path.end === 'wall' ? T`решение кончается при t = ${show(+end.toFixed(4))}` : T`при t = ${show(Math.min(end, time), 3)} точка в ${show(+path.ys.at(-1)[0].toFixed(6), 4)}`));

// ---------- a line ----------

function drawAxis(plane, f) {
  plane.axes({ grid: false });
  plane.line(graph(plane, f), { color: rate(), width: 2.4 });
  const [a, b] = plane.bounds, speeds = [], gap = 44;
  for (let i = gap / 2; i < plane.w; i += gap) { const [x] = plane.at(i, 0), v = f(x); if (Number.isFinite(v)) speeds.push([x, v]); }
  const most = Math.max(...speeds.map(([, v]) => Math.abs(v)), 1e-9);
  for (const [x, v] of speeds) { const long = Math.sign(v) * plane.view.scale * (8 + 26 * Math.min(1, Math.abs(v) / most) ** 0.6); if (Math.abs(v) > 1e-9) plane.arrow([x - long / 2, 0], [x + long / 2, 0], { color: rate(), width: 2.6 }); }
  for (const x of zeros(f, a, b)) drawRest(plane, [x, 0], attracts(f, x, (b - a) * 1e-4));
}
export const axis = {
  vars: ['x'],
  build(rates) {
    const f = rates["x'"], system = {
      kind: 'axis', f,
      draw: (plane) => drawAxis(plane, f),
      flow: (p, t) => reach((_, [x]) => [f(x)], 0, [number(p)], number(t))[0],
      readout: ([x]) => (Number.isFinite(f(x)) ? T`x = ${show(x, 3)}, скорость ${show(f(x), 3)}` : ''),
      range: (main) => main.bounds.slice(0, 2),
      figures: {
        orbit([x0, time]) {
          const go = motion(f, number(x0), spanOf(time));
          return {
            go, runs: true, lines: () => lifeLine(go), handles: [{ arg: 0, at: [x0, 0], value: (z) => z[0] }],
            time: { T: go.time, lines: [{ at: go.at, color: body() }], field: (t, x) => f(x) },
            draw(plane, { s }) {
              const x = go.at(Math.min(go.time, go.end) * s * 0.9999999), v = f(x);
              if (!Number.isFinite(x)) return;
              plane.line([[x0, 0], [x, 0]], { color: body(), width: 6, alpha: 0.5 });
              if (Number.isFinite(v)) plane.line([[x, 0], [x, v]], { color: rate(), width: 1.4, dash: [4, 5] });
              plane.dot([x, 0], 7, body());
            },
          };
        },
      },
    };
    return system;
  },
};

// ---------- a circle: the angle is counted from the bottom, as for a pendulum ----------

const onCircle = (a, r = 1) => [r * Math.sin(a), -r * Math.cos(a)];
export const circle = {
  vars: ['θ'],
  build(rates) {
    const f = rates['θ\''], turn = 2 * Math.PI;
    return {
      kind: 'circle', f,
      draw(plane) {
        plane.line(between(0, turn, 120).map((a) => onCircle(a)), { color: colors.axis, width: 2 });
        const all = between(0, turn, 24).slice(1).map((a) => [a, f(a)]), most = Math.max(...all.map(([, v]) => Math.abs(v)), 1e-9);
        for (const [a, v] of all) { const long = 0.05 + 0.17 * Math.min(1, Math.abs(v) / most); if (Math.abs(v) > 1e-9) plane.arrow(onCircle(a - (Math.sign(v) * long) / 2, 1.13), onCircle(a + (Math.sign(v) * long) / 2, 1.13), { color: rate(), width: 2.4 }); }
        for (const a of zeros(f, -1e-6, turn - 1e-6)) drawRest(plane, onCircle(a), attracts(f, a, 1e-4));
        for (const [k, name] of [[0, '0'], [1, 'π/2'], [2, 'π'], [3, '3π/2']]) { const [x, y] = plane.px(onCircle((k * Math.PI) / 2, 0.84)); plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle'; plane.write(name, x, y); }
      },
      flow: (p, t) => reach((_, [a]) => [f(a)], 0, [number(p)], number(t))[0],
      figures: {
        orbit([a0, time]) {
          const go = motion(f, number(a0), spanOf(time, 20));
          return {
            go, runs: true, lines: () => T`за это время ${show((go.at(go.time) - a0) / turn, 4)} оборота`, handles: [{ arg: 0, at: onCircle(a0), value: (z) => (Math.atan2(z[0], -z[1]) + turn) % turn }],
            time: { T: go.time, lines: [{ at: go.at, color: body() }], field: (t, a) => f(a) },
            draw(plane, { s }) { const a = go.at(go.time * s); plane.line([[0, 0], onCircle(a)], { color: body(), width: 2.6 }); plane.dot([0, 0], 3, colors.ink, null); plane.dot(onCircle(a), 8, body()); },
          };
        },
      },
    };
  },
};

// ---------- a parameter ----------

/** Name and value of the parameter: the second argument of f(x, r), if f is a row of the scene, otherwise r. */
function parameter(scene, f) {
  const name = scene.items.find((it) => it.fn === f)?.vars?.[1] ?? 'r', value = scene.byName.get(name)?.value;
  return { name, value: typeof value === 'number' ? value : null };
}
export const PARAMETER = {
  diagram: { // equilibria of x' = f(x, r) for all r from a to b, see diagramPanel
    args: 3, bind: ['x', 'r'], color: () => colors.ink, make: ([f, a, b]) => ({ f, from: number(a), to: number(b), aside: true }),
    describe: ({ f }, item, scene) => { const { name, value } = parameter(scene, f); if (value === null) return []; const all = zeros((x) => f(x, value), -10, 10, 2000); return T`при ${name} = ${show(value, 4)} равновесий ${all.length}`; },
  },
  sweep: { // r goes slowly from a to b and back, the point follows
    args: 4, bind: ['x', 'r'], color: body,
    make([f, a, b, x0]) {
      const [from, to] = [number(a), number(b)], half = 60, r = (t) => (t < half ? from + ((to - from) * t) / half : to + ((from - to) * (t - half)) / half);
      const path = trace((t, [x]) => [f(x, r(t))], 0, [number(x0)], 2 * half, 1e-7);
      return { f, r, half, at: (t) => valueAt(path, t)?.[0] ?? NaN, runs: true, aside: true };
    },
  },
};
export const diagramPanel = {
  label: 'Диаграмма', title: 'Равновесия при всех значениях параметра', when: (items) => ofType(items, 'diagram').length > 0,
  draw(plane, { items, main, scene, s }) {
    const [shape] = ofType(items, 'diagram');
    if (!shape) return { empty: T`Напиши diagram(f, -2, 2) для f(x, r), и здесь появятся равновесия при всех r.` };
    const { f, from, to } = shape, [x0, x1] = main.bounds, scale = ((to - from) * 1.06) / plane.w, { name, value } = parameter(scene, f);
    plane.view = { x: (from + to) / 2, y: (x0 + x1) / 2, scale, tall: (plane.h * scale) / (x1 - x0) };
    plane.axes({ grid: false });
    const marks = [], gap = 42;
    for (let i = gap / 2; i < plane.w; i += gap) for (let j = gap / 2; j < plane.h; j += gap) { const [r, x] = plane.at(i, j), v = f(x, r); if (Math.abs(v) > 1e-9) marks.push([[r, x], Math.sign(v)]); }
    for (const [p, up] of marks) plane.arrow([p[0], p[1] - up * 6 * plane.scaleY], [p[0], p[1] + up * 6 * plane.scaleY], { color: rate(), width: 1.5, alpha: 0.5 });
    const line = contour(plane, (r, x) => f(x, r), 0, 4), stable = [], not = [], e = 1e-4 * (x1 - x0);
    for (let k = 0; k + 1 < line.length; k += 3) { const [r, x] = line[k]; (f(x + e, r) < f(x - e, r) ? stable : not).push(line[k], line[k + 1], null); }
    plane.line(stable, { color: colors.ink, width: 3.4 });
    plane.line(not.filter((_, k) => Math.floor(k / 9) % 2 === 0 || !not[k]), { color: colors.ink, width: 2 }); // dashes: every third pair of short segments is left out
    if (value !== null) {
      plane.line([[value, x0], [value, x1]], { color: colors.label, width: 1.4, dash: [4, 5] });
      for (const { go } of ofType(items, 'orbit')) if (go) plane.dot([value, go.at(Math.min(go.time, go.end) * s * 0.9999999)], 6, body());
    }
    for (const { r, at, half } of ofType(items, 'sweep')) {
      const t = 2 * half * s, walk = (a, b) => between(a, b, 400).map((u) => [r(u), at(u)]);
      plane.line(walk(0, Math.min(t, half)), { color: body(), width: 3 }); if (t > half) plane.line(walk(half, t), { color: colors.series[2], width: 3 });
      plane.dot([r(t), at(t)], 7, t > half ? colors.series[2] : body());
    }
    return { title: T`Вправо ${name}, вверх равновесия x: сплошные устойчивы` };
  },
};

/** The potential V with x' = -V'(x): the point slides down and does not swing. */
export const hillPanel = {
  label: 'Яма', title: 'Потенциал: точка сползает вниз', when: (items) => items.some((it) => it.kind === 'rate' && it.name === "x'") && !items.some((it) => it.kind === 'rate' && it.name === "y'"),
  draw(plane, { items, main, scene, s }) {
    const { system } = scene;
    if (system?.kind !== 'axis') return { empty: T`Потенциал есть у одного уравнения x' = f(x).` };
    const [a, b] = main.bounds, n = 400, h = (b - a) / n, xs = between(a, b, n), V = [0];
    for (let k = 0; k < n; k++) { const v = -(h / 6) * (system.f(xs[k]) + 4 * system.f(xs[k] + h / 2) + system.f(xs[k + 1])); V.push(V[k] + (Number.isFinite(v) ? v : 0)); }
    const rests = zeros(system.f, a, b), at = (x) => { const k = Math.max(0, Math.min(n - 1, Math.floor((x - a) / h))), u = (x - xs[k]) / h; return V[k] + (V[k + 1] - V[k]) * u; };
    const seen = rests.length ? rests.map(at) : [Math.min(...V), Math.max(...V)], sorted = [...V].sort((p, q) => p - q), low = Math.min(...seen, sorted[Math.floor(0.05 * n)]), high = Math.max(...seen, sorted[Math.floor(0.7 * n)]), scale = (b - a) / plane.w;
    plane.view = { x: (a + b) / 2, y: (low + high) / 2, scale, tall: (0.6 * plane.h * scale) / Math.max(high - low, 1e-9) };
    plane.line([...xs.map((x, k) => [x, V[k]]), [b, plane.bounds[2]], [a, plane.bounds[2]]], { closed: true, fill: colors.grid, width: 0 });
    plane.line(xs.map((x, k) => [x, V[k]]), { color: colors.ink, width: 2.6 });
    for (const { go } of ofType(items, 'orbit')) if (go) { const x = go.at(Math.min(go.time, go.end) * s * 0.9999999); if (Number.isFinite(x)) { const [i, j] = plane.px([x, at(x)]); plane.dot(plane.at(i, j - 9), 9, body()); } }
    return { title: T`Рельеф V(x), скорость равна −V'(x)` };
  },
};
