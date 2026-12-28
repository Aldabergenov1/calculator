// Methods and pictures for problems with conditions G <= 0: steps with a projection, forces of the borders, a walk over corners, the path of a barrier.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, pair, show } from '../../engine/values.js';
import { gradientAt } from '../surfaces/terrain.js';
import { hessian } from '../surfaces/extrema.js';
import { BIND, add, dot, ink, rate, size } from '../surfaces/vector.js';
import { conditions, corner, holds, lowestOf, projector, feasible } from './search.js';
import { count, gone, longestOf } from './run.js';
import { inverse } from './ways.js';

const CLOSE = 1e-3; // a border not farther than this from a point acts on it: the point may have been put there by hand

/**
 * Multipliers of the borders at p: m >= 0 with which the sum of m times the gradients of the conditions comes closest to the gradient of f with a minus.
 * left: what stays without a balance, zero at a solution of Karush, Kuhn and Tucker.
 */
export function balance(f, rules, p) {
  const down = gradientAt(f, p).map((x) => -x), normals = rules.map((g) => (g(...p) >= -CLOSE ? gradientAt(g, p) : null)), active = normals.map((n, k) => (n && size(n) > 1e-9 ? k : -1)).filter((k) => k >= 0);
  let best = { m: rules.map(() => 0), left: down };
  const offer = (list, values) => {
    if (values.some((v) => !(v >= -1e-9))) return;
    const m = rules.map(() => 0); list.forEach((k, i) => { m[k] = Math.max(0, values[i]); });
    const left = list.reduce((v, k) => add(v, normals[k], -m[k]), down);
    if (size(left) < size(best.left) - 1e-9) best = { m, left };
  };
  for (const k of active) offer([k], [dot(down, normals[k]) / dot(normals[k], normals[k])]);
  active.forEach((i, a) => active.slice(0, a).forEach((j) => { const back = inverse([[normals[i][0], normals[j][0]], [normals[i][1], normals[j][1]]]); if (back) offer([i, j], back.map((r) => dot(r, down))); }));
  return { ...best, normals, down };
}

/** Corners of a bounded region with straight sides, in the order around it. */
function cornersOf(rules) {
  const found = [];
  rules.forEach((g, i) => rules.slice(0, i).forEach((h) => { const p = corner(g, h, [0, 0]); if (p && p.every((x) => Math.abs(x) < 1e4) && rules.whole(...p) <= 1e-7 && !found.some((q) => size(add(p, q, -1)) < 1e-6)) found.push(p); }));
  const middle = found.reduce((s, p) => add(s, p, 1 / found.length), [0, 0]), angle = (p) => Math.atan2(p[1] - middle[1], p[0] - middle[0]);
  return found.sort((p, q) => angle(p) - angle(q));
}

/** The lowest points of t f - sum ln(-g) for growing t: Newton's method with a careful step, each search starts from the last point. */
export function centralPath(f, rules, most) {
  let p = null, slack = -1e-9;
  for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) { const z = [-10 + i / 3, -10 + j / 3], w = rules.whole(...z); if (w < slack) { slack = w; p = z; } }
  p ??= feasible(rules); // a small region between the nodes
  if (!p || !(rules.whole(...p) < -1e-9)) throw new Error(T`У области нет внутренних точек`);
  const value = (t, z) => { let s = t * f(...z); for (const g of rules) { const v = g(...z); if (!(v < 0)) return Infinity; s -= Math.log(-v); } return s; };
  const out = [], ts = []; for (let t = Math.min(0.02, most / 2); t < most; t *= 1.45) ts.push(t); ts.push(most);
  for (const t of ts) {
    for (let k = 0; k < 40; k++) {
      let grad = gradientAt(f, p).map((x) => t * x), m = hessian(f, p).m.map((r) => r.map((x) => t * x));
      for (const g of rules) { const v = -g(...p), n = gradientAt(g, p), h = hessian(g, p).m; grad = add(grad, n, 1 / v); m = m.map((r, i) => r.map((x, j) => x + (n[i] * n[j]) / (v * v) + h[i][j] / v)); }
      const back = inverse(m), d = back ? back.map((r) => -dot(r, grad)) : grad.map((x) => -x), start = value(t, p);
      if (size(d) < 1e-11) break;
      let step = 1; while (step > 1e-12 && !(value(t, add(p, d, step)) <= start + 1e-4 * step * dot(grad, d))) step /= 2;
      if (step <= 1e-12) break;
      p = add(p, d, step);
    }
    out.push({ t, p });
  }
  return out;
}

// ---------- figures ----------

const saidPoint = (p) => show(p.map((x) => +x.toFixed(6) + 0), 4);

