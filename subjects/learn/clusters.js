// Points without answers: k means, a mixture of normal clouds, a tree of merges, islands of density, and the silhouette, which tells how good the
// groups are. kmeans and mixture are models with the scores of their groups, so areas, border of the groups and the panel "Shares" understand them.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isHidden, matrix, number, pair, show } from '../../engine/values.js';
import { hash, uniform } from '../chance/trials.js';
import { current, mistake, remember, seen } from './sample.js';
import { largest } from './groups.js';
import { tintOf } from './regions.js';
import { model } from './wide.js';

const spotsOf = (D) => { if (!D?.m || D.m[0].length > 3 || D.m[0].length < 2) throw new Error(T`Нужны точки (x, y): D = [1, 2; 2, 3; 3, 5]`); return D.m; };
const steps = (n) => { if (!Number.isInteger(number(n)) || n < 0 || n > 500) throw new Error(T`Нужно целое число от ${0} до ${500}`); return n; };
const whole = (k, most) => { if (!Number.isInteger(number(k)) || k < 1 || k > most) throw new Error(T`Нужно целое число от ${1} до ${most}`); return k; };
const far = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;

const split = new WeakMap();
/** The points as two columns. */
function columns(m) {
  let c = split.get(m); if (c) return c; const n = m.length; split.set(m, c = { xs: new Float64Array(n), ys: new Float64Array(n) });
  for (let i = 0; i < n; i++) { c.xs[i] = m[i][0]; c.ys[i] = m[i][1]; } return c;
}
/** A number that is the same for the same centers in any order. */
function trace(at) {
  const bits = new Uint32Array(at.buffer); let a = 0, b = 0; // sums over the centers of their mixed bits
  for (let j = 0; j < bits.length; j += 4) { let h = 0; for (let i = 0; i < 4; i++) h = Math.imul(h ^ bits[j + i], 0x5bd1e995) ^ (h >>> 15); a = (a + h) | 0; b = (b + Math.imul(h ^ (h >>> 13), 0x85ebca6b)) | 0; }
  return (a >>> 0) * 2 ** 21 + (b >>> 11);
}
/** n rounds of "points to the nearest center, centers to the means"; a center without points stays where it is. Centers after every round, each list as x, y, x, y, … met: traces of the centers of the other starts; null if this way has come to a place where one of them has already been, for from there on they go together. */
function walk(m, start, n, met) {
  const size = m.length, k = start.length, { xs, ys } = columns(m), sums = new Float64Array(3 * k); let at = Float64Array.of(...start.flat()); const way = [at];
  for (let t = 0; t < n; t++) {
    sums.fill(0);
    for (let i = 0; i < size; i++) {
      const x = xs[i], y = ys[i]; let least = Infinity, b = 0; for (let j = 0; j < k; j++) { const u = x - at[2 * j], v = y - at[2 * j + 1], d = u * u + v * v; if (d < least) { least = d; b = j; } }
      sums[3 * b] += x; sums[3 * b + 1] += y; sums[3 * b + 2]++;
    }
    const next = new Float64Array(2 * k); let still = true;
    for (let j = 0; j < k; j++) { const c = sums[3 * j + 2], x = next[2 * j] = c ? sums[3 * j] / c : at[2 * j], y = next[2 * j + 1] = c ? sums[3 * j + 1] / c : at[2 * j + 1], u = x - at[2 * j], v = y - at[2 * j + 1]; if (!(u * u + v * v < 1e-18)) still = false; }
    if (still) break; way.push(at = next);
    if (met) { const key = trace(at); if (met.has(key)) return null; met.add(key); }
  } return way;
}
const pairs = (way) => way.map((c) => Array.from({ length: c.length / 2 }, (_, j) => [c[2 * j], c[2 * j + 1]]));
const rounds = (m, start, n) => pairs(walk(m, start, n));
/** The sum of squared distances to the nearest centers, given as x, y, x, y, … */
function costBy(m, at) { const { xs, ys } = columns(m); let s = 0; for (let i = 0; i < m.length; i++) { let least = Infinity; for (let j = 0; j < at.length; j += 2) { const u = xs[i] - at[j], v = ys[i] - at[j + 1]; least = Math.min(least, u * u + v * v); } s += least; } return s; }
const costOf = (m, c) => costBy(m, Float64Array.of(...c.flat()));
const means = (way) => { const c = way.at(-1); return model(c.flat(), { classes: c.length, centers: c, way, about: () => T`центров ${c.length}, шагов до остановки ${way.length - 1}`, scores: (x, y) => c.map((q) => -far([x, y], q)) }); };
/** Starts of k centers: every next one is a point taken with a probability that grows as the square of its distance to the centers there are. */
const MEANS = hash('means');
function scattered(m, k, turn) {
  const { xs, ys } = columns(m); let at = 0; const u = () => uniform(7, MEANS, 1000 * turn + at++), c = [m[Math.floor(u() * m.length)].slice(0, 2)];
  const d = Array(m.length).fill(Infinity); while (c.length < k) { const last = c[c.length - 1]; let all = 0; for (let i = 0; i < m.length; i++) { const a = xs[i] - last[0], b = ys[i] - last[1], v = a * a + b * b; if (v < d[i]) d[i] = v; all += d[i]; } let r = u() * all, j = 0; while (j < m.length - 1 && r > d[j]) r -= d[j++]; c.push(m[j].slice(0, 2)); } return c;
}
const bestMeans = remember((D, k) => { const m = spotsOf(D); whole(k, Math.min(12, m.length)); const met = new Set(); let best = null; for (let turn = 0; turn < (k > 1 ? 12 : 1); turn++) { const way = walk(m, scattered(m, k, turn), 100, met); if (!way) continue; const cost = costBy(m, way[way.length - 1]); if (!best || cost < best.cost - 1e-12) best = { way, cost }; } return means(pairs(best.way)); });

