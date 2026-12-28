// How derivatives of long computations are found: the graph of operations of a formula with values going forward and derivatives going back,
// and a deep chain of random layers, where one sees what happens to the size of values and of gradients on the way.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isNumber, number, pair, show } from '../../engine/values.js';
import { BIND, body, dot, ink, rate } from '../surfaces/vector.js';
import { dice } from './noise.js';
import { count } from './run.js';
import { slope } from './ways.js';

// ---------- the graph of operations ----------

const TWO = { '+': [(a, b) => a + b, () => [1, 1]], '-': [(a, b) => a - b, () => [1, -1]], '*': [(a, b) => a * b, (a, b) => [b, a]], '/': [(a, b) => a / b, (a, b) => [1 / b, -a / (b * b)]] };
const ONE = {
  sin: [Math.sin, Math.cos], cos: [Math.cos, (x) => -Math.sin(x)], exp: [Math.exp, Math.exp], ln: [Math.log, (x) => 1 / x], sqrt: [Math.sqrt, (x) => 0.5 / Math.sqrt(x)],
  tan: [Math.tan, (x) => 1 / Math.cos(x) ** 2], tanh: [Math.tanh, (x) => 1 - Math.tanh(x) ** 2], abs: [Math.abs, Math.sign],
};
const SIGN = { '+': '+', '-': '−', '*': '×', '/': '÷' }, LETTERS = { e: Math.E, π: Math.PI, pi: Math.PI };
const refuse = () => { throw new Error(T`Граф умеет + − · / степень с числом, sin, cos, exp, ln, sqrt, tanh и функции одной переменной из других строк`); };

/**
 * Tree of a formula -> list of operations in the order of computing: { label, value, from: numbers of the inputs, by: derivatives in them, level }.
 * The same part met twice is one operation, and what does not depend on the variables is written on the operation itself.
 * vars: names of the variables, p: their values, byName: the rows a formula may refer to.
 */
export function tapeOf(tree, vars, p, byName) {
  const list = [], known = new Map();
  const add = (node) => { const key = `${node.label}|${node.from.join()}`; if (!known.has(key)) { known.set(key, list.length); list.push({ ...node, level: node.from.length ? 1 + Math.max(...node.from.map((k) => list[k].level)) : 0 }); } return known.get(key); };
  vars.forEach((name, k) => add({ label: name, value: p[k], from: [], by: [] }));
  const fixed = (x) => typeof x === 'object', text = (x) => show(x, 3);
  const unary = (label, f, d, a) => (fixed(a) ? { c: f(a.c) } : add({ label, value: f(list[a].value), from: [a], by: [d(list[a].value)] }));
  /** Returns the number of the operation or { c } for a constant. */
  function visit(n, names) {
    if (n.k === 'num') return { c: n.v };
    if (n.k === 'neg') return unary('−( )', (x) => -x, () => -1, visit(n.a, names));
    if (n.k === 'abs') return unary('| |', ...ONE.abs, visit(n.a, names));
    if (n.k === 'name') {
      if (names.has(n.name)) return names.get(n.name);
      const it = byName.get(n.name), value = it ? it.value : LETTERS[n.name];
      if (isNumber(value)) return { c: value };
      if (!it && n.name.length > 1) return [...n.name].map((name) => visit({ k: 'name', name }, names)).reduce((a, b) => two('*', a, b)); // xy is x y
      return refuse();
    }
    if (n.k === 'op' && n.op === '^') { const a = visit(n.a, names), b = visit(n.b, names); if (!fixed(b)) return refuse(); const { c } = b; return unary(`( )${c === 2 ? '²' : c === 3 ? '³' : `^${text(c)}`}`, (x) => x ** c, (x) => c * x ** (c - 1), a); }
    if (n.k === 'op') return two(n.op, visit(n.a, names), visit(n.b, names));
    if (n.k !== 'call') return refuse();
    const it = byName.get(n.name), args = n.args.map((a) => visit(a, names));
    if (it?.params?.length === 1 && args.length === 1) return unary(n.name, (x) => number(it.fn(x)), (x) => slope(it.fn, [x])[0], args[0]); // a function of the reader is one operation with a rule of its own
    if (it?.params?.length === args.length) return visit(it.ast, new Map(it.params.map((name, k) => [name, args[k]])));
    return ONE[n.name] && args.length === 1 ? unary(n.name, ...ONE[n.name], args[0]) : refuse();
  }
  function two(op, a, b) {
    const [f, d] = TWO[op];
    if (fixed(a) && fixed(b)) return { c: f(a.c, b.c) };
    if (fixed(b)) return unary(`${SIGN[op]} ${text(b.c)}`, (x) => f(x, b.c), (x) => d(x, b.c)[0], a);
    if (fixed(a)) return unary(`${text(a.c)} ${SIGN[op]}`, (x) => f(a.c, x), (x) => d(a.c, x)[1], b);
    return add({ label: SIGN[op], value: f(list[a].value, list[b].value), from: [a, b], by: d(list[a].value, list[b].value) });
  }
  const end = visit(tree, new Map(vars.map((name, k) => [name, k])));
  if (fixed(end)) return refuse();
  list.forEach((n) => { n.back = 0; }); list[end].back = 1;
  for (let k = end; k >= 0; k--) list[k].from.forEach((j, i) => { list[j].back += list[k].back * list[k].by[i]; });
  return { list, end, depth: list[end].level };
}

