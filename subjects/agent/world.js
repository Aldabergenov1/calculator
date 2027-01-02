// A world of cells and what can be computed in it: values of cells and actions, policies, ways through given places.
// A cell is (column, row), both from 1, rows go up. The reward comes when a cell is entered; a move into a wall leaves the agent where it is.
// Worlds, tables and policies are vectors for the engine with one more field: world, table or policy.
import { T } from '../../engine/i18n.js';
import { isVector, number, pair } from '../../engine/values.js';

export const MOVES = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // right, up, left, down
const MOST = 14, SWEEPS = 20000, TIE = 1e-9;

export const whole = (v, from, to) => { if (!Number.isInteger(number(v)) || v < from || v > to) throw new Error(T`Нужно целое число от ${from} до ${to}`); return v; };
/** «3 раза», «5 раз». */
export const timesOf = (n) => (n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? T`${n} раза` : T`${n} раз`);
export const share = (v) => { if (!(number(v) >= 0 && v <= 1)) throw new Error(T`γ стоит между 0 и 1`); return v; };
/** The nearest cell of a point that is dragged. */
export const near = (z) => pair(z).map(Math.round);
export const inside = (w, [x, y]) => x >= 1 && y >= 1 && x <= w.w && y <= w.h;
export const indexOf = (w, [x, y]) => (y - 1) * w.w + x - 1;
export const cellOf = (w, k) => [(k % w.w) + 1, Math.floor(k / w.w) + 1];
export const isOpen = (w, k) => !w.walls.has(k);
export const isEnd = (w, k) => Boolean(w.cells.get(k)?.end);

const wrap = (world) => Object.assign([world.w, world.h], { world, about: () => [T`клеток ${world.w * world.h - world.walls.size}, ходов из каждой четыре`] });
export const worldOf = (W) => { if (!W?.world) throw new Error(T`Нужен мир: W = world(6, 4, end((6, 4), 10))`); return W.world; };
export const tableOf = (V) => { if (!V?.table) throw new Error(T`Нужны ценности: V = values(W, 0.9)`); return V.table; };
export const policyOf = (P) => { if (!P?.policy) throw new Error(T`Нужна стратегия: P = greedy(V) или P = coin(W)`); return P.policy; };
/** The cell of a point as an index; it must be in the world and not a wall. */
export function placeIn(w, z) {
  const c = near(z);
  if (!inside(w, c)) throw new Error(T`Клетки (${c[0]}, ${c[1]}) в этом мире нет`);
  if (!isOpen(w, indexOf(w, c))) throw new Error(T`В клетке (${c[0]}, ${c[1]}) стена`);
  return indexOf(w, c);
}

function world([w, h, ...things]) {
  const land = { w: whole(w, 1, MOST), h: whole(h, 1, MOST), walls: new Set(), cells: new Map(), step: 0, slip: 0, plus: 0, lure: null };
  for (const z of things) {
    if (!isVector(z) || z.length < 2 || z.length > 5) throw new Error(T`После размеров идут клетки: (3, 2) это стена, end((6, 4), 10) конец с наградой`);
    const c = near(z.slice(0, 2));
    if (!inside(land, c)) continue; // it was dragged out of the world
    const k = indexOf(land, c);
    if (z.length === 2) { if (!land.cells.has(k)) land.walls.add(k); } else { land.walls.delete(k); land.cells.set(k, { r: z[2], end: z.length === 3, ...(z.length === 5 && { back: near(z.slice(3)) }) }); }
  }
  return wrap(land);
}

