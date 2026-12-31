// A probability on functions. A Gaussian process is given by its kernel, here a function of the distance k(x): any formula in x, and one that is not a
// kernel is refused by its matrix. band and draws show what is believed about the function before the examples and after them; evidence tells how
// probable the examples are. fan is the same belief for straight lines: a cloud of weights on the panel, a fan of lines on the plane.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isHidden, number, show } from '../../engine/values.js';
import { hash, seedOf, uniform } from '../chance/trials.js';
import { bell, current, seen, tableOf } from './sample.js';
import { drawCurve, overWorld } from './curves.js';
import { model } from './wide.js';
import { backward, cholesky, dot, forward } from './solve.js';

const PROBES = [0, 0.1234, 0.37, 0.71, 1.13, 1.9, 2.83, 4.1, 7.3]; // two kernels equal here are the same kernel
const positive = (x) => { if (!(number(x) > 0)) throw new Error(T`Это число должно быть больше нуля`); return x; };
const noise = (s) => { if (!(number(s) >= 0)) throw new Error(T`Разброс не бывает отрицательным`); return s; };
const asked = () => new Error(T`Нужен процесс: gp(exp(-x^2/2), D, 0.3)`);
const refuse = () => new Error(T`Это не ядро: матрица Грама не положительна`);
const top = (k) => { const v = number(k(0)); if (!(v > 0)) throw refuse(); return v; };
/** Cholesky factor with the smallest addition to the diagonal that helps against rounding. */
function factor(a, size) { for (const e of [1e-9, 1e-7, 1e-5]) { const l = cholesky(a.map((r, i) => r.map((x, j) => (i === j ? x + e * size : x)))); if (l) return l; } throw refuse(); }
/** What is known after the examples m: mean(x), dev(x), and the numbers for the evidence. */
/** The same kernel without a typed formula if it is a bell: it is asked about millions of times. */
function quickly(k) {
  const c = k(0), r = Math.log(k(1) / c); if (!(r < 0 && r > -600)) return k;
  return PROBES.every((d) => Math.abs(k(d) - c * Math.exp(r * d * d)) <= 1e-13 * c) ? (d) => c * Math.exp(r * d * d) : k;
}
function fit(typed, m, s) {
  const k = quickly(typed);
  const size = top(k), y = m.map((r) => r[1]), l = factor(m.map((p, i) => m.map((q, j) => k(Math.abs(p[0] - q[0])) + (i === j ? s * s : 0))), size + s * s), a = backward(l, forward(l, y)), near = (x) => { const out = Array(m.length); for (let i = 0; i < m.length; i++) out[i] = k(Math.abs(x - m[i][0])); return out; };
  return { l, a, size, near, mean: (x) => dot(near(x), a), dev: (x) => { const v = forward(l, near(x)); return Math.sqrt(Math.max(0, size - dot(v, v))); }, match: -dot(y, a) / 2, simple: -l.reduce((t, r, i) => t + Math.log(r[i]), 0) };
}
const kept = new WeakMap(), NONE = {};
const fitted = (k, D, s) => { const of = kept.get(D ?? NONE) ?? new Map(), key = [...PROBES.map(k), s].join(); kept.set(D ?? NONE, of); if (!of.has(key)) { if (of.size > 300) of.clear(); of.set(key, fit(k, D ? tableOf(D) : [], noise(s))); } return of.get(key); };
export const PROCESS = {
  gp: { args: [2, 3], bind: 'x', f: (k, D, s = 0) => { const r = fitted(k, D, s); return model(r.a, { line: r.mean, dev: r.dev, about: () => T`процесс помнит примеров ${D.m.length}` }); } },
  unsure: { args: 2, f: (g, x) => { if (!g?.dev) throw asked(); return g.dev(number(x)); } },
  evidence: { args: [2, 3], bind: 'x', f: (k, D, s = 0) => { const r = fitted(k, D, s); return r.match + r.simple - (D.m.length / 2) * Math.log(2 * Math.PI); } },
  match: { args: [2, 3], bind: 'x', f: (k, D, s = 0) => fitted(k, D, s).match },
  simple: { args: [2, 3], bind: 'x', f: (k, D, s = 0) => fitted(k, D, s).simple },
  covers: { args: 2, bind: 'x', f: (f, g) => { if (!g?.dev) throw asked(); return overWorld((x) => +(Math.abs(f(x) - g.line(x)) <= 2 * g.dev(x)), 40); } }, // the share of the world where the truth is inside the band
};
const make = ([k, D = null, s = 0]) => { top(k); noise(s); if (D && !isHidden(D)) fitted(k, D, s); return { k, D, s }; };
const now = ({ k, D, s }, options) => { const m = D && current(D, options); if (D && !m) return null; try { return fitted(k, m, s); } catch { return null; } };
export const band = { // the mean and two deviations to both sides
  args: [1, 3], bind: 'x', color: seen, fixed: true, make,
  under(plane, shape, { options }) {
    const r = now(shape, options); if (!r) return;
    const [x0, x1] = plane.bounds, xs = Array.from({ length: 161 }, (_, j) => x0 + ((x1 - x0) * j) / 160), mid = xs.map(r.mean), dev = xs.map(r.dev);
    plane.line([...xs.map((x, j) => [x, mid[j] + 2 * dev[j]]), ...xs.map((x, j) => [x, mid[j] - 2 * dev[j]]).reverse()], { closed: true, width: 0, fill: seen(), alpha: 0.22 });
    plane.line(xs.map((x, j) => [x, mid[j]]), { color: seen(), width: 3 });
  },
};
const HALF = 7, STEP = 0.05, SHOWN = 5, MANY = 200, GRID = Array.from({ length: Math.round((2 * HALF) / STEP) + 1 }, (_, j) => -HALF + j * STEP);
const normals = (seed, trial, n) => Array.from({ length: n }, (_, j) => bell(uniform(seed, hash('process'), 2 * (trial * 1000 + j)), uniform(seed, hash('process'), 2 * (trial * 1000 + j) + 1)));
/** Values of random functions on the grid: the mean plus the factor of the covariance times independent normal numbers. */
function thrown(shape, options) {
  const r = now(shape, options), seed = seedOf(options), old = shape.kept; if (!r) return null; if (old?.seed === seed && old.r === r) return old;
  const mean = GRID.map(r.mean), half = GRID.map((x) => forward(r.l, r.near(x))), all = GRID.map((_, d) => shape.k(d * STEP)), l = factor(GRID.map((_, i) => GRID.map((_, j) => all[Math.abs(i - j)] - dot(half[i], half[j]))), r.size);
  const curve = (t) => { const z = normals(seed, t, GRID.length); return mean.map((v, i) => { let s = v; for (let j = 0; j <= i; j++) s += l[i][j] * z[j]; return s; }); };
  return (shape.kept = { seed, r, curves: Array.from({ length: shape.D ? SHOWN : MANY }, (_, t) => curve(t)) });
}
const LINES_OF = [1, 2, 3, 4, 6];
export const draws = {
  args: [1, 3], bind: 'x', color: seen, fixed: true, make: (all) => ({ ...make(all), random: true }),
  describe(shape, item, scene, options) {
    let r; try { r = thrown(shape, options); } catch (e) { return [e.message]; } if (!r || shape.D) return [];
    const ups = r.curves.reduce((s, c) => s + c.reduce((n, y, j) => n + (j && c[j - 1] < 0 && y >= 0), 0), 0); return [T`пересекают ноль снизу вверх ${show(ups / (MANY * 2 * HALF), 2)} раза на единицу длины`];
  },
  draw(plane, shape, { options }) { let r; try { r = thrown(shape, options); } catch { return; } if (r) r.curves.slice(0, SHOWN).forEach((c, t) => plane.line(c.map((y, j) => [GRID[j], y]), { color: colors.series[LINES_OF[t]], width: 1.8, alpha: 0.9 })); },
};

