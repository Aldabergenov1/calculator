// What a flow does to the whole plane: straight trajectories, the sheet with a grid, a drop, the exponential of a matrix; trace and determinant.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, matrix, number, pair, show } from '../../engine/values.js';
import { between, body, only, rate, whole } from './base.js';
import { apply, det2, eigenvector, expm, jacobian, plus, roots2, scaled, times, trace2, unit } from './linear.js';
import { equilibria, matrixOf } from './planar.js';

const square = (A) => { if (!isMatrix(A) || A.m.length !== A.m[0].length) throw new Error(T`Нужна квадратная матрица`); return A.m; };
/** The matrix of the system if it is linear with zero at rest, otherwise null. */
function linearOf({ still, moving }) {
  if (moving) return null;
  const J = jacobian(still, [0, 0]), fits = [[0, 0], [1.3, -0.7], [-2.1, 1.9]].every((p) => { const a = still(p), b = apply(J, p); return Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6 * (1 + Math.hypot(...b)); });
  return fits ? J.map((row) => row.map((x) => (Math.abs(x - Math.round(x)) < 1e-8 ? Math.round(x) : x))) : null;
}
/** Where the flow brings points in the time t: a function of a point. */
/** One step of Runge and Kutta from the state p at the moment s. */
const rungeStep = (F, s, p, h) => { const a = F(s, p), go = (d, c) => [p[0] + c * d[0], p[1] + c * d[1]], b = F(s + h / 2, go(a, h / 2)), c = F(s + h / 2, go(b, h / 2)), d = F(s + h, go(c, h)); return [p[0] + (h / 6) * (a[0] + 2 * b[0] + 2 * c[0] + d[0]), p[1] + (h / 6) * (a[1] + 2 * b[1] + 2 * c[1] + d[1])]; };
/** Many points that go together for the time long: a function of time. The way is computed once, a moment between two steps costs one more step. */
function crowd(system, points, long) {
  if (linearOf(system)) return (t) => points.map(flowMap(system, t));
  const n = Math.max(1, Math.min(90, Math.ceil(Math.abs(long) * 14))), h = long / n || 1, all = [points]; for (let k = 0; k < n; k++) all.push(all[k].map((p) => { const q = rungeStep(system.F, k * h, p, h); return q.every((x) => Math.abs(x) < 1e6) ? q : [NaN, NaN]; }));
  return (t) => { const k = Math.max(0, Math.min(n, Math.floor(t / h + 1e-9))), rest = t - k * h; return Math.abs(rest) < 1e-9 ? all[k] : all[k].map((p) => rungeStep(system.F, k * h, p, rest)); };
}
export function flowMap(system, t) {
  const A = linearOf(system);
  if (A) { const M = expm(scaled(A, t)); return (p) => apply(M, p); }
  const n = Math.max(1, Math.min(90, Math.ceil(Math.abs(t) * 14))), h = t / n, { F } = system;
  return (p) => {
    for (let k = 0; k < n; k++) { p = rungeStep(F, k * h, p, h); if (!p.every((x) => Math.abs(x) < 1e6)) return [NaN, NaN]; }
    return p;
  };
}
const FLAG = [[0, 0], [0, 1], [0.7, 1], [0.7, 0.78], [0.25, 0.78], [0.25, 0.6], [0.55, 0.6], [0.55, 0.38], [0.25, 0.38], [0.25, 0]]; // a letter F: it shows turns and reflections
/** The grid of whole numbers and the letter F after the map. */
function drawSheet(plane, map, color, { size = 3, alpha = 0.55, straight = false } = {}) {
  const line = (f) => between(-size, size, straight ? 1 : 36).map((s) => map(f(s))), all = [];
  for (let k = -size; k <= size; k++) all.push(...line((s) => [s, k]), null, ...line((s) => [k, s]), null);
  plane.line(all, { color, width: 1.3, alpha });
  plane.line(FLAG.map(map), { closed: true, fill: color, color, width: 1.5, alpha: 0.75 });
}
const areaInside = (ps) => Math.abs(ps.reduce((s, p, k) => { const q = ps[(k + 1) % ps.length]; return s + p[0] * q[1] - p[1] * q[0]; }, 0)) / 2;
const round = (x) => +x.toFixed(6);