/** Where the move a leads from the cell k when nothing slips, and what it pays. */
export function step(w, k, a) {
  const [x, y] = cellOf(w, k), to = [x + MOVES[a][0], y + MOVES[a][1]], t = inside(w, to) && isOpen(w, indexOf(w, to)) ? indexOf(w, to) : k, thing = t === k ? null : w.cells.get(t);
  const end = Boolean(thing?.end), land = thing?.back && inside(w, thing.back) ? indexOf(w, thing.back) : t, hint = w.lure ? w.lure.gamma * (end ? 0 : w.lure.at[land]) - w.lure.at[k] : 0;
  return { to: land, r: (thing ? thing.r : w.step) + w.plus + hint, end };
}
/** All outcomes of a move: with the chance slip it goes to one of the two sides instead. */
export const outcomes = (w, k, a) => (w.slip ? [[1 - w.slip, a], [w.slip / 2, (a + 1) % 4], [w.slip / 2, (a + 3) % 4]] : [[1, a]]).filter(([p]) => p > 0).map(([p, b]) => ({ p, ...step(w, k, b) }));
/** Value of the action a in the cell k if the cells are worth v. */
export const actionValue = (w, v, gamma, k, a) => outcomes(w, k, a).reduce((s, o) => s + o.p * (o.r + (o.end ? 0 : gamma * v[o.to])), 0);
export const acting = (w) => Array.from({ length: w.w * w.h }, (_, k) => k).filter((k) => isOpen(w, k) && !isEnd(w, k));

/** Sweeps of the Bellman equation from zeros: of the best action, or of the policy p. n: how many, by default until nothing changes. */
function sweeps(w, gamma, p, n) {
  const least = n ?? SWEEPS, list = acting(w).map((c) => ({ c, moves: [0, 1, 2, 3].filter((a) => !p || p[c][a]).map((a) => ({ chance: p ? p[c][a] : 1, all: outcomes(w, c, a) })) })); // outcomes are the same in every sweep
  let v = new Array(w.w * w.h).fill(0), before = v, k = 0, gap = 1;
  while (k < least && (n !== undefined || gap > 1e-11)) {
    before = v; v = v.slice(); gap = 0;
    for (const { c, moves } of list) {
      let best = -Infinity, mean = 0;
      for (const { chance, all } of moves) { let q = 0; for (const o of all) q += o.p * (o.r + (o.end ? 0 : gamma * before[o.to])); if (q > best) best = q; mean += chance * q; }
      v[c] = p ? mean : best;
      gap = Math.max(gap, Math.abs(v[c] - before[c]));
    }
    k++;
  }
  if (n === undefined && gap > 1e-6) throw new Error(T`При таком γ сумма наград не сходится`);
  if (n === undefined) before = v;
  return Object.assign([...v], { table: { world: w, gamma, p, v, before, sweeps: n ?? null }, about: () => [n === undefined ? T`ценности ${acting(w).length} клеток` : T`проходов сделано ${n}`] });
}
const passes = (n) => (n === undefined ? undefined : whole(n, 0, 500));

/** p[k]: chances of the four moves in the cell k. */
const policy = (w, p) => Object.assign(p.map((row) => row.indexOf(Math.max(...row))), { policy: { world: w, p }, about: () => [T`ходы для ${acting(w).length} клеток`] });
const only = (a) => [0, 1, 2, 3].map((b) => +(a === b));
function greedy(V) {
  const { world: w, gamma, v } = tableOf(V);
  return policy(w, v.map((_, k) => { const q = [0, 1, 2, 3].map((a) => actionValue(w, v, gamma, k, a)), top = Math.max(...q), best = q.map((x) => +(x > top - TIE * Math.max(1, Math.abs(top)))), n = best.reduce((a, b) => a + b); return best.map((x) => x / n); }));
}

/** Policy iteration: the values of the policy, then the best move by them, n times. A cell changes its move only for a better one. */
function rounds(P, gamma, n) {
  let now = P;
  for (let k = 0; k < whole(n, 0, 60); k++) {
    const { world: w, p } = policyOf(now), { v } = tableOf(sweeps(w, gamma, p)), better = greedy(sweeps(w, gamma, p)).policy.p;
    const next = p.map((row, c) => { if (!isOpen(w, c) || isEnd(w, c)) return row; const q = [0, 1, 2, 3].map((a) => actionValue(w, v, gamma, c, a)); return row.every((x, a) => !x || q[a] > Math.max(...q) - 1e-7) ? row : only(better[c].findIndex(Boolean)); });
    if (next.every((row, c) => row === p[c])) return now;
    now = policy(w, next);
  }
  return now;
}
/** How many steps every cell is from the nearest end; walls and closed cells get 0. */
function toEnd(w) {
  const far = new Map([...w.cells].filter(([, c]) => c.end).map(([k]) => [k, 0]));
  for (const [k, d] of far) for (let a = 0; a < 4; a++) { const [x, y] = cellOf(w, k), z = [x + MOVES[a][0], y + MOVES[a][1]], t = indexOf(w, z); if (inside(w, z) && isOpen(w, t) && !far.has(t)) far.set(t, d + 1); }
  return Array.from({ length: w.w * w.h }, (_, k) => far.get(k) ?? 0);
}

