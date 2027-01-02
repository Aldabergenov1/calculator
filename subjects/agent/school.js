// Learning from experience: no equations, only episodes. Values of a policy by Monte Carlo, TD and everything between them; control by
// Monte Carlo, Sarsa, expected Sarsa and Q-learning; steps replayed from memory; episodes of another policy with weights.
import { hurried, limited, repeat, spend } from './toil.js';
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isVector, number, show } from '../../engine/values.js';
import { blue, brief, orange } from './grid.js';
import { cellOf, isEnd, outcomes, placeIn, policyOf, share, tableOf, whole, worldOf } from './world.js';
import { dice, fit } from './trip.js';

const CAP = 400, MANY = 40, FEW = 6, KEEP = 60; // steps of one episode, runs under a curve, the same while a hand moves, curves in memory
const part = (v, name) => { if (!(number(v) >= 0 && v <= 1)) throw new Error(T`${name} стоит между 0 и 1`); return v; };
/** α, ε and γ in one vector. */
function settings(v) { if (!isVector(v) || v.length !== 3) throw new Error(T`Нужны три числа (α, ε, γ): (0.5, 0.1, 0.9)`); return { alpha: part(v[0], 'α'), eps: part(v[1], 'ε'), gamma: share(v[2]) }; }

/** The world as a function of a cell, a move and luck, without new objects at every step: next(k, a) fills to, reward and over. */
function simulator(w, u) {
  const all = Array.from({ length: w.w * w.h }, (_, k) => (w.walls.has(k) || isEnd(w, k) ? null : [0, 1, 2, 3].map((a) => outcomes(w, k, a))));
  const sim = { to: 0, reward: 0, over: false, next(k, a) { const list = all[k][a]; let o = list[0]; if (list.length > 1) { let x = u(); for (const it of list) { o = it; x -= it.p; if (x < 0) break; } } sim.to = o.to; sim.reward = o.r; sim.over = o.end; } };
  return sim;
}
const draw = (u, row) => { let x = u(); for (let a = 0; a < 4; a++) { x -= row[a]; if (x < 0) return a; } return row.findLastIndex(Boolean); };

// ---------- values of a given policy ----------

/** ways: { steps } n-step TD (Infinity is Monte Carlo), or { lambda } with traces. Values start from `start`. watch(v, e) is called after every episode. */
function predict(P, from, alpha, gamma, way, n, seed, watch) {
  const { world: w, p } = policyOf(P), u = dice(seed), sim = simulator(w, u), size = w.w * w.h, v = new Float64Array(size), trace = new Float64Array(size), cells = [], rewards = [];
  for (let e = 1; e <= n; e++) {
    let k = from, t = 0, over = isEnd(w, k); cells.length = rewards.length = 0; cells.push(k); trace.fill(0);
    while (!over && t < CAP) {
      sim.next(k, draw(u, p[k])); const { to, reward } = sim; over = sim.over; t++;
      if (way.lambda !== undefined) {
        const miss = reward + (over ? 0 : gamma * v[to]) - v[k];
        for (let i = 0; i < size; i++) trace[i] *= gamma * way.lambda;
        trace[k] += 1;
        for (let i = 0; i < size; i++) if (trace[i]) v[i] += alpha * miss * trace[i];
      } else {
        cells.push(to); rewards.push(reward);
        if (t >= way.steps) correct(t - way.steps, t, over);
      }
      k = to;
    }
    if (way.steps) for (let i = Math.max(0, t - way.steps + 1); i < t; i++) correct(i, t, over);
    spend(60 * t + (way.lambda !== undefined ? 3 * size * t : 2 * t * Math.min(t, way.steps))); watch?.(v, e);
  }
  /** Moves the value of the cell number i of the episode to the rewards up to the moment t and what is expected after it. */
  function correct(i, t, over) { let G = over && t === rewards.length ? 0 : v[cells[t]]; for (let j = t - 1; j >= i; j--) G = rewards[j] + gamma * G; v[cells[i]] += alpha * (G - v[cells[i]]); }
  return { v, cells: cells.slice(), rewards: rewards.slice() };
}
function predicted(P, z, alpha, gamma, way, n, seed = 1) {
  const { world: w, p } = policyOf(P), from = placeIn(w, z);
  part(alpha, 'α'); share(gamma); whole(n, 0, 2000); whole(seed, 1, 100000);
  const [{ v }] = limited(() => predict(P, from, alpha, gamma, way, n, seed)), list = [...v];
  return Object.assign([...list], { table: { world: w, gamma, p, v: list, before: list, sweeps: 0 }, study: { P, from, alpha, gamma, way, n }, about: () => [T`после ${n} эпизодов`] });
}

