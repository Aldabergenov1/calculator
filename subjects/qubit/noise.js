// A channel moves every state of the ball: it presses the ball into an ellipsoid. It is written as [kx, 0, 0, cx; 0, ky, 0, cy; 0, 0, kz, cz]: half-axes and the centre.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, matrix, show } from '../../engine/values.js';
import { seedOf } from '../chance/trials.js';
import { needed, put } from '../bits/columns.js';
import { H } from '../bits/law.js';
import { memo, randoms } from '../channel/noise.js';
import { CAT, pane } from '../channel/picture.js';
import { arrow, ball, first } from './ball.js';
import { S, axisOf, chance, share, size, stateOf } from './states.js';

const press = (k, c = [0, 0, 0]) => matrix(k.map((x, i) => [0, 1, 2].map((j) => (i === j ? x : 0)).concat(c[i])));
/** With the probability p the state is replaced by the centre of the ball. */
export const depolar = (p) => { share(p); return press([1 - p, 1 - p, 1 - p]); };
/** With the probability p the sign of |1⟩ is lost: a turn by 180° around z. */
export const dephase = (p) => { share(p); return press([1 - 2 * p, 1 - 2 * p, 1]); };
/** |1⟩ falls to |0⟩ with the probability p. */
export const damp = (p) => { share(p); return press([Math.sqrt(1 - p), Math.sqrt(1 - p), 1 - p], [0, 0, p]); };

function partsOf(C) {
  if (!isMatrix(C) || C.m.length !== 3 || C.m[0].length !== 4 || C.m.some((row, i) => row.some((x, j) => j < 3 && i !== j && Math.abs(x) > 1e-12))) throw new Error(T`Нужен канал: depolar(0.2), dephase(0.2) или damp(0.2)`);
  return { k: C.m.map((row, i) => row[i]), c: C.m.map((row) => row[3]) };
}
export const pass = (C, a) => { const { k, c } = partsOf(C); return stateOf(a).map((x, i) => k[i] * x + c[i]); };
/**
 * Bits that one use of the channel carries when every qubit is sent on its own: the greatest Holevo quantity of what comes out.
 * If the centre stays, two opposite states along the longest half-axis are best. If it moves along z, two states of the same height z are tried, and the two poles.
 */
export function capacity(C) {
  const { k, c } = partsOf(C), long = Math.min(1, Math.max(...k.map(Math.abs)));
  if (size(c) < 1e-12) return 1 - H((1 - long) / 2);
  if (Math.hypot(c[0], c[1]) > 1e-12) throw new Error(T`Нужен канал: depolar(0.2), dephase(0.2) или damp(0.2)`);
  const side = Math.max(Math.abs(k[0]), Math.abs(k[1])), up = (z) => k[2] * z + c[2], level = (z) => S([0, 0, up(z)]) - S([side * Math.sqrt(Math.max(0, 1 - z * z)), 0, up(z)]), ends = [1, -1].map((z) => S([0, 0, up(z)])), poles = (z) => S([0, 0, up(z)]) - ((1 + z) / 2) * ends[0] - ((1 - z) / 2) * ends[1];
  const most = (f) => { let a = -1, b = 1; for (let n = 0; n < 60; n++) { const u = a + (b - a) / 3, v = b - (b - a) / 3; if (f(u) < f(v)) a = u; else b = v; } return f((a + b) / 2); };
  return Math.max(0, most(level), most(poles));
}

export const through = { // through(C) or through(C, a): the ball of states after the channel and where the state a has gone
  args: [1, 2], color: needed,
  make([C, a]) { return { ...partsOf(C), a: a && stateOf(a), out: a && pass(C, a), C: capacity(C) }; },
  describe: ({ k, c, C, out }) => [T`полуоси: ${show(k, 3)}${size(c) > 1e-9 ? T`, центр: ${show(c, 3)}` : ''}`, T`пропускная способность: ${show(C, 4)} бит на кубит`, ...(out ? [T`состояние на выходе: ${show(out, 3)}, S = ${show(S(out), 4)}`] : [])],
  draw(plane, { k, c, a }, { turn, s }) {
    const now = k.map((x) => 1 + s * (x - 1)), at = c.map((x) => s * x);
    ball(plane, turn, { k: now, c: at, color: needed(), fill: needed(), alpha: 0.22, width: 1.6 });
    if (a) { arrow(plane, turn, a, colors.label, { width: 2 }); arrow(plane, turn, a.map((x, i) => now[i] * x + at[i]), first()); }
  },
};

const seen = memo((white, black, seed) => { const u = randoms(seed, 'qubits', CAT.length); return CAT.map((b, k) => +(u[k] >= (b ? black : white))); });
const wrong = (bits) => bits.reduce((n, b, k) => n + (b !== CAT[k]), 0) / bits.length;
export const read = { // read(a, b, d): dots of the background are sent as a, dots of the cat as b, every qubit is measured along d: yes is read as background
  args: 3, color: needed, make([a, b, d]) { return { white: chance(a, axisOf(d)), black: chance(b, d) }; },
  describe: ({ white, black }, item, scene, options) => [T`неверных точек: ${show(100 * wrong(seen(white, black, seedOf(options))), 3)} %`, T`точка фона прочитана верно с вероятностью ${show(white, 4)}, точка кота ${show(1 - black, 4)}`],
  draw(plane, { white, black }, { options, s }) {
    pane(plane, CAT, 0); pane(plane, seen(white, black, seedOf(options)), 1.12, s);
    [T`послано`, T`прочитано`].forEach((text, k) => put(plane, text, [0.5 + 1.12 * k, -14 * plane.view.scale], Infinity, colors.label, 15));
  },
};
