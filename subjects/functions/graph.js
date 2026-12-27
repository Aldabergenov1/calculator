// Graphs of functions of x and what all the figures of this mode are made of: colors with a meaning, samples, columns, guides.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number } from '../../engine/values.js';

/** Orange is a rate: the tilt of one graph and the height of the other. */
export const rate = () => colors.series[0];
/** Blue is an accumulated amount, a negative one is pink. */
export const amount = (v = 1) => colors.series[v < 0 ? 5 : 1];

export const clamp = (x, from, to) => Math.max(from, Math.min(to, x));
export const numbers = (...all) => all.forEach(number);
export const positive = (...all) => { numbers(...all); if (!all.every((x) => x > 0)) throw new Error(T`Ширина должна быть больше нуля`); };
export const defined = (y) => { if (!Number.isFinite(number(y))) throw new Error(T`В этой точке функция не определена`); return y; };
/** Handle of the argument number arg that slides along the graph of f. */
export const onGraph = (arg, f, x) => ({ arg, at: [x, f(x)], value: (z) => z[0] });

export const isGraph = (it) => it.kind === 'func' && it.vars.length === 1;
export const nameOf = (scene, f) => scene.items.find((it) => it.fn === f)?.name || '';

// ---------- samples ----------

export const between = (from, to, n = 240) => Array.from({ length: n + 1 }, (_, k) => from + ((to - from) * k) / n);
/** [a, b] in n equal parts: [[from, to]]. */
export const split = (a, b, n) => { const count = clamp(Math.floor(n), 1, 1000), ends = between(a, b, count); return ends.slice(1).map((to, k) => [ends[k], to]); };
/** Points across the plane, one per pixel and a half. */
export const across = (plane) => between(...plane.bounds.slice(0, 2), Math.ceil(plane.w / 1.5));

/** Is there a jump between two points, or is the graph only steep? Halves the segment, keeping the half where the change is larger. */
export function torn(f, x0, y0, x1, y1) {
  const change = Math.abs(y1 - y0);
  for (let k = 0; k < 30; k++) {
    const m = (x0 + x1) / 2, y = f(m);
    if (!Number.isFinite(y)) return true;
    if (Math.abs(y - y0) > Math.abs(y1 - y)) { x1 = m; y1 = y; } else { x0 = m; y0 = y; }
    if (Math.abs(y1 - y0) < change / 8) return false; // a jump would have stayed
  }
  return Math.abs(y1 - y0) > change / 2;
}
/** The last point of the graph where the domain ends between two numbers. */
function edge(f, x0, x1) {
  let [inside, outside] = Number.isFinite(f(x0)) ? [x0, x1] : [x1, x0];
  for (let k = 0; k < 30; k++) { const m = (inside + outside) / 2; if (Number.isFinite(f(m))) inside = m; else outside = m; }
  return [inside, f(inside)];
}
/** Points of a graph with gaps where it jumps. */
export function graph(plane, f) {
  const steep = 12 * plane.scaleY, points = [];
  for (const x of across(plane)) {
    const y = f(x), last = points.at(-1);
    if (last && Number.isFinite(y) !== Number.isFinite(last[1])) points.push(edge(f, last[0], x));
    if (last && Math.abs(y - last[1]) > steep && torn(f, last[0], last[1], x, y)) points.push(null);
    points.push([x, y]);
  }
  return points;
}

// ---------- pieces of a picture ----------

/** A dashed vertical line. */
export const guide = (plane, x) => { const [, , y0, y1] = plane.bounds; plane.line([[x, y0], [x, y1]], { color: colors.axis, width: 1, dash: [4, 5] }); };
export const height = (plane, x, y, color) => plane.line([[x, 0], [x, y]], { color, width: 4 });
export const bar = (plane, { from, to }, y0, y1, color, alpha, width = 1) => plane.line([[from, y0], [to, y0], [to, y1], [from, y1]], { closed: true, fill: color, color, width, alpha });
/** Borders of narrow columns would merge into a stain. */
export const borderOf = (plane, bars) => ((bars[0].to - bars[0].from) / plane.view.scale > 5 ? 1 : 0);
/** A formula in the middle of a figure. */
export function formula(plane, text, z, dx = 0) {
  const [x, y] = plane.px(z);
  plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle';
  plane.write(text, x + dx, y, colors.ink, 'italic 18px "CMU Serif", serif');
}

/**
 * A panel under the plane has the same x and scale. Vertically: of the windows that hold almost the most of the graph the closest to zero,
 * shifted if the current value [x, y] is outside.
 */
export function shareScale(plane, main, ys, [x, y]) {
  const { scale, tall: stretch } = main.view, tall = plane.h * main.scaleY, known = ys.filter(Number.isFinite).sort((a, b) => a - b);
  const windows = [{ count: 0, y: 0 }];
  for (let i = 0, j = 0; j < known.length; j++) { while (known[j] - known[i] > 0.85 * tall) i++; windows.push({ count: j - i, y: (known[i] + known[j]) / 2 }); }
  const most = Math.max(...windows.map((c) => c.count)), best = windows.filter((c) => c.count >= 0.95 * most).reduce((a, b) => (Math.abs(b.y) < Math.abs(a.y) ? b : a)).y;
  plane.view = { x: Math.abs(plane.w - main.w) < 2 ? main.view.x : x, y: Number.isFinite(y) ? clamp(best, y - 0.4 * tall, y + 0.4 * tall) : best, scale, tall: stretch };
}
/** A graph by samples; the part between two numbers is bright. */
export function trail(plane, xs, ys, from, to, color) {
  const points = xs.map((x, k) => [x, ys[k]]), [a, b] = [Math.min(from, to), Math.max(from, to)];
  plane.line(points, { color, width: 2, alpha: 0.4 });
  plane.line(points.filter(([x]) => x >= a && x <= b), { color, width: 3 });
}
