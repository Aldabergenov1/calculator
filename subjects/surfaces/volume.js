// Double and triple integrals: columns over cells, slices of a solid, bodies of cubes, the cell of spherical coordinates.
import { T } from '../../engine/i18n.js';
import { blend, colors, css } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { gauss } from './gauss.js';
import { camera } from './surface.js';
import { BIND, body } from './vector.js';

const whole = (v, most) => Math.max(1, Math.min(most, Math.round(number(v))));

const GAUSS = gauss(48);
/** Integral from a to b. The substitution x = sin u crowds the nodes at the ends, so a root there (the edge of a disk) does no harm. */
export function integral(f, a, b) {
  const [from, to] = [Math.min(a, b), Math.max(a, b)];
  if (to - from > 10) { // a bell on a long segment falls between the nodes: pieces are short near zero
    const cuts = [0, 4, 16, 64, 256].flatMap((x) => [x, -x]).filter((x, k) => k !== 1 && x > from && x < to).sort((p, q) => p - q), ends = [from, ...cuts, to];
    if (cuts.length) return Math.sign(b - a) * ends.slice(1).reduce((s, x, k) => s + part(f, ends[k], x), 0);
  }
  return part(f, a, b);
}
function part(f, a, b) {
  const middle = (a + b) / 2, half = (b - a) / 2, quarter = Math.PI / 2;
  return half * quarter * GAUSS.reduce((sum, [x, w]) => sum + w * f(middle + half * Math.sin(quarter * x)) * Math.cos(quarter * x), 0);
}
/** a < x < b, low(x) < y < high(x); with across the roles of x and y are exchanged. */
const lines = (f, low, high, across) => (t) => (across ? integral((x) => f(x, t), low(0, t), high(0, t)) : integral((y) => f(t, y), low(t, 0), high(t, 0)));
const inner = (f, low, high, across) => {
  const own = (end) => Number.isFinite(across ? end(0.37, 0.61) : end(0.61, 0.37)) && !Number.isFinite(across ? end(NaN, 0.61) : end(0.61, NaN));
  if (own(low) || own(high)) throw new Error(T`Конец зависит от своей же переменной. Для порядка dx dy есть ${across ? 'volume' : 'volumey'}`);
  return lines(f, low, high, across);
};
/** The integral in n pieces along the first variable and along the second one. */
const pieces = (f, low, high, across, n) => {
  const share = (k) => (x, y) => { const [p, q] = [low(x, y), high(x, y)]; return p + ((q - p) * k) / n; };
  const line = Array.from({ length: n }, (_, k) => inner(f, share(k), share(k + 1), across)), strip = (t) => line.reduce((s, g) => s + g(t), 0);
  return (a, b) => Array.from({ length: n }, (_, k) => integral(strip, a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n)).reduce((s, x) => s + x, 0);
};
/** Finer pieces until two results agree: a wave may be quicker than the nodes, and near a wall such as 1/x the sum grows for ever. */
const volume = (across) => (f, low, high, a, b) => {
  [a, b].forEach(number);
  let last = pieces(f, low, high, across, 1)(a, b), miss = Infinity;
  if (!Number.isFinite(last)) return last;
  const size = Math.abs(pieces((x, y) => Math.abs(f(x, y)), low, high, across, 1)(a, b));
  for (const n of [2, 4, 8]) {
    const next = pieces(f, low, high, across, n)(a, b);
    miss = Math.abs(next - last); last = next;
    if (miss <= 1e-6 * size) return last;
  }
  if (!(miss <= 0.01 * size)) throw new Error(T`Интеграл не сходится или функция не определена`);
  return last;
};
const polar = (f, a, b, from, to) => integral((t) => integral((r) => f(r * Math.cos(t), r * Math.sin(t)) * r, number(a), number(b)), number(from), number(to));