/** The shortest way between two cells as a list of moves; it does not run through the ends of the episode. */
function route(w, from, to) {
  const back = new Map([[from, null]]), queue = [from];
  for (const k of queue) {
    if (k === to) break;
    if (k !== from && isEnd(w, k)) continue;
    for (let a = 0; a < 4; a++) { const t = step(w, k, a).to; if (!back.has(t)) { back.set(t, [k, a]); queue.push(t); } }
  }
  if (!back.has(to)) throw new Error(T`Дороги туда нет`);
  const moves = [];
  for (let k = to; back.get(k); k = back.get(k)[0]) moves.unshift(back.get(k)[1]);
  return moves;
}
/** The trip through the given points: cells one after another and the reward of every step. It stops at an end of the episode. */
export function travel(W, points) {
  const w = worldOf(W), places = points.map((z) => placeIn(w, z)), cells = [places[0]], rewards = [];
  if (isEnd(w, places[0])) return { cells, rewards, ended: true };
  for (const to of places.slice(1)) for (const a of route(w, cells.at(-1), to)) { const o = step(w, cells.at(-1), a); cells.push(o.to); rewards.push(o.r); if (o.end) return { cells, rewards, ended: true }; }
  return { cells, rewards, ended: false };
}
export const total = (rewards, gamma) => rewards.reduceRight((G, r) => r + gamma * G, 0);

const changed = (W, what) => wrap({ ...worldOf(W), ...what });

export const WORLD = {
  world: { args: [2, 40], f: (...args) => world(args) },
  end: { args: 2, f: (z, r) => [...pair(z), number(r)] },
  prize: { args: 2, f: (z, r) => [...pair(z), number(r), 1] },
  pay: { args: 2, f: (W, r) => changed(W, { step: number(r) }) },
  plus: { args: 2, f: (W, c) => changed(W, { plus: number(c) }) },
  lure: { args: 3, f: (W, c, g) => { const w = worldOf(W); number(c); return changed(W, { lure: { gamma: share(g), at: toEnd(w).map((d) => -c * d) } }); } },
  slip: { args: 2, f: (W, p) => changed(W, { slip: share(p) }) },
  values: { args: [2, 3], f: (W, g, n) => sweeps(worldOf(W), share(g), null, passes(n)) },
  worth: { args: [2, 3], f: (P, g, n) => { const { world: w, p } = policyOf(P); return sweeps(w, share(g), p, passes(n)); } },
  greedy: { args: 1, f: greedy },
  rounds: { args: 3, f: (P, g, n) => rounds(P, share(g), n) },
  coin: { args: 1, f: (W) => { const w = worldOf(W); return policy(w, Array.from({ length: w.w * w.h }, () => [0.25, 0.25, 0.25, 0.25])); } },
  always: { args: 2, f: (W, a) => { const w = worldOf(W); whole(a, 0, 3); return policy(w, Array.from({ length: w.w * w.h }, () => only(a))); } },
  turn: { args: 3, f: (P, z, a) => { const { world: w, p } = policyOf(P), k = placeIn(w, z); whole(a, 0, 3); return policy(w, p.map((row, i) => (i === k ? only(a) : row))); } },
  value: { args: 2, f: (V, z) => { const { world: w, v } = tableOf(V); return v[placeIn(w, z)]; } },
  gain: { args: [4, 8], f: (W, g, ...points) => total(travel(W, points).rewards, share(g)) },
  steps: { args: [3, 7], f: (W, ...points) => travel(W, points).rewards.length },
};