/** Places of the operations: a column for every level, and a long edge gets a free place in every column that it crosses. */
function layout({ list, depth }) {
  const columns = Array.from({ length: depth + 1 }, () => []), nodes = list.map((n, k) => { const node = { k, level: n.level, next: [] }; columns[n.level].push(node); return node; }), edges = [];
  list.forEach((n, k) => n.from.forEach((j, i) => {
    const via = [nodes[j]];
    for (let l = list[j].level + 1; l < n.level; l++) { const free = { level: l, next: [] }; columns[l].push(free); via.push(free); }
    via.push(nodes[k]); via.slice(1).forEach((b, m) => { via[m].next.push(b); (b.last ??= []).push(via[m]); });
    edges.push({ via, to: k, by: n.by[i] });
  }));
  const spread = (c) => c.forEach((n, k) => { n.y = (c.length - 1) / 2 - k; }), mean = (l) => l.reduce((s, n) => s + n.y, 0) / l.length;
  columns.forEach(spread);
  for (let turn = 0; turn < 6; turn++) for (const [side, order] of [['last', columns], ['next', [...columns].reverse()]]) for (const c of order) { if (c[0].level === 0 && side === 'next' && turn < 5) continue; const at = new Map(c.map((n) => [n, n[side]?.length ? mean(n[side]) : n.y])); if (c[0].level) c.sort((a, b) => at.get(b) - at.get(a)); spread(c); }
  return { nodes, edges, tall: Math.max(...columns.map((c) => c.length)) };
}

const tapeItem = (items) => items.find((it) => it.shape?.tape);
/** The formula of the figure and the names of its variables: written inside tape(…) or in a row of its own. */
function formulaOf(item, byName) {
  const [n] = item.ast.args, it = n.k === 'name' && byName.get(n.name);
  return it?.params ? [it.ast, it.params] : it?.vars ? [it.ast, it.vars] : [n, BIND];
}
const FONT = '"CMU Serif", "Cambria Math", Cambria, Georgia, serif';

