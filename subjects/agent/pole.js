// A pole on a cart: networks trained beforehand play it here, and the results of many trainings are drawn as fans of curves.
// The networks and the curves come from tools/pole-export.mjs of the course, two bytes for a weight.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isVector, number, show } from '../../engine/values.js';
import { blue, orange } from './grid.js';
import { NETS, RUNS } from './data-pole.js';
import { outputs, unpack } from './net.js';
import { dice, fit } from './trip.js';
import { whole } from './world.js';

const LONG = 500, DT = 0.02;
/** One step of the pole, the usual constants: cart 1 kg, pole 0.1 kg and 1 m, force 10 N, Euler steps of 0.02 s. */
export function sway([x, dx, q, dq], F) {
  const c = Math.cos(q), s = Math.sin(q), common = (F + 0.05 * dq * dq * s) / 1.1, ddq = (9.8 * s - c * common) / (0.5 * (4 / 3 - (0.1 * c * c) / 1.1)), ddx = common - (0.05 * ddq * c) / 1.1;
  return [x + DT * dx, dx + DT * ddx, q + DT * dq, dq + DT * ddq];
}
const fallen = ([x, , q]) => Math.abs(x) > 2.4 || Math.abs(q) > (12 * Math.PI) / 180;

const opened = new Map();
/** A snapshot of 4–32–32–2. */
function netOf(kind, j) { const key = `${kind}${j}`; if (!opened.has(key)) opened.set(key, unpack(NETS[kind][j - 1], [4, 32, 32, 2])); return opened.get(key); }
const see = (s) => [s[0], s[1] / 2, s[2] * 5, s[3] / 2];

const pilot = (kind, j, name) => Object.assign([j], { pilot: { force: (s) => { const q = outputs(netOf(kind, j), see(s)); return q[1] > q[0] ? 10 : -10; }, worth: (s) => outputs(netOf(kind, j), see(s)) }, about: () => [name] });
const pilotOf = (X) => { if (!X?.pilot) throw new Error(T`Нужен тот, кто держит шест: dqn(8), ppo(4) или rule((0, 1, 20, 4))`); return X.pilot; };

/** The whole game from the start number k; at the step 50 the cart gets a push. */
function game(X, shove, k) {
  const { force } = pilotOf(X), u = dice(whole(k, 1, 100000)); if (!(Math.abs(number(shove)) <= 20)) throw new Error(T`Толчок от −20 до 20`);
  let s = [0, 0, 0, 0].map(() => 0.1 * u() - 0.05); const all = [s];
  while (all.length <= LONG && !fallen(s)) { if (all.length === 50) s = [s[0], s[1], s[2], s[3] + shove / 10]; s = sway(s, force(s)); all.push(s); }
  return all;
}

const variant = (kind, i) => { const all = RUNS[kind]; return Object.assign([i], { fan: all.list[whole(i, 1, all.list.length) - 1], each: all.each, about: () => [T`${all.list[i - 1].length} запусков с разной удачей`] }); };

export const POLE = {
  dqn: { args: 1, f: (j) => pilot('dqn', whole(j, 1, NETS.dqn.length), T`сеть DQN, остановка обучения ${j}`) },
  ppo: { args: 1, f: (j) => pilot('ppo', whole(j, 1, NETS.ppo.length), T`сеть PPO, остановка обучения ${j}`) },
  rule: { args: 1, f: (w) => { if (!isVector(w) || w.length !== 4) throw new Error(T`Нужны четыре веса: положение, скорость, угол, скорость угла`); return Object.assign([...w], { pilot: { force: (s) => (w.reduce((q, x, i) => q + x * s[i], 0) > 0 ? 10 : -10) }, about: () => [T`толкать вправо, если сумма с весами больше нуля`] }); } },
  held: { args: [1, 3], f: (X, shove = 0, k = 1) => game(X, shove, k).length - 1 },
  dqnruns: { args: 1, f: (i) => variant('dqn', i) },
  pporuns: { args: 1, f: (i) => variant('ppo', i) },
  average: { args: 1, f: (R) => { if (!R?.fan) throw new Error(T`Нужны запуски: dqnruns(1) или pporuns(1)`); const half = R.fan.map((l) => l.slice(l.length / 2)).flat(); return half.reduce((a, b) => a + b, 0) / half.length; } },
};

