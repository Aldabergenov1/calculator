// Search of the lowest point without any drawing: inside, along the borders of a region and in its corners. Heights are only compared, so f may have edges.
import { T } from '../../engine/i18n.js';
import { isNumber, isVector, pair } from '../../engine/values.js';
import { gradientAt, levelLine } from '../surfaces/terrain.js';
import { hessian } from '../surfaces/extrema.js';
import { add, between, dot, size } from '../surfaces/vector.js';

const REACH = 10;   // the lowest point is looked for where |x| and |y| are not above this
const NODES = 60;   // of the grid of the search along a side
const TOUCH = 1e-9; // a condition broken by less than this holds: a point on the border belongs to the region

/** G as a list of functions of the plane, one for each condition, all of them at once, each(x, y), and the most broken one, whole(x, y). */
export function conditions(G) {
  const at = G(0.37, 0.61);
  if (!isNumber(at) && !isVector(at)) throw new Error(T`Условия пишутся так: (x + y - 3, -x), область там, где все числа не больше нуля`);
  return isVector(at) ? Object.assign(at.map((_, k) => (x, y) => G(x, y)[k]), { each: G, whole: (x, y) => most(G(x, y)) }) : Object.assign([G], { each: (x, y) => [G(x, y)], whole: G });
}
/** The greatest of numbers, NaN if there is one. */
export const most = (list) => { let w = -Infinity; for (const v of list) if (!(v <= w)) w = v; return w; };
export const holds = (rules, [x, y]) => rules.whole(x, y) <= TOUCH; // false for NaN too

/** Method of Nelder and Mead: only heights are compared, so a function with edges will do. */
function settle(f, start, step) {
  const high = (p) => { const v = f(p); return Number.isFinite(v) ? v : Infinity; };
  let all = [start, add(start, [step, 0.3 * step]), add(start, [-0.3 * step, step])].map((p) => ({ p, v: high(p) }));
  for (let k = 0; k < 400; k++) {
    all.sort((a, b) => a.v - b.v);
    const [a, b, c] = all;
    if (Math.max(size(add(b.p, a.p, -1)), size(add(c.p, a.p, -1))) < 1e-10) break;
    const middle = between(a.p, b.p, 0.5), out = add(c.p, middle, -1), probe = (t) => { const p = add(middle, out, t); return { p, v: high(p) }; };
    const mirror = probe(-1);
    let next = mirror;
    if (mirror.v < a.v) { const far = probe(-2); if (far.v < mirror.v) next = far; } else if (mirror.v >= b.v) next = probe(mirror.v < c.v ? -0.5 : 0.5);
    if (next.v < c.v) all = [a, b, next]; else all = [a, ...[b, c].map(({ p }) => { const q = between(a.p, p, 0.5); return { p: q, v: high(q) }; })];
  }
  return all.reduce((a, b) => (b.v < a.v ? b : a)).p;
}
/** A smooth bottom is made exact by Newton's method; another one is returned as it is. */
function sharpen(f, p) {
  let q = p;
  try {
    for (let k = 0; k < 4; k++) {
      const { m: [[a, b], [, c]] } = hessian(f, q), [u, v] = gradientAt(f, q), d = a * c - b * b;
      if (!(d > 1e-6 * (a * a + c * c))) return p;
      q = [q[0] - (c * u - b * v) / d, q[1] - (a * v - b * u) / d];
    }
  } catch { return p; }
  return size(add(q, p, -1)) < 1e-3 && f(...q) <= f(...p) + 1e-10 * Math.max(1, Math.abs(f(...p))) ? q : p;
}

/** Back to the line g = 0 along its gradient. */
export function onto(g, p) {
  for (let k = 0; k < 8; k++) { const v = g(...p), n = gradientAt(g, p), s = dot(n, n); if (!(s > 1e-18) || Math.abs(v) < 1e-13) break; p = add(p, n, -v / s); }
  return p;
}
/** The lowest place of the line g = 0 near p, by the golden section along the tangent. */
export function alongBorder(f, g, rules, p, reach) {
  const n = gradientAt(g, p), long = size(n);
  if (!(long > 1e-9)) return p;
  const tangent = [-n[1] / long, n[0] / long], place = (t) => onto(g, add(p, tangent, t)), high = (t) => { const q = place(t); return holds(rules, q) ? f(...q) : Infinity; };
  const R = (Math.sqrt(5) - 1) / 2;
  let [a, b] = [-reach, reach], [c, d] = [b - R * (b - a), a + R * (b - a)], [u, v] = [high(c), high(d)];
  for (let k = 0; k < 46; k++) if (u < v || (u === v && Math.abs(c) < Math.abs(d))) { b = d; d = c; v = u; c = b - R * (b - a); u = high(c); } else { a = c; c = d; u = v; d = a + R * (b - a); v = high(d); }
  const q = place((a + b) / 2);
  return holds(rules, q) && f(...q) <= f(...p) ? q : p;
}
/** Corner of two borders near p. */
export function corner(g, h, p) {
  for (let k = 0; k < 12; k++) {
    const [a, b] = gradientAt(g, p), [c, d] = gradientAt(h, p), det = a * d - b * c, [u, v] = [g(...p), h(...p)];
    if (!(Math.abs(det) > 1e-12)) return null;
    p = [p[0] - (d * u - b * v) / det, p[1] - (a * v - c * u) / det];
  }
  return p;
}