/** The belief about the weights (w₀, w₁) of a line: before the examples both are normal with the deviation t, the noise of the answers is s. */
function belief({ D, t, s }, options) {
  const m = D ? current(D, options)?.m : []; if (!m) return null;
  let [a, b, c] = [1 / t ** 2, 0, 1 / t ** 2], [p, q] = [0, 0]; for (const [x, y] of m) { a += 1 / s ** 2; b += x / s ** 2; c += x ** 2 / s ** 2; p += y / s ** 2; q += (x * y) / s ** 2; }
  const det = a * c - b * b, cov = [[c / det, -b / det], [-b / det, a / det]]; return { m, mean: [cov[0][0] * p + cov[0][1] * q, cov[1][0] * p + cov[1][1] * q], cov, l: cholesky(cov) };
}
const FAN = 14, chosen = (r, options) => Array.from({ length: FAN }, (_, j) => { const [u, v] = normals(seedOf(options), 500 + j, 2); return [r.mean[0] + r.l[0][0] * u, r.mean[1] + r.l[1][0] * u + r.l[1][1] * v]; });
export const fan = {
  args: [1, 3], color: seen, fixed: true,
  make(all) { if (all.length === 2) throw new Error(T`Нужны выборка, разброс весов и шум: fan(D, 1, 0.5)`); const [D, t, s] = all.length === 1 ? [null, all[0], 1] : all; positive(t); positive(s); if (D && !isHidden(D)) tableOf(D); return { D, t, s, random: true }; },
  describe(shape, item, scene, options) { const r = belief(shape, options); return r ? [T`веса ${show(r.mean, 3)}, разбросы ${show(r.cov.map((v, j) => Math.sqrt(v[j])), 3)}`] : []; },
  under(plane, shape, { options }) { const r = belief(shape, options); if (!r) return; for (const [a, b] of chosen(r, options)) drawCurve(plane, (x) => a + b * x, { color: seen(), width: 1.3, alpha: 0.55 }); drawCurve(plane, (x) => r.mean[0] + r.mean[1] * x, { color: seen(), width: 3 }); },
};
export const beliefPanel = {
  label: 'Веса', title: 'Облако весов: сдвиг по горизонтали, наклон по вертикали', when: (items) => ofType(items, 'fan').length > 0,
  draw(plane, { items, options }) {
    const [shape] = ofType(items, 'fan'), r = shape && belief(shape, options); if (!r) return { empty: T`Напиши fan(D, 1, 0.5), и здесь появится облако весов.` };
    plane.view = { x: 0, y: 0, scale: (6.4 * shape.t) / Math.min(plane.w, plane.h) }; plane.axes();
    for (const size of [2, 1]) plane.line(Array.from({ length: 73 }, (_, j) => { const [u, v] = [size * Math.cos((j * Math.PI) / 36), size * Math.sin((j * Math.PI) / 36)]; return [r.mean[0] + r.l[0][0] * u, r.mean[1] + r.l[1][0] * u + r.l[1][1] * v]; }), { closed: true, color: seen(), width: 2, fill: `${seen()}22` });
    for (const w of chosen(r, options)) plane.dot(w, 3.5, seen(), null); plane.dot(r.mean, 6, seen());
    for (const { c } of ofType(items, 'curve')) { const v = current(c, options); if (v?.length === 2 && !v.line) plane.dot(v, 6.5, colors.ink); }
    return { title: T`Каждая точка — одна прямая` };
  },
};
