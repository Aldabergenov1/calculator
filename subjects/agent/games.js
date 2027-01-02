// Thinking before a move: noughts and crosses and a search tree that grows by trial games.
// Cells are numbered as on a phone: 1 2 3 in the top row, 7 8 9 in the bottom one. Crosses go first.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isNumber, isVector, number, show } from '../../engine/values.js';
import { blue, centered, orange, square } from './grid.js';
import { dice } from './trip.js';
import { timesOf, whole } from './world.js';

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const winner = (b) => { for (const [x, y, z] of LINES) if (b[x] && b[x] === b[y] && b[x] === b[z]) return b[x]; return 0; };
export const free = (b) => b.flatMap((x, i) => (x ? [] : [i]));
export const over = (b) => Boolean(winner(b)) || !b.includes(0);

function board(list) {
  const cells = new Array(9).fill(0), moves = [list].flat();
  if (!moves.every(isNumber)) throw new Error(T`Нужны номера клеток от 1 до 9 по порядку ходов: board((5, 1, 9))`);
  moves.forEach((m, k) => { const i = whole(m, 0, 9) - 1; if (i < 0) return; if (cells[i]) throw new Error(T`Клетка ${m} уже занята`); if (over(cells)) throw new Error(T`Партия уже закончилась`); cells[i] = k % 2 ? -1 : 1; });
  const played = moves.filter(Boolean).length;
  return Object.assign([...cells], { board: { cells, mover: played % 2 ? -1 : 1 }, about: () => [winner(cells) ? T`партия закончилась` : played % 2 ? T`ходят нолики` : T`ходят крестики`] });
}
export const boardOf = (B) => { if (!B?.board) throw new Error(T`Нужна позиция: B = board((5, 1))`); return B.board; };

const known = new Map();
/** What the position is worth for the side that moves if both play without mistakes: 1, 0.5 or 0. */
export function perfect(cells, mover) {
  const key = cells.join() + mover;
  if (!known.has(key)) { const w = winner(cells), list = free(cells); known.set(key, w ? (w === mover ? 1 : 0) : !list.length ? 0.5 : Math.max(...list.map((i) => { const next = cells.slice(); next[i] = mover; return 1 - perfect(next, -mover); }))); }
  return known.get(key);
}

const node = (move = -1) => ({ move, n: 0, w: 0, kids: null }); // w: points of the side that made the move into this node
/** n trial games from the position. c: weight of the margin. Every game adds one node to the tree and ends by random moves. */
export function grow(cells, mover, n, c, seed) {
  const u = dice(seed), root = node();
  for (let k = 0; k < n; k++) {
    const b = cells.slice(), path = [root]; let at = root, who = mover;
    while (!over(b)) {
      if (!at.kids) { if (at.n === 0 && at !== root) break; at.kids = free(b).map(node); }
      let best = -Infinity, go = null, same = 0;
      for (const kid of at.kids) { const x = kid.n ? kid.w / kid.n + c * Math.sqrt(Math.log(Math.max(1, at.n)) / kid.n) : Infinity; if (x > best) { best = x; go = kid; same = 1; } else if (x === best && u() * ++same < 1) go = kid; }
      b[go.move] = who; who = -who; at = go; path.push(at);
    }
    while (!over(b)) { const list = free(b); b[list[Math.floor(u() * list.length)]] = who; who = -who; }
    const won = winner(b);
    path.forEach((p, d) => { p.n++; const side = d % 2 ? mover : -mover; p.w += won === side ? 1 : won ? 0 : 0.5; });
  }
  const most = Math.max(...(root.kids ?? []).map((x) => x.n)), top = (root.kids ?? []).filter((x) => x.n === most);
  root.pick = top.length ? top[Math.floor(u() * top.length)].move : undefined; // equal numbers of tries: a lot decides, not the order of the cells
  return root;
}
const size = (t) => 1 + (t.kids ?? []).reduce((s, k) => s + (k.n ? size(k) : 0), 0);
const deep = (t) => 1 + Math.max(0, ...(t.kids ?? []).filter((k) => k.n).map(deep));
function think(B, n, c, k = 1) {
  const { cells, mover } = boardOf(B);
  if (over(cells)) throw new Error(T`Партия уже закончилась`);
  if (!(number(c) >= 0)) throw new Error(T`Запас не может быть отрицательным`);
  const root = grow(cells, mover, whole(n, 1, 3000), c, whole(k, 1, 100000)), first = Array.from({ length: 9 }, (_, i) => root.kids?.find((x) => x.move === i)?.n ?? 0);
  return Object.assign([...first], { board: { cells, mover }, tree: root, about: () => [T`узлов в дереве ${size(root)}, глубина ${deep(root) - 1}`] });
}
const treeOf = (X) => { if (!X?.tree) throw new Error(T`Нужно дерево: think(B, 200, 1.4)`); return X.tree; };
export const choice = (root) => root.pick ?? root.kids.reduce((a, b) => (b.n > a.n ? b : a)).move;

export const GAMES = {
  board: { args: 1, f: board },
  think: { args: [3, 4], f: think },
  choice: { args: 1, f: (X) => choice(treeOf(X)) + 1 },
  visits: { args: 2, f: (X, i) => treeOf(X).kids?.find((k) => k.move === whole(i, 1, 9) - 1)?.n ?? 0 },
  perfect: { args: 1, f: (B) => { const { cells, mover } = boardOf(B); return perfect(cells, mover); } },
};