/** Does f depend on x alone? */
export const ofOne = (f) => [[0.37, 0.61], [-1.9, 1.3], [2.3, -0.7]].every(([x, y]) => f(x, y) === f(x, y + 1.7) || (Number.isNaN(f(x, y)) && Number.isNaN(f(x, y + 1.7))));
/** The least value of a function of one variable on [a, b] near the place x with the step h, by the golden section. */
export function golden(f, a, b, times = 70) {
  const R = (Math.sqrt(5) - 1) / 2;
  let [c, d] = [b - R * (b - a), a + R * (b - a)], [u, v] = [f(c), f(d)];
  for (let k = 0; k < times; k++) if (u < v) { b = d; d = c; v = u; c = b - R * (b - a); u = f(c); } else { a = c; c = d; u = v; d = a + R * (b - a); v = f(d); }
  return (a + b) / 2;
}
function lowestOnLine(f, reach) {
  const N = 800, h = (2 * reach) / N, xs = Array.from({ length: N + 1 }, (_, k) => -reach + k * h), ys = xs.map((x) => { const y = f(x); return Number.isFinite(y) ? y : Infinity; }), list = [];
  xs.forEach((x, k) => { if (ys[k] < Infinity && ys[k] <= (ys[k - 1] ?? Infinity) && ys[k] <= (ys[k + 1] ?? Infinity)) list.push({ p: [x], v: ys[k] }); });
  const found = seeds(list, 8, 1.5 * h).map((p) => { const q = golden((t) => { const y = f(t); return Number.isFinite(y) ? y : Infinity; }, Math.max(-reach, p[0] - h), Math.min(reach, p[0] + h)); return f(q) < f(p[0]) - 1e-13 * Math.max(1, Math.abs(f(p[0]))) ? [q] : p; });
  if (!found.length) throw new Error(T`В этой области функция не определена`);
  const all = found.map((p) => ({ p, v: f(p[0]) })), value = Math.min(...all.map((o) => o.v)), points = seeds(all.filter((o) => o.v <= value + 1e-9 * Math.max(1, Math.abs(value))), 9, 0.01);
  return { points, value, edge: points.some(([x]) => Math.abs(x) > reach - 1e-6) };
}

/** A point where all the conditions hold, looked for downhill from the least broken places of a grid; null if there is none. For regions thinner than its cells. */
export function feasible(rules, reach = REACH) {
  const h = (2 * reach) / NODES, nodes = [];
  for (let j = 0; j <= NODES; j++) for (let i = 0; i <= NODES; i++) { const p = [-reach + i * h, -reach + j * h], v = rules.whole(...p); if (Number.isFinite(v)) nodes.push({ p, v }); }
  const inside = seeds(nodes, 3, 1.5 * h).map((p) => settle((t) => rules.whole(...t), p, 0.4 * h)).filter((p) => holds(rules, p) && p.every((x) => Math.abs(x) <= reach));
  return inside.length ? inside.reduce((a, b) => (rules.whole(...b) < rules.whole(...a) ? b : a)) : null;
}

/** Up to `most` points with the least values that are not close to each other. */
function seeds(list, most, room) {
  const out = [];
  for (const one of list.sort((a, b) => a.v - b.v)) { if (out.every((o) => size(add(o.p, one.p, -1)) > room)) out.push(one); if (out.length === most) break; }
  return out.map((o) => o.p);
}

/**
 * The lowest points of f where |x|, |y| <= reach and the conditions G hold: { points, value, edge }. There are several points if they are equally low.
 * edge: the lowest place is at the side of this square, so f probably goes down for ever.
 * f may have edges; the borders of the region should be smooth. The bottom is looked for inside, along each border and in the corners.
 */
