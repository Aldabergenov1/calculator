// The derivative: secants, tangents, a magnifying glass, the chain rule, extrema and curvature.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { niceStep } from '../../engine/plane.js';
import { derivative } from '../../engine/scene.js';
import { colors } from '../../engine/theme.js';
import { show } from '../../engine/values.js';
import { across, amount, between, clamp, defined, formula, graph, guide, height, isGraph, nameOf, numbers, onGraph, positive, rate, shareScale, trail } from './graph.js';

// ---------- numbers ----------

/** Derivative that also works next to the edge of the domain, as for sqrt(x) at 0.001: the step gets smaller until all its points are inside. */
export function rateOf(f, x) {
  let slope = derivative(f, x);
  if (Number.isFinite(slope)) return slope;
  const by = (h) => (8 * (f(x + h) - f(x - h)) - (f(x + 2 * h) - f(x - 2 * h))) / (12 * h);
  for (let h = 1e-4 * Math.max(1, Math.abs(x)); !Number.isFinite(slope) && h > 1e-13; h /= 10) if (Number.isFinite(by(h))) slope = by(h / 10); // at h itself the edge is still too near
  return slope;
}

/** Slope of f at a. At a corner the one-sided slopes stay different however small the step is. */
export function slopeAt(f, a) {
  const sides = (h) => [(f(a) - f(a - h)) / h, (f(a + h) - f(a)) / h], unit = Math.max(1, Math.abs(a));
  const [far, near] = [1e-4, 1e-5].map((h) => sides(h * unit)), gap = Math.abs(near[1] - near[0]);
  if (gap > 0.5 * Math.abs(far[1] - far[0]) && gap > 1e-3 * Math.max(1, ...near.map(Math.abs))) throw new Error(T`Касательной нет: слева наклон ${show(near[0], 3)}, справа ${show(near[1], 3)}`);
  const slope = rateOf(f, a);
  if (!Number.isFinite(slope)) throw new Error(T`Касательной с числом для наклона здесь нет`);
  return slope;
}
const hasSlope = (f, x, slope) => { try { return Math.abs(slopeAt(f, x) - slope) < 1e-3 * Math.max(1, Math.abs(slope)); } catch { return false; } };

/** Sign of the second derivative; 0 where it cannot be told from zero. */
export function bendAt(f, x) {
  const h = 1e-3 * Math.max(1, Math.abs(x)), second = (f(x + h) - 2 * f(x) + f(x - h)) / h ** 2;
  return Math.abs(second) < 1e-6 ? 0 : Math.sign(second);
}

/** Newton's method: from each point along the tangent to the axis. Returns first and the n points after it. */
export function descend(f, first, n) {
  const out = [first];
  for (let k = 0; k < Math.min(30, n); k++) {
    const x = out.at(-1), next = x - defined(f(x)) / derivative(f, x);
    if (!Number.isFinite(next) || Math.abs(next) > 1e6) throw new Error(T`Касательная почти горизонтальна: до оси она не дойдёт`);
    out.push(next);
  }
  return out;
}

/** The point of (a, b) where |d| is the greatest; the middle if d is zero everywhere. */
function farthest(d, a, b) {
  const n = 400, at = (k) => a + ((b - a) * k) / n, size = (x) => Math.abs(d(x)) || 0;
  let best = n / 2;
  for (let k = 1; k < n; k++) if (size(at(k)) > size(at(best)) + 1e-12) best = k;
  let [left, right] = [at(best - 1), at(best + 1)];
  for (let k = 0; k < 60; k++) { const [p, q] = [left + (right - left) / 3, right - (right - left) / 3]; if (size(p) < size(q)) left = p; else right = q; }
  return size(at(best)) < 1e-12 ? (a + b) / 2 : (left + right) / 2;
}

/** Slopes for a graph. Where the slope jumps, the line is torn. */
function slopes(f, xs) {
  const ys = xs.map((x) => { const h = 1e-5 * Math.max(1, Math.abs(x)); return (f(x + h) - f(x - h)) / (2 * h); }), change = (k) => Math.abs(ys[k] - ys[k - 1]);
  const jumps = ys.map((_, k) => k > 1 && k < ys.length - 1 && change(k) > 0.2 && change(k) > 10 * Math.max(change(k - 1), change(k + 1)));
  return ys.map((y, k) => (jumps[k] ? NaN : y));
}

// ---------- the magnifying glass ----------

