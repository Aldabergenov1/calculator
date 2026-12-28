// One qubit. A state is a point of the ball of radius 1: on the sphere it is known exactly, inside it is a mixture, in the centre nothing is known.
// The matrix of the state (x, y, z) is (1 + z, x − iy; x + iy, 1 − z) / 2, so everything about the qubit is a formula in x, y, z.
import { T } from '../../engine/i18n.js';
import { isVector, matrix, number, show } from '../../engine/values.js';
import { H, entropy } from '../bits/law.js';

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const size = (a) => Math.hypot(...a);
/** Three numbers no further than 1 from the centre; two digits typed by hand may stick out a little. */
export function stateOf(r) {
  if (!isVector(r) || r.length !== 3) throw new Error(T`Нужно состояние кубита: ket(60deg) или три координаты (0.5, 0, 0.5)`);
  const n = size(r);
  if (n > 1.011) throw new Error(T`Состояние лежит в шаре радиуса 1, а здесь длина ${show(n, 4)}`);
  return n > 1 ? r.map((x) => x / n) : r;
}
export function axisOf(d) {
  if (!isVector(d) || d.length !== 3 || size(d) < 1e-9) throw new Error(T`Нужно направление: ket(60deg) или (1, 0, 1)`);
  const n = size(d); return d.map((x) => x / n);
}
export const ket = (t, f = 0) => [Math.sin(number(t)) * Math.cos(number(f)), Math.sin(t) * Math.sin(f), Math.cos(t)];
/** The probability of "yes" when the state a is asked whether it points along d. */
export const chance = (a, d) => Math.max(0, Math.min(1, (1 + dot(stateOf(a), axisOf(d))) / 2));
export const eigen = (r) => { const n = Math.min(1, size(stateOf(r))); return [(1 + n) / 2, (1 - n) / 2]; };
/** Von Neumann's entropy in bits. */
export const S = (r) => entropy(eigen(r));
export function rho(r) {
  const [x, y, z] = stateOf(r);
  if (Math.abs(y) > 1e-9) throw new Error(T`У этого состояния матрица с мнимыми числами, она написана под строкой state`);
  return matrix([[(1 + z) / 2, x / 2], [x / 2, (1 - z) / 2]]);
}
/** The matrix as text; the numbers off the diagonal may be complex. */
export function written(r) {
  const [x, y, z] = r, n = (v) => show(Math.abs(v) < 5e-5 ? 0 : v, 3), im = Math.abs(y) < 5e-5 ? '' : `${n(Math.abs(y) / 2)}i`;
  const side = (sign) => (!im ? n(x / 2) : Math.abs(x) < 5e-5 ? `${sign * y < 0 ? '−' : ''}${im}` : `${n(x / 2)} ${sign * y < 0 ? '−' : '+'} ${im}`);
  return `[${n((1 + z) / 2)}, ${side(-1)}; ${side(1)}, ${n((1 - z) / 2)}]`;
}
export const share = (p) => { if (!(number(p) >= 0 && p <= 1)) throw new Error(T`Вероятность лежит от 0 до 1`); return p; };
/** a with the probability p, otherwise b: a point of the segment between them. */
export const blend = (p, a, b) => { share(p); const [u, v] = [stateOf(a), stateOf(b)]; return u.map((x, k) => p * x + (1 - p) * v[k]); };

/** What one qubit can bring when a is sent with the probability p and b otherwise: Holevo's bound, one measurement along d, the best measurement. */
export const chi = (p, a, b) => Math.max(0, S(blend(p, a, b)) - p * S(a) - (1 - p) * S(b));
export function gain(p, a, b, d) { const [ya, yb] = [chance(a, d), chance(b, d)]; return Math.max(0, H(share(p) * ya + (1 - p) * yb) - p * H(ya) - (1 - p) * H(yb)); }
export function sharpest(p, a, b) { // the best direction lies in the plane of the two states
  const u = size(a) > 1e-9 ? axisOf(a) : [0, 0, 1], rest = b.map((x, k) => x - dot(b, u) * u[k]), other = [u[1], u[2], u[0]].map((x, k, w) => x - dot(w, u) * u[k]), v = axisOf(size(rest) > 1e-9 ? rest : size(other) > 1e-9 ? other : [u[2], -u[2], u[1] - u[0]]);
  const at = (t) => u.map((x, k) => Math.cos(t) * x + Math.sin(t) * v[k]), worth = (t) => gain(p, a, b, at(t));
  let best = 0, step = Math.PI / 90; for (let k = 1; k < 90; k++) if (worth(k * step) > worth(best) + 1e-12) best = k * step;
  while (step > 1e-7) { step /= 2; for (const t of [best - step, best + step]) if (worth(t) > worth(best)) best = t; }
  return at(best);
}
export const reach = (p, a, b) => gain(p, a, b, sharpest(p, stateOf(a), stateOf(b)));