const sweep = (across) => ({
  args: 5, bind: BIND, functions: 3, color: body, describe: ({ total }) => T`объём ${show(total, 5)}`, draw: drawSweepBase,
  make: ([f, low, high, a, b]) => {
    const area = inner(f, low, high, across), N = 80, ts = Array.from({ length: N + 1 }, (_, k) => number(a) + ((number(b) - a) * k) / N), areas = ts.map(area);
    if (!areas.slice(1, -1).every(Number.isFinite)) throw new Error(T`В этой области функция не определена`);
    return { solid: true, f, across, low: (t) => (across ? low(0, t) : low(t, 0)), high: (t) => (across ? high(0, t) : high(t, 0)), from: a, to: b, area, graph: ts.map((t, k) => [t, areas[k]]), total: integral(area, a, b) };
  },
});

/** Cells of a rectangle or of a fan with the heights in their middles: { corners(base polygon), middle, area, height }. */
function cells(f, [a, b, c, d], n, round) {
  const out = [], place = round ? (r, t) => [r * Math.cos(t), r * Math.sin(t)] : (x, y) => [x, y], [p, q] = [(b - a) / n, (d - c) / n], arc = round ? Math.max(2, Math.ceil(q / 0.15)) : 1;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const [u, v] = [a + i * p, c + j * q], middle = place(u + p / 2, v + q / 2), along = Array.from({ length: arc + 1 }, (_, k) => v + (q * k) / arc);
    out.push({ base: [...along.map((t) => place(u + p, t)), ...along.reverse().map((t) => place(u, t))], middle, area: p * q * (round ? u + p / 2 : 1), height: f(...middle) });
  }
  return out;
}
const columns = (round) => ({
  args: 6, bind: BIND, color: body, describe: ({ cells: all, total }) => T`столбиков ${all.length}, их объём ${show(total, 5)}`,
  draw(plane, shape) { for (const { base } of shape.cells) plane.line(base, { closed: true, color: colors.ink, width: 1.1, alpha: 0.8 }); },
  make: ([f, a, b, c, d, n]) => {
    const all = cells(f, [a, b, c, d].map(number), whole(n, 40), round);
    if (!all.every((x) => Number.isFinite(x.height))) throw new Error(T`В этой области функция не определена`);
    return { solid: true, f, cells: all, total: all.reduce((s, x) => s + x.area * x.height, 0) };
  },
});

export const VOLUME = {
  functions: {
    volume: { args: 5, bind: BIND, functions: 3, f: volume(false) }, // volume(f, 0, x, 0, 2): 0 < x < 2, 0 < y < x
    volumey: { args: 5, bind: BIND, functions: 3, f: volume(true) }, // the same with x and y exchanged
    polar: { args: 5, bind: BIND, f: polar }, // polar(f, 0, 1, 0, 2pi): over a part of a disk
  },
  shapes: {
    columns: columns(false),
    fan: columns(true),
    sweep: sweep(false),
    sweepy: sweep(true),
    cubes: { // cubes of the box -R < x, y, z < R where w > 0; with the fourth number only those below this height
      args: [3, 4], bind: ['x', 'y', 'z'], color: body, describe: ({ count, total }) => T`кубиков ${count}, их объём ${show(total, 4)}`, draw: drawCubesFromAbove, stand: drawCubes,
      make: ([w, R, n, top = R]) => {
        const N = whole(n, 24), h = (2 * number(R)) / N, at = (k) => -R + (k + 0.5) * h, full = new Set(), key = (i, j, k) => `${i},${j},${k}`;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) if (at(k) < number(top) && w(at(i), at(j), at(k)) > 0) full.add(key(i, j, k));
        return { space: true, full, key, side: h, start: -R, count: full.size, total: full.size * h ** 3 };
      },
    },
    block: { // a cell of spherical coordinates: distance, angle from the z axis, angle around it
      args: 3, color: body, describe: ({ r, theta, steps: [a, b, c] }) => T`стороны ${show(a, 3)}, ${show(r * b, 3)}, ${show(r * Math.sin(theta) * c, 3)}`, draw: drawBlockFromAbove, stand: drawBlock,
      make: ([r, theta, phi]) => ({ space: true, r: number(r), theta: number(theta), phi: number(phi), steps: [0.5, 0.35, 0.35] }),
    },
  },
};

// ---------- drawing ----------

