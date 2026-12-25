// The integral: areas, columns, substitution, parts, lengths and bodies.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { derivative } from '../../engine/scene.js';
import { blend, colors, css } from '../../engine/theme.js';
import { show } from '../../engine/values.js';
import { across, amount, bar, between, borderOf, defined, formula, graph, guide, height, numbers, onGraph, rate, shareScale, split, trail } from './graph.js';
import { accumulate, integral } from './integral.js';
import { paintBody } from './body.js';

/** Integral as the argument of a figure: it has to exist. */
function areaOf(f, a, b) {
  const value = integral(f, a, b);
  if (!Number.isFinite(value)) throw new Error(T`Площадь не определена`);
  return value;
}
/** Columns under and over the graph; the least and the greatest heights are taken from samples, both ends of a base included. */
export function enclose(f, a, b, n) {
  const bars = split(a, b, n).map(([from, to]) => { const ys = between(from, to, 24).map((x) => defined(f(x))); return { from, to, low: Math.min(...ys), high: Math.max(...ys) }; });
  const sum = (key) => bars.reduce((s, column) => s + column[key] * (column.to - column.from), 0);
  return { bars, low: sum('low'), high: sum('high') };
}
function fillArea(plane, f, from, to, alpha) {
  const points = between(from, to).map((x) => [x, f(x) || 0]);
  for (const side of [1, -1]) plane.line([[from, 0], ...points.map(([x, y]) => [x, side * Math.max(0, side * y)]), [to, 0]], { closed: true, fill: amount(side), width: 0, alpha });
}
/** A strip of a substitution: the marked one is golden on both floors. */
const stripColor = (marked, { from, to, y }) => (marked ? colors.series[4] : amount(y * (to - from)));
const said = ({ value }) => T`площадь ${show(value)}`;

