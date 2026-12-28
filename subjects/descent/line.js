// Functions of one variable: the main plane shows their graphs, and the figures here stand on them. Blue is the function itself, orange is what it is compared with.
import { T } from '../../engine/i18n.js';
import { isVector, number, show } from '../../engine/values.js';
import { graph, onGraph } from '../functions/graph.js';
import { body, ink, rate } from '../surfaces/vector.js';
import { bend, slope } from './ways.js';
import { hullOf } from './convex.js';

export const isLine = (it) => it.kind === 'func' && it.vars.length === 1;
export const drawLines = (plane, items) => { for (const it of items.filter(isLine)) { plane.fade = it.fade ?? 1; plane.line(graph(plane, it.fn), { color: it.color, width: 3 }); } plane.fade = 1; };
const defined = (y) => { if (!Number.isFinite(number(y))) throw new Error(T`В этой точке функция не определена`); return y; };
const across = (plane, g, n = 200) => { const [x0, x1] = plane.bounds; return Array.from({ length: n + 1 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / n; return [x, g(x)]; }); };

export const LINE = {
  functions: {
    bendat: { args: 2, bind: 'x', f: (f, a) => bend(f, [number(a)])[0][0] }, // the second derivative
  },
  shapes: {
    parabola: { // touches the graph at a and has the second derivative L everywhere; its bottom is where the step 1/L leads
      args: 3, bind: 'x', color: rate,
      make: ([f, a, L]) => { const y = defined(f(number(a))), [g] = slope(f, [a]), at = (x) => y + g * (x - a) + (number(L) * (x - a) ** 2) / 2; return { f, a, at, low: L > 0 ? a - g / L : null, handles: [onGraph(1, f, a)] }; },
      describe: ({ f, low, at }) => (low === null ? [] : T`дно параболы: x = ${show(low, 4)}, высота ${show(at(low), 4)}, функция там ${show(f(low), 4)}`),
      draw(plane, { f, a, at, low }) {
        plane.line(across(plane, at), { color: rate(), width: 2.4 });
        plane.dot([a, f(a)], 5.5, ink());
        if (low !== null) { plane.line([[low, at(low)], [low, f(low)]], { color: ink(), width: 1.8, dash: [5, 4] }); plane.dot([low, at(low)], 5, rate()); plane.dot([low, f(low)], 5, body()); }
      },
    },
    support: { // the straight line through the point of the graph over a with the slope k
      args: 3, bind: 'x', color: rate,
      make: ([f, a, k]) => { const y = defined(f(number(a))), at = (x) => y + number(k) * (x - a), below = Array.from({ length: 2001 }, (_, i) => a - 20 + i / 50).every((x) => !(f(x) < at(x) - 1e-9 * Math.max(1, Math.abs(at(x))))); return { f, a, at, below, handles: [onGraph(1, f, a)] }; },
      describe: ({ below }) => (below ? T`прямая нигде не выше графика` : T`прямая пробивает график`),
      draw(plane, { f, a, at, below }) { plane.line(across(plane, at, 2), { color: rate(), width: 2.6, dash: below ? [] : [9, 6] }); plane.dot([a, f(a)], 5.5, ink()); },
    },
    weigh: { // masses w at the points of the graph over xs and their center
      args: 3, bind: 'x', color: rate,
      make([f, xs, ws]) {
        if (!isVector(xs) || !isVector(ws) || xs.length !== ws.length) throw new Error(T`Нужны два списка одной длины: точки и веса`);
        const total = ws.reduce((a, b) => a + b, 0);
        if (ws.some((w) => w < 0) || !(total > 0)) throw new Error(T`Веса не должны быть отрицательными`);
        const points = xs.map((x) => [x, defined(f(x))]), w = ws.map((v) => v / total), center = [0, 1].map((c) => points.reduce((s, p, k) => s + w[k] * p[c], 0));
        return { f, points, w, center, fixed: true }; // the lists are not places on the plane
      },
      describe: ({ f, center: [x, y] }) => T`среднее значений ${show(y, 4)}, значение в среднем ${show(f(x), 4)}`,
      draw(plane, { f, points, w, center }) {
        const hull = points.length > 2 ? hullOf(points) : points;
        plane.line(hull, { closed: true, color: rate(), fill: rate(), width: 1.6, alpha: 0.25 }); plane.line(hull, { closed: true, color: rate(), width: 1.8 });
        points.forEach((p, k) => plane.dot(p, 3 + 11 * Math.sqrt(w[k]), rate()));
        plane.line([center, [center[0], f(center[0])]], { color: ink(), width: 2, dash: [5, 4] });
        plane.dot(center, 6, ink()); plane.dot([center[0], f(center[0])], 6, body());
      },
    },
  },
};