const face = (plane, points, fill, edge = fill) => plane.line(points, { closed: true, fill, color: edge, width: 0.8 });
/** How far a direction leads from the viewer. */
const deep = (look, v) => look(v)[2] - look([0, 0, 0])[2];

/** Solids over the map in the second plane: columns or slices up to the share s. Returns how many times the heights are pressed. */
export function drawSolids(plane, shapes, { view, s, turn }) {
  const { size } = view, tops = shapes.flatMap((x) => (x.cells ? x.cells.map((c) => c.height) : sliceHeights(x))), high = Math.max(0, ...tops), low = Math.min(0, ...tops), stretch = Math.min(1, (1.3 * size) / (high - low || 1));
  const look = camera({ yaw: turn.yaw, tilt: Math.min(1.5, turn.tilt + 0.2) }, [view.x, view.y, (low + high) / 2], stretch), at = (p) => look(p).slice(0, 2);
  plane.view = { x: 0, y: 0, scale: Math.max((2.95 * size) / plane.w, (2.5 * size) / plane.h) };
  const n = Math.floor(size), [i, j] = [Math.round(view.x), Math.round(view.y)];
  for (let k = -n; k <= n; k++) for (const [a, b] of [[[i + k, j - n], [i + k, j + n]], [[i - n, j + k], [i + n, j + k]]]) plane.line([at([...a, 0]), at([...b, 0])], { color: colors.grid, width: 1 });
  ['x', 'y'].forEach((name, k) => { const end = [0, 0, 0]; end[k] = [i, j][k] + n; const start = [0, 0, 0]; start[k] = Math.min(0, [i, j][k] - n); plane.line([at(start), at(end)], { color: colors.axis, width: 1.3 }); plane.tag(name, at(end), 4, -8, colors.label); });
  for (const shape of shapes) if (shape.cells) drawColumns(plane, shape, look, high); else drawSlices(plane, shape, look, s);
  return stretch;
}
function drawColumns(plane, { cells: all }, look, high) {
  const seen = all.map((c) => ({ ...c, depth: look([...c.middle, 0])[2] })).sort((a, b) => b.depth - a.depth);
  for (const { base, height } of seen) {
    if (Math.abs(height) < 1e-9) continue;
    const color = height > 0 ? blend(colors.paper, colors.series[1], 0.25 + 0.5 * (height / (high || 1))) : blend(colors.paper, colors.label, 0.55), edge = css(color, 0.62), p = (q, z) => look([...q, z]).slice(0, 2);
    const sides = base.map((a, k) => [a, base[(k + 1) % base.length]]).map(([a, b]) => ({ a, b, depth: look([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0])[2] })).sort((a, b) => b.depth - a.depth);
    for (const { a, b } of sides) { const tone = css(color, 0.7 + 0.18 * Math.abs(b[1] - a[1]) / (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1)); face(plane, [p(a, 0), p(b, 0), p(b, height), p(a, height)], tone); }
    face(plane, base.map((q) => p(q, height)), css(color, 1), edge);
  }
}
const N_SLICES = 26;
const slicePoints = ({ f, across, low, high }, t, n = 28) => { const [a, b] = [low(t), high(t)]; return Array.from({ length: n + 1 }, (_, k) => { const u = a + ((b - a) * k) / n, p = across ? [u, t] : [t, u], z = f(...p); return [...p, Number.isFinite(z) ? z : 0]; }); };
const sliceAt = ({ from, to }, k) => from + ((to - from) * k) / N_SLICES;
const sliceHeights = (shape) => Array.from({ length: N_SLICES + 1 }, (_, k) => slicePoints(shape, sliceAt(shape, k), 8).map((p) => p[2])).flat();
const nowOf = ({ from, to }, s) => from + (to - from) * s;
function drawSlices(plane, shape, look, s) {
  const now = nowOf(shape, s), dir = shape.across ? [0, 1, 0] : [1, 0, 0], ts = Array.from({ length: N_SLICES + 1 }, (_, k) => sliceAt(shape, k)).filter((t) => t < now - 1e-9), at = (p) => look(p).slice(0, 2);
  plane.line(outline(shape).map((p) => at([...p, 0])), { color: colors.ink, width: 2 });
  const cards = [...ts.map((t) => [t, false]), [now, true]];
  if (deep(look, dir) > 0) cards.reverse(); // the far cards first
  for (const [t, last] of cards) {
    const top = slicePoints(shape, t), floor = [top.at(-1), top[0]].map(([x, y]) => [x, y, 0]);
    face(plane, [...top, ...floor].map(at), last ? colors.series[0] : css(blend(colors.paper, colors.series[1], 0.42), 1), last ? colors.ink : css(blend(colors.paper, colors.series[1], 0.9), 1));
  }
}
/** The border of the region of a sweep on the map. */
function outline(shape) {
  const ts = Array.from({ length: 61 }, (_, k) => shape.from + ((shape.to - shape.from) * k) / 60), side = (edge) => ts.map((t) => (shape.across ? [edge(t), t] : [t, edge(t)])), [low, high] = [side(shape.low), side(shape.high)];
  return [...low, ...high.reverse(), low[0]];
}

