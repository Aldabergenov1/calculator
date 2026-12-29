// Trees: the plane, or a line, is cut by one question at a time. A forest is the mean of trees grown on different draws from the sample.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { ofType } from '../../engine/figures.js';
import { isHidden, isVector, number, show } from '../../engine/values.js';
import { current, isClasses, isGroups, isTable, remember, seen, series } from './sample.js';
import { model } from './wide.js';
import { tintOf } from './regions.js';

const whole = (n, a, b) => { if (!Number.isInteger(number(n)) || n < a || n > b) throw new Error(T`Нужно целое число от ${a} до ${b}`); return n; };
const count = (v) => { if (!isVector(v) || !v.length || v.some((x) => !(x >= 0)) || !v.some((x) => x > 0)) throw new Error(T`Нужны количества классов: (5, 5)`); return v; };
export const giniOf = (v) => { const n = v.reduce((a, b) => a + b, 0); return n ? 1 - v.reduce((s, x) => s + (x / n) ** 2, 0) : 0; };
const bitsOf = (v) => { const n = v.reduce((a, b) => a + b, 0); return -v.reduce((s, x) => s + (x ? (x / n) * Math.log2(x / n) : 0), 0); };
/** Numbers 0…1 of their own for every tree: the same forest for the same sample. */
export const dice = (seed) => { let a = (seed + 1) * 0x9e3779b9; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Points as { x: [inputs], y } where y is the place of the class (0, 1, …) or a number; kinds is the number of classes, 0 for numbers. */
export function rowsFor(D) {
  if (isTable(D)) return { rows: D.m.map(([x, y]) => ({ x: [x], y })), kinds: 0, sides: 1 };
  if (isClasses(D)) return { rows: D.m.map(([x, y, c]) => ({ x: [x, y], y: c > 0 ? 0 : 1 })), kinds: 2, sides: 2 };
  if (isGroups(D)) return { rows: D.m.map(([x, y, c]) => ({ x: [x, y], y: c - 1 })), kinds: Math.max(...D.m.map((r) => r[2])), sides: 2 };
  throw new Error(T`Нужны точки с ответами: D = classes(40, (0, 1, 1), 0.1)`);
}
/** A greedy tree: at every node the cut with the least sum of squares (numbers) or of N·Gini (classes). choose(sides) names the inputs that may be asked. */
export function grow({ rows, kinds, sides }, depth, { least = 1, choose } = {}) {
  const tally = (list) => { const v = Array(kinds).fill(0); for (const r of list) v[r.y]++; return v; };
  function node(list, left) {
    const n = list.length, all = kinds ? tally(list) : null, sum = kinds ? 0 : list.reduce((s, r) => s + r.y, 0), squares = kinds ? 0 : list.reduce((s, r) => s + r.y * r.y, 0);
    const cost = kinds ? n - all.reduce((s, v) => s + v * v, 0) / n : squares - (sum * sum) / n, me = { n, all, mean: sum / n, cost, wrong: kinds ? n - Math.max(...all) : cost };
    if (!left || cost < 1e-9 || n < 2 * least) return me;
    let best = null;
    for (const j of choose ? choose(sides) : Array.from({ length: sides }, (_, k) => k)) {
      const order = [...list].sort((a, b) => a.x[j] - b.x[j]), low = Array(kinds).fill(0), high = kinds ? [...all] : null; let s = 0, q = 0, ql = 0, qh = kinds ? all.reduce((z, v) => z + v * v, 0) : 0;
      for (let i = 0; i + 1 < n; i++) {
        const r = order[i];
        if (kinds) { ql += 2 * low[r.y] + 1; qh -= 2 * high[r.y] - 1; low[r.y]++; high[r.y]--; } else { s += r.y; q += r.y * r.y; }
        if (order[i + 1].x[j] === r.x[j] || i + 1 < least || n - i - 1 < least) continue;
        const both = kinds ? n - ql / (i + 1) - qh / (n - i - 1) : squares - (s * s) / (i + 1) - ((sum - s) ** 2) / (n - i - 1);
        if (!best || both < best.both - 1e-12) best = { both, j, t: (r.x[j] + order[i + 1].x[j]) / 2 };
      }
    }
    if (!best) return me;
    const { j, t } = best; return { ...me, j, t, low: node(list.filter((r) => r.x[j] < t), left - 1), high: node(list.filter((r) => r.x[j] >= t), left - 1) };
  }
  return node(rows, depth);
}
export const leafAt = (tree, x) => { let n = tree; while (n.low) n = x[n.j] < n.t ? n.low : n.high; return n; };
const leaves = (n) => (n.low ? leaves(n.low) + leaves(n.high) : 1), deep = (n) => (n.low ? 1 + Math.max(deep(n.low), deep(n.high)) : 0);
/** The subtree with the least (loss on the sample) + price · (number of leaves). */
function prune(n, price) { if (!n.low) return { tree: n, cost: n.wrong + price }; const a = prune(n.low, price), b = prune(n.high, price), whole = n.wrong + price; return a.cost + b.cost < whole - 1e-9 ? { tree: { ...n, low: a.tree, high: b.tree }, cost: a.cost + b.cost } : { tree: { ...n, low: undefined, high: undefined }, cost: whole }; }
const lean = (all) => (all[0] - all[1]) / (all[0] + all[1]) || 1e-3; // for +1 against −1, an even leaf says +1
function treeModel(tree, { kinds }) {
  const about = () => T`листьев ${leaves(tree)}, глубина ${deep(tree)}`;
  if (!kinds) return model([leaves(tree)], { tree, about, line: (x) => leafAt(tree, [x]).mean });
  if (kinds === 2) return model([leaves(tree)], { tree, about, score: (x, y) => lean(leafAt(tree, [x, y]).all) });
  return model([leaves(tree)], { tree, about, classes: kinds, scores: (x, y) => { const { all, n } = leafAt(tree, [x, y]); return all.map((v) => v / n); } });
}
/** Trees on draws with repetition, every node asks about `some` inputs chosen by lot. out: the examples a tree has not seen. */
const wood = series((D, list, depth, some) => { const data = rowsFor(D), n = data.rows.length, r = dice(list.length), taken = new Set(), rows = Array.from({ length: n }, () => { const i = Math.floor(r() * n); taken.add(i); return data.rows[i]; }); return { tree: grow({ ...data, rows }, depth, { choose: some >= data.sides ? undefined : () => [Math.floor(r() * data.sides)] }), out: data.rows.map((_, i) => i).filter((i) => !taken.has(i)) }; });
const forestArgs = (D, count, depth, some = 2) => { whole(count, 1, 300); whole(depth, 1, 12); whole(some, 1, 2); return [rowsFor(D), wood(D, count, depth, some)]; };
const shareOf = ({ all, n }, c) => all[c] / n;
export const TREES = {
  tree: { args: [2, 3], f: remember((D, depth, least = 1) => { const data = rowsFor(D); return treeModel(grow(data, whole(depth, 0, 12), { least: whole(least, 1, 1000) }), data); }) },
  pruned: { args: 3, f: remember((D, depth, price) => { const data = rowsFor(D); if (!(number(price) >= 0)) throw new Error(T`Множитель штрафа не меньше нуля`); return treeModel(prune(grow(data, whole(depth, 0, 12)), price).tree, data); }) },
  forest: { args: [3, 4], f: remember((D, count, depth, some) => {
    const [{ kinds }, all] = forestArgs(D, count, depth, some), about = () => T`деревьев ${count}`;
    if (!kinds) return model([count], { about, line: (x) => all.reduce((s, t) => s + leafAt(t.tree, [x]).mean, 0) / count });
    if (kinds === 2) return model([count], { about, score: (x, y) => all.reduce((s, t) => s + lean(leafAt(t.tree, [x, y]).all), 0) / count || 1e-9 });
    return model([count], { about, classes: kinds, scores: (x, y) => Array.from({ length: kinds }, (_, c) => all.reduce((s, t) => s + shareOf(leafAt(t.tree, [x, y]), c), 0) / count) });
  }) },
  oob: { args: [3, 4], f: remember((D, count, depth, some) => { // every example is judged by the trees that have not seen it
    const [{ rows, kinds }, all] = forestArgs(D, count, depth, some), votes = rows.map(() => (kinds ? Array(kinds).fill(0) : [0, 0]));
    for (const { tree, out } of all) for (const i of out) { const leaf = leafAt(tree, rows[i].x); if (kinds) leaf.all.forEach((v, c) => { votes[i][c] += v / leaf.n; }); else { votes[i][0] += leaf.mean; votes[i][1]++; } }
    let sum = 0, n = 0; rows.forEach((r, i) => { const v = votes[i]; if (kinds ? !v.some((x) => x) : !v[1]) return; n++; sum += kinds ? +(v.indexOf(Math.max(...v)) !== r.y) : (v[0] / v[1] - r.y) ** 2; });
    if (!n) throw new Error(T`Значение не определено`); return sum / n;
  }) },
  leaves: { args: 1, f: (m) => { if (!m?.tree) throw new Error(T`Нужно дерево: tree(D, 3)`); return leaves(m.tree); } },
  gini: { args: 1, f: (v) => giniOf(count(v)) },
  bits: { args: 1, f: (v) => bitsOf(count(v)) },
};

/** The cuts of a tree inside the view, the first ones thicker. */
export const cuts = {
  args: 1, color: seen, fixed: true,
  make([m]) { if (!isHidden(m) && !m?.tree) throw new Error(T`Нужно дерево: tree(D, 3)`); return { m }; },
  draw(plane, { m }, { options }) {
    const now = current(m, options); if (!now?.tree) return;
    (function cut(n, box, level) {
      if (!n.low) return; const [x0, x1, y0, y1] = box, width = Math.max(1.2, 3.6 - 0.7 * level);
      if (n.j === 0) { plane.line([[n.t, y0], [n.t, y1]], { color: colors.ink, width }); cut(n.low, [x0, n.t, y0, y1], level + 1); cut(n.high, [n.t, x1, y0, y1], level + 1); } else { plane.line([[x0, n.t], [x1, n.t]], { color: colors.ink, width }); cut(n.low, [x0, x1, y0, n.t], level + 1); cut(n.high, [x0, x1, n.t, y1], level + 1); }
    })(now.tree, plane.bounds, 0);
  },
};
export const treePanel = {
  label: 'Дерево', title: 'Вопросы дерева: влево «да», вправо «нет»', when: (items) => ofType(items, 'cuts').length > 0,
  draw(plane, { items, options }) {
    const [shape] = ofType(items, 'cuts'), now = shape && current(shape.m, options);
    if (!now?.tree) return { empty: T`Напиши cuts(tree(D, 3)), и здесь появятся вопросы дерева.` };
    const { ctx, w, h } = plane, levels = deep(now.tree), all = leaves(now.tree), step = (h - 44) / Math.max(1, levels), wide = (w - 24) / all, words = []; let place = 0;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const at = (x, y) => plane.at(x, y), colorOf = (n) => { const c = n.all.indexOf(Math.max(...n.all)); return n.all.length === 2 ? (c ? colors.label : seen()) : tintOf(c + 1); };
    (function put(n, level, up) {
      const y = 20 + level * step; let x;
      if (!n.low) { x = 12 + wide * (place++ + 0.5); if (n.all) { const r = Math.min(9, 0.42 * wide + 2); plane.dot(at(x, y), r, colorOf(n)); if (wide > 34) plane.write(n.all.join(':'), x, y + r + 9); } else plane.write(show(n.mean, 2), x, y + 2, colors.ink); return [x, y]; }
      const a = put(n.low, level + 1, n), b = put(n.high, level + 1, n); x = (a[0] + b[0]) / 2;
      plane.line([at(...a), at(x, y), at(...b)], { color: colors.axis, width: 1.6 });
      const same = up && up.j === n.j && show(up.t, 2) === show(n.t, 2), text = `${n.j ? 'y' : 'x'} < ${show(n.t, same ? 4 : 2)}`; // a child must not look like its parent
      if (!level || wide * leaves(n) > 7.5 * text.length) words.push([text, x, y - (level ? 0 : 6)]); return [x, y]; // no room, no words
    })(now.tree, 0);
    for (const [text, x, y] of words) { const half = 3.6 * text.length; ctx.fillStyle = colors.paper; ctx.fillRect(x - half, y - 9, 2 * half, 18); plane.write(text, x, y, colors.ink); } // after all branches, so that none crosses a word
    return { title: T`Листьев ${all}, вопросов до ответа не больше ${levels}` };
  },
};