export const POLE_SHAPES = {
  pole: { // the game up to the moment s
    args: [1, 3], fixed: true, color: () => colors.ink,
    make([X, shove = 0, k = 1]) { const all = game(X, shove, k); return { all, worth: X.pilot.worth ? all.map((s) => Math.max(...X.pilot.worth(s))) : null }; },
    describe: ({ all }) => [all.length > LONG ? T`продержался все ${LONG} шагов` : T`упал на шаге ${all.length - 1}`],
    draw(plane, { all }, { s }) {
      const now = all[Math.round(s * (all.length - 1))], [x, , q] = now, H = 0.32, wheel = 0.09, top = [x + 1.35 * Math.sin(q), H + 1.35 * Math.cos(q)];
      plane.line([[-3, 0], [3, 0]], { color: colors.axis, width: 2 });
      for (const e of [-2.4, 2.4]) plane.line([[e, -0.12], [e, 0.4]], { color: orange(), width: 3 });
      plane.line([[x - 0.32, 0.12], [x + 0.32, 0.12], [x + 0.32, H], [x - 0.32, H]], { color: colors.ink, width: 2, closed: true, fill: colors.grid });
      for (const e of [-0.2, 0.2]) plane.dot([x + e, wheel], wheel / plane.view.scale, colors.paper, colors.ink, 2);
      for (const e of [-1, 1]) { const a = (12 * Math.PI * e) / 180; plane.line([[x, H], [x + 1.45 * Math.sin(a), H + 1.45 * Math.cos(a)]], { color: orange(), width: 1.2, dash: [4, 5] }); }
      plane.line([[x, H], top], { color: blue(), width: 7 }); plane.dot([x, H], 4.5, colors.ink);
    },
  },
  fan: { // every run is a thin line, the mean is a thick one
    args: 1, fixed: true, color: orange,
    make([R]) { if (!R?.fan) throw new Error(T`Нужны запуски: dqnruns(1) или pporuns(1)`); return { list: R.fan, each: R.each, first: R.first ?? 1 }; }, // first: 0 if the first exam came before any learning
    describe: ({ list }) => { const half = list.map((l) => l.slice(l.length / 2)).map((l) => l.reduce((a, b) => a + b, 0) / l.length); return [T`вторая половина обучения: в среднем ${show(half.reduce((a, b) => a + b, 0) / half.length, 3)}, от ${show(Math.min(...half), 3)} до ${show(Math.max(...half), 3)}`]; },
    draw(plane, { list, each, first }, { nth }) {
      const color = nth ? blue() : orange(), at = (l) => l.map((y, k) => [(k + first) * each, y]);
      for (const l of list) plane.line(at(l), { color, width: 1, alpha: 0.4 });
      plane.line(at(list[0].map((_, k) => list.reduce((s, l) => s + l[k], 0) / list.length)), { color, width: 4 });
    },
  },
};
export const polePanel = {
  label: 'Угол шеста', title: 'Угол шеста в градусах от шага к шагу; на ±12° игра кончается', when: (items) => ofType(items, 'pole').length > 0,
  draw(plane, { items, s }) {
    const [shape] = ofType(items, 'pole'); if (!shape) return { empty: T`Напиши pole(dqn(8)), и здесь появится угол шеста.` };
    const { all } = shape, line = all.map((z, k) => [k, (z[2] * 180) / Math.PI]), n = Math.max(60, all.length);
    fit(plane, -0.02 * n, 1.02 * n, -13, 13); plane.axes();
    for (const e of [-12, 12]) plane.line([[0, e], [n, e]], { color: orange(), width: 1.6, dash: [5, 4] });
    plane.line(line, { color: blue(), width: 2.4 }); const k = Math.round(s * (all.length - 1)); plane.dot(line[k], 6, colors.ink);
    return { title: all.length > LONG ? T`Продержался ${LONG} шагов, это десять секунд` : T`Упал на шаге ${all.length - 1}` };
  },
};