/** The region of a sweep on the map, its cuts up to now and the current one. */
function drawSweepBase(plane, shape, { s }) {
  const now = nowOf(shape, s), cut = (t) => { const [a, b] = [shape.low(t), shape.high(t)]; return shape.across ? [[a, t], [b, t]] : [[t, a], [t, b]]; };
  for (let k = 0; k <= N_SLICES; k++) if (sliceAt(shape, k) < now) plane.line(cut(sliceAt(shape, k)), { color: colors.ink, width: 1, alpha: 0.55 });
  plane.line(outline(shape), { color: colors.ink, width: 2.6 });
  plane.line(cut(now), { color: colors.series[0], width: 4 });
}

export const slicesPanel = {
  label: 'Срезы', title: 'Площадь среза, под её графиком лежит объём', when: (items) => items.some((it) => it.shape?.graph),
  draw(plane, { items, s }) {
    const shape = items.find((it) => it.shape?.graph)?.shape;
    if (!shape) return { empty: T`Напиши sweep(f, 0, x, 0, 2), и здесь появится площадь среза.` };
    const { graph, from, to, area, across } = shape, now = nowOf(shape, s), ys = graph.map((p) => p[1]).filter(Number.isFinite), high = Math.max(0, ...ys), low = Math.min(0, ...ys), scale = (1.35 * Math.abs(to - from)) / plane.w || 0.01;
    plane.view = { x: (from + to) / 2, y: ((low + high) / 2) * 1.02, scale, tall: (0.68 * plane.h * scale) / (high - low || 1) };
    plane.axes();
    const gone = [...graph.filter(([t]) => t < now), [now, area(now)]].map(([t, y]) => [t, Number.isFinite(y) ? y : 0]);
    plane.line([[from, 0], ...gone, [now, 0]], { closed: true, fill: colors.series[1], color: colors.series[1], width: 0, alpha: 0.35 });
    plane.line(graph.map(([t, y]) => (Number.isFinite(y) ? [t, y] : null)), { color: colors.series[1], width: 3 });
    plane.line([[now, 0], [now, gone.at(-1)[1]]], { color: colors.series[0], width: 4 });
    return { title: T`${across ? 'y' : 'x'} = ${show(now, 3)}, срез ${show(gone.at(-1)[1], 3)}, объём до него ${show(now === from ? 0 : integral(area, from, now), 4)}` };
  },
};

