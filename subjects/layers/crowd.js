// Why large networks do not learn by heart: units switched off, many networks at once, the path of descent with a real step, equal networks.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isNumber, isVector, matrix, number, show } from '../../engine/values.js';
import { afford, kinks, netOf, network, oneToOne, tableOf, valueOf, whole } from './net.js';
import { deepOf, dice, lossOn, trained } from './train.js';
import { ahead, back } from './wires.js';
import { WIDTHS } from './data-widths.js';

const share = (p) => { if (!(number(p) >= 0 && p < 1)) throw new Error(T`Доля выключенных узлов от 0 до 1`); return p; };
const single = (f) => { const net = netOf(f); if (net.sizes.length !== 3) throw new Error(T`Нужна сеть с одним скрытым слоем`); return net; };
/** The network with a random part p of its hidden units off, the rest is louder; k is the number of the throw. */
export function thinned(f, p, k = 1) {
  const { W, b, skip } = netOf(f), u = dice(whole(k, 1, 9999) + 70);
  share(p);
  return network(W.map((w, l) => { if (!l) return w; const keep = w[0].map(() => (u() < p ? 0 : 1 / (1 - p))); return w.map((r) => r.map((v, j) => v * keep[j])); }), b, skip);
}
/** The mean of the networks, as a function. */
const together = (nets) => (x) => nets.reduce((s, n) => s + valueOf(n, x), 0) / nets.length;
const RANGE = 3, FINE = 120;
/** Mean square distance to a function from −3 to 3. */
const farFrom = (g, h) => { let s = 0; for (let k = 0; k <= FINE; k++) { const x = -RANGE + (2 * RANGE * k) / FINE; s += (g(x) - h(x)) ** 2; } return s / (FINE + 1); };
const crewOf = (sizes, D, n, k) => { tableOf(D); whole(k, 1, 20); afford(k * n * D.m.length * deepOf(sizes, 1).length); return Array.from({ length: k }, (_, j) => oneToOne(trained(deepOf(sizes, j + 1), D, n))); };
const lineOf = (plane, f) => { const [x0, x1] = plane.bounds; return Array.from({ length: 241 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / 240; return [x, f(x)]; }); };
const broken = (plane, net) => { const [x0, x1] = plane.bounds; return [x0, ...kinks(net).filter((x) => x > x0 && x < x1), x1].map((x) => [x, valueOf(net, x)]); };

const crew = { // k networks from different starts, thin, and their mean
  args: 4, color: ahead, fixed: true,
  make([sizes, D, n, k]) { return { nets: crewOf(sizes, D, n, k) }; },
  describe: ({ nets }) => [T`сетей ${nets.length}`],
  draw(plane, { nets }) { for (const n of nets) plane.line(broken(plane, n), { color: colors.label, width: 1, alpha: 0.7 }); plane.line(lineOf(plane, together(nets)), { color: ahead(), width: 3 }); },
};
const thin = { // the same network with other units off each time
  args: [2, 3], color: ahead, fixed: true,
  make([f, p, k = 12]) { oneToOne(f); share(p); whole(k, 1, 60); return { f, p, k }; },
  describe({ f, p }) { const at = Array.from({ length: 400 }, (_, j) => valueOf(thinned(f, p, j + 1).net, 0)), m = at.reduce((a, b) => a + b, 0) / 400; return [T`в точке 0 по 400 броскам: среднее ${show(m, 3)}, отклонение ${show(Math.sqrt(at.reduce((s, v) => s + (v - m) ** 2, 0) / 400), 3)}`]; },
  draw(plane, { f, p, k }) { for (let j = 1; j <= k; j++) plane.line(broken(plane, thinned(f, p, j).net), { color: colors.label, width: 1, alpha: 0.8 }); plane.line(broken(plane, f.net), { color: ahead(), width: 3 }); },
};

// ---------- the path of descent with a real step ----------

const cost = ([x, y]) => (x * y - 1) ** 2 / 2, slope = ([x, y]) => [(x * y - 1) * y, (x * y - 1) * x];
export const walk = (w, h, n) => { const out = [w]; for (let k = 0; k < n; k++) { const [x, y] = out[k], [p, q] = slope(out[k]), z = [x - h * p, y - h * q]; if (!z.every((v) => Math.abs(v) < 50)) break; out.push(z); } return out; };
const place = (w) => { if (!isVector(w) || w.length !== 2 || !w.every(isNumber)) throw new Error(T`Нужны два веса: (0.2, 1)`); return w; };
const steep = ([x, y]) => x * x + y * y;
const path = { // descent on (w₁w₂ − 1)²/2: its lowest points are a whole curve
  args: 3, color: back,
  make([w, h, n]) { place(w); if (!(number(h) > 0)) throw new Error(T`Шаг должен быть больше нуля`); whole(n, 0, 2000); return { w, h, n }; },
  describe({ w, h, n }) { const e = walk(w, h, n).at(-1); return [T`в конце (${show(e[0], 3)}, ${show(e[1], 3)}), потеря ${show(cost(e), 2)}, крутизна ${show(steep(e), 3)}`]; },
  under(plane) { for (const l of [0.02, 0.1, 0.3, 0.7, 1.5, 3]) for (const s of [1, -1]) for (const sign of [1, -1]) { const c = 1 + s * Math.sqrt(2 * l); plane.line(Array.from({ length: 160 }, (_, k) => { const x = sign * Math.exp(-3 + k / 25); return [x, c / x]; }), { color: colors.grid, width: 1.4 }); } for (const sign of [1, -1]) plane.line(Array.from({ length: 160 }, (_, k) => { const x = sign * Math.exp(-3 + k / 25); return [x, 1 / x]; }), { color: ahead(), width: 2.6 }); },
  draw(plane, { w, h, n }) { const all = walk(w, h, n); plane.line(all, { color: back(), width: 1.8 }); for (const z of all) plane.dot(z, 2.8, back(), null); plane.dot(all.at(-1), 6, colors.ink); },
};

