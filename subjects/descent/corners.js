// Functions with corners: all slopes that support a graph at a point, the proximal step, steps that melt, and the way of the solution as the price of |w| grows.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isVector, number, pair, show } from '../../engine/values.js';
import { onGraph } from '../functions/graph.js';
import { fingerprint, strokes } from '../surfaces/relief.js';
import { levelLine, sample } from '../surfaces/terrain.js';
import { BIND, add, body, ink, rate, size } from '../surfaces/vector.js';
import { golden } from './search.js';
import { count, way } from './run.js';
import { bend, eigen, slope } from './ways.js';

/** Towards zero by l, and zero if it is closer than l. */
export const soft = (v, l) => (Math.abs(v) <= l ? 0 : v - Math.sign(v) * l);

const FAR = 1e6, fine = (p) => p.every((x) => Math.abs(x) < FAR);
/** Steps h/√k against a subgradient. */
function melting(f, start, h, n) { const path = [start]; for (let k = 1; k <= n; k++) { const p = path.at(-1), next = add(p, slope(f, p), -h / Math.sqrt(k)); if (!fine(next)) return { path, lost: true }; path.push(next); } return { path, lost: false }; }
/** A step against the gradient of the smooth part, then every coordinate goes to zero by h l. quick: with the momentum of Nesterov. */
function shrinking(f, l, start, h, n, quick) {
  const path = [start], whole = (...p) => f(...p) + l * p.reduce((s, x) => s + Math.abs(x), 0);
  let before = start;
  for (let k = 0; k < n; k++) { const p = path.at(-1), y = quick ? add(p, add(p, before, -1), Math.max(0, k - 1) / (k + 2)) : p, next = add(y, slope(f, y), -h).map((x) => soft(x, h * l)); if (!fine(next)) return { f: whole, path, lost: true }; before = p; path.push(next); }
  return { f: whole, path, lost: false };
}

/** The proximal point of a function of one variable: the lowest place of f(x) + (x - v)²/(2 l). */
export function prox(f, v, l) {
  const g = (x) => { const y = f(x) + (x - v) ** 2 / (2 * l); return Number.isFinite(y) ? y : Infinity; }, reach = 12, N = 240;
  let best = v, low = g(v);
  for (let k = 0; k <= N; k++) { const x = v - reach + (2 * reach * k) / N, y = g(x); if (y < low) { low = y; best = x; } }
  const h = (2 * reach) / N, x = golden(g, best - h, best + h, 60), near = Math.round(x * 100) / 100; // a corner at a round place is hit exactly
  return g(near) <= g(x) + 1e-15 ? near : x;
}

const known = new Map();
/** Solutions of f(w) + l(|x| + |y|) and of f(w) + l(x² + y²)/2 for 61 prices from 0 to the one that makes both weights zero. */
function routes(f) {
  const key = fingerprint(f, [-3, 3, -3, 3]).join();
  if (known.has(key)) return known.get(key);
  const top = Math.max(...slope(f, [0, 0]).map(Math.abs)) * 1.15 || 1, places = [-3, -1, 0, 1, 3], L = Math.max(1e-6, ...places.flatMap((x) => places.map((y) => eigen(bend(f, [x, y])).values[1])).filter(Number.isFinite)); // the greatest bend where the weights usually are
  const solve = (start, l, square) => { let p = start; const h = 1 / (L + (square ? l : 0)); for (let k = 0; k < 400; k++) { const g = slope(f, p), next = square ? add(p, add(g, p, l), -h) : add(p, g, -h).map((x) => soft(x, h * l)); if (size(add(next, p, -1)) < 1e-9) { p = next; break; } p = next; } return p; };
  const out = { top, L, solve, ones: [], twos: [] };
  let [p, q] = [[0, 0], [0, 0]];
  for (let k = 60; k >= 0; k--) { const l = (top * k) / 60; p = solve(p, l, false); q = solve(q, l, true); out.ones.unshift([l, p]); out.twos.unshift([l, q]); }
  if (known.size > 10) known.clear();
  known.set(key, out);
  return out;
}