/** Cubes: only the faces between a full cube and an empty place, turned to the viewer. */
function drawCubes(plane, { full, key, side, start }, { look }) {
  const ways = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => (deep(look, e) < 0 ? e : e.map((x) => -x))), light = [0.72, 0.86, 1], base = blend(colors.paper, colors.series[1], 0.55), faces = [];
  for (const name of full) {
    const cell = name.split(',').map(Number);
    ways.forEach((e, axis) => {
      if (full.has(key(...cell.map((x, i) => x + e[i])))) return;
      const [u, v] = [0, 1, 2].filter((i) => i !== axis), corner = cell.map((x, i) => x + (i === axis && e[i] > 0 ? 1 : 0)), points = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => { const p = [...corner]; p[u] += a; p[v] += b; return look(p.map((x) => start + side * x)); });
      faces.push({ points: points.map((p) => p.slice(0, 2)), depth: points.reduce((sum, p) => sum + p[2], 0), tone: css(base, light[axis]), edge: css(base, 0.5) });
    });
  }
  faces.sort((a, b) => b.depth - a.depth);
  for (const { points, tone, edge } of faces) face(plane, points, tone, edge);
}
const sphere = (r, t, p) => [r * Math.sin(t) * Math.cos(p), r * Math.sin(t) * Math.sin(p), r * Math.cos(t)];
const curve = (f, n = 16) => Array.from({ length: n + 1 }, (_, k) => f(k / n));
function drawBlock(plane, { r, theta, phi, steps: [dr, dt, dp] }, { look, at }) {
  const put = (a, b, c) => sphere(r + a * dr, theta + b * dt, phi + c * dp);
  for (const c of [phi, phi + dp]) plane.line(curve((k) => at(sphere(r, k * Math.PI, c)), 40), { color: colors.label, width: 1.2 }); // meridians and the parallel of the cell
  plane.line(curve((k) => at(sphere(r, theta, 2 * Math.PI * k)), 72), { color: colors.label, width: 1.2 });
  plane.line(curve((k) => at(sphere(r, Math.PI / 2, 2 * Math.PI * k)), 72), { color: colors.label, width: 1, dash: [4, 5] });
  plane.line([at([0, 0, 0]), at(sphere(r, theta, phi))], { color: colors.ink, width: 2 });
  const rim = (axis, value) => { const [u, v] = [0, 1, 2].filter((i) => i !== axis), path = [[0, 0], [1, 0], [1, 1], [0, 1]]; return path.flatMap(([a, b], k) => { const [c, d] = path[(k + 1) % 4]; return curve((x) => { const q = [0, 0, 0]; q[axis] = value; q[u] = a + (c - a) * x; q[v] = b + (d - b) * x; return put(...q); }, 8); }); };
  const faces = [0, 1, 2].flatMap((axis) => [0, 1].map((value) => { const points = rim(axis, value).map(look); return { axis, points: points.map((p) => p.slice(0, 2)), depth: points.reduce((s, p) => s + p[2], 0) }; })).sort((a, b) => b.depth - a.depth);
  for (const { axis, points } of faces) face(plane, points, css(blend(colors.paper, colors.series[1], 0.5), [1, 0.86, 0.72][axis]), colors.ink);
  const edges = [[(k) => put(k, 0, 0), 0], [(k) => put(0, k, 0), 3], [(k) => put(0, 0, k), 2]]; // the three sides of the cell
  for (const [f, k] of edges) plane.line(curve(f).map(at), { color: colors.series[k], width: 4 });
}
function drawCubesFromAbove(plane, { full, side, start }) {
  const seen = new Set([...full].map((x) => x.split(',').slice(0, 2).join())), at = (k) => start + side * k;
  for (const name of seen) { const [i, j] = name.split(',').map(Number); plane.line([[at(i), at(j)], [at(i + 1), at(j)], [at(i + 1), at(j + 1)], [at(i), at(j + 1)]], { closed: true, fill: body(), color: body(), width: 0.8, alpha: 0.4 }); }
}
function drawBlockFromAbove(plane, { r, theta, phi, steps: [, , dp] }) {
  const flat = (p) => p.slice(0, 2), ring = r * Math.sin(theta);
  plane.line(curve((k) => [ring * Math.cos(2 * Math.PI * k), ring * Math.sin(2 * Math.PI * k)], 72), { color: colors.label, width: 1.2 });
  for (const c of [phi, phi + dp]) plane.line([[0, 0], flat(sphere(r, theta, c))], { color: colors.ink, width: 1.6 });
  plane.line(curve((k) => flat(sphere(r, theta, phi + dp * k))), { color: colors.series[2], width: 4 });
}