export const GAME_SHAPES = {
  desk: { // the position; if it is a tree, how often every move was tried and how it went; if a network looks at it, how much it likes every move
    args: 1, fixed: true, color: () => colors.ink,
    make([X]) { return { ...boardOf(X), root: X.tree ?? null, likes: X.hunch?.p ?? null }; },
    describe: ({ root }) => (root?.kids ? [T`чаще всего пробовали клетку ${choice(root) + 1}`] : []),
    draw(plane, { cells, root, likes }) {
      const place = (i) => [(i % 3) + 1, 3 - Math.floor(i / 3)], side = 1 / plane.view.scale, most = root ? Math.max(...root.kids.map((k) => k.n)) : 1, top = root?.kids ? choice(root) : likes && likes.indexOf(Math.max(...likes)), percent = (p) => `${Math.round(100 * p)}%`;
      for (let i = 0; i < 9; i++) {
        const z = place(i), [a, b] = plane.px(z), kid = root?.kids?.find((k) => k.move === i);
        if (kid?.n) plane.line(square(z, 0.48), { width: 0, closed: true, fill: blue(), alpha: 0.55 * (kid.n / most) });
        if (likes?.[i]) plane.line(square(z, 0.48), { width: 0, closed: true, fill: blue(), alpha: 0.55 * likes[i] });
        plane.line(square(z), { color: colors.axis, width: 1.4, closed: true });
        if (cells[i] > 0) plane.line([[z[0] - 0.28, z[1] - 0.28], [z[0] + 0.28, z[1] + 0.28], null, [z[0] - 0.28, z[1] + 0.28], [z[0] + 0.28, z[1] - 0.28]], { color: colors.ink, width: 4 });
        else if (cells[i] < 0) plane.line(Array.from({ length: 41 }, (_, t) => [z[0] + 0.3 * Math.cos((t * Math.PI) / 20), z[1] + 0.3 * Math.sin((t * Math.PI) / 20)]), { color: colors.ink, width: 4 });
        else {
          centered(plane, String(i + 1), a - side * 0.38, b - side * 0.37, colors.label, 13);
          if (kid?.n) { centered(plane, show(kid.w / kid.n, 2), a, b - (side > 50 ? 6 : 0), colors.ink, Math.min(20, side * 0.26)); if (side > 50) centered(plane, timesOf(kid.n), a, b + 15, colors.label, 13); }
          if (side > 50 && kid?.p !== undefined) centered(plane, percent(kid.p), a, b + 32, orange(), 13); // the hint of a network, see zero.js
          if (likes) centered(plane, percent(likes[i]), a, b, colors.ink, Math.min(20, side * 0.26));
        }
        if (i === top) plane.line(square(z, 0.47), { color: blue(), width: 3.4, closed: true });
      }
    },
  },
};

export const treePanel = {
  label: 'Дерево', title: 'Узел это позиция после хода; чем он больше, тем чаще его пробовали', when: (items) => ofType(items, 'desk').some((it) => it.root),
  draw(plane, { items }) {
    const root = ofType(items, 'desk').find((it) => it.root)?.root;
    if (!root?.kids) return { empty: T`Напиши desk(think(board((5, 1)), 200, 1.4)), и здесь вырастет дерево.` };
    plane.view = { x: 0, y: 0, scale: 1 };
    const LEVELS = 4, total = root.n, step = (plane.h - 50) / (LEVELS - 1), at = (x, d) => [x, plane.h / 2 - 22 - d * step], dots = [];
    const wide = (t) => Math.max(1, t.n);
    (function place(t, left, right, d, up) { // every branch gets the width of its share of games
      const x = (left + right) / 2, here = at(x, d);
      if (up) plane.line([up, here], { color: colors.axis, width: Math.max(0.6, Math.min(5, (9 * t.n) / total)), alpha: 0.8 });
      dots.push([here, Math.max(2, Math.min(15, 3 + 34 * Math.sqrt(t.n / total) * (d ? 0.42 : 0.3))), t, d]);
      const kids = (t.kids ?? []).filter((k) => k.n); if (d === LEVELS - 1) return;
      const sum = kids.reduce((s, k) => s + wide(k), 0); let from = left;
      for (const k of kids) { const to = from + ((right - left) * wide(k)) / sum; if (to - from > 1.6) place(k, from, to, d + 1, here); from = to; }
    })(root, -plane.w / 2 + 12, plane.w / 2 - 12, 0, null);
    for (const [z, r, t, d] of dots) { plane.dot(z, r, d % 2 ? blue() : orange(), colors.paper, 1.4); if (d === 1 && r > 7) { const [a, b] = plane.px(z); centered(plane, String(t.move + 1), a, b - r - 9, colors.ink, 14); } }
    return { title: root.kids[0]?.p === undefined ? T`Партий ${root.n}, узлов ${size(root)}. Синие узлы: ход того, кто думает` : T`Проб ${root.n}, узлов ${size(root)}. Синие узлы: ход того, кто думает` };
  },
};