// ---------- learning to act ----------

const best = (Q, k, u) => { let top = -Infinity, a = 0, same = 0; for (let b = 0; b < 4; b++) { const x = Q[4 * k + b]; if (x > top) { top = x; a = b; same = 1; } else if (x === top && u() * ++same < 1) a = b; } return a; };
const highest = (Q, k) => Math.max(Q[4 * k], Q[4 * k + 1], Q[4 * k + 2], Q[4 * k + 3]);

/** kind: 'mc', 'sarsa', 'expected', 'q'; replay: remembered steps after every real one. returns: sums of rewards without γ. */
/** after: { w, n }, another world of the same size that takes the place of the first one for n more episodes; everything learned stays. */
function control(w, from, kind, { alpha, eps, gamma }, n, seed, replay = 0, after = null) {
  const u = dice(seed), before = n - (after?.n ?? 0); let sim = simulator(w, u); const size = w.w * w.h, Q = new Float64Array(4 * size), N = new Uint32Array(4 * size), returns = new Float64Array(n), lengths = new Uint32Array(n), last = [], memory = [], known = new Map();
  const pick = (k) => (u() < eps ? Math.floor(u() * 4) : best(Q, k, u));
  for (let e = 0; e < n; e++) {
    if (after && e === before) sim = simulator(after.w, u);
    let k = from, a = pick(k), t = 0, over = isEnd(w, k); const trip = [], keep = e === n - 1;
    if (keep) last.push(k);
    while (!over && t < CAP) {
      sim.next(k, a); const { to, reward } = sim; over = sim.over; t++; returns[e] += reward;
      const i = 4 * k + a; let next = over || kind === 'q' ? 0 : pick(to);
      if (kind === 'mc') trip.push(i, reward);
      else {
        const later = over ? 0 : kind === 'sarsa' ? Q[4 * to + next] : kind === 'q' ? highest(Q, to) : (1 - eps) * highest(Q, to) + (eps / 4) * (Q[4 * to] + Q[4 * to + 1] + Q[4 * to + 2] + Q[4 * to + 3]);
        Q[i] += alpha * (reward + gamma * later - Q[i]); N[i]++;
      }
      if (replay) {
        if (!known.has(i)) memory.push(i);
        known.set(i, [to, reward, over]);
        for (let r = 0; r < replay; r++) { const j = memory[Math.floor(u() * memory.length)], [t2, r2, o2] = known.get(j); Q[j] += alpha * (r2 + (o2 ? 0 : gamma * highest(Q, t2)) - Q[j]); }
      }
      if (!over && kind === 'q') next = pick(to); // Q-learning looks at its corrected estimates; Sarsa needs the next move for the correction itself
      if (keep) last.push(to);
      k = to; a = next;
    }
    lengths[e] = t; spend(t * (60 + 45 * replay));
    if (kind === 'mc') { // first visits of the episode, averages of returns; α = 0 means the usual average
      const first = new Map(); for (let j = 0; j < trip.length; j += 2) if (!first.has(trip[j])) first.set(trip[j], j);
      let G = 0; for (let j = trip.length - 2; j >= 0; j -= 2) { G = trip[j + 1] + gamma * G; const i = trip[j]; if (first.get(i) === j) { N[i]++; Q[i] += (alpha || 1 / N[i]) * (G - Q[i]); } }
    }
  }
  return { Q, N, returns, lengths, last };
}
/** Actor and critic with tables: preferences θ with softmax and values V, both corrected by the TD error along traces. alpha: step of the actor, eps: of the critic. */
function actorCritic(w, from, { alpha, eps: critic, gamma, lambda }, n, seed) {
  const u = dice(seed), sim = simulator(w, u), size = w.w * w.h, th = new Float64Array(4 * size), V = new Float64Array(size), zt = new Float64Array(4 * size), zv = new Float64Array(size), returns = new Float64Array(n), lengths = new Uint32Array(n), last = [], p = [0, 0, 0, 0];
  const chances = (k) => { const m = Math.max(th[4 * k], th[4 * k + 1], th[4 * k + 2], th[4 * k + 3]); let s = 0; for (let a = 0; a < 4; a++) s += p[a] = Math.exp(th[4 * k + a] - m); for (let a = 0; a < 4; a++) p[a] /= s; return p; };
  for (let e = 0; e < n; e++) {
    let k = from, t = 0, over = isEnd(w, k); zt.fill(0); zv.fill(0); const keep = e === n - 1; if (keep) last.push(k);
    while (!over && t < CAP) {
      const a = draw(u, chances(k)); sim.next(k, a); const { to, reward } = sim; over = sim.over; t++; returns[e] += reward;
      const miss = reward + (over ? 0 : gamma * V[to]) - V[k], fade = gamma * lambda; if (!(Math.abs(miss) < 1e12)) throw new Error(T`Оценки разошлись, уменьши шаги или λ`);
      for (let i = 0; i < size; i++) zv[i] *= fade; for (let i = 0; i < 4 * size; i++) zt[i] *= fade;
      zv[k] += 1; for (let b = 0; b < 4; b++) zt[4 * k + b] += (b === a ? 1 : 0) - p[b];
      for (let i = 0; i < size; i++) if (zv[i]) V[i] += critic * miss * zv[i];
      for (let i = 0; i < 4 * size; i++) if (zt[i]) th[i] += alpha * miss * zt[i];
      if (keep) last.push(to); k = to;
    }
    lengths[e] = t; spend(t * (80 + 10 * size));
  }
  return { p: Array.from({ length: size }, (_, k) => [...chances(k)]), V, Q: th, returns, lengths, last };
}
function acted(W, z, set, lambda, n, seed = 1) {
  const w = worldOf(W), from = placeIn(w, z), way = { ...settings(set), lambda: part(lambda, 'λ') }, [run] = limited(() => actorCritic(w, from, way, whole(n, 0, 2000), whole(seed, 1, 100000)));
  return Object.assign([...run.V], { school: { w, from, kind: 'actor', way, n, ...run }, about: () => [T`эпизодов ${n}`, n ? T`последний: шагов ${run.lengths[n - 1]}, сумма наград ${show(run.returns[n - 1], 4)}` : ''].filter(Boolean) });
}
function learned(kind, W, z, set, n, seed = 1, replay = 0) {
  const w = worldOf(W), from = placeIn(w, z), way = settings(set);
  whole(n, 0, 2000); whole(seed, 1, 100000); whole(replay, 0, 100);
  const [run] = limited(() => control(w, from, kind, way, n, seed, replay));
  return Object.assign([...run.Q], { school: { w, from, kind, way, n, replay, ...run }, about: () => [T`эпизодов ${n}`, n ? T`последний: шагов ${run.lengths[n - 1]}, сумма наград ${show(run.returns[n - 1], 4)}` : ''].filter(Boolean) });
}
function rebuilt(W1, W2, z, set, replay, n1, n2, seed = 1) {
  const w = worldOf(W1), next = worldOf(W2), from = placeIn(w, z), way = settings(set), n = whole(n1, 1, 1000) + whole(n2, 0, 1000), after = { w: next, n: n2 };
  if (w.w !== next.w || w.h !== next.h) throw new Error(T`Оба мира должны быть одного размера`);
  const [run] = limited(() => control(w, from, 'q', way, n, whole(seed, 1, 100000), whole(replay, 0, 100), after));
  return Object.assign([...run.Q], { school: { w: n2 ? next : w, first: w, after, from, kind: 'q', way, n, replay, ...run }, about: () => [T`эпизодов ${n1} и ещё ${n2} после перестройки`] });
}
export const schoolOf = (S) => { if (!S?.school) throw new Error(T`Нужно обучение: S = qlearn(W, (1, 1), (0.5, 0.1, 0.9), 100)`); return S.school; };
const policyBy = ({ w, Q, p: own }) => { if (own) return Object.assign(own.map((row) => row.indexOf(Math.max(...row))), { policy: { world: w, p: own }, about: () => [T`вероятности ходов, как их выучил актёр`] }); const p = Array.from({ length: w.w * w.h }, (_, k) => { const q = [0, 1, 2, 3].map((a) => Q[4 * k + a]), top = Math.max(...q), is = q.map((x) => +(x > top - 1e-12)), n = is.reduce((a, b) => a + b); return is.map((x) => x / n); }); return Object.assign(p.map((row) => row.indexOf(Math.max(...row))), { policy: { world: w, p }, about: () => [T`лучшие ходы по выученному`] }); };
const tableBy = ({ w, Q, way, V }) => { const v = V ? [...V] : Array.from({ length: w.w * w.h }, (_, k) => (isEnd(w, k) || w.walls.has(k) ? 0 : highest(Q, k))); return Object.assign([...v], { table: { world: w, gamma: way.gamma, p: null, v, before: v, sweeps: 0 }, about: () => [T`лучшая из четырёх оценок в каждой клетке`] }); };