// ---------- equal networks ----------

/** The hidden units of g in the order that makes its weights closest to those of f: the best pairs first. */
export function aligned(g, f) {
  const [p, q] = [single(g), single(f)], m = p.sizes[1], one = (net, j) => [...net.W[0][j], net.b[0][j], ...net.W[1].map((r) => r[j])], pairs = [];
  if (m !== q.sizes[1]) throw new Error(T`У сетей разное число узлов`);
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const [a, b] = [one(p, i), one(q, j)]; pairs.push([a.reduce((s, v, k) => s + (v - b[k]) ** 2, 0), i, j]); }
  const order = Array(m).fill(-1), used = new Set();
  for (const [, i, j] of pairs.sort((x, y) => x[0] - y[0])) if (order[j] < 0 && !used.has(i)) { order[j] = i; used.add(i); }
  for (let turn = 0; turn < 20; turn++) { let better = false; const near = (i, j) => pairs.find((t) => t[1] === i && t[2] === j)[0]; for (let a = 0; a < m; a++) for (let b = 0; b < a; b++) if (near(order[a], b) + near(order[b], a) < near(order[a], a) + near(order[b], b) - 1e-12) { [order[a], order[b]] = [order[b], order[a]]; better = true; } if (!better) break; }
  return network([order.map((i) => p.W[0][i]), p.W[1].map((r) => order.map((i) => r[i]))], [order.map((i) => p.b[0][i]), p.b[1]], p.skip);
}
const between = (f, g, t) => { const [p, q] = [netOf(f), netOf(g)]; if (p.sizes.join() !== q.sizes.join()) throw new Error(T`У сетей разное число узлов`); const mix = (a, b) => a.map((v, k) => (Array.isArray(v) ? mix(v, b[k]) : v + t * (b[k] - v))); return network(mix(p.W, q.W), mix(p.b, q.b), p.skip); };
const bridge = { // the loss along the segment from one set of weights to another
  args: 3, color: back, fixed: true,
  make([f, g, D]) { between(f, g, 0.5); tableOf(D); return { f, g, D }; },
  describe({ f, g, D }) { const all = Array.from({ length: 41 }, (_, k) => lossOn(between(f, g, k / 40).net, D.m)); return [T`потеря на концах ${show(all[0], 2)} и ${show(all[40], 2)}, самая большая между ними ${show(Math.max(...all), 3)}`]; },
  draw(plane, { f, g, D }) { plane.line(Array.from({ length: 81 }, (_, k) => [k / 80, lossOn(between(f, g, k / 80).net, D.m)]), { color: back(), width: 3 }); },
};

// ---------- trained in advance ----------

const widths = { // two losses or two shares of errors against the width, in powers of two
  args: [1, 2], color: ahead,
  make([noise, what = 0]) { whole(noise, 0, 1); whole(what, 0, 1); return { noise, what }; },
  describe({ noise, what }) { const rows = Object.entries(WIDTHS[noise]), k = 1 + 2 * what, top = rows.reduce((a, b) => (b[1][k] > a[1][k] ? b : a)); return [T`на новых цифрах хуже всего при ширине ${top[0]}: ${show(top[1][k], 3)}`]; },
  draw(plane, { noise, what }) { for (const [k, color] of [[2 * what, ahead()], [1 + 2 * what, back()]]) { const line = Object.entries(WIDTHS[noise]).map(([m, r]) => [Math.log2(m), r[k]]); plane.line(line, { color, width: 2.6 }); for (const z of line) plane.dot(z, 4, color, null); } },
};

export const CROWD = {
  thinned: { args: [2, 3], f: thinned },
  aligned: { args: 2, f: aligned },
  along: { args: 3, f: (f, g, t) => between(f, g, number(t)) },
  noisy: { args: [2, 3], f: (n, s, seed = 1) => { const u = dice(whole(seed, 1, 999) + 900); whole(n, 2, 60); if (!(number(s) >= 0)) throw new Error(T`Разброс не бывает отрицательным`); return matrix(Array.from({ length: n }, (_, k) => { const x = -RANGE + (2 * RANGE * (k + 0.5)) / n; return [x, Math.sin(x) + s * Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u())]; })); } },
  far: { args: 2, bind: 'x', f: (g, f) => { const net = oneToOne(f); return farFrom(g, (x) => valueOf(net, x)); } },
  farcrew: { args: 5, bind: 'x', f: (g, sizes, D, n, k) => farFrom(g, together(crewOf(sizes, D, n, k))) },
  steepness: { args: 3, f: (w, h, n) => steep(walk(place(w), number(h), whole(n, 0, 2000)).at(-1)) },
};
export const CROWD_SHAPES = { crew, thin, path, bridge, widths };