/** Place for the glass: the corner where it covers the least of the graphs. The margins are for the buttons and for the coordinates of the mouse. */
function lensPlace(plane, r, curves) {
  const { w, h } = plane, m = r + 14, spots = [[w - m, m + 30], [m, m + 40], [w - m, h - m - 44], [m, h - m - 44]];
  const marks = curves.flatMap(({ f }) => between(...plane.bounds.slice(0, 2), 80).map((x) => plane.px([x, f(x)])));
  const covered = ([x, y]) => marks.filter((p) => Math.hypot(p[0] - x, p[1] - y) < r + 8).length;
  return spots.reduce((best, spot) => (covered(spot) < covered(best) ? spot : best));
}
/** Everything the glass shows: graphs, tangents and the function it stands on, if its row is not a graph. */
function curvesUnder({ f }, items) {
  const graphs = items.filter(isGraph).map((it) => ({ f: it.fn, color: it.color, width: 3 }));
  const tangents = ofType(items, 'tangent').map(({ at, value, slope }) => ({ f: (x) => value + slope * (x - at), color: rate(), width: 2 }));
  return [...(graphs.some((c) => c.f === f) ? [] : [{ f, color: colors.ink, width: 3 }]), ...graphs, ...tangents];
}
/** The graph around a point under a glass that magnifies more and more while s grows. */
function drawLens(plane, shape, { items, s }) {
  const { f, at } = shape, m = shape.power ** s, curves = curvesUnder(shape, items);
  const { ctx, w, h, view } = plane, r = clamp(0.21 * Math.min(w, h), 46, 110), eye = plane.px([at, f(at)]);
  const place = lensPlace(plane, r, curves), small = Math.max(4, r / m);
  const [dx, dy] = [place[0] - eye[0], place[1] - eye[1]], far = Math.hypot(dx, dy) || 1, side = [-dy / far, dx / far];
  for (const k of [-1, 1]) plane.line([plane.at(eye[0] + k * small * side[0], eye[1] + k * small * side[1]), plane.at(place[0] + k * r * side[0], place[1] + k * r * side[1])], { color: colors.axis, width: 1.2 });
  const ring = (c, radius) => { ctx.beginPath(); ctx.arc(c[0], c[1], radius, 0, 2 * Math.PI); };
  ctx.save();
  ring(place, r); ctx.fillStyle = colors.paper; ctx.fill(); ctx.clip();
  for (const { f: g, color, width } of curves) {
    const points = between(-r, r, 160).map((u) => { const y = g(at + (u * view.scale) / m); return plane.at(place[0] + u, place[1] - ((y - f(at)) * m) / plane.scaleY); });
    plane.line(points, { color, width });
  }
  ctx.restore();
  ctx.strokeStyle = colors.ink; ctx.lineWidth = 2;
  ring(place, r); ctx.stroke(); ring(eye, small); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  plane.write(`×${show(m, 2)}`, place[0], place[1] + r - 14, colors.ink);
}

// ---------- the chain rule ----------

const RULERS = [2, 0, -2]; // heights of the three rulers

/** Three rulers instead of axes: how much a small step h is stretched by g and then by f. */
export function drawChain(plane, { g, f, at, h, factors }, scene) {
  const { ctx } = plane, [x0, x1] = plane.bounds, step = niceStep(plane.view.scale, 60), stops = [[at, at + h]], names = ['x', nameOf(scene, g) || 'g', nameOf(scene, f) || 'f'];
  stops.push(stops[0].map(g)); stops.push(stops[1].map(f));
  for (const k of [0, 1]) {
    const [a, b] = stops[k].map((x) => [x, RULERS[k]]), [c, d] = stops[k + 1].map((x) => [x, RULERS[k + 1]]);
    plane.line([a, b, d, c], { closed: true, fill: rate(), width: 0, alpha: 0.2 });
    plane.line([a, c], { color: rate(), width: 1.5 }); plane.line([b, d], { color: rate(), width: 1.5 });
  }
  RULERS.forEach((y, k) => {
    plane.line([[x0, y], [x1, y]], { color: colors.axis, width: 1.5 });
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let n = Math.ceil(x0 / step); n * step <= x1; n++) {
      const [x, level] = plane.px([n * step, y]);
      plane.line([plane.at(x, level - 5), plane.at(x, level + 5)], { color: colors.axis, width: 1.5 });
      plane.write(show(+(n * step).toFixed(6), 4), x, level + 7);
    }
    plane.line(stops[k].map((x) => [x, y]), { color: rate(), width: 6 });
    plane.tag(names[k], plane.at(8, plane.px([0, y])[1]), 0, -16);
  });
  factors.forEach((m, k) => plane.tag(`×${show(m, 3)}`, [(stops[k][1] + stops[k + 1][1]) / 2, (RULERS[k] + RULERS[k + 1]) / 2], 16, 0, rate()));
}

