// The way back under a magnifying glass: a batch as a table, copies of one weight, a check of the gradient by differences, memory for the values.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { afford, backward, forward, network, oneToOne, tableOf, valueOf, whole } from './net.js';
import { ahead, back } from './wires.js';

/** Every example on its way there and back, the loss is the mean square: rows { x, y, a, out, miss, d } and the gradient of the weights of the hidden layer. */
export function passes(net, rows) {
  const all = rows.map(([x, y]) => { const run = forward(net, [x]), out = run.a.at(-1)[0], { dz } = backward(net, run, [(2 * (out - y)) / rows.length]); return { x, y, a: run.a[1], out, miss: dz.at(-1)[0], d: dz[1] }; });
  return { all, grad: net.W[0].map((_, j) => all.reduce((s, r) => s + r.d[j] * r.x, 0)) };
}
const short = (v) => show(Math.abs(v) < 5e-4 ? 0 : v, 2);

const batch = {
  args: 2, color: back, fixed: true,
  make([f, D]) { const net = oneToOne(f); tableOf(D); if (net.sizes.length !== 3 || net.sizes[1] > 4 || D.m.length > 7) throw new Error(T`В таблице помещаются до четырёх скрытых узлов и до семи примеров`); return { f, D }; },
  describe({ f, D }) { const { grad } = passes(f.net, D.m); return [T`производные по весам входа ${grad.map((g) => show(g, 3)).join(', ')}`]; },
  under(plane, { f, D }) { for (const [x, y] of D.m) plane.line([[x, y], [x, valueOf(f.net, x)]], { color: back(), width: 2 }); },
};
export const batchPanel = {
  label: 'Пакет', title: 'Одна строка — один пример. Синее посчитано вперёд, оранжевое назад, под чертой сумма по примерам', when: (items) => ofType(items, 'batch').length > 0,
  draw(plane, { items }) {
    const [shape] = ofType(items, 'batch');
    if (!shape) return { empty: T`Напиши batch(f, D), и здесь появится таблица примеров.` };
    const { all, grad } = passes(shape.f.net, shape.D.m), m = grad.length, { ctx } = plane, columns = 4 + 2 * m, wide = plane.w / columns, high = Math.min(34, (plane.h - 40) / (all.length + 2.4)), at = (c, r) => [(c + 0.5) * wide, (r + 0.5) * high + 34];
    plane.view = { x: 0, y: 0, scale: 1 }; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const sub = '₁₂₃₄', head = ['x', ...grad.map((_, j) => `a${sub[j]}`), 'f', 'y', '∂f', ...grad.map((_, j) => `δ${sub[j]}`)]; // ∂f: the derivative of the loss with respect to the output
    head.forEach((t, c) => plane.write(t, ...at(c, 0), colors.label));
    all.forEach((r, k) => [r.x, ...r.a, r.out, r.y, r.miss, ...r.d].forEach((v, c) => plane.write(short(v), ...at(c, k + 1), c < m + 2 ? ahead() : c === m + 2 ? colors.ink : back())));
    const line = (all.length + 1.12) * high + 34, z = (x, y) => plane.at(x, y);
    plane.line([z(4, line), z(plane.w - 4, line)], { color: colors.axis, width: 1 });
    plane.write('Σ δ·x', ...at(m + 2.5, all.length + 1.3), colors.label); grad.forEach((g, j) => plane.write(short(g), ...at(m + 4 + j, all.length + 1.3), back()));
    return { title: T`Градиент веса — сумма по столбцу: ошибка узла на вход` };
  },
};

/** What every copy of the weight adds to the derivative, in a chain of layers with one unit. */
function copiesOf(f, at) {
  const net = oneToOne(f);
  if (net.sizes.some((n) => n !== 1) || at?.length !== 2) throw new Error(T`Нужна цепочка chain(w, n) и пара из входа и ответа`);
  const run = forward(net, [at[0]]), { dz } = backward(net, run, [2 * (run.a.at(-1)[0] - at[1])]);
  return net.W.map((_, k) => dz[k + 1][0] * run.a[k][0]);
}

// ---------- the gradient against differences ----------