export const LINEARITY = {
  functions: {
    expm: { args: 1, f: (A) => matrix(expm(square(A))) },
    partial: { args: 2, f: (A, n) => { const a = square(A); let sum = unit(a.length), term = sum; for (let k = 1; k <= whole(n, 40); k++) { term = scaled(times(term, a), 1 / k); sum = plus(sum, term); } return matrix(sum); } }, // I + A + … + A^n/n!
  },
  shapes: {
    portrait: only('plane', { // lines of the flow at about equal distances; n is how dense they are
      args: 1, color: () => colors.label, make: ([n], system) => ({ system, room: 84 / whole(n, 6, 1) }),
      draw(plane, shape) { // kept until the field or the view changes: a motion along s does not touch it
        const { system, room } = shape, key = [...plane.bounds, plane.w, plane.rough].join();
        if (shape.kept?.key !== key) shape.kept = { key, line: streams(plane, system.still, plane.rough ? 1.7 * room : room) };
        plane.line(shape.kept.line, { color: colors.label, width: 1.3, alpha: 0.75 });
      },
    }),
    image: { // the sheet after a matrix
      args: 1, make([A]) { const a = square(A); if (a.length !== 2) throw new Error(T`Нужна матрица 2 на 2`); return { a }; }, describe: ({ a }) => T`площадь меняется в ${show(round(det2(a)), 4)} раза`,
      draw(plane, { a }, { item }) { drawSheet(plane, (p) => apply(a, p), item.color, { straight: true }); },
    },
    sheet: only('plane', { // the sheet that has gone with the flow for the time T
      args: 1, color: body, make: ([time], system) => ({ system, long: number(time), runs: true }),
      draw(plane, { system, long }, { s }) { drawSheet(plane, flowMap(system, long * s), body()); },
    }),
    drop: only('plane', { // a drop with the center p and the radius r
      args: 3, color: body,
      make([p, r, time], system) { const c = pair(p), R = number(r), long = number(time), rim = Array.from({ length: 90 }, (_, k) => [c[0] + R * Math.cos((2 * Math.PI * k) / 90), c[1] + R * Math.sin((2 * Math.PI * k) / 90)]), at = crowd(system, rim, long); return { rim, at, long, runs: true, area: (t) => areaInside(at(t)) }; },
      describe: ({ area, long }) => T`площадь капли: сначала ${show(area(0), 4)}, при t = ${show(long, 3)} уже ${show(area(long), 4)}`,
      draw(plane, { rim, at, long }, { s }) { plane.line(rim, { closed: true, color: colors.label, width: 1.4, dash: [4, 5] }); plane.line(at(long * s), { closed: true, fill: body(), color: body(), width: 2, alpha: 0.5 }); },
    }),
    eigen: only('plane', { // straight trajectories at the equilibrium nearest to p
      args: 1, color: () => colors.series[2],
      make([p], system) {
        const at = pair(p), [rest] = equilibria(system.still, [at[0] - 1, at[0] + 1, at[1] - 1, at[1] + 1], 5).sort((a, b) => Math.hypot(a[0] - at[0], a[1] - at[1]) - Math.hypot(b[0] - at[0], b[1] - at[1])), J = jacobian(system.still, rest ?? at), all = roots2(J), real = Math.abs(all[0][1]) < 1e-9, twice = real && Math.abs(all[0][0] - all[1][0]) < 1e-9;
        const star = twice && Math.abs(J[0][1]) + Math.abs(J[1][0]) < 1e-7;
        return { at: rest ?? at, all, real, twice, star, lines: !real || star ? [] : (twice ? all.slice(0, 1) : all).map(([m]) => ({ m, v: eigenvector(J, m) })) };
      },
      describe({ all: [[a, b], [c]], real, twice, star, lines }) {
        if (!real) return T`прямых нет: λ = ${show(round(a), 3)} ± ${show(round(Math.abs(b)), 3)}i`;
        if (star) return T`λ = ${show(round(a), 3)}, прямая каждая`;
        const name = ({ v: [x, y] }) => (Math.abs(x) < 1e-7 ? '(0, 1)' : `(1, ${show(round(y / x), 3)})`);
        return twice ? T`λ = ${show(round(a), 3)} дважды, прямая одна: ${name(lines[0])}` : [T`λ = ${show(round(a), 3)}, направление ${name(lines[0])}`, T`λ = ${show(round(c), 3)}, направление ${name(lines[1])}`];
      },
      draw(plane, { at, lines }, { item }) {
        const [x0, x1, y0, y1] = plane.bounds, far = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(at[0], at[1]), near = 0.3 * Math.min(plane.w, plane.h) * plane.view.scale;
        for (const { m, v } of lines) {
          plane.line([[at[0] - far * v[0], at[1] - far * v[1]], [at[0] + far * v[0], at[1] + far * v[1]]], { color: item.color, width: 2.2 });
          for (const way of [1, -1]) { const p = [at[0] + way * near * v[0], at[1] + way * near * v[1]], d = way * Math.sign(m) * 0.12 * near; if (Math.abs(m) > 1e-9) plane.arrow([p[0] - d * v[0], p[1] - d * v[1]], [p[0] + d * v[0], p[1] + d * v[1]], { color: item.color, width: 4 }); }
        }
      },
    }),
  },
};