// ---------- episodes of another policy ----------

/** n episodes of B from z; every return of theirs with the weight that turns it into evidence about P. */
function records(P, B, z, gamma, n, seed) {
  const { world: w, p } = policyOf(P), { world: other, p: b } = policyOf(B), from = placeIn(w, z), u = dice(seed), sim = simulator(w, u);
  if (w.w !== other.w || w.h !== other.h) throw new Error(T`Обе стратегии должны жить в одном мире`);
  return Array.from({ length: n }, () => { let k = from, G = 0, weight = 1, now = 1, over = isEnd(w, k), t = 0; while (!over && t++ < CAP) { const a = draw(u, b[k]); weight *= p[k][a] / b[k][a]; sim.next(k, a); G += now * sim.reward; now *= gamma; k = sim.to; over = sim.over; } return [weight, G]; });
}

const kept = new Map();
const remember = (key, make) => { if (!kept.has(key)) { if (kept.size > KEEP) kept.clear(); kept.set(key, make()); } return kept.get(key); };
const nameOf = (w) => JSON.stringify([w.w, w.h, [...w.walls], [...w.cells], w.step, w.slip, w.plus, w.lure]);
/** The curve of a figure `study`: mean sum of rewards by episodes, or the error of the values of a policy. curve.runs: over how many runs. */
function curveOf({ S, V }) {
  if (S) { const { first, w = first, from, kind, way, n, replay, after } = { ...S, ...(S.first && { w: S.first }) }; return remember(`c${hurried()}${nameOf(w)}${from}${kind}${JSON.stringify(way)}${n}/${replay}${after ? nameOf(after.w) + after.n : ''}`, () => { const sum = new Float64Array(n); return smooth(sum, repeat(MANY, FEW, (s) => (kind === 'actor' ? actorCritic(w, from, way, n, s) : control(w, from, kind, way, n, s, replay, after)).returns.forEach((x, e) => { sum[e] += x; }))); }); }
  const { P, from, alpha, gamma, way, n } = V.study, { world: w, p } = policyOf(P);
  return remember(`p${hurried()}${nameOf(w)}${JSON.stringify([p, from, alpha, gamma, way.lambda ?? String(way.steps), n])}`, () => {
    const right = exact(w, p, gamma), list = right.flatMap((_, k) => (w.walls.has(k) || isEnd(w, k) ? [] : [k])), sum = new Float64Array(n);
    return smooth(sum, repeat(MANY, FEW, (s) => predict(P, from, alpha, gamma, way, n, s, (v, e) => { let q = 0; for (const k of list) q += (v[k] - right[k]) ** 2; sum[e - 1] += Math.sqrt(q / list.length); })));
  });
}
function exact(w, p, gamma) { // plain sweeps: worth() without its wrapping
  let v = new Array(w.w * w.h).fill(0);
  const list = v.flatMap((_, k) => (w.walls.has(k) || isEnd(w, k) ? [] : [[k, [0, 1, 2, 3].filter((a) => p[k][a]).map((a) => [p[k][a], outcomes(w, k, a)])]]));
  for (let i = 0, gap = 1; i < 5000 && gap > 1e-9; i++) { gap = 0; const next = v.slice(); for (const [k, moves] of list) { let x = 0; for (const [chance, all] of moves) for (const o of all) x += chance * o.p * (o.r + (o.end ? 0 : gamma * v[o.to])); gap = Math.max(gap, Math.abs(x - v[k])); next[k] = x; } v = next; }
  return v;
}
const smooth = (sum, runs) => { const n = sum.length, block = Math.max(1, Math.round(n / 80)), line = []; for (let t = 0; t < n; t += block) { const some = sum.slice(t, t + block); line.push([t + (some.length + 1) / 2, some.reduce((a, b) => a + b) / some.length / runs]); } return Object.assign(line, { runs }); };

