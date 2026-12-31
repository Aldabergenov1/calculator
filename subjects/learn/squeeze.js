// Fewer numbers in place of many. The directions of the largest spread are learned from the sample, a point is stored by its shadow on them and rebuilt;
// the mean square of what is lost is an error like any other: its own on the sample, another one on fresh points. net is a small network whose features learn.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { Hidden, isHidden, matrix, number, show } from '../../engine/values.js';
import { hash, uniform } from '../chance/trials.js';
import { bell, beyond, current, examplesOf, isTable, known, mark, mistake, remember, seen, size, spread } from './sample.js';
import { drawScore } from './regions.js';
import { drawSide } from './lines.js';
import { model } from './wide.js';
import { dot } from './solve.js';

const table = (D) => { if (!D?.m) throw new Error(T`Нужны точки (x, y): D = [1, 2; 2, 3; 3, 5]`); return D.m; };
/** Eigenvectors of a symmetric matrix by Jacobi rotations, the largest value first. */
function principal(a) {
  const n = a.length, m = a.map((r) => [...r]), v = a.map((_, i) => a.map((__, j) => +(i === j)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) off += m[i][j] ** 2; if (off < 1e-22) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(m[p][q]) < 1e-15) continue; const t0 = (m[q][q] - m[p][p]) / (2 * m[p][q]), t = Math.sign(t0 || 1) / (Math.abs(t0) + Math.hypot(1, t0)), c = 1 / Math.hypot(1, t), s = t * c;
      for (let k = 0; k < n; k++) { const [x, y] = [m[k][p], m[k][q]]; m[k][p] = c * x - s * y; m[k][q] = s * x + c * y; } for (let k = 0; k < n; k++) { const [x, y] = [m[p][k], m[q][k]]; m[p][k] = c * x - s * y; m[q][k] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const [x, y] = [v[k][p], v[k][q]]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
    }
  }
  return m.map((r, i) => ({ value: Math.max(0, r[i]), way: v.map((x) => x[i]) })).sort((x, y) => y.value - x.value);
}
/** The mean of the sample and its directions with the spreads along them (divided by N). */
const learned = remember((D) => { const m = table(D), n = m.length, d = m[0].length, mean = Array.from({ length: d }, (_, j) => m.reduce((s, r) => s + r[j], 0) / n), c = Array.from({ length: d }, (_, i) => Array.from({ length: d }, (__, j) => m.reduce((s, r) => s + (r[i] - mean[i]) * (r[j] - mean[j]), 0) / n)); return { mean, all: principal(c) }; });
const many = (k, d) => { if (!Number.isInteger(number(k)) || k < 0 || k > d) throw new Error(T`Нужно целое число от ${0} до ${d}`); return k; };
function shadow({ mean, all }, k, x) {
  const s = [...mean], d = s.length; for (let i = 0; i < k; i++) { const { way } = all[i]; let t = 0; for (let j = 0; j < d; j++) t += way[j] * (x[j] - mean[j]); for (let j = 0; j < d; j++) s[j] += t * way[j]; }
  return s;
}
const STRENGTH = [2, 1.4, 1, 0.7, 0.5, 0.35, 0.25, 0.18]; // spreads of the hidden causes, the first is the strongest
const put = (map, key, value) => { map.set(key, value); return value; };
export const SQUEEZE = {
  pca: { args: 1, f: (D) => { const { way } = learned(D).all[0], s = Math.sign(way.find((x) => Math.abs(x) > 1e-9)); return way.map((x) => s * x); } }, // the first direction, of the length 1
  spreads: { args: 1, f: (D) => learned(D).all.map((r) => r.value) },
  kept: { args: 2, f: (D, k) => { const s = learned(D).all.map((r) => r.value); many(k, s.length); return s.slice(0, k).reduce((a, b) => a + b, 0) / s.reduce((a, b) => a + b, 0); } },
  lost: { args: [2, 3], f: (D, k, V = D) => { const l = learned(D), d = l.mean.length; many(k, d); let all = 0; for (const x of table(V)) { const back = shadow(l, k, x); let s = 0; for (let j = 0; j < d; j++) { const u = back[j] - x[j]; s += u * u; } all += s; } return all / V.m.length; } },
  signals: { // n rows of d numbers made of q hidden causes and a noise s
    args: 4, source: true,
    f([n, d, q, s], label) {
      size(known(n), 1000); size(known(d), 40); size(known(q), Math.min(d, STRENGTH.length)); spread(known(s)); const name = hash(label), kept = new WeakMap(), of = hash('causes'), mix = Array.from({ length: q }, (_, c) => { const w = Array.from({ length: d }, (__, j) => bell(uniform(11, of, 2 * (100 * c + j)), uniform(11, of, 2 * (100 * c + j) + 1))), l = Math.hypot(...w); return w.map((x) => (STRENGTH[c] * Math.sqrt(d) * x) / l); });
      return new Hidden((world) => kept.get(world) ?? put(kept, world, Object.assign(matrix(Array.from({ length: n }, (_, i) => { const u = (j) => world.u(name, 200 * i + j), z = mix.map((__, c) => bell(u(2 * c), u(2 * c + 1))); return Array.from({ length: d }, (__, j) => mix.reduce((a, w, c) => a + w[j] * z[c], 0) + s * bell(u(20 + 2 * j), u(21 + 2 * j))); })), { about: () => T`строк ${n}, чисел в каждой ${d}` })));
    },
  },
};
/** The line learned from the sample D, shadows of its points, and of fresh points V. */
export const squeeze = {
  args: [1, 2], color: seen, fixed: true, make([D, V = null]) { if (!isHidden(D) && !isTable(D)) throw new Error(T`Нужны точки (x, y): D = [1, 2; 2, 3; 3, 5]`); return { D, V }; },
  describe({ D, V }, item, scene, options) { const [a, b] = [current(D, options), V && current(V, options)]; if (!a) return []; return [T`на прямой осталось ${show(100 * SQUEEZE.kept.f(a, 1), 3)}% разброса, потеряно ${show(SQUEEZE.lost.f(a, 1), 3)}`, ...(b ? [T`на свежих потеряно ${show(SQUEEZE.lost.f(a, 1, b), 3)}`] : [])]; },
  under(plane, { D, V }, { options }) {
    const a = current(D, options), b = V && current(V, options); if (!a) return; const l = learned(a), w = l.all[0].way, end = (t) => l.mean.map((x, j) => x + t * w[j]); plane.line([end(-40), end(40)], { color: seen(), width: 3 });
    for (const [m, color] of [[a.m, seen()], [b?.m ?? [], beyond()]]) for (const x of m) { const y = shadow(l, 1, x); plane.line([x, y], { color: m === a.m ? mistake() : beyond(), width: 1.6 }); plane.dot(y, 3.2, color, null); }
  },
  over(plane, { V }, { options }) { const b = V && current(V, options); if (b) for (const x of b.m) plane.dot(x, 5.5, beyond()); },
};