export const LIMITS = {
  functions: {
    multipliers: { args: 2, bind: BIND, functions: 2, f: (f, G) => { const rules = conditions(G), { m } = balance(f, rules, lowestOf(f, G).points[0]); return m.length === 1 ? m[0] : m; } }, // at the lowest point of the region
    wall: { args: 2, bind: BIND, f: (G, p) => { let s = 0; for (const v of [G(...pair(p))].flat()) { if (!(v < 0)) return NaN; s -= Math.log(-v); } return s; } }, // the barrier: grows without end near the border
    center: { args: 3, bind: BIND, functions: 2, f: (f, G, t) => centralPath(f, conditions(G), number(t)).at(-1).p },
    slideafter: { args: 5, bind: BIND, functions: 2, f: (f, G, p, h, n) => slideFrom(f, G, pair(p), number(h), count(n)).path.at(-1) },
  },
  shapes: {
    slide: { // gradient descent, after every step the point returns to the region by the shortest way
      args: 5, bind: BIND, functions: 2, color: rate,
      make: ([f, G, p, h, n]) => ({ f, ...slideFrom(f, G, pair(p), number(h), Math.min(200, count(n))) }),
      describe: ({ f, path }) => T`шагов ${path.length - 1}, в конце ${saidPoint(path.at(-1))}, высота ${show(f(...path.at(-1)), 4)}`,
      draw(plane, shape, { s, items }) {
        const { path, outs } = shape, points = gone({ path }, s, longestOf(items)), whole = points.length;
        for (let k = 0; k + 1 < whole; k++) { plane.line([path[k], outs[k]], { color: rate(), width: 2 }); if (size(add(outs[k], path[k + 1], -1)) > 1e-9) plane.line([outs[k], path[k + 1]], { color: ink(), width: 1.8, dash: [5, 4] }); }
        for (const p of path.slice(0, whole)) plane.dot(p, 3.2, rate());
        plane.dot(points.at(-1), 6, rate());
      },
      lift(plane, { f, path }, now) { if (f === now.f) plane.line(gone({ path }, now.s, longestOf(now.items)).map((p) => (now.inside(p) ? now.over(p) : null)), { color: rate(), width: 2.2 }); },
    },
    forces: { // the pull of f and the answers of the borders; without p at the lowest point of the region
      args: [2, 3], bind: BIND, functions: 2, color: ink,
      make: ([f, G, p]) => { const rules = conditions(G), at = p ? pair(p) : lowestOf(f, G).points[0]; return { at, ...balance(f, rules, at), inside: holds(rules, at) || rules.whole(...at) < CLOSE }; },
      describe: ({ m, left, inside }) => [T`множители ${show(m.length === 1 ? m[0] : m.map((x) => +x.toFixed(6)), 4)}`, !inside ? T`точка вне области` : size(left) < 0.02 ? T`силы уравновешены` : T`остаток ${show(size(left), 3)}`],
      draw(plane, { at, normals, m, down }) {
        const active = normals.map((n, k) => ({ n, k })).filter(({ n }) => n && size(n) > 1e-9), far = 0.45 * plane.view.scale * Math.min(plane.w, plane.h);
        if (active.length > 1) { const rays = active.map(({ n }) => add(at, n, far / size(n))); plane.line([at, ...rays], { closed: true, fill: colors.label, width: 0, alpha: 0.2 }); } // the cone of the borders
        for (const { n, k } of active) { plane.line([at, add(at, n, far / size(n))], { color: colors.label, width: 1.4, dash: [4, 5] }); if (m[k] > 1e-6) plane.arrow(at, add(at, n, -m[k]), { color: ink(), width: 3 }); }
        plane.arrow(at, add(at, down), { color: rate(), width: 3.5 });
        plane.dot(at, 5.5, ink());
      },
    },
    simplex: { // from the corner nearest to p along the sides to better and better neighbours
      args: 3, bind: BIND, functions: 2, color: rate,
      make([f, G, p]) {
        const rules = conditions(G), all = cornersOf(rules), n = all.length, value = (k) => f(...all[(k + n) % n]);
        if (n < 3) throw new Error(T`Нужен многоугольник: прямые границы, область ограничена`);
        let k = all.reduce((best, q, i) => (size(add(q, pair(p), -1)) < size(add(all[best], p, -1)) ? i : best), 0);
        const path = [all[k]];
        for (let i = 0; i < n; i++) { const next = value(k - 1) < value(k + 1) ? k - 1 : k + 1; if (!(value(next) < value(k) - 1e-9)) break; k = (next + n) % n; path.push(all[k]); }
        return { f, G, path, corners: all };
      },
      describe: ({ f, path, corners: all }) => T`углов ${all.length}, переходов ${path.length - 1}, в конце ${saidPoint(path.at(-1))}, высота ${show(f(...path.at(-1)), 4)}`,
      draw(plane, { path, corners: all }, { s, items }) {
        for (const p of all) plane.dot(p, 4, colors.label);
        const points = gone({ path }, s, longestOf(items));
        plane.line(points, { color: rate(), width: 4 }); points.forEach((p, k) => plane.dot(p, k === points.length - 1 ? 7 : 4.5, rate()));
      },
    },
    central: { // the lowest points of f with a barrier; the point for t and all before it
      args: 3, bind: BIND, functions: 2, color: rate,
      make: ([f, G, t]) => { if (!(number(t) > 0)) throw new Error(T`Вес функции должен быть больше нуля`); const rules = conditions(G), way = centralPath(f, rules, Math.min(1e6, Math.max(0.05, number(t)))); return { f, way, bound: rules.length / t }; },
      describe: ({ f, way, bound }) => T`точка ${saidPoint(way.at(-1).p)}, высота ${show(f(...way.at(-1).p), 5)}, до ответа не больше ${show(bound, 3)}`,
      draw(plane, { way }) { plane.line(way.map((o) => o.p), { color: rate(), width: 2.6 }); plane.dot(way.at(-1).p, 6.5, rate()); },
      lift(plane, { f, way }, now) { if (f === now.f) plane.line(way.map(({ p }) => (now.inside(p) ? now.over(p) : null)), { color: rate(), width: 2.4 }); },
    },
  },
};

function slideFrom(f, G, start, h, n) {
  const back = projector(G), path = [back(start)], outs = [];
  for (let k = 0; k < n; k++) { const p = path.at(-1), out = add(p, gradientAt(f, p), -h); if (!out.every((x) => Math.abs(x) < 1e6)) break; outs.push(out); path.push(back(out)); }
  return { G, path, outs };
}