const costOf = (net, rows) => rows.reduce((s, [x, y]) => s + (valueOf(net, x) - y) ** 2, 0) / rows.length;
const twosided = (f, a, h) => (f(a + h) - f(a - h)) / (2 * h), onesided = (f, a, h) => (f(a + h) - f(a)) / h;
/** Both gradients over all weights in the order of the list f. bug: 0 none, 1 the slope of relu is forgotten, 2 the bias is taken for a weight, 3 the two of the square is lost. */
export function bothGradients(f, rows, bug) {
  const net = oneToOne(f), { W, b, sizes } = net, slow = [], fast = [];
  W.forEach((w, k) => w.forEach((row, i) => [...row, b[k][i]].forEach((_, j) => {
    const cost = (d) => { const V = W.map((u) => u.map((r) => [...r])), c = b.map((u) => [...u]); if (j < row.length) V[k][i][j] += d; else c[k][i] += d; return costOf({ W: V, b: c, sizes, skip: net.skip }, rows); };
    slow.push(twosided(cost, 0, 1e-5));
    fast.push(rows.reduce((s, [x, y]) => {
      const run = forward(net, [x]), out = ((bug === 3 ? 1 : 2) * (run.a.at(-1)[0] - y)) / rows.length;
      const { dz, da } = backward(net, bug === 1 ? { a: run.a, z: run.z.map((z) => z.map(() => 1)) } : run, [out]);
      return s + (k === W.length - 1 ? dz : bug === 1 ? da : dz)[k + 1][i] * (j < row.length || (bug === 2 && k === 0) ? run.a[k][Math.min(j, row.length - 1)] : 1);
    }, 0));
  })));
  const size = (l) => Math.hypot(...l);
  return { slow, fast, apart: size(slow.map((v, k) => v - fast[k])) / (size(slow) + size(fast) || 1) };
}
const audit = {
  args: [2, 3], color: back, fixed: true,
  make([f, D, bug = 0]) { oneToOne(f); tableOf(D); whole(bug, 0, 3); afford(f.length ** 2 * D.m.length, 5e6); return { f, D, bug }; },
  describe: ({ f, D, bug }) => [T`относительное расхождение ${show(bothGradients(f, D.m, bug).apart, 2)}`],
  draw(plane, { f, D, bug }) {
    const { slow, fast } = bothGradients(f, D.m, bug), bar = (x, v, color) => plane.line([[x, 0], [x, v], [x + 0.32, v], [x + 0.32, 0]], { color, width: 1, fill: color, closed: true, alpha: 0.85 });
    slow.forEach((v, k) => { bar(k + 0.66, v, ahead()); bar(k + 1.02, fast[k], back()); });
  },
};
/** Errors of the two differences against the size of the step, both in powers of ten. */
const probe = {
  args: 3, bind: 'x', color: back,
  make([f, a, exact]) { number(a); number(exact); return { f, a, exact }; },
  describe({ f, a, exact }) { const best = (rule) => { let at = 0, least = Infinity; for (let t = -16; t <= 0; t++) { const e = Math.abs(rule(f, a, 10 ** t) - exact); if (e < least) { least = e; at = t; } } return at; }; return [T`лучшая степень шага: с одной стороны ${best(onesided)}, с двух ${best(twosided)}`]; },
  draw(plane, { f, a, exact }) {
    for (const [rule, color] of [[onesided, colors.label], [twosided, back()]]) plane.line(Array.from({ length: 321 }, (_, k) => { const t = -16 + k / 20, e = Math.abs(rule(f, a, 10 ** t) - exact); return [t, Math.max(-16, Math.log10(e || 1e-16))]; }), { color, width: 2 });
  },
};

// ---------- memory ----------

const plans = new Map();
/** The way back through n layers when only the inputs of every k-th layer are kept. steps: [layers kept in memory, layer at work, forward or back]. */
export function schedule(n, k) {
  const key = `${n}/${k}`;
  if (plans.has(key)) return plans.get(key);
  const steps = [], held = new Set();
  let extra = 0;
  const step = (at, way) => steps.push([[...held], at, way]);
  for (let j = 0; j < n; j++) { if (j % k === 0) held.add(j); step(j, 1); }
  for (let from = Math.floor((n - 1) / k) * k; from >= 0; from -= k) {
    const to = Math.min(n, from + k);
    for (let j = from + 1; j < to; j++) { held.add(j); extra++; step(j - 1, 1); }
    for (let j = to - 1; j >= from; j--) { step(j, -1); held.delete(j); }
  }
  const out = { steps, extra, peak: Math.max(...steps.map(([h]) => h.length)) };
  plans.set(key, out);
  return out;
}
const planOf = (n, k) => { whole(n, 2, 200); whole(k, 1, n); return schedule(n, k); };
const ledger = {
  args: 2, color: ahead,
  make([n, k]) { planOf(n, k); return { n, k }; },
  describe({ n, k }) { const p = planOf(n, k); return [T`в памяти самое большее ${p.peak}, лишних шагов вперёд ${p.extra}`]; },
  draw(plane, { n, k }, { s }) {
    const { steps } = planOf(n, k), high = 1 / steps.length, box = (x0, x1, t, color, alpha) => plane.line([[x0 / n, -t * high], [x1 / n, -t * high], [x1 / n, -(t + 1) * high], [x0 / n, -(t + 1) * high]], { color, width: 0, fill: color, closed: true, alpha });
    steps.slice(0, Math.ceil(s * steps.length)).forEach(([held, at, way], t) => {
      const list = [...held].sort((a, b) => a - b);
      for (let i = 0; i < list.length;) { let j = i; while (list[j + 1] === list[j] + 1) j++; box(list[i], list[j] + 1, t, ahead(), 0.45); i = j + 1; }
      box(at, at + 1, t, way > 0 ? colors.ink : back(), 1);
    });
    plane.line([[0, 0], [1, 0], [1, -1], [0, -1]], { color: colors.axis, width: 1, closed: true });
  },
};

export const BACK = {
  chain: { args: 2, f: (w, n) => network(Array.from({ length: whole(n, 1, 12) }, () => [[number(w)]]), Array.from({ length: n }, () => [0])) },
  copies: { args: 2, f: copiesOf },
  onesided: { args: 3, bind: 'x', f: onesided }, twosided: { args: 3, bind: 'x', f: twosided },
  apart: { args: [2, 3], f: (f, D, bug = 0) => bothGradients(f, tableOf(D), whole(bug, 0, 3)).apart },
  peak: { args: 2, f: (n, k) => planOf(n, k).peak }, redone: { args: 2, f: (n, k) => planOf(n, k).extra },
};
export const BACK_SHAPES = { batch, audit, probe, ledger };