export const SCHOOL = {
  mix: { args: 2, f: (W, chances) => { const w = worldOf(W); if (!isVector(chances) || chances.length !== 4 || chances.some((x) => !(x >= 0)) || Math.abs(chances.reduce((a, b) => a + b) - 1) > 1e-9) throw new Error(T`Нужны вероятности четырёх ходов с суммой 1: (0.5, 0, 0.5, 0)`); return Object.assign(new Array(w.w * w.h).fill(chances.indexOf(Math.max(...chances))), { policy: { world: w, p: Array.from({ length: w.w * w.h }, () => [...chances]) }, about: () => [T`одни и те же вероятности во всех клетках`] }); } },
  soft: { args: 2, f: (P, e) => { const { world: w, p } = policyOf(P); part(e, 'ε'); const q = p.map((row) => row.map((x) => (1 - e) * x + e / 4)); return Object.assign([...P], { policy: { world: w, p: q }, about: () => [T`та же стратегия, но с вероятностью ${show(e)} ход наугад`] }); } },
  jump: { args: 3, f: (z, r, back) => { if (![z, back].every((x) => isVector(x) && x.length === 2)) throw new Error(T`Нужны клетка, награда и клетка, куда вернёт: jump((2, 1), -100, (1, 1))`); return [...z, number(r), ...back]; } },
  mcvalues: { args: [5, 6], f: (P, z, a, g, n, k) => predicted(P, z, a, g, { steps: Infinity }, n, k) },
  tdvalues: { args: [5, 6], f: (P, z, a, g, n, k) => predicted(P, z, a, g, { steps: 1 }, n, k) },
  stepvalues: { args: [6, 7], f: (P, z, a, g, m, n, k) => predicted(P, z, a, g, { steps: whole(m, 1, 400) }, n, k) },
  tracevalues: { args: [6, 7], f: (P, z, a, g, l, n, k) => predicted(P, z, a, g, { lambda: part(l, 'λ') }, n, k) },
  montecarlo: { args: [4, 5], f: (W, z, set, n, k) => learned('mc', W, z, set, n, k) },
  sarsa: { args: [4, 5], f: (W, z, set, n, k) => learned('sarsa', W, z, set, n, k) },
  expected: { args: [4, 5], f: (W, z, set, n, k) => learned('expected', W, z, set, n, k) },
  qlearn: { args: [4, 5], f: (W, z, set, n, k) => learned('q', W, z, set, n, k) },
  dyna: { args: [5, 6], f: (W, z, set, m, n, k) => learned('q', W, z, set, n, k, m) },
  rebuilt: { args: [7, 8], f: rebuilt },
  actor: { args: [5, 6], f: acted },
  either: { args: 3, f: (k, A, B) => { schoolOf(A); schoolOf(B); return whole(k, 1, 2) === 1 ? A : B; } },
  best: { args: 1, f: (S) => tableBy(schoolOf(S)) },
  moves: { args: 1, f: (S) => policyBy(schoolOf(S)) },
  action: { args: 3, f: (S, z, a) => { const { w, Q } = schoolOf(S); return Q[4 * placeIn(w, z) + whole(a, 0, 3)]; } },
};

