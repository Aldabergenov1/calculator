// The dual problem for one condition g <= 0. On the map there is the lowest point of f + m g. Two tabs show what follows from it: the best lower
// bound as a function of the price m, and all pairs (g, f) with the straight line that supports them from below.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { gradientAt } from '../surfaces/terrain.js';
import { hessian } from '../surfaces/extrema.js';
import { BIND, add, dot, ink, body, rate, size } from '../surfaces/vector.js';
import { fingerprint } from '../surfaces/relief.js';
import { alongBorder, golden, lowestOf, onto } from './search.js';
import { inverse } from './ways.js';

const N = 160, REACH = 8; // the values of f and g are taken once in the nodes of this grid, then every price costs one pass over them

/** Everything about the pair f, g that does not depend on the price. */
function survey(f, g) {
  const n = N + 1, fs = new Float64Array(n * n), gs = new Float64Array(n * n), at = (k) => [-REACH + ((k % n) * 2 * REACH) / N, -REACH + (Math.floor(k / n) * 2 * REACH) / N];
  for (let k = 0; k < n * n; k++) { const [x, y] = at(k); fs[k] = number(f(x, y)); gs[k] = number(g(x, y)); }
  /** The lowest point of f + m g: the best node, then Newton's method. inner: it is not at the edge of the grid. */
  const lowest = (m) => {
    let best = -1, low = Infinity;
    for (let k = 0; k < fs.length; k++) { const v = fs[k] + m * gs[k]; if (v < low) { low = v; best = k; } }
    if (best < 0) return { p: [NaN, NaN], value: NaN, inner: false };
    const h = (x, y) => f(x, y) + m * g(x, y);
    let p = at(best);
    const inner = p.every((x) => Math.abs(x) < REACH - 1e-9);
    if (!inner) return beyond(h, p);
    for (let k = 0; k < 6; k++) {
      let back; try { back = inverse(hessian(h, p).m); } catch { break; }
      if (!back) break;
      const grad = gradientAt(h, p), d = back.map((r) => -dot(r, grad)), next = add(p, d);
      if (!(size(d) < 0.3) || !(h(...next) <= h(...p) + 1e-12)) break;
      p = next; if (size(d) < 1e-10) break;
    }
    return { p, value: h(...p), inner };
  };
  /** The best node is at the edge of the grid: the bottom of a bowl may be behind it. From there Newton's steps of any length, while they lead down. */
  const beyond = (h, p) => {
    const start = p, from = h(...p);
    for (let k = 0; k < 30; k++) {
      const { m } = hessian(h, p), back = m[0][0] > 0 && m[0][0] * m[1][1] - m[0][1] * m[1][0] > 1e-9 ? inverse(m) : null;
      if (!back) break;
      const grad = gradientAt(h, p), d = back.map((r) => -dot(r, grad)), next = add(p, d);
      if (!(size(next) < 1e4) || !(h(...next) <= h(...p) + 1e-9)) break;
      p = next;
      if (size(d) < 1e-7) return { p, value: h(...p), inner: true };
    }
    return { p: start, value: from, inner: false };
  };
  /** Without a lowest point the bound is minus infinity. */
  const bound = (m) => { const { value, inner } = lowest(m); return inner ? value : -Infinity; };
  let reach = 1; while (reach < 2e4 && bound(2 * reach) > bound(reach)) reach *= 2;
  const top = golden((m) => -bound(m), 0, 2 * reach, 40), price = bound(0) >= bound(top) ? 0 : top;
  let primal = NaN; try { primal = lowestOf(f, g).value; } catch { /* no feasible point */ }
  const order = Array.from(fs.keys()).filter((k) => Number.isFinite(fs[k]) && Number.isFinite(gs[k])).sort((a, b) => gs[a] - gs[b]);
  const free = lowest(0), stop = free.inner ? g(...free.p) : 40, lower = []; // the least f when the condition is changed to g <= u: from the best node along the line g = u
  const from = Math.max(gs[order[0]], -8), to = Math.min(stop, 8);
  for (let i = 1, k = 0, best = -1, low = Infinity; i <= 70; i++) {
    const u = from + ((to - from) * i) / 70, h = (x, y) => g(x, y) - u;
    for (; k < order.length && gs[order[k]] <= u; k++) if (fs[order[k]] < low) { low = fs[order[k]]; best = order[k]; }
    if (best < 0) continue;
    const p = onto(h, at(best)), q = p.every(Number.isFinite) && size(add(p, at(best), -1)) < 1 ? alongBorder(f, h, Object.assign([h], { whole: h }), p, 0.3) : at(best);
    lower.push([u, Math.min(low, f(...q))]);
  }
  if (free.inner && stop < 8) lower.push([stop, free.value], [8, free.value]);
  /** The bound for 161 prices from 0 to reach. */
  const curves = new Map(), curve = (reach) => { if (!curves.has(reach)) curves.set(reach, Array.from({ length: 161 }, (_, k) => [(reach * k) / 160, bound((reach * k) / 160)])); return curves.get(reach); };
  return { fs, gs, lowest, bound, curve, price, best: bound(price), primal, lower, stop: Math.min(8, Math.abs(stop)) };
}
let known = new Map(), fresh = 0;
const MANY = 40; // a survey takes about 30 ms: a graph of prices would ask for thousands of them at once and hang the page
/** null when too many different pairs are asked about without a pause. */
function surveyOf(f, g) {
  const key = [f, g].map((h) => fingerprint(h, [-3, 3, -3, 3]).join()).join('|');
  if (!known.has(key)) { if (++fresh > MANY) return null; if (fresh === 1) setTimeout(() => { fresh = 0; }); if (known.size > 12) known = new Map(); known.set(key, survey(f, g)); }
  return known.get(key);
}