export const tapePanel = {
  label: 'Граф', title: 'Граф операций: синие значения идут вперёд, оранжевые производные назад', when: (items) => Boolean(tapeItem(items)),
  draw(plane, { items, s, scene }) {
    const item = tapeItem(items);
    if (!item) return { empty: T`Напиши tape(f, p), и здесь появится граф вычислений.` };
    const { byName } = scene, { p } = item.shape;
    let tape;
    try { const [tree, vars] = formulaOf(item, byName); tape = tapeOf(tree, vars.slice(0, p.length), p, byName); } catch (e) { return { empty: e.message }; }
    const { list, end, depth } = tape, { nodes, edges, tall } = layout(tape), { ctx } = plane, r = Math.max(13, Math.min(25, plane.w / (3.1 * (depth + 1)), plane.h / (4.4 * tall)));
    plane.view = { x: depth / 2, y: 0, scale: (depth + 0.9) / plane.w, tall: 1 }; plane.view.tall = (plane.h * plane.view.scale) / (tall + 0.25);
    const ahead = Math.min(1, 2 * s) * depth + 1e-9, behind = s > 0.5 ? (1 - (2 * s - 1)) * depth - 1e-9 : Infinity; // up to which level the values have come, and down to which the derivatives
    const at = (n) => [n.level, n.y], passed = (n) => list[n].level >= behind, small = `${Math.round(Math.max(12, r * 0.68))}px ${FONT}`;
    for (const { via, to, by } of edges) {
      const lit = passed(to);
      plane.line(via.map(at), { color: lit ? rate() : list[to].level <= ahead ? body() : colors.axis, width: lit ? 2.4 : 1.8, alpha: lit ? 0.8 : 0.7 });
      if (lit) { const [a, b] = via.slice(-2).map(at); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const [x, y] = plane.px([a[0] + (b[0] - a[0]) * 0.48, a[1] + (b[1] - a[1]) * 0.48]); plane.write(`·${show(by, 2)}`, x, y, colors.label, small); }
    }
    for (const node of nodes) {
      const n = list[node.k], [x, y] = plane.px(at(node)), wide = Math.max(r, 0.29 * r * n.label.length + 5);
      ctx.beginPath(); ctx.roundRect(x - wide, y - r, 2 * wide, 2 * r, r); ctx.fillStyle = colors.paper; ctx.fill(); ctx.lineWidth = n.from.length ? 1.8 : 3; ctx.strokeStyle = n.level <= ahead ? ink() : colors.axis; ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; plane.write(n.label, x, y, colors.ink, `${n.from.length ? '' : 'italic '}${Math.round(r * (n.label.length > 3 ? 0.72 : 0.9))}px ${FONT}`);
      if (n.level <= ahead) plane.write(show(n.value, 3), x, y - r - 10, body(), `bold ${small}`);
      if (n.level >= behind) plane.write(show(n.back, 3), x, y + r + 11, rate(), `bold ${small}`);
    }
    const vars = nodes.filter(({ k }) => !list[k].from.length);
    return { runs: T`Пройти`, title: s < 0.5 ? T`Вперёд: значения` : s < 1 ? T`Назад: каждая производная умножается на местную` : T`Значение ${show(list[end].value, 4)}, производные ${vars.map(({ k }) => show(list[k].back, 4)).join(', ')} за один проход назад` };
  },
};

// ---------- a deep chain of random layers ----------

const WIDTH = 48;
let drawn = new Map();
/** Random numbers of a layer, the same for every scale of the weights. */
function weights(seed, k) {
  const key = `${seed}|${k}`;
  if (!drawn.has(key)) { if (drawn.size > 200) drawn = new Map(); const { normal } = dice(1000 * seed + k); drawn.set(key, Array.from({ length: WIDTH }, () => Array.from({ length: WIDTH }, normal))); }
  return drawn.get(key);
}
const rms = (v) => Math.sqrt(dot(v, v) / v.length);
/** x -> u(W x) or x + u(W x), n times; W has independent entries with the deviation a/√width. sizes[k]: of the values after k layers, slopes[k]: of the gradient there. */
export function chain(u, n, a, seed, skip = false) {
  const scale = a / Math.sqrt(WIDTH), first = dice(1000 * seed + 999), outs = [Array.from({ length: WIDTH }, first.normal)], ins = [];
  for (let k = 0; k < n; k++) { const x = outs[k], z = weights(seed, k).map((row) => scale * dot(row, x)), y = z.map((v) => number(u(v))); ins.push(z); outs.push(skip ? y.map((v, i) => v + x[i]) : y); }
  let g = Array.from({ length: WIDTH }, first.normal); const slopes = [rms(g)];
  for (let k = n - 1; k >= 0; k--) {
    const w = weights(seed, k), local = ins[k].map((z, i) => ((u(z + 1e-4) - u(z - 1e-4)) / 2e-4) * g[i]), back = Array(WIDTH).fill(0);
    for (let i = 0; i < WIDTH; i++) for (let j = 0; j < WIDTH; j++) back[j] += scale * w[i][j] * local[i];
    g = skip ? back.map((v, i) => v + g[i]) : back; slopes.unshift(rms(g));
  }
  return { ins, sizes: outs.map(rms), slopes: slopes.map((x) => x / slopes.at(-1)) };
}
const deep = (skip) => ({
  args: 4, bind: 'x', color: rate,
  make([u, n, a, seed]) { const layers = Math.max(1, Math.min(60, count(n))); return { deep: true, u, layers, ...chain(u, layers, number(a), number(seed), skip) }; },
  describe: ({ slopes }) => (!Number.isFinite(slopes[0]) ? T`величины выросли за пределы чисел` : T`градиент у входа составляет ${slopes[0] > 0 && slopes[0] < 1e-9 ? `10^${Math.round(Math.log10(slopes[0]))}`.replace('-', '−') : show(slopes[0], 2)} от градиента у выхода`),
  draw(plane, { u, ins }, { s }) { const k = Math.round(s * (ins.length - 1)); for (const z of ins[k]) if (Number.isFinite(u(z))) plane.dot([z, u(z)], 4, rate(), colors.paper, 1); plane.tag(T`слой ${k + 1}`, plane.at(plane.w - 100, 24), 0, 0, colors.label); },
});
const deepItems = (items) => items.filter((it) => it.shape?.deep);