/** Expectation and maximization, n rounds or fewer if nothing moves any more: shares of every point in every cloud, then weights, means and covariances by these shares. */
const LEAST = 1e-3; // on the diagonal of a covariance, or a cloud would fall into one point
const logs = (g) => { const [a, b, c] = g.s, det = a * c - b * b; const [m, n] = g.c, top = Math.log(g.q) - Math.log(2 * Math.PI) - Math.log(det) / 2; return (x, y) => { const u = x - m, v = y - n; return top - (c * u * u - 2 * b * u * v + a * v * v) / (2 * det); }; };
const together = (z) => { const top = Math.max(...z); return top + Math.log(z.reduce((s, v) => s + Math.exp(v - top), 0)); };
function expect(m, start, n) {
  const size = m.length, count = start.length, r = new Float64Array(size * count), z = new Float64Array(count);
  let all = start; for (let t = 0; t < n; t++) {
    const of = all.map(logs); for (let i = 0; i < size; i++) { // shares of the clouds in the point number i
      let top = -Infinity, sum = 0; for (let k = 0; k < count; k++) { z[k] = of[k](m[i][0], m[i][1]); if (z[k] > top) top = z[k]; }
      for (let k = 0; k < count; k++) sum += z[k] = Math.exp(z[k] - top); for (let k = 0; k < count; k++) r[i * count + k] = z[k] / sum;
    }
    const old = all; all = all.map((g, k) => {
      let w = 0, x = 0, y = 0, a = 0, b = 0, c = 0; for (let i = 0; i < size; i++) { const q = r[i * count + k]; w += q; x += q * m[i][0]; y += q * m[i][1]; } if (w < 1e-9) return g; x /= w; y /= w;
      for (let i = 0; i < size; i++) { const q = r[i * count + k], u = m[i][0] - x, v = m[i][1] - y; a += q * (u * u); b += q * u * v; c += q * (v * v); } return { q: w / size, c: [x, y], s: [a / w + LEAST, b / w, c / w + LEAST] };
    });
    if (all.every((g, k) => far(g.c, old[k].c) < 1e-8 && Math.abs(g.q - old[k].q) < 1e-4)) break;
  } return all;
}
const round = (centers) => centers.map((c) => ({ q: 1 / centers.length, c, s: [1, 0, 1] }));
const mixed = (all) => { const of = all.map(logs); return model(all.flatMap((g) => [g.q, ...g.c, ...g.s]), { classes: all.length, clouds: all, centers: all.map((g) => g.c), about: () => T`облаков ${all.length}, их доли ${show(all.map((g) => g.q), 3)}`, scores: (x, y) => of.map((f) => f(x, y)) }); };
const grouped = (m) => { if (!m?.scores) throw new Error(T`Нужны группы: kmeans(D, 10, a, b) или mixture(D, 2)`); return m; };
/** The number of the group of every point: of a model, or the last column. */
const numbersOf = (g, m) => { if (g?.centers && !g.clouds) return m.map((p) => { let least = Infinity, b = 0; g.centers.forEach((c, k) => { const d = far(p, c); if (d < least) { least = d; b = k; } }); return b + 1; }); return m.map(([x, y]) => largest(grouped(g).scores(x, y))); };
/** Distances between all points, once for a list. */
const measured = new WeakMap();
function spans(m) {
  let d = measured.get(m); if (d) return d; const n = m.length; measured.set(m, d = new Float64Array(n * n));
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) d[i * n + j] = d[j * n + i] = Math.sqrt(far(m[i], m[j])); return d;
}
/** For every point (b − a) / max(a, b): a is the mean distance to its own group, b to the nearest other one; 0 for a point that is alone. */
function silhouettes(m, id) {
  const names = [...new Set(id)]; if (names.length < 2) throw new Error(T`Нужны хотя бы две группы`);
  const n = m.length, place = id.map((k) => names.indexOf(k)), apart = spans(m), s = new Float64Array(names.length), c = new Int32Array(names.length);
  return m.map((_, i) => {
    s.fill(0); c.fill(0); for (let j = 0; j < n; j++) if (i !== j) { s[place[j]] += apart[i * n + j]; c[place[j]]++; } const own = place[i]; if (!c[own]) return 0;
    const a = s[own] / c[own]; let b = Infinity; for (let k = 0; k < names.length; k++) if (k !== own) b = Math.min(b, s[k] / c[k]); return (b - a) / Math.max(a, b);
  });
}