export const SCHOOL_SHAPES = {
  study: { // the trail of the last episode, and a curve on the tab "Learning"
    args: 1, color: orange, fixed: true,
    make([X]) { if (X?.study) return { V: { ...tableOf(X), study: X.study } }; return { S: schoolOf(X) }; },
    describe: ({ S, V }) => { const line = curveOf({ S, V }), end = line.at(-1)?.[1] ?? 0; return [S ? T`сумма наград за последние эпизоды ${show(end, 4)}, среднее, запусков ${line.runs}` : T`средняя ошибка ${show(end, 3)}, запусков ${line.runs}`]; },
    over(plane, { S }, { s, nth }) {
      if (!S?.last.length || nth) return;
      const line = S.last.slice(0, 1 + Math.round(s * (S.last.length - 1))).map((k) => { const [x, y] = cellOf(S.w, k); return [x, y - 0.3]; });
      plane.line(line, { color: orange(), width: 3, alpha: 0.85 }); plane.dot(line.at(-1), 7, colors.ink);
    },
  },
  evidence: { // episodes of B as evidence about P: every point is weight × return, lines are the two averages
    args: [5, 6], fixed: true, color: blue,
    make([P, B, z, gamma, n, k = 1]) { const list = records(P, B, z, share(gamma), whole(n, 1, 2000), whole(k, 1, 100000)); return { list, right: exact(policyOf(P).world, policyOf(P).p, gamma)[placeIn(policyOf(P).world, z)] }; },
    describe({ list, right }) { const W = list.reduce((s, [r]) => s + r, 0), sum = list.reduce((s, [r, G]) => s + r * G, 0); return [T`точное значение ${show(right, 4)}`, T`простое среднее ${show(sum / list.length, 4)}, с делением на сумму весов ${W ? show(sum / W, 4) : '—'}`, T`наибольший вес ${show(Math.max(...list.map(([r]) => r)), 4)}`]; },
    draw(plane, { list, right }) {
      const plain = [], ratio = []; let sum = 0, W = 0;
      list.forEach(([r, G], k) => { sum += r * G; W += r; plain.push([k + 1, sum / (k + 1)]); ratio.push(W ? [k + 1, sum / W] : null); });
      plane.line([[0, right], [list.length + 1, right]], { color: colors.ink, width: 1.4, dash: [5, 4] });
      list.forEach(([r, G], k) => plane.dot([k + 1, r * G], list.length > 200 ? 2 : 3, orange(), null));
      plane.line(plain, { color: blue(), width: 3 }); plane.line(ratio, { color: blue(), width: 2.2, dash: [8, 6] });
    },
  },
};