export const layersPanel = {
  label: 'Слои', title: 'Размер значений и градиента по слоям: по вертикали десятичный логарифм', when: (items) => deepItems(items).length > 0,
  draw(plane, { items, s }) {
    const all = deepItems(items);
    if (!all.length) return { empty: T`Напиши deep(u, 20, 1, 1), и здесь появятся величины по слоям.` };
    const lg = (x) => (Number.isFinite(x) ? Math.max(-30, Math.min(30, Math.log10(x))) : 30), n = Math.max(...all.map((it) => it.shape.layers)), flat = all.flatMap(({ shape }) => [...shape.sizes, ...shape.slopes].map(lg));
    const high = Math.max(0.6, ...flat) + 0.3, low = Math.min(-1.5, ...flat) - 0.3, scale = (1.14 * n) / plane.w;
    plane.view = { x: 0.47 * n, y: (high + low) / 2, scale, tall: (plane.h * scale) / (high - low) / 1.05 };
    plane.axes();
    all.forEach(({ shape }, i) => {
      const k = Math.round(s * (shape.layers - 1)) + 1, dash = i ? [7, 5] : [];
      for (const [list, color] of [[shape.sizes, body()], [shape.slopes, rate()]]) { const points = list.map((x, j) => [j, lg(x)]); plane.line(points, { color, width: 2.6, dash }); plane.dot(points[k], 5, color); }
    });
    return { runs: T`Пройти`, title: T`Синее: значения после слоя. Оранжевое: градиент, на оси −3 значит 0.001` };
  },
};

export const NETWORK = {
  functions: { tanh: { args: 1, f: (x) => Math.tanh(number(x)) } },
  shapes: {
    tape: {
      args: 2, bind: BIND, color: rate,
      make([f, at]) { const p = isNumber(at) ? [at] : pair(at), value = f(...p); if (!Number.isFinite(value)) throw new Error(T`В этой точке функция не определена`); return { tape: true, f, p, value, slopes: slope(f, p) }; },
      describe: ({ value, slopes }) => T`значение ${show(value, 4)}, производные ${show(slopes.map((x) => +x.toFixed(6) + 0), 4)}`,
      draw(plane, { f, p, slopes }) { if (p.length === 1) plane.dot([p[0], f(p[0])], 5.5, ink()); else { const long = Math.hypot(...slopes), k = Math.min(1, (0.28 * plane.view.scale * Math.min(plane.w, plane.h)) / (long || 1)); plane.arrow(p, p.map((x, i) => x + k * slopes[i]), { color: rate(), width: 3 }); plane.dot(p, 5.5, ink()); } },
    },
    deep: deep(false), deepskip: deep(true),
  },
};
/** Do the dots of a layer need the graph of the function alone? */
export const isDeep = (items) => deepItems(items).length > 0;
