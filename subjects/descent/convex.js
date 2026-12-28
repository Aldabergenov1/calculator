// Constraints and convexity: the region where conditions hold, segments and chords, the nearest point of a region, the lowest point of a land.
// A condition is written as in the theory of optimization, G(x, y) <= 0. Several conditions are the components of one G: (x + y - 3, -x, -y).
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { blend, colors } from '../../engine/theme.js';
import { number, pair, show } from '../../engine/values.js';
import { levelLine, sample } from '../surfaces/terrain.js';
import { fingerprint, isLand, layer, strokes } from '../surfaces/relief.js';
import { BIND, add, between, body, ink, rate, size, unit, walk } from '../surfaces/vector.js';
import { conditions, holds, lowestOf, most, nearestOf } from './search.js';

/** The row that is the land: the first f(x, y) that is not just the condition of a region. */
export const landRow = (items) => items.find((it) => isLand(it) && !items.some((one) => one.shape?.G === it.fn));
export const landOf = (items) => landRow(items)?.fn;

/** Corners of the least convex polygon that holds the points, counterclockwise. */
export function hullOf(points) {
  const all = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = (list) => { const out = []; for (const p of list) { while (out.length > 1 && (out.at(-1)[0] - out.at(-2)[0]) * (p[1] - out.at(-2)[1]) - (out.at(-1)[1] - out.at(-2)[1]) * (p[0] - out.at(-2)[0]) <= 0) out.pop(); out.push(p); } return out.slice(0, -1); };
  return [...half(all), ...half(all.reverse())];
}

// ---------- drawing ----------

/** The border of the region over a rectangle: from every line g = 0 the part where the other conditions hold. */
function borders(rules, bounds, nx, ny) {
  const rows = [], first = sample((x, y) => { const v = rules.each(x, y); rows.push(v); return v[0]; }, bounds, nx, ny); // all the conditions are taken at once: they are one function
  const grids = rules.map((_, k) => (k ? { ...first, z: Float64Array.from(rows, (v) => (Number.isFinite(v[k]) ? v[k] : NaN)) } : first));
  return { grids, pieces: rules.flatMap((_, k) => {
    const others = rules.filter((__, j) => j !== k);
    return levelLine(grids[k], 0).flatMap(([a, b]) => {
      const [u, v] = [a, b].map((p) => most(others.map((g) => g(...p))));
      if (!others.length || (u <= 0 && v <= 0)) return [[a, b]];
      if (!(u <= 0 || v <= 0)) return [];
      const cut = between(a, b, u / (u - v));
      return [u <= 0 ? [a, cut] : [cut, b]];
    });
  }) };
}
let mask = null; // a small canvas for the parts of the plane that are painted over
/** The grid is finer than that of a land: a region may have thin points. With a land everything outside the region is veiled, without it the region itself is filled. */
function paintRegion(plane, rules, land, color) {
  mask ??= document.createElement('canvas');
  const cell = plane.rough ? 7 : 4, pixel = plane.rough ? 3 : 1.5, { grids, pieces } = borders(rules, plane.bounds, Math.ceil(plane.w / cell), Math.ceil(plane.h / cell)), { nx, ny } = grids[0];
  const w = mask.width = Math.ceil(plane.w / pixel), h = mask.height = Math.ceil(plane.h / pixel), ctx = mask.getContext('2d'), image = ctx.createImageData(w, h), pixels = new Uint32Array(image.data.buffer);
  const [shade] = new Uint32Array(new Uint8ClampedArray([...blend(land ? colors.paper : color, colors.paper, 0), land ? 205 : 60]).buffer);
  for (let row = 0, at = 0; row < h; row++) {
    const y = ((h - row - 0.5) / h) * ny, j = Math.min(ny - 1, Math.floor(y)), b = y - j;
    for (let col = 0; col < w; col++, at++) {
      const x = ((col + 0.5) / w) * nx, i = Math.min(nx - 1, Math.floor(x)), a = x - i, n = j * (nx + 1) + i;
      const inside = grids.every(({ z }) => (1 - b) * ((1 - a) * z[n] + a * z[n + 1]) + b * ((1 - a) * z[n + nx + 1] + a * z[n + nx + 2]) <= 0);
      if (inside !== land) pixels[at] = shade;
    }
  }
  ctx.putImageData(image, 0, 0);
  plane.ctx.drawImage(mask, 0, 0, plane.w, plane.h);
  strokes(plane, pieces, { color: land ? colors.ink : color, width: 2.6 });
}