export const CORNERS = {
  functions: {
    soft: { args: 2, f: (v, l) => (isVector(v) ? v.map((x) => soft(x, number(l))) : soft(number(v), number(l))) },
    prox: { args: 3, bind: 'x', f: (f, v, l) => prox(f, number(v), number(l)) },
    lassopoint: { args: 2, bind: BIND, f: (f, l) => routes(f).solve([0, 0], number(l), false) },
  },
  shapes: {
    fan: { // every straight line between the left and the right slope goes under the graph of a convex function
      args: 2, bind: 'x', color: rate,
      make: ([f, a]) => { const h = 1e-5 * Math.max(1, Math.abs(number(a))), y = f(a), clean = (x) => +x.toFixed(4) + 0, left = clean((y - f(a - h)) / h), right = clean((f(a + h) - y) / h); if (![left, right].every(Number.isFinite)) throw new Error(T`В этой точке функция не определена`); return { f, a, y, left, right, handles: [onGraph(1, f, a)] }; },
      describe: ({ left, right }) => (right - left < 1e-3 ? T`наклон один: ${show((left + right) / 2, 4)}` : T`наклоны от ${show(left, 4)} до ${show(right, 4)}${left <= 0 && right >= 0 ? T`, ноль среди них` : ''}`),
      draw(plane, { a, y, left, right }) {
        const [x0, x1] = plane.bounds, line = (k) => [[x0, y + k * (x0 - a)], [x1, y + k * (x1 - a)]], [p, q] = [line(left), line(right)];
        if (right - left > 1e-3) for (const side of [0, 1]) plane.line([[a, y], p[side], q[side]], { closed: true, fill: rate(), width: 0, alpha: 0.22 });
        for (const l of [p, q]) plane.line(l, { color: rate(), width: 2.4 });
        if (left <= 0 && right >= 0) plane.line(line(0), { color: ink(), width: 1.8, dash: [7, 5] });
        plane.dot([a, y], 5.5, ink());
      },
    },
    approach: { // the function plus a parabola around v; the lowest place of the sum is the proximal point
      args: 3, bind: 'x', color: rate,
      make: ([f, v, l]) => { if (!(number(l) > 0)) throw new Error(T`Число λ должно быть больше нуля`); const x = prox(f, number(v), l); return { f, v, l, x, handles: [onGraph(1, f, v)] }; },
      describe: ({ v, x }) => T`из ${show(v, 4)} в ${show(x, 4)}`,
      draw(plane, { f, v, l, x }) {
        const [x0, x1] = plane.bounds, xs = Array.from({ length: 301 }, (_, k) => x0 + ((x1 - x0) * k) / 300), sum = (z) => f(z) + (z - v) ** 2 / (2 * l);
        plane.line(xs.map((z) => [z, (z - v) ** 2 / (2 * l)]), { color: colors.label, width: 1.8, dash: [6, 5] });
        plane.line(xs.map((z) => [z, sum(z)]), { color: rate(), width: 2.6 });
        plane.line([[x, 0], [x, sum(x)]], { color: ink(), width: 1.6, dash: [4, 4] });
        plane.dot([v, 0], 5.5, colors.label); plane.dot([x, sum(x)], 6, rate()); plane.dot([x, 0], 5.5, ink());
      },
    },
    envelope: { // the least value of that sum as a function of v: the graph with its corners rounded
      args: 2, bind: 'x', color: rate, make: ([f, l]) => ({ f, l: Math.max(1e-3, number(l)) }),
      draw(plane, { f, l }) { const [x0, x1] = plane.bounds; plane.line(Array.from({ length: 161 }, (_, k) => { const v = x0 + ((x1 - x0) * k) / 160, x = prox(f, v, l); return [v, f(x) + (x - v) ** 2 / (2 * l)]; }), { color: rate(), width: 2.8 }); },
    },
    melt: way(4, 4, (f, p, h, n) => melting(f, p, number(h), count(n))),
    ista: way(5, 6, (f, l, ...rest) => shrinking(f, l, ...rest)),
    fista: way(5, 5, (f, l, ...rest) => shrinking(f, l, ...rest)),
    lasso: { // where the lowest point is when |x| + |y| costs l
      args: 2, bind: BIND, color: ink, make: ([f, l]) => { const all = routes(f); return { f, all, l: number(l), p: all.solve([0, 0], Math.max(0, l), false), lasso: true }; },
      describe: ({ p }) => T`веса ${show(p.map((x) => +x.toFixed(6) + 0), 4)}`,
      draw(plane, { f, all, p }) {
        const t = Math.abs(p[0]) + Math.abs(p[1]);
        plane.line(all.ones.map((o) => o[1]), { color: rate(), width: 2.6 });
        if (t > 1e-6) { plane.line([[t, 0], [0, t], [-t, 0], [0, -t]], { closed: true, color: ink(), width: 2 }); strokes(plane, levelLine(sample(f, plane.bounds, 110, 90), f(...p)), { color: ink(), width: 2, dash: [7, 5] }); }
        plane.dot(p, 6, ink());
      },
    },
  },
};
// for these two the price stands before the start, and the smooth part alone is typed
for (const [name, quick] of [['ista', false], ['fista', true]]) {
  const rule = CORNERS.shapes[name], { make } = way(4, 0, (f, p, l, h, n) => shrinking(f, number(l), p, number(h), count(n), quick));
  rule.make = ([f, l, p, h, n]) => make([f, p, l, h, n]);
}

export const routePanel = {
  label: 'Веса', title: 'Оба веса в зависимости от цены λ: сплошные при модулях, пунктир при квадратах', when: (items) => items.some((it) => it.shape?.lasso),
  draw(plane, { items }) {
    const shape = items.find((it) => it.shape?.lasso)?.shape;
    if (!shape) return { empty: T`Напиши lasso(f, 1), и здесь появятся веса.` };
    const { all: { ones, twos, top }, l, p } = shape, ys = ones.flatMap((o) => o[1]), low = Math.min(0, ...ys), high = Math.max(0, ...ys), room = high - low || 1, scale = (1.2 * top) / plane.w;
    plane.view = { x: 0.48 * top, y: (low + high) / 2, scale, tall: (0.78 * plane.h * scale) / room };
    plane.axes();
    [body(), colors.series[2]].forEach((color, i) => {
      plane.line(twos.map(([x, w]) => [x, w[i]]), { color, width: 1.6, dash: [6, 5] });
      plane.line(ones.map(([x, w]) => [x, w[i]]), { color, width: 3 });
      plane.dot([l, p[i]], 5.5, color);
      plane.tag(i ? 'y' : 'x', [0, ones[0][1][i]], 10, i ? 12 : -12, color);
    });
    plane.line([[l, plane.bounds[2]], [l, plane.bounds[3]]], { color: colors.axis, width: 1.2, dash: [4, 5] });
    return { title: T`Цена ${show(l, 3)}: веса ${show(pair(p).map((x) => +x.toFixed(6) + 0), 3)}` };
  },
};
