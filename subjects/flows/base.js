// What all systems of equations share. A system is what the rows x' = … make together, see systems.js:
//   kind       'line', 'axis', 'circle', …
//   draw(plane, now)        the background: axes, field, equilibria
//   figures                 { orbit(args, system, item) -> shape, … }: figures that exist for many kinds under the same name
//   flow(p, t)              where the point p comes in the time t
//   readout?(z, now)        text for the point under the mouse
// A shape made by figures paints itself: draw(plane, now), lines?() -> text under the row, handles?, runs? (it moves along s),
// time?: { T, lines: [{ at(t), color, name }] } for the panel "In time".
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number } from '../../engine/values.js';

/** Orange is a rate, blue is a solution. Rows never get these two colors. */
export const rate = () => colors.series[0];
export const body = () => colors.series[1];
export const whole = (v, most, least = 0) => Math.max(least, Math.min(most, Math.round(number(v))));
export const between = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);
/** Graph of a function over the visible part of the axis. */
export const graph = (plane, f) => { const [a, b] = plane.bounds; return between(a, b, Math.ceil(plane.w / 2)).map((x) => { const y = f(x); return Number.isFinite(y) ? [x, y] : null; }); };

/** A figure that every kind of system makes in its own way. */
export const shared = (name, args, more = {}) => ({
  args, field: true, color: body, ...more,
  make(values, system) { const own = system.figures?.[name]; if (!own) throw new Error(T`Для этих уравнений такой фигуры нет: ${name}`); return own(values, system); },
  describe: (shape) => shape.lines?.() ?? [],
  draw: (plane, shape, now) => shape.draw?.(plane, now),
  over: (plane, shape, now) => shape.over?.(plane, now),
});
/** A figure for one kind of system only. */
export const only = (kinds, rule) => ({ ...rule, field: true, make(values, system) { if (![kinds].flat().includes(system.kind)) throw new Error(T`Эта фигура для других уравнений`); return rule.make(values, system); } });

/** An equilibrium: a full circle attracts, an empty one does not. half: attracts from one side only. */
export function drawRest(plane, p, stable) {
  plane.dot(p, 6, stable === true ? colors.ink : colors.paper, colors.ink, 2.4);
  if (stable === 'half') { const { ctx } = plane, [x, y] = plane.px(p); ctx.fillStyle = colors.ink; ctx.beginPath(); ctx.arc(x, y, 5, Math.PI / 2, 1.5 * Math.PI); ctx.fill(); }
}
/** Zeros of f between a and b: where the sign changes, and where f only touches zero. */
export function zeros(f, a, b, n = 400) {
  const xs = between(a, b, n), ys = xs.map(f), out = [], tiny = 1e-9 * Math.max(...ys.filter(Number.isFinite).map(Math.abs), 1e-300), add = (x) => { if (out.every((z) => Math.abs(z - x) > (1.5 * Math.abs(b - a)) / n)) out.push(x); };
  for (let k = 0; k <= n; k++) {
    if (!Number.isFinite(ys[k])) continue;
    if (Math.abs(ys[k]) <= tiny) { add(xs[k]); continue; }
    if (k < n && ys[k] * ys[k + 1] < 0) {
      let [p, q] = [xs[k], xs[k + 1]], left = ys[k];
      for (let i = 0; i < 60; i++) { const m = (p + q) / 2, v = f(m); if (v * left > 0) { p = m; left = v; } else q = m; }
      if (Math.abs(f((p + q) / 2)) < 0.5 * Math.min(Math.abs(ys[k]), Math.abs(ys[k + 1])) + tiny) add((p + q) / 2); // not a jump through infinity
    } else if (k && k < n && Math.abs(ys[k]) < Math.abs(ys[k - 1]) && Math.abs(ys[k]) <= Math.abs(ys[k + 1])) {
      let [p, q] = [xs[k - 1], xs[k + 1]];
      for (let i = 0; i < 80; i++) { const u = p + (q - p) / 3, v = q - (q - p) / 3; if (Math.abs(f(u)) < Math.abs(f(v))) q = v; else p = u; }
      const x = (p + q) / 2; if (Math.abs(f(x)) < 1e-7 * Math.max(Math.abs(ys[k - 1]), Math.abs(ys[k + 1]), 1e-9)) add(Math.abs(x) < 1e-7 ? 0 : x);
    }
  }
  return out;
}
/** Does the equilibrium x of x' = f(x) attract? true, false or 'half'. */
export function attracts(f, x, step = 1e-3) {
  const [left, right] = [f(x - step) > 0, f(x + step) < 0];
  return left && right ? true : left || right ? 'half' : false;
}