/** The mark of the lowest point: the same triangle as of a pit in critical(f), but filled. */
function markLowest(plane, [x, y]) {
  const { ctx } = plane, r = 10;
  ctx.save(); ctx.globalAlpha = plane.fade; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.strokeStyle = colors.paper; ctx.fillStyle = colors.ink;
  ctx.beginPath(); ctx.moveTo(x, y + r); ctx.lineTo(x + r, y - 0.75 * r); ctx.lineTo(x - r, y - 0.75 * r); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}

/** The road from p to q cut where it crosses the border: [{ inside, points }]. */
function parts(rules, p, q) {
  const out = [];
  for (const z of walk(p, q, 240)) { const inside = holds(rules, z); if (out.at(-1)?.inside !== inside) out.push({ inside, points: out.length ? [out.at(-1).points.at(-1)] : [] }); out.at(-1).points.push(z); }
  return out;
}

/** The section under a chord: height(t) is the land at the share t of the way from p to q, line(t) the chord above it. */
const height = ({ f, p, q }, t) => f(...between(p, q, t)), line = ({ f, p, q }, t) => (1 - t) * f(...p) + t * f(...q);
/** How far the chord goes under the graph: the greatest height of the land over the chord, 0 if there is none. */
const broken = (chord) => Math.max(0, ...walk([0], [1], 200).map(([t]) => height(chord, t) - line(chord, t)));

/** The panel "Section" of a scene with a chord. s: the share of the way where the two heights are compared. */
export function drawChord(plane, chord, s) {
  const long = size(add(chord.q, chord.p, -1)) || 1, at = (t, v) => [t * long, v], ts = walk([-0.35], [1.35], 340).map(([t]) => t), ys = ts.map((t) => height(chord, t));
  const near = [...ys.slice(50, 291), chord.f(...chord.p), chord.f(...chord.q)].filter(Number.isFinite), [low, high] = [Math.min(...near), Math.max(...near)], room = high - low || 1, scale = (1.7 * long) / plane.w;
  plane.view = { x: long / 2, y: (low + high) / 2, scale, tall: (0.62 * plane.h * scale) / room };
  plane.axes();
  const inner = walk([0], [1], 200).map(([t]) => t);
  for (const over of [true, false]) { // the area between the chord and the graph: orange where the graph is above
    const pick = (v, t) => (over ? Math.max(v, line(chord, t)) : Math.min(v, line(chord, t)));
    plane.line([...inner.map((t) => at(t, pick(height(chord, t), t))), ...[...inner].reverse().map((t) => at(t, line(chord, t)))], { closed: true, fill: over ? rate() : body(), width: 0, alpha: over ? 0.4 : 0.16 });
  }
  plane.line(ts.map((t, k) => at(t, ys[k])), { color: body(), width: 3 });
  plane.line([at(0, line(chord, 0)), at(1, line(chord, 1))], { color: rate(), width: 3 });
  const [up, down] = [line(chord, s), height(chord, s)];
  plane.line([at(s, up), at(s, down)], { color: ink(), width: 2, dash: [5, 4] });
  plane.dot(at(s, up), 5.5, rate()); plane.dot(at(s, down), 5.5, body());
  return { title: T`Доля ${show(s, 2)}: хорда ${show(up, 3)}, функция ${show(down, 3)}` };
}

// ---------- figures ----------

/** A point as text, without the last digits of the search. */
const place = (p) => { const [x, y] = p.map((v) => +v.toFixed(7) + 0); return y === undefined ? `x = ${show(x, 4)}` : show([x, y], 4); };
const saidPoints = (points, value) => (points.length > 1 ? T`таких точек ${points.length}, значение ${show(value, 4)}` : T`точка ${place(points[0])}, значение ${show(value, 4)}`);
const extreme = (pick) => ({ args: [2, 9], f: (...all) => pick(...all.map(number)) });