// ---------- figures ----------

const apart = (a, b) => { numbers(a, b); if (a === b) throw new Error(T`Точки слились: 0/0. Секущей нужны две разные`); };
const SHEET_GAP = 0.4; // between the sheet and the vertical axis

export const SLOPES = {
  bend: { // green where a graph is curved up like a cup, golden where down like a dome
    args: 1, bind: 'x', color: () => colors.series[3], make: ([f]) => ({ f }),
    draw(plane, { f }) {
      const signs = graph(plane, f).map((p) => [p, p && bendAt(f, p[0])]);
      for (const [side, color] of [[1, 3], [-1, 4]]) plane.line(signs.map(([p, sign]) => (sign === side ? p : null)), { color: colors.series[color], width: 4.5 });
    },
  },
  grow: { // a rectangle u by v whose sides have grown by du and dv
    args: 4, color: amount, make: ([u, v, du, dv]) => { numbers(u, v, du, dv); return { u, v, du, dv }; },
    describe: ({ u, v, du, dv }) => T`полоски ${show(du * v + u * dv)}, уголок ${show(du * dv)}`,
    draw(plane, { u, v, du, dv }) {
      const block = (x0, y0, x1, y1, color, alpha) => plane.line([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { closed: true, fill: color, color, width: 1, alpha });
      block(0, 0, u, v, amount(), 0.25);
      block(u, 0, u + du, v, amount(du * v), 0.65);
      block(0, v, u, v + dv, amount(u * dv), 0.65);
      block(u, v, u + du, v + dv, colors.series[4], 0.9);
      formula(plane, 'uv', [u / 2, v / 2]);
      if (Math.abs(du) > 26 * plane.view.scale) formula(plane, 'v Δu', [u + du / 2, v / 2]);
      if (Math.abs(dv) > 20 * plane.scaleY) formula(plane, 'u Δv', [u / 2, v + dv / 2]);
    },
  },
  secant: { // through the points of the graph over a and b: the run is gray, the rise is an amount, the line has the color of a rate
    args: 3, bind: 'x', color: rate,
    make: ([f, a, b]) => { apart(a, b); const ends = [[a, defined(f(a))], [b, defined(f(b))]]; return { ends, slope: (ends[1][1] - ends[0][1]) / (b - a), handles: [onGraph(1, f, a), onGraph(2, f, b)] }; },
    describe: ({ slope }) => T`наклон ${show(slope)}`,
    draw(plane, { ends: [a, b], slope }) {
      const [x0, x1] = plane.bounds, line = (x) => [x, a[1] + slope * (x - a[0])];
      plane.line([line(x0), line(x1)], { color: rate() });
      plane.line([a, [b[0], a[1]]], { color: colors.label, width: 2.5 });
      plane.line([[b[0], a[1]], b], { color: amount(b[1] - a[1]), width: 4 });
    },
  },
  newton: { // n steps along tangents to the axis
    args: 3, bind: 'x', color: rate, make: ([f, first, n]) => { numbers(first, n); return { f, steps: descend(f, first, n), handles: [onGraph(1, f, first)] }; },
    describe: ({ steps }) => T`шагов ${steps.length - 1}, точка ${show(steps.at(-1), 9)}`,
    draw(plane, { f, steps }) {
      steps.slice(1).forEach((next, k) => {
        const x = steps[k];
        plane.line([[x, 0], [x, f(x)]], { color: colors.label, width: 1.5, dash: [4, 5] });
        plane.line([[x, f(x)], [next, 0]], { color: rate(), width: 2.5 });
        plane.dot([x, f(x)], 4, rate());
      });
      steps.forEach((x, k) => { const last = k === steps.length - 1; plane.dot([x, 0], last ? 5.5 : 3.5, last ? rate() : colors.label); });
    },
  },
  sheet: { // a square sheet with corners cut out for a box, to the left of the vertical axis: the bottom is dark, the walls are pale
    args: 2, color: amount,
    make: ([side, cut]) => { positive(side); numbers(cut); const c = clamp(cut, 0, side / 2); return { side, cut: c, volume: c * (side - 2 * c) ** 2, handles: [{ arg: 1, at: [-SHEET_GAP - c, c], value: (z) => z[1] }] }; },
    describe: ({ volume }) => T`объём ${show(volume)}`,
    draw(plane, { side, cut }) {
      const left = -SHEET_GAP - side, [a, b] = [cut, side - cut], at = ([x, y]) => [left + x, y];
      const cross = [[a, 0], [b, 0], [b, a], [side, a], [side, b], [b, b], [b, side], [a, side], [a, b], [0, b], [0, a], [a, a]].map(at);
      plane.line([[0, 0], [side, 0], [side, side], [0, side]].map(at), { closed: true, color: colors.label, width: 1.2, dash: [4, 5] });
      plane.line(cross, { closed: true, fill: amount(), width: 0, alpha: 0.25 });
      plane.line([[a, a], [b, a], [b, b], [a, b]].map(at), { closed: true, fill: amount(), width: 0, alpha: 0.5 });
      plane.line(cross, { closed: true, color: amount(), width: 2 });
    },
  },
  chord: { // the chord over [a, b] moves parallel to itself; at s = 1 it touches the graph
    args: 3, bind: 'x', color: rate,
    make: ([f, a, b]) => {
      apart(a, b);
      const slope = (defined(f(b)) - defined(f(a))) / (b - a), line = (x) => f(a) + slope * (x - a), at = farthest((x) => f(x) - line(x), a, b);
      return { f, a, b, slope, line, at, lift: f(at) - line(at), touches: hasSlope(f, at, slope), handles: [onGraph(1, f, a), onGraph(2, f, b)] };
    },
    describe: ({ slope, touches, at }) => (touches ? T`наклон ${show(slope)}, касание при x = ${show(at)}` : T`наклон ${show(slope)}, такой касательной не нашлось`),
    draw(plane, { f, a, b, line, at, lift, touches }, { s }) {
      const moved = (x) => [x, line(x) + s * lift];
      plane.line([[a, line(a)], [b, line(b)]], { color: colors.label, width: 2.5 });
      if (s > 0) plane.line(plane.bounds.slice(0, 2).map(moved), { color: rate() });
      if (s === 1 && touches) { guide(plane, at); plane.dot([at, f(at)], 5.5, rate()); }
    },
  },
  chain: { // x -> g(x) -> f(g(x)); it takes the whole plane, see drawChain()
    args: 4, bind: 'x', functions: 2, color: rate,
    make: ([g, f, a, h]) => { numbers(a, h, f(g(a)), f(g(a + h))); return { g, f, at: a, h, factors: [derivative(g, a), derivative(f, g(a))], handles: [{ arg: 2, at: [a, RULERS[0]], value: (z) => z[0] }] }; },
    describe: ({ factors }) => `${factors.map((m) => show(m, 4)).join(' · ')} = ${show(factors[0] * factors[1], 4)}`,
  },
  tangent: {
    args: 2, bind: 'x', color: rate, make: ([f, a]) => { numbers(a, f(a)); return { f, at: a, value: f(a), slope: slopeAt(f, a), handles: [onGraph(1, f, a)] }; },
    describe: ({ slope }) => T`наклон ${show(slope)}`,
    draw(plane, { at, value, slope }) {
      guide(plane, at);
      plane.line(plane.bounds.slice(0, 2).map((x) => [x, value + slope * (x - at)]), { color: rate() });
      plane.dot([at, value], 5, rate());
    },
  },
  lens: { // power: how many times it magnifies
    args: [2, 3], bind: 'x', color: () => colors.ink, make: ([f, a, power = 50]) => { numbers(a, f(a), power); return { f, at: a, power: Math.max(1, power), handles: [onGraph(1, f, a)] }; },
    over: drawLens,
  },
};

export const slopePanel = {
  label: 'Наклон', title: 'График производной: высота здесь равна наклону наверху',
  draw(plane, { items, scene, options, main }) {
    const [point] = ofType(items, 'tangent', 'lens'), f = point?.f || items.find(isGraph)?.fn;
    if (!f) return { empty: T`Напиши функцию, и здесь появится график её наклона.` };
    const xs = across(main), ys = slopes(f, xs), at = point?.at, slope = point && rateOf(f, at), title = T`Наклон графика ${nameOf(scene, f)}`;
    shareScale(plane, main, ys, [at ?? main.view.x, slope]);
    plane.axes({ grid: options.grid });
    if (!point) { plane.line(xs.map((x, k) => [x, ys[k]]), { color: rate(), width: 3 }); return { title }; }
    guide(plane, at);
    trail(plane, xs, ys, -Infinity, at, rate());
    if (!ofType(items, 'tangent').length) return { title };
    height(plane, at, slope, rate());
    plane.dot([at, slope], 5, rate());
    return { title: T`Наклон ${nameOf(scene, f)} при x = ${show(at, 4)}: ${show(slope, 4)}` };
  },
};