/** Lines of the flow for a background: a new one starts where there is room and stops when it comes close to another. */
export function streams(plane, F, room) {
  const taken = new Map(), out = [], key = (a, b) => 10000 * Math.floor(a / room) + Math.floor(b / room), near = 0.55 * room, limit = plane.rough ? 6 : 3.2;
  const crowded = ([a, b], own) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [x, y, id] of taken.get(key(a + i * room, b + j * room)) || []) if (id !== own && Math.hypot(a - x, b - y) < near) return true; return false; };
  const speed = (z) => { const [u, v] = F(plane.at(...z)), a = u / plane.view.scale, b = -v / plane.scaleY, n = Math.hypot(a, b); return n > 1e-9 && Number.isFinite(n) ? [a / n, b / n] : null; };
  for (let j = room / 2; j < plane.h; j += room) for (let i = room / 2; i < plane.w; i += room) {
    if (crowded([i, j], -1)) continue;
    const id = out.length, arm = (way) => { const line = []; let z = [i, j]; for (let k = 0; k < 420; k++) { const a = speed(z); if (!a) break; const b = speed([z[0] + (way * limit * a[0]) / 2, z[1] + (way * limit * a[1]) / 2]); if (!b) break; z = [z[0] + way * limit * b[0], z[1] + way * limit * b[1]]; if (z[0] < -6 || z[1] < -6 || z[0] > plane.w + 6 || z[1] > plane.h + 6 || crowded(z, id)) break; line.push(z); if (k > 24 && Math.hypot(z[0] - i, z[1] - j) < limit) break; } return line; };
    const line = [...arm(-1).reverse(), [i, j], ...arm(1)];
    // The points stand closer than it matters: every third one is remembered.
    for (const [i, [a, b]] of line.entries()) { if (i % 3) continue; const k = key(a, b); if (!taken.has(k)) taken.set(k, []); taken.get(k).push([a, b, id]); }
    if (line.length > 8) out.push(line);
  }
  return out.flatMap((line) => [...line.map(([a, b]) => plane.at(a, b)), null]);
}

/** The name of a portrait by the trace and the determinant. */
export function portraitName(t, d) {
  const e = 1e-7, q = t * t - 4 * d;
  if (d < -e) return T`седло`;
  if (Math.abs(d) <= e) return T`целая прямая равновесий`;
  if (Math.abs(t) <= e) return T`центр`;
  const calm = t < 0;
  if (Math.abs(q) <= 1e-6 * Math.max(1, t * t)) return calm ? T`граница узла и фокуса, устойчив` : T`граница узла и фокуса, неустойчив`;
  return q > 0 ? (calm ? T`устойчивый узел` : T`неустойчивый узел`) : calm ? T`устойчивый фокус` : T`неустойчивый фокус`;
}
export const tracePanel = {
  label: 'След и определитель', title: 'Все портреты линейных систем на одной карте', when: (items) => items.some((it) => it.kind === 'rate' && it.name === "x''") || ["x'", "y'"].every((name) => items.some((it) => it.kind === 'rate' && it.name === name)),
  draw(plane, { scene }) {
    const { system } = scene;
    if (system?.kind !== 'plane') return { empty: T`Нужны два уравнения: x' = … и y' = ….` };
    const A = matrixOf(system), t = round(trace2(A)), d = round(det2(A)), far = 1.25 * Math.max(3, Math.abs(t), Math.abs(d) * 0.8);
    plane.view = { x: 0, y: 0.22 * far, scale: (2 * far) / Math.min(plane.w, plane.h) };
    const [x0, x1, y0, y1] = plane.bounds, bow = between(x0, x1, 120).map((x) => [x, (x * x) / 4]);
    plane.line([[x0, 0], [x0, y1], [0, y1], [0, 0]], { closed: true, fill: colors.grid, width: 0, alpha: 0.7 }); // stable
    plane.axes({ grid: false });
    plane.line(bow, { color: colors.ink, width: 2 });
    plane.tag('tr', plane.at(plane.w - 24, plane.px([0, 0])[1]), 0, -12); plane.tag('det', plane.at(plane.px([0, 0])[0], 12), 8, 4);
    const { ctx } = plane, write = (text, x, y) => { const [i, j] = plane.px([x, y]); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (y > y0 && y < y1) plane.write(text, i, j); };
    write(T`седло`, 0, 0.5 * y0); write(T`узел`, 0.72 * x0, 0.045 * far * far * 0.5); write(T`узел`, 0.72 * x1, 0.045 * far * far * 0.5); write(T`фокус`, 0.3 * x0, 0.62 * y1); write(T`фокус`, 0.3 * x1, 0.62 * y1);
    plane.dot([t, d], 7, rate());
    return { title: T`след ${show(t, 3)}, определитель ${show(d, 3)}: ${portraitName(t, d)}` };
  },
};