export const AREAS = {
  area: { // the first one grows with s, the next ones are strips added to it
    args: 3, bind: 'x', color: amount, describe: said,
    make: ([f, from, to]) => { numbers(from, to, f(to)); return { f, from, to, value: areaOf(f, from, to), handles: [onGraph(2, f, to)] }; },
    under(plane, { f, from, to }, { nth, s }) {
      if (nth) { if (s === 1) fillArea(plane, f, from, to, 0.6); return; }
      const now = from + (to - from) * s;
      fillArea(plane, f, from, now, 0.3);
      guide(plane, now);
      height(plane, now, f(now), rate());
    },
  },
  sums: { // the lower sum is blue, what the upper one adds is golden
    args: 4, bind: 'x', color: amount, make: ([f, a, b, n]) => { numbers(a, b, n); return enclose(f, a, b, n); },
    describe: ({ low, high }) => T`нижняя ${show(low)}, верхняя ${show(high)}, зазор ${show(high - low)}`,
    under(plane, { bars }) {
      const border = borderOf(plane, bars);
      for (const b of bars) { bar(plane, b, 0, b.low, amount(b.low), 0.45, border); bar(plane, b, b.low, b.high, colors.series[4], 0.5, border); }
    },
  },
  columns: { // t: where in its base each column takes the height, 0 left, 1 right
    args: [4, 5], bind: 'x', color: amount,
    make: ([f, a, b, n, t = 0.5]) => {
      numbers(a, b, n, t);
      const bars = split(a, b, n).map(([from, to]) => ({ from, to, y: defined(f(from + t * (to - from))) }));
      return { bars, value: bars.reduce((sum, { from, to, y }) => sum + y * (to - from), 0) };
    },
    describe: ({ value }) => T`сумма ${show(value)}`,
    under(plane, { bars }) { for (const b of bars) bar(plane, b, 0, b.y, amount(b.y), 0.45, borderOf(plane, bars)); },
  },
  mean: { // a rectangle of the same area
    args: 3, bind: 'x', color: amount,
    make: ([f, a, b]) => { numbers(a, b); return { a, b, value: areaOf(f, a, b) / (b - a), handles: [{ arg: 2, at: [b, f(b)], value: (z) => z[0] }] }; },
    describe: ({ value }) => T`среднее ${show(value)}`,
    under(plane, { a, b, value }) {
      bar(plane, { from: a, to: b }, 0, value, amount(value), 0.3);
      plane.line([[a, value], [b, value]], { color: amount(value), width: 3 });
    },
  },
  swap: { // f(g(x)) g'(x) over [a, b] and f(u) over [g(a), g(b)] in n strips; the strip over c is marked
    args: [5, 6], bind: 'x', functions: 2, color: amount,
    make: ([f, g, a, b, n, c]) => {
      numbers(a, b, n, c ?? a);
      const h = (x) => f(g(x)) * derivative(g, x), value = areaOf(h, a, b);
      const strips = split(a, b, n).map(([from, to]) => ({ from, to, y: h((from + to) / 2), image: { from: g(from), to: g(to), y: f(g((from + to) / 2)) } }));
      if (c === undefined) return { f, g, h, a, b, value, strips };
      return { f, g, h, a, b, value, strips, marked: strips.find(({ from, to }) => (c - from) * (c - to) <= 0), handles: [{ arg: 5, at: [c, h(c)], value: (z) => z[0] }] };
    },
    describe(shape) {
      if (!shape.marked) return said(shape);
      const { from, to, y, image } = shape.marked;
      return [said(shape), T`полоска: ширина ${show(to - from, 3)} → ${show(image.to - image.from, 3)}, высота ${show(y, 3)} → ${show(image.y, 3)}`];
    },
    under(plane, { a, b, h, strips, marked }) {
      for (const strip of strips) bar(plane, strip, 0, strip.y, stripColor(strip === marked, strip), 0.5, borderOf(plane, strips));
      plane.line(between(Math.min(a, b), Math.max(a, b)).map((x) => [x, h(x)]), { color: colors.ink });
    },
  },
  gap: { // the region between two graphs
    args: 4, bind: 'x', functions: 2, color: amount, describe: said,
    make: ([f, g, a, b]) => { numbers(a, b); return { f, g, a, b, value: Math.abs(areaOf((x) => Math.abs(f(x) - g(x)), a, b)), handles: [onGraph(3, f, b)] }; },
    under(plane, { f, g, a, b }) { const xs = between(a, b); plane.line([...xs.map((x) => [x, f(x)]), ...xs.reverse().map((x) => [x, g(x)])], { closed: true, fill: amount(), width: 0, alpha: 0.35 }); },
  },
  revolve: { // n disks of the body made by turning a graph around the axis
    args: 4, bind: 'x', color: amount,
    make: ([f, a, b, n]) => {
      numbers(a, b, n);
      const disks = split(a, b, Math.min(n, 120)).map(([from, to]) => ({ from, to, y: defined(f((from + to) / 2)) }));
      return { f, a, b, disks, sum: disks.reduce((s, { from, to, y }) => s + Math.PI * y * y * (to - from), 0), value: Math.PI * integral((x) => f(x) ** 2, a, b), handles: [onGraph(2, f, b)] };
    },
    describe: ({ sum, value }) => T`диски ${show(sum)}, тело ${show(value)}`,
    under(plane, { disks }) { for (const d of disks) bar(plane, d, -d.y, d.y, amount(), 0.3, borderOf(plane, disks)); },
  },
  parts: { // the curve (u, v) divides a rectangle into the integrals of v du and u dv
    args: 4, bind: 'x', functions: 2, color: amount,
    make: ([u, v, a, b]) => { numbers(a, b); return { curve: between(a, b).map((x) => [u(x), v(x)]), under: areaOf((x) => v(x) * derivative(u, x), a, b), left: areaOf((x) => u(x) * derivative(v, x), a, b) }; },
    describe: ({ under, left }) => T`под кривой ${show(under)}, слева ${show(left)}, вместе ${show(under + left)}`,
    under(plane, { curve }) {
      const [u0, v0] = curve[0], [u1, v1] = curve.at(-1), middle = curve[Math.floor(curve.length / 2)];
      plane.line([...curve, [u1, 0], [u0, 0]], { closed: true, fill: amount(), width: 0, alpha: 0.35 });
      plane.line([...curve, [0, v1], [0, v0]], { closed: true, fill: colors.series[4], width: 0, alpha: 0.4 });
      if (Math.abs(u0) > 1e-9 && Math.abs(v0) > 1e-9) plane.line([[0, 0], [u0, 0], [u0, v0], [0, v0]], { closed: true, color: colors.label, width: 1.5, dash: [4, 5] });
      plane.line([[0, 0], [u1, 0], [u1, v1], [0, v1]], { closed: true, color: colors.label, width: 1.5 });
      plane.line(curve, { color: colors.series[2], width: 3 });
      if (Math.abs(u1) <= 90 * plane.view.scale || Math.abs(v1) <= 60 * plane.scaleY) return; // no place for the labels
      formula(plane, '∫ v du', [(middle[0] + u1) / 2, middle[1] / 2.4]);
      formula(plane, '∫ u dv', [middle[0] / 2.4, (middle[1] + v1) / 2]);
    },
  },
  broken: { // a broken line with n links inscribed in a graph
    args: 4, bind: 'x', color: amount,
    make: ([f, a, b, n]) => {
      numbers(a, b, n);
      const points = [[a, defined(f(a))], ...split(a, b, n).map(([, x]) => [x, defined(f(x))])];
      return { points, length: points.slice(1).reduce((s, p, k) => s + Math.hypot(p[0] - points[k][0], p[1] - points[k][1]), 0), handles: [onGraph(2, f, b)] };
    },
    describe: ({ length }) => T`длина ломаной ${show(length)}`,
    draw(plane, { points }) { plane.line(points, { color: amount(), width: 3 }); if (points.length < 40) for (const p of points) plane.dot(p, 4, amount()); },
  },
};