export const DUAL = {
  functions: {
    dualvalue: { args: 3, bind: BIND, functions: 2, f: (f, g, m) => surveyOf(f, g)?.bound(number(m)) ?? NaN },
    bestprice: { args: 2, bind: BIND, functions: 2, f: (f, g) => surveyOf(f, g)?.price ?? NaN },
  },
  shapes: {
    dual: {
      args: 3, bind: BIND, functions: 2, color: rate,
      make: ([f, g, m]) => { if (number(m) < 0) throw new Error(T`Цена нарушения не может быть отрицательной`); const all = surveyOf(f, g); if (!all) throw new Error(T`Слишком много вычислений`); const { p, value, inner } = all.lowest(m); return { f, G: g, all, m, p, value: inner ? value : -Infinity, dual: true }; },
      describe: ({ value, all: { primal } }) => (value === -Infinity ? T`оценка минус бесконечность` : T`оценка снизу ${show(value, 4)}, ответ ${show(primal, 4)}`),
      draw(plane, { p, value }) { if (value > -Infinity) { plane.dot(p, 7, rate()); plane.dot(p, 2.5, colors.paper, null); } },
      lift(plane, { f, p, value }, now) { if (f === now.f && value > -Infinity && now.inside(p)) plane.dot(now.over(p), 6, rate()); },
    },
  },
};
const shapeOf = (items) => items.find((it) => it.shape?.dual)?.shape;
const when = (items) => Boolean(shapeOf(items));

export const dualPanel = {
  label: 'Оценка', title: 'Лучшая оценка снизу в зависимости от цены нарушения', when,
  draw(plane, { items }) {
    const shape = shapeOf(items);
    if (!shape) return { empty: T`Напиши dual(f, g, 1), и здесь появится оценка снизу.` };
    const { all: { bound, curve, price, best, primal }, m, value } = shape, zero = bound(0), usual = Math.max(2.4 * price, 2), reach = usual * 2 ** Math.max(0, Math.ceil(Math.log2((1.05 * m) / usual))), points = curve(reach), fine = points.map((p) => p[1]).filter(Number.isFinite);
    const high = Math.max(primal, best), low = Math.min(...fine.filter((y) => y > high - 6 * Math.max(0.5, high - zero > 0 && zero > -Infinity ? high - zero : 1)), high - 1), room = high - low, scale = (1.16 * reach) / plane.w;
    plane.view = { x: 0.46 * reach, y: (high + low) / 2, scale, tall: (0.7 * plane.h * scale) / room };
    plane.axes();
    if (primal > best + 1e-6 * Math.max(1, Math.abs(primal))) plane.line([[0, best], [reach, best], [reach, primal], [0, primal]], { closed: true, fill: rate(), width: 0, alpha: 0.18 }); // the gap
    plane.line([[0, primal], [reach, primal]], { color: ink(), width: 2, dash: [8, 5] });
    plane.line(points.map((p) => (Number.isFinite(p[1]) ? p : null)), { color: rate(), width: 3 });
    if (value > -Infinity) { plane.line([[m, value], [m, primal]], { color: ink(), width: 1.6, dash: [4, 4] }); plane.dot([m, value], 6, rate()); }
    return { title: T`Цена ${show(m, 3)}: оценка ${show(value, 4)}, пунктир — ответ ${show(primal, 4)}` };
  },
};

export const pricePanel = {
  label: 'Пары', title: 'Все пары: по горизонтали нарушение g, по вертикали f', when,
  draw(plane, { items }) {
    const shape = shapeOf(items);
    if (!shape) return { empty: T`Напиши dual(f, g, 1), и здесь появятся пары (g, f).` };
    const { all: { fs, gs, lower, primal, best, price, stop }, m, value } = shape, near = lower.filter(([u]) => Math.abs(u) < 40);
    const wide = Math.max(1.5, 1.6 * stop), high = primal + Math.max(1.2, 1.1 * Math.abs(primal - Math.min(best, near.at(-1)?.[1] ?? best))) + price, low = Math.min(primal, value > -Infinity ? value : best, near.at(-1)?.[1] ?? best) - 0.25 * (high - primal), scale = (2.2 * wide) / plane.w;
    plane.view = { x: 0, y: (high + low) / 2, scale, tall: (plane.h * scale) / (high - low) };
    const { ctx } = plane, [x0, x1, y0, y1] = plane.bounds, step = plane.rough ? 3 : 1;
    ctx.save(); ctx.fillStyle = body(); ctx.globalAlpha = 0.22;
    for (let k = 0; k < fs.length; k += step) if (gs[k] > x0 && gs[k] < x1 && fs[k] > y0 && fs[k] < y1) { const [x, y] = plane.px([gs[k], fs[k]]); ctx.fillRect(x - 1.5, y - 1.5, 3, 3); }
    ctx.restore();
    plane.axes({ grid: false });
    plane.line(lower, { color: body(), width: 2.6 });
    if (value > -Infinity) { plane.line([[x0, value - m * x0], [x1, value - m * x1]], { color: rate(), width: 2.8 }); plane.dot([0, value], 6, rate()); }
    plane.dot([0, primal], 6, ink());
    return { title: T`Прямая с наклоном −${show(m, 3)} подпирает пары снизу и пересекает ось на высоте ${show(value, 4)}` };
  },
};