const SINGLE = 1, COMPLETE = 2, MEAN = 3;
/** Merges of the two nearest groups until one is left: [height, group a, group b], a group is the list of its points. how: 1 the nearest pair, 2 the farthest, 3 the mean over pairs. */
const merged = remember((D, how) => {
  const m = spotsOf(D); if (![SINGLE, COMPLETE, MEAN].includes(number(how))) throw new Error(T`Расстояние между группами: 1 по ближним, 2 по дальним, 3 среднее`); if (m.length > 200) throw new Error(T`Нужно целое число от ${1} до ${200}`);
  let live = m.map((_, i) => ({ all: [i], h: 0 })); const d = new Map(), key = (a, b) => (a.id < b.id ? `${a.id},${b.id}` : `${b.id},${a.id}`), out = []; let id = 0; live.forEach((g) => (g.id = id++));
  for (const a of live) for (const b of live) if (a.id < b.id) d.set(key(a, b), Math.sqrt(far(m[a.all[0]], m[b.all[0]])));
  while (live.length > 1) {
    let best = [Infinity]; for (let i = 0; i < live.length; i++) for (let j = 0; j < i; j++) { const v = d.get(key(live[i], live[j])); if (v < best[0] - 1e-12) best = [v, live[j], live[i]]; }
    const [h, a, b] = best, g = { all: [...a.all, ...b.all], h, low: a, high: b, id: id++ }; live = live.filter((x) => x !== a && x !== b);
    for (const x of live) { const [u, v] = [d.get(key(a, x)), d.get(key(b, x))]; d.set(key(g, x), how === SINGLE ? Math.min(u, v) : how === COMPLETE ? Math.max(u, v) : (a.all.length * u + b.all.length * v) / g.all.length); } live.push(g); out.push(g);
  } return { top: live[0], steps: out };
});
const cutAt = (g, h) => (g.low && g.h > h ? [...cutAt(g.low, h), ...cutAt(g.high, h)] : [g]);
/** Islands: a point is inside if at least least points are not farther than r, itself counted; inner points nearer than r are one island, the others join it or are noise (0). */
const flood = remember((D, r, least) => {
  const m = spotsOf(D); if (!(number(r) > 0)) throw new Error(T`Это число должно быть больше нуля`); whole(least, 100); const near = m.map((p) => m.flatMap((q, j) => (far(p, q) <= r * r + 1e-12 ? [j] : []))), inner = near.map((l) => l.length >= least), id = m.map(() => 0); let k = 0;
  m.forEach((_, i) => { if (!inner[i] || id[i]) return; k++; const todo = [i]; while (todo.length) { const j = todo.pop(); if (id[j]) continue; id[j] = k; if (inner[j]) todo.push(...near[j].filter((x) => !id[x])); } }); return { id, inner, near, count: k };
});