export const CONVEX = {
  functions: {
    argmin: { args: [1, 2], bind: BIND, functions: 2, f: (f, G) => { const { points: [p], edge } = lowestOf(f, G); if (edge) throw new Error(T`функция убывает до края поиска, дна не видно`); return p.length === 1 ? p[0] : p; } }, // the lowest point, under the conditions G if they are given
    nearest: { args: 2, bind: BIND, f: (G, p) => nearestOf(G, p)[0] },
    gap: { args: 4, bind: BIND, f: (f, p, q, t) => { const chord = { f, p: pair(p), q: pair(q) }; return line(chord, number(t)) - height(chord, t); } }, // the chord over the function at the share t
    max: extreme(Math.max), min: extreme(Math.min),
  },
  shapes: {
    region: { // the points where all conditions G <= 0 hold
      args: 1, bind: BIND, make: ([G]) => ({ G, rules: conditions(G) }),
      draw(plane, { G, rules }, { items, item, nth }) { const land = Boolean(landOf(items)); layer(`region ${nth}`, plane, [fingerprint(G, plane.bounds), land, item.color], (below) => paintRegion(below, rules, land, item.color)); },
      lift(plane, { rules }, { region, over }) { strokes(plane, borders(rules, region, 60, 60).pieces.map((piece) => piece.map(over)), { color: ink(), width: 2.6 }); },
    },
    hull: {
      args: [3, 9], make: (points) => ({ corners: hullOf(points.map(pair)), points }),
      draw(plane, { corners, points }, { item }) { plane.line(corners, { closed: true, fill: item.color, width: 0, alpha: 0.24 }); plane.line(corners, { closed: true, color: item.color, width: 2.6 }); for (const p of points) plane.dot(p, 4.5, item.color); },
    },
    join: { // the segment from p to q: is it all in the region?
      args: 3, bind: BIND, color: ink, make: ([G, p, q]) => { const rules = conditions(G); return { p: pair(p), q: pair(q), ends: [p, q].every((z) => holds(rules, z)), parts: parts(rules, p, q) }; },
      describe: ({ ends, parts: all }) => (!ends ? T`конец отрезка вне области` : all.every((one) => one.inside) ? T`отрезок лежит в области` : T`отрезок выходит из области`),
      draw(plane, { p, q, parts: all }) { for (const { inside, points } of all) plane.line(points, inside ? { color: ink(), width: 3 } : { color: rate(), width: 4.5 }); for (const z of [p, q]) plane.dot(z, 5, ink()); },
    },
    project: { // the nearest point of the region and the line across the way to it
      args: 2, bind: BIND, color: ink, make: ([G, p]) => { const to = nearestOf(G, p); return { from: p, to, far: size(add(to[0], p, -1)) }; },
      describe: ({ to, far }) => (far < 1e-9 ? T`точка уже в области` : to.length > 1 ? T`ближайших точек ${to.length}, расстояние ${show(far, 4)}` : T`ближайшая точка ${place(to[0])}, расстояние ${show(far, 4)}`),
      draw(plane, { from, to, far }) {
        for (const q of to) {
          if (far > 1e-9) { const u = unit(add(q, from, -1)), side = [-u[1], u[0]]; plane.line([add(q, side, -100), add(q, side, 100)], { color: rate(), width: 2.4, dash: [9, 6] }); plane.arrow(from, q, { color: ink(), width: 3 }); }
          plane.dot(q, 5.5, ink());
        }
      },
    },
    chord: { // the straight line between two points of the graph
      args: 3, bind: BIND, color: rate, make: ([f, p, q]) => { const shape = { f, p: pair(p), q: pair(q) }; if (!Number.isFinite(line(shape, 0.5))) throw new Error(T`В этой точке функция не определена`); return { ...shape, broken: broken(shape) }; },
      describe: ({ broken: up }) => (up > 1e-9 ? T`график поднимается над хордой на ${show(up, 3)}` : T`график нигде не выше хорды`),
      draw(plane, chord, { s }) { const { p, q } = chord; plane.line([p, q], { color: rate(), width: 3 }); plane.dot(p, 5, rate()); plane.dot(q, 5, rate()); plane.dot(between(p, q, s), 5, ink()); },
      lift(plane, chord, { f, look, over, inside, s }) {
        const { p, q } = chord;
        if (chord.f !== f || !inside(p) || !inside(q)) return;
        plane.line(walk(p, q, 90).map(over), { color: ink(), width: 2.6 });
        plane.line([over(p), over(q)], { color: rate(), width: 3 });
        const z = between(p, q, s);
        plane.line([look([...z, line(chord, s)]), over(z)], { color: ink(), width: 2, dash: [5, 4] }); plane.dot(look([...z, line(chord, s)]), 5, rate()); plane.dot(over(z), 5, body());
      },
    },
    lowest: { // the lowest point of the land, under the conditions G if they are given
      args: [1, 2], bind: BIND, functions: 2, color: ink, make: ([f, G]) => ({ f, ...lowestOf(f, G) }),
      describe: ({ points, value, edge }) => (edge ? T`функция убывает до края поиска, дна не видно` : saidPoints(points, value)),
      draw(plane, { f, points, value, edge }, { items }) { if (!edge) for (const p of points) markLowest(plane, plane.px(p.length === 1 ? [p[0], f === landOf(items) ? 0 : value] : p)); },
      lift(plane, { f: g, points, edge }, { f, inside, over }) { if (g === f && !edge) for (const [x, y = 0] of points) if (inside([x, y])) markLowest(plane, plane.px(over([x, y]))); },
    },
  },
};

/** Figures of regions: with them and without a land the surface has nothing to show. */
export const hasRegion = (items) => ofType(items, 'region', 'hull', 'join', 'project').length > 0;