export const learnPanel = {
  label: 'Обучение', title: 'Что получалось от эпизода к эпизоду, среднее по многим запускам', when: (items) => ofType(items, 'study').length > 0,
  draw(plane, { items }) {
    const all = ofType(items, 'study');
    if (!all.length) return { empty: T`Напиши study(qlearn(W, (1, 1), (0.5, 0.1, 0.9), 100)), и здесь появится кривая.` };
    const same = all.filter((it) => Boolean(it.S) === Boolean(all[0].S)), lines = same.map(curveOf).filter((l) => l.length);
    if (!lines.length) return { empty: T`Эпизодов ещё не было.` };
    const n = Math.max(...lines.map((l) => l.at(-1)[0])) + 1, tail = lines.flatMap((l) => l.map((z) => z[1])).sort((a, b) => a - b), errors = !all[0].S;
    const low = errors ? 0 : tail[Math.floor(tail.length * 0.06)], high = tail.at(-1); // the first episodes may be so bad that nothing else would be seen
    fit(plane, -0.02 * n, 1.02 * n, Math.min(0, low), Math.max(errors ? 1e-3 : 0, high));
    plane.axes();
    lines.forEach((l, k) => plane.line(l, { color: orange(), width: 2.6, dash: [[], [9, 6], [2, 6]][k % 3] }));
    const ends = lines.map((l) => brief(l.at(-1)[1])).join(T` и `);
    return { title: errors ? T`Ошибка ценностей к концу: ${ends}, запусков ${lines[0].runs}` : T`Сумма наград за эпизод к концу: ${ends}, запусков ${lines[0].runs}` };
  },
};