export function lowestOf(f, G, reach = REACH) {
  const same = recent.find((r) => r.f === f && r.G === G && r.reach === reach); // several rows of one scene ask about the same functions
  if (same) return same.found;
  const found = !G && ofOne(f) ? lowestOnLine((x) => f(x, 0), reach) : search(f, G, reach) ?? magnified(f, G, reach);
  recent = [{ f, G, reach, found }, ...recent.slice(0, 3)];
  return found;
}
let recent = [];
/** The same search under a magnifying glass around a small region that has slipped between the nodes. */
function magnified(f, G, reach) {
  const seed = G && feasible(conditions(G), reach);
  if (!seed) throw new Error(G ? T`В этом квадрате нет ни одной допустимой точки` : T`В этой области функция не определена`);
  const moved = (g) => (x, y) => g(x + seed[0], y + seed[1]);
  for (let room = (3 * reach) / NODES; room > 1e-3; room /= 8) { const found = search(moved(f), moved(G), room); if (found) return { points: found.points.map((p) => add(p, seed)), value: found.value, edge: false }; }
  return { points: [seed], value: f(...seed), edge: false };
}
/** null if nothing is found: no node of the grid is inside. */
function search(f, G, reach) {
  const rules = G ? conditions(G) : Object.assign([], { each: () => [], whole: () => 0 }), [x0, y0] = [-reach, -reach], h = (2 * reach) / NODES, n = NODES + 1, z = new Float64Array(n * n), high = ([x, y]) => (holds(rules, [x, y]) ? f(x, y) : Infinity);
  const grids = rules.map(() => ({ nx: NODES, ny: NODES, x: (i) => x0 + i * h, y: (j) => y0 + j * h, z: new Float64Array(n * n) })); // of the conditions, for their lines g = 0
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const at = j * n + i, x = x0 + i * h, y = y0 + j * h, broken = rules.each(x, y), v = most(broken) <= TOUCH ? f(x, y) : Infinity;
    broken.forEach((b, k) => { grids[k].z[at] = b; });
    z[at] = Number.isFinite(v) ? v : Infinity;
  }
  const bottoms = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = z[j * n + i];
    if (v === Infinity) continue;
    let low = true;
    for (let b = Math.max(0, j - 1); low && b <= Math.min(n - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(n - 1, i + 1); a++) if (z[b * n + a] < v) { low = false; break; }
    if (low) bottoms.push({ p: [x0 + i * h, y0 + j * h], v });
  }
  const inBox = ([x, y]) => Math.abs(x) <= reach && Math.abs(y) <= reach;
  const found = seeds(bottoms, 6, 1.5 * h).map((p) => { const q = settle((t) => (inBox(t) ? high(t) : Infinity), p, 0.4 * h), exact = sharpen(f, q); return holds(rules, exact) ? exact : q; });
  rules.forEach((g, k) => {
    const others = rules.filter((_, j) => j !== k), pieces = levelLine(grids[k], 0), ends = pieces.map(([a]) => onto(g, a)).filter((p) => holds(rules, p));
    found.push(...seeds(ends.map((p) => ({ p, v: f(...p) })).filter((o) => Number.isFinite(o.v)), 3, 1.5 * h).map((p) => alongBorder(f, g, rules, p, 1.2 * h)));
    for (const other of others.slice(k)) for (const [a, b] of pieces) {
      const u = other(...a), v = other(...b);
      if (u < 0 === v < 0) continue;
      const p = corner(g, other, between(a, b, u / (u - v)));
      if (p) found.push(p);
    }
  });
  const all = found.filter((p) => p.every(Number.isFinite) && inBox(p) && holds(rules, p)).map((p) => ({ p, v: f(...p) })).filter((o) => Number.isFinite(o.v));
  if (!all.length) return null;
  const value = Math.min(...all.map((o) => o.v)), near = 1e-6 * Math.max(1, Math.abs(value)), points = seeds(all.filter((o) => o.v <= value + near), 9, 0.01);
  return { points, value, edge: points.some((p) => p.some((x) => Math.abs(x) > reach - 1e-6)) };
}
/** Projection onto a region with smooth borders without a search over a grid: tangents of one border, then the corners. For the steps of a method. */
export function projector(G) {
  const rules = conditions(G);
  return (p) => {
    if (holds(rules, p)) return p;
    const on = rules.map((g) => {
      let z = p;
      for (let k = 0; k < 40; k++) { const n = gradientAt(g, z), s = dot(n, n); if (!(s > 1e-18)) return null; const w = add(p, n, -(g(...z) + dot(n, add(p, z, -1))) / s), far = size(add(w, z, -1)); z = w; if (far < 1e-12) break; }
      return z;
    }), all = [...on];
    rules.forEach((g, i) => rules.slice(0, i).forEach((h, j) => { if (on[i] && on[j]) all.push(corner(g, h, between(on[i], on[j], 0.5))); }));
    const fine = all.filter((z) => z && z.every(Number.isFinite) && rules.whole(...z) <= 1e-7);
    return fine.length ? fine.reduce((a, b) => (size(add(b, p, -1)) < size(add(a, p, -1)) ? b : a)) : nearestOf(G, p)[0];
  };
}
/** The points of the region nearest to p. */
export function nearestOf(G, p) {
  const [a, b] = pair(p);
  if (holds(conditions(G), p)) return [p];
  return lowestOf((x, y) => (x - a) ** 2 + (y - b) ** 2, G, Math.max(REACH, 2 * size(p))).points; // the region may be on the other side of zero
}

let known = new Map(); // the search is dear, and a function stays the same while a step or a start is changed
/** The least value of f under the conditions G; key tells one function from another, see fingerprint() in relief.js. */
export function floorOf(key, f, G) {
  if (!known.has(key)) { if (known.size > 30) known = new Map(); let value = NaN; try { value = lowestOf(f, G).value; } catch { /* no lowest point: the error cannot be told */ } known.set(key, value); }
  return known.get(key);
}
