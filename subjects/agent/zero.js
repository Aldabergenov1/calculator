// A search tree guided by a network that has learned noughts and crosses from its own games. The networks and the exams come from tools/zero.mjs of the course.
import { T } from '../../engine/i18n.js';
import { isNumber, isVector, number, show } from '../../engine/values.js';
import { EXAMS, PUPILS } from './data-zero.js';
import { boardOf, free, over, winner } from './games.js';
import { outputs, unpack } from './net.js';
import { whole } from './world.js';

/** What the outputs of a network say to the side that moves: probabilities of the nine cells and the expected points, 0 to 1. */
export function hunch(z, cells) {
  const list = free(cells), top = Math.max(...list.map((i) => z[i])), p = new Array(9).fill(0); let s = 0;
  for (const i of list) s += p[i] = Math.exp(z[i] - top); for (const i of list) p[i] /= s;
  return { p, v: 1 / (1 + Math.exp(-z[9])) };
}
const node = (move = -1, p = 1) => ({ move, p, n: 0, w: 0, kids: null }); // w: points of the side that made the move into this node
/** n visits of the root. ask(cells, mover) → { p, v }. The move with the largest Q + c P √N / (1 + n) goes next, Q of a new move is 0. stir(kids) may change the hints of the root. */
export function guide(ask, cells, mover, n, c, stir = null) {
  const root = node();
  for (let k = 0; k < n; k++) {
    const b = cells.slice(), path = [root]; let at = root, who = mover;
    while (at.kids) {
      let best = -Infinity, go = null; const far = c * Math.sqrt(at.n);
      for (const kid of at.kids) { const x = (kid.n ? kid.w / kid.n : 0) + (far * kid.p) / (1 + kid.n); if (x > best) { best = x; go = kid; } }
      b[go.move] = who; who = -who; at = go; path.push(at);
    }
    let v; // points of the side `who`, which moves now
    if (over(b)) { const w = winner(b); v = w ? (w === who ? 1 : 0) : 0.5; } else { const h = ask(b, who); v = h.v; at.kids = free(b).map((i) => node(i, h.p[i])); if (at === root) stir?.(at.kids); }
    for (let d = path.length - 1; d >= 0; d--) { path[d].n++; path[d].w += 1 - v; v = 1 - v; }
  }
  return root;
}

const opened = new Map(), SIZES = [9, 64, 10];
const netOf = (j) => { if (!opened.has(j)) opened.set(j, unpack(PUPILS[j - 1], SIZES)); return opened.get(j); };
const pupilOf = (X) => { if (!X?.pupil) throw new Error(T`Нужна сеть: X = pupil(8)`); return X.pupil; };
function play(B) { const at = boardOf(B); if (over(at.cells)) throw new Error(T`Партия уже закончилась`); return at; }

export const ZERO = {
  pupil: { args: 1, f: (j) => { const net = netOf(whole(j, 1, PUPILS.length)); return Object.assign([j], { pupil: (cells, mover) => hunch(outputs(net, cells.map((x) => x * mover)), cells), about: () => [T`сеть после раунда ${PUPILS[j - 1].round}`] }); } },
  hint: { args: 2, f: (X, B) => { const { cells, mover } = play(B), h = pupilOf(X)(cells, mover); return Object.assign([...h.p], { board: { cells, mover }, hunch: h, about: () => [T`сеть ждёт ${show(h.v, 2)} очка`] }); } },
  guided: { args: 4, f: (X, B, n, c) => { const { cells, mover } = play(B); if (!(number(c) >= 0)) throw new Error(T`Запас не может быть отрицательным`); const root = guide(pupilOf(X), cells, mover, whole(n, 2, 1000), c), first = Array.from({ length: 9 }, (_, i) => root.kids.find((x) => x.move === i)?.n ?? 0); return Object.assign(first, { board: { cells, mover }, tree: root, about: () => [T`ход ${first.indexOf(Math.max(...first)) + 1}, средний исход ${show(1 - root.w / root.n, 2)}`] }); } },
  puct: { args: 4, f: (Q, P, n, c) => { if (![Q, P, n].every((v) => isVector(v) && v.every(isNumber) && v.length === Q.length)) throw new Error(T`Нужны средние, подсказки и числа проб, поровну: puct((0.5, 0.4), (0.3, 0.7), (9, 6), 1)`); const N = 1 + n.reduce((a, b) => a + b, 0); return Q.map((q, i) => q + (number(c) * P[i] * Math.sqrt(N)) / (1 + n[i])); } },
  pupilruns: { args: [1, 2], f: (i, search = 0) => { const list = EXAMS[whole(i, 1, EXAMS.length) - 1]; return Object.assign([i], { fan: list.map((r) => r.map((x) => x[whole(search, 0, 1)])), each: 1, first: 0, about: () => [T`${list.length} запусков с разной удачей`] }); } },
};