export const CLUSTERS = {
  bare: { args: 1, f: remember((D) => matrix(spotsOf(D).map((r) => r.slice(0, 2)))) }, // the same points without their answers
  kmeans: { args: [3, 8], f: (D, n, ...c) => means(rounds(spotsOf(D), c.map(pair), steps(n))) },
  bestmeans: { args: 2, f: bestMeans },
  apart: { args: 2, f: (g, D) => { if (!g?.centers) throw new Error(T`Нужны группы: kmeans(D, 10, a, b) или mixture(D, 2)`); return costOf(spotsOf(D), g.centers); } },
  em: { args: [3, 8], f: (D, n, ...c) => mixed(expect(spotsOf(D), round(c.map(pair)), steps(n))) },
  mixture: { args: 2, f: remember((D, k) => mixed(expect(spotsOf(D), round(bestMeans(D, k).centers), 100))) },
  loglik: { args: 2, f: (g, D) => { if (!g?.clouds) throw new Error(T`Нужна смесь облаков: mixture(D, 2)`); return spotsOf(D).reduce((s, [x, y]) => s + together(g.scores(x, y)), 0) / D.m.length; } },
  silhouette: { args: 2, f: remember((D, g) => { const s = silhouettes(spotsOf(D), numbersOf(g, D.m)); return s.reduce((a, b) => a + b, 0) / s.length; }) },
  heights: { args: 2, f: (D, how) => merged(D, how).steps.map((g) => g.h) },
  parts: { args: 3, f: (D, how, h) => cutAt(merged(D, how).top, number(h)).length },
  islands: { args: 3, f: (D, r, least) => flood(D, r, least).count },
};
const spot = (plane, p, k, r = 6) => plane.dot(p, r, k ? tintOf(k) : 'transparent', k ? colors.paper : colors.label, k ? 1.5 : 2);
export const centers = { // where the centers went, clouds as ellipses of one and two deviations
  args: 1, fixed: true,
  make([g]) { if (!isHidden(g) && !g?.centers) throw new Error(T`Нужны группы: kmeans(D, 10, a, b) или mixture(D, 2)`); return { g }; },
  over(plane, { g }, { options }) {
    const at = current(g, options); if (!at?.centers) return;
    at.centers.forEach((c, k) => { if (at.way) { plane.line(at.way.map((w) => w[k]), { color: colors.ink, width: 1.8, dash: [3, 4] }); for (const w of at.way.slice(0, -1)) plane.dot(w[k], 3, colors.ink, null); } plane.dot(c, 9, tintOf(k + 1), colors.ink, 2.6); });
    at.clouds?.forEach(({ c, s: [a, b, d] }, k) => { const l = Math.sqrt(a), m = b / l, r = Math.sqrt(Math.max(0, d - m * m)); for (const z of [1, 2]) plane.line(Array.from({ length: 73 }, (_, i) => { const t = (Math.PI * i) / 36, [u, v] = [z * Math.cos(t), z * Math.sin(t)]; return [c[0] + l * u, c[1] + m * u + r * v]; }), { color: tintOf(k + 1), width: z === 1 ? 2.6 : 1.5 }); });
  },
};
export const merges = { // groups at the height h: a point is linked with the nearest point of the group it was merged with
  args: 3, fixed: true, make([D, how, h]) { if (!isHidden(D)) merged(D, how); number(h); return { D, how, h }; },
  describe({ D, how, h }, item, scene, options) { const now = current(D, options); return now ? [T`групп ${cutAt(merged(now, how).top, h).length}`] : []; },
  over(plane, { D, how, h }, { options }) {
    const now = current(D, options); if (!now) return; const { top, steps: all } = merged(now, how), m = now.m;
    for (const g of all) if (g.h <= h) { let best = [Infinity]; for (const i of g.low.all) for (const j of g.high.all) { const v = far(m[i], m[j]); if (v < best[0]) best = [v, i, j]; } plane.line([m[best[1]], m[best[2]]], { color: colors.label, width: 1.6 }); }
    cutAt(top, h).forEach((g, k) => { for (const i of g.all) spot(plane, m[i], (k % 5) + 1); });
  },
};
export const mergePanel = {
  label: 'Слияния', title: 'Дерево слияний: высота — расстояние, на котором группы объединились', when: (items) => ofType(items, 'merges').length > 0,
  draw(plane, { items, options }) {
    const [shape] = ofType(items, 'merges'), now = shape && current(shape.D, options); if (!now) return { empty: T`Напиши merges(D, 1, 2), и здесь появится дерево слияний.` };
    const { top } = merged(now, shape.how), n = now.m.length, high = Math.max(top.h, shape.h) * 1.12 || 1, scale = (n + 1.6) / plane.w; plane.view = { x: (n - 1) / 2 - 0.3, y: high * 0.46, scale, tall: (plane.h * scale) / (1.12 * high) };
    plane.axes(); const groups = cutAt(top, shape.h), colorOf = (g) => { const k = groups.findIndex((x) => x.all.includes(g.all[0])); return g.h <= shape.h ? tintOf((k % 5) + 1) : colors.label; }; let place = 0;
    (function put(g) { if (!g.low) { const x = place++; plane.dot([x, 0], n > 40 ? 2 : 4, colorOf(g), null); return [x, 0]; } const a = put(g.low), b = put(g.high), y = g.h; plane.line([a, [a[0], y], [b[0], y], b], { color: colorOf(g), width: 2 }); return [(a[0] + b[0]) / 2, y]; })(top);
    plane.line([[-1, shape.h], [n, shape.h]], { color: seen(), width: 1.8, dash: [7, 5] }); return { title: T`Разрез на высоте ${show(shape.h, 3)}: групп ${groups.length}` };
  },
};
export const dense = {
  args: 3, fixed: true, make([D, r, least]) { if (!isHidden(D)) flood(D, r, least); return { D, r, least }; },
  describe({ D, r, least }, item, scene, options) { const now = current(D, options); if (!now) return []; const f = flood(now, r, least); return [T`островов ${f.count}, шум: ${f.id.filter((k) => !k).length}`]; },
  under(plane, { D, r, least }, { options }) { const now = current(D, options); if (!now) return; const f = flood(now, r, least); now.m.forEach((p, i) => { if (f.inner[i]) plane.line(Array.from({ length: 37 }, (_, j) => [p[0] + r * Math.cos((j * Math.PI) / 18), p[1] + r * Math.sin((j * Math.PI) / 18)]), { closed: true, width: 0, fill: tintOf(((f.id[i] - 1) % 5) + 1), alpha: 0.12 }); }); },
  over(plane, { D, r, least }, { options }) { const now = current(D, options); if (!now) return; const f = flood(now, r, least); now.m.forEach((p, i) => { spot(plane, p, f.id[i] && ((f.id[i] - 1) % 5) + 1, f.inner[i] ? 6 : 4.5); }); },
};
/** How every point sits in its group. The bars are on the panel, points that are nearer to another group are ringed. */
export const fits = {
  args: 2, fixed: true, make([g, D]) { if (!isHidden(g)) grouped(g); return { g, D }; },
  describe({ g, D }, item, scene, options) { const s = barsOf({ g, D }, options); return s ? [T`средний силуэт ${show(s.all.reduce((a, b) => a + b, 0) / s.all.length, 3)}`] : []; },
  over(plane, shape, { options }) { const s = barsOf(shape, options); if (s) s.m.forEach((p, i) => { if (s.all[i] < 0) plane.dot(p, 11, 'transparent', mistake(), 2.6); }); },
};
function barsOf({ g, D }, options) { const [a, now] = [current(g, options), current(D, options)]; if (!a || !now) return null; try { const id = numbersOf(a, now.m); return { m: now.m, id, all: silhouettes(now.m, id) }; } catch { return null; } }
export const fitsPanel = {
  label: 'Силуэты', title: 'Силуэт каждой точки: 1 сидит плотно, 0 на границе, меньше нуля не в своей группе', when: (items) => ofType(items, 'fits').length > 0,
  draw(plane, { items, options }) {
    const [shape] = ofType(items, 'fits'), s = shape && barsOf(shape, options); if (!s) return { empty: T`Напиши fits(kmeans(D, 10, a, b), D), и здесь появятся силуэты.` };
    const row = s.all.map((v, i) => [s.id[i], v]).sort((a, b) => a[0] - b[0] || b[1] - a[1]), n = row.length, scale = (n + 2) / plane.w, mean = s.all.reduce((a, b) => a + b, 0) / n; plane.view = { x: n / 2 - 0.5, y: 0.35, scale, tall: (plane.h * scale) / 1.5 }; plane.axes();
    row.forEach(([k, v], j) => plane.line([[j - 0.5, 0], [j - 0.5, v], [j + 0.5, v], [j + 0.5, 0]], { closed: true, width: 0, fill: tintOf(k), alpha: 0.8 })); plane.line([[-1, mean], [n, mean]], { color: colors.ink, width: 1.8, dash: [7, 5] }); return { title: T`Средний силуэт ${show(mean, 3)}` };
  },
};
