// Antiderivatives and equations y' = f(x, y): dashes with the given slope and the curves that follow them.
import { T } from '../../engine/i18n.js';
import { show, number, pair } from '../../engine/values.js';
import { across, amount, clamp, positive, rate } from './graph.js';
import { accumulate } from './integral.js';
import { euler, solve } from './ode.js';

function drawCurve(plane, xs, ys, from) {
  plane.line(xs.map((x, k) => [x, ys[k]]), { color: amount(), width: 3 });
  plane.dot(from, 5, amount());
}

export const EQUATIONS = {
  field: { // short dashes with the slope f(x) or f(x, y)
    args: 1, bind: ['x', 'y'], color: rate, make: ([f]) => ({ f }),
    under(plane, { f }) {
      const gap = 34, half = 10;
      for (let x = gap / 2; x < plane.w; x += gap) for (let y = gap / 2; y < plane.h; y += gap) {
        const slope = f(...plane.at(x, y)) * (plane.view.tall || 1), k = half / Math.hypot(1, slope);
        if (Number.isFinite(slope)) plane.line([plane.at(x - k, y + k * slope), plane.at(x + k, y - k * slope)], { color: rate(), width: 1.8, alpha: 0.6 });
      }
    },
  },
  primitive: { // the antiderivative of f through the point p
    args: 2, bind: 'x', color: amount, make: ([f, p]) => ({ f, from: pair(p) }),
    draw(plane, { f, from }) { const xs = across(plane); drawCurve(plane, xs, accumulate(f, from[0], xs).map((y) => from[1] + y), from); },
  },
  solution: { // y' = f(x, y) through the point p
    args: 2, bind: ['x', 'y'], color: amount, make: ([f, p]) => ({ f, from: pair(p) }),
    draw(plane, { f, from }) { const xs = across(plane); drawCurve(plane, xs, solve(f, from, xs), from); },
  },
  euler: { // n steps of length h
    args: 4, bind: ['x', 'y'], color: rate, make: ([f, p, h, n]) => { positive(h); return { points: euler(f, pair(p), h, clamp(Math.floor(number(n)), 0, 2000)) }; },
    describe: ({ points }) => T`шагов ${points.length - 1}, конец ${show(points.at(-1), 5)}`,
    draw(plane, { points }) { plane.line(points, { color: rate(), width: 3 }); if (points.length < 60) for (const p of points) plane.dot(p, 4, rate()); },
  },
};