/** A network: h units tanh(a + bx + cy), then a line in their plane. Learned by Adam on the logarithmic loss from several fixed starts. */
const TURNS = 500;
const train = remember((D, h) => {
  const m = examplesOf(D), n = m.length; let best = null;
  for (let start = 0; start < 4; start++) {
    let at = 0; const r = () => 2 * uniform(5, hash('net'), 100 * start + at++) - 1, w = Float64Array.from({ length: 4 * h + 1 }, () => 1.2 * r()), g = new Float64Array(w.length), a = new Float64Array(w.length), b = new Float64Array(w.length), z = new Float64Array(h); let loss = 0; // three weights of every unit, then its outer weight, then the outer bias
    for (let t = 1; t <= TURNS; t++) {
      g.fill(0); loss = 0;
      for (const [x, y, c] of m) { let s = w[4 * h]; for (let k = 0; k < h; k++) { z[k] = Math.tanh(w[4 * k] + w[4 * k + 1] * x + w[4 * k + 2] * y); s += w[4 * k + 3] * z[k]; } const e = -c / (1 + Math.exp(c * s)) / n; if (t === TURNS) loss += Math.log1p(Math.exp(-c * s)) / n; g[4 * h] += e; for (let k = 0; k < h; k++) { const back = e * w[4 * k + 3] * (1 - z[k] * z[k]); g[4 * k] += back; g[4 * k + 1] += back * x; g[4 * k + 2] += back * y; g[4 * k + 3] += e * z[k]; } }
      const rate = 0.12 * Math.min(1, (1.25 * (TURNS - t)) / TURNS); for (let j = 0; j < w.length; j++) { const d = g[j] + 1e-3 * w[j]; a[j] = 0.9 * a[j] + 0.1 * d; b[j] = 0.99 * b[j] + 0.01 * d * d; w[j] -= (rate * a[j] / (1 - 0.9 ** t)) / (Math.sqrt(b[j] / (1 - 0.99 ** t)) + 1e-8); }
    }
    if (!best || loss < best.loss) best = { loss, w: [...w] };
  }
  return best;
});
export const NET = {
  net: { args: 2, f: remember((D, h) => {
    size(h, 12); const { w, loss } = train(D, h), inner = (x, y) => Array.from({ length: h }, (_, k) => Math.tanh(w[4 * k] + w[4 * k + 1] * x + w[4 * k + 2] * y)), out = Array.from({ length: h }, (_, k) => w[4 * k + 3]);
    return model(w, { units: h, inner, out: [w[4 * h], ...out], lines: Array.from({ length: h }, (_, k) => w.slice(4 * k, 4 * k + 3)), about: () => T`скрытых признаков ${h}, весов ${w.length}, потеря ${show(loss, 3)}`, score: (x, y) => { let s = 0; for (let k = 0; k < h; k++) s += Math.tanh(w[4 * k] + w[4 * k + 1] * x + w[4 * k + 2] * y) * out[k]; return w[4 * h] + s; } });
  }) },
};
/** The lines where the hidden units of a network change their sign; on the panel the plane bent by two of them. */
export const layer = {
  args: 2, fixed: true, make([w, D]) { if (!isHidden(w) && !w?.units) throw new Error(T`Нужна сеть: net(D, 2)`); return { w, D }; },
  describe({ w, D }, item, scene, options) { const [a, b] = [current(w, options), current(D, options)]; return a && b ? [T`ошибок на выборке ${examplesOf(b).filter(([x, y, c]) => a.score(x, y) * c <= 0).length} из ${b.m.length}`] : []; },
  draw(plane, { w }, { options }) { const at = current(w, options); at?.lines?.forEach((l) => drawSide(plane, l, { color: colors.ink, tint: 0, width: 1.5 })); },
};
export const layerPanel = {
  label: 'Слой', title: 'Те же точки в признаках сети: первый скрытый признак по горизонтали, второй по вертикали', when: (items) => ofType(items, 'layer').length > 0,
  draw(plane, { items, options }) {
    const [shape] = ofType(items, 'layer'), w = shape && current(shape.w, options), D = shape && current(shape.D, options); if (!w?.inner || w.units < 2 || !D) return { empty: T`Напиши layer(net(D, 2), D), и здесь появится плоскость, которую согнула сеть.` };
    plane.view = { x: 0, y: 0, scale: 2.6 / Math.min(plane.w, plane.h) }; const bend = (line) => plane.line(line.map(([x, y]) => w.inner(x, y).slice(0, 2)), { color: colors.label, width: 1, alpha: 0.5 }), ts = Array.from({ length: 41 }, (_, j) => -4 + j / 5);
    for (let c = -4; c <= 4; c++) { bend(ts.map((t) => [c, t])); bend(ts.map((t) => [t, c])); }
    if (w.units === 2) drawScore(plane, (x, y) => w.out[0] + w.out[1] * x + w.out[2] * y, { color: seen() }); for (const [x, y, c] of D.m) mark(plane, w.inner(x, y), c, D.m.length > 40 ? 5 : 8); return { title: w.units === 2 ? T`В признаках сети граница прямая` : T`Первые два признака из ${w.units}` };
  },
};