// ---------- panels ----------

export const areaPanel = {
  label: 'Площадь', title: 'График накопленной площади: наклон здесь равен высоте наверху',
  draw(plane, { items, options, main, s }) {
    const [first, ...others] = ofType(items, 'area');
    if (!first) return { empty: T`Напиши area(f, 0, 2), и здесь появится график площади.` };
    const { f, from } = first, to = from + (first.to - from) * s, value = integral(f, from, to);
    const xs = across(main), ys = accumulate(f, from, xs);
    shareScale(plane, main, ys, [to, value]);
    plane.axes({ grid: options.grid });
    guide(plane, to);
    trail(plane, xs, ys, from, to, amount());
    const reach = (70 * plane.view.scale) / Math.hypot(1, f(to) * (plane.view.tall || 1));
    plane.line([[to - reach, value - reach * f(to)], [to + reach, value + reach * f(to)]], { color: rate(), width: 3 });
    height(plane, to, value, amount(value));
    if (s === 1) for (const strip of others) if (strip.f === f) { // the strip adds its area to the height
      const low = integral(f, from, strip.from), high = low + strip.value;
      plane.line([[strip.from, low], [strip.to, low]], { color: colors.axis, width: 1.5 });
      plane.line([[strip.to, low], [strip.to, high]], { color: amount(strip.value), width: 4 });
      plane.dot([strip.to, high], 4, amount());
    }
    plane.dot([to, value], 5, amount());
    return { title: T`Площадь от ${show(from, 4)} до ${show(to, 4)}: ${show(value, 4)}` };
  },
};

export const swapPanel = {
  label: 'Замена', title: 'Те же полоски после замены u = g(x)',
  draw(plane, { items, options, main }) {
    const [shape] = ofType(items, 'swap');
    if (!shape) return { empty: T`Напиши swap(f, g, a, b, 10), и здесь появятся те же полоски после замены.` };
    const { f, g, a, b, strips, marked } = shape, us = between(a, b).map(g), [from, to] = [Math.min(...us), Math.max(...us)];
    const scale = Math.max(main.view.scale, (to - from) / (0.86 * plane.w)); // as above, unless the image is too wide
    plane.view = { x: (from + to) / 2, y: main.view.y, scale, tall: main.view.tall };
    plane.axes({ grid: options.grid });
    for (const strip of strips) bar(plane, strip.image, 0, strip.image.y, stripColor(strip === marked, strip.image), 0.5);
    plane.line(graph(plane, f), { color: colors.ink });
    return { title: T`u от ${show(g(a), 4)} до ${show(g(b), 4)}, площадь та же: ${show(shape.value, 4)}` };
  },
};

export const bodyPanel = {
  label: 'Тело', title: 'Тело вращения, поворачивается мышкой', turns: true,
  draw(plane, { items, turn }) {
    const [shape] = ofType(items, 'revolve');
    if (!shape) return { empty: T`Напиши revolve(f, 0, 2, 20), и здесь появится тело вращения.` };
    const { a, b, disks } = shape, r = Math.max(...disks.map((d) => Math.abs(d.y))), size = Math.hypot((b - a) / 2, r) || 1, few = disks.length <= 30;
    plane.view = { x: 0, y: 0, scale: (2.15 * size) / Math.min(plane.w, plane.h) };
    paintBody(disks, turn, (a + b) / 2, (points, light, kind) => {
      const flat = points.map(([x, y]) => [x, y]), shade = css(blend(colors.paper, amount(), 0.35 + 0.5 * light));
      plane.line(flat, { closed: true, fill: shade, color: shade, width: 1 }); // opaque, with a border of the same color: no seams between the faces
      if (few && kind === 'face') plane.line(flat, { closed: true, color: amount(), width: 1.2 });
    });
    return { title: T`Тело из ${disks.length} дисков: ${show(shape.sum, 5)}` };
  },
};
