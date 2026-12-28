// Channels and sources of real numbers: points with a cloud of noise around them, a bell cut into a few steps.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { seedOf } from '../chance/trials.js';
import { extra, needed, put } from '../bits/columns.js';
import { whole } from '../bits/law.js';
import { memo, normals, randoms } from './noise.js';

/** Points of a square grid m by m with the mean power 1 for the two coordinates together. */
export function grid(m) { const step = Math.sqrt(6 / (m * m - 1)); return Array.from({ length: m * m }, (_, k) => [((k % m) - (m - 1) / 2) * step, (Math.floor(k / m) - (m - 1) / 2) * step]); }
const SHOTS = 1500;
const shots = memo((m, s, seed) => {
  const points = grid(m), step = Math.sqrt(6 / (m * m - 1)), which = randoms(seed, 'point', SHOTS), g = normals(seed, 'air', 2 * SHOTS), near = (x) => Math.max(0, Math.min(m - 1, Math.round(x / step + (m - 1) / 2)));
  return Array.from({ length: SHOTS }, (_, k) => { const i = Math.floor(which[k] * m * m), z = [points[i][0] + s * g[2 * k], points[i][1] + s * g[2 * k + 1]]; return { z, ok: near(z[0]) + m * near(z[1]) === i }; });
});
export const stars = { // stars(m, s): m by m signals with the mean power 1, the noise has the deviation s along each axis
  args: 2, color: needed,
  make([m, s]) { whole(2, 16, m); if (!(number(s) >= 0.001 && s <= 3)) throw new Error(T`Отклонение шума от 0.001 до 3`); return { m, s, C: Math.log2(1 + 1 / (2 * s * s)) }; },
  describe({ m, s, C }, item, scene, options) { const all = shots(m, s, seedOf(options)); return [T`бит в сигнале: ${show(2 * Math.log2(m), 4)}, предел: ${show(C, 4)}`, T`ошибок: ${show((100 * all.filter((x) => !x.ok).length) / SHOTS, 3)} %`]; },
  draw(plane, { m, s }, { options, s: moment }) {
    const all = shots(m, s, seedOf(options)), got = Math.round(SHOTS * moment), step = Math.sqrt(6 / (m * m - 1)), edge = (m / 2) * step, { ctx } = plane;
    for (let k = 1; k < m; k++) { const x = (k - m / 2) * step; plane.line([[x, -edge], [x, edge]], { color: colors.grid, width: 1.5 }); plane.line([[-edge, x], [edge, x]], { color: colors.grid, width: 1.5 }); }
    for (const [ok, color] of [[true, needed()], [false, extra()]]) { ctx.beginPath(); for (let k = 0; k < got; k++) if (all[k].ok === ok) { const [x, y] = plane.px(all[k].z); ctx.moveTo(x + 1.8, y); ctx.arc(x, y, 1.8, 0, 7); } ctx.fillStyle = color; ctx.globalAlpha = 0.65; ctx.fill(); ctx.globalAlpha = 1; }
    for (const z of grid(m)) plane.dot(z, m > 8 ? 2.5 : 4);
  },
};

const phi = (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
/** Area of the bell to the left of x, to ten digits. */
export function under(x) { if (x === Infinity) return 1; if (x === -Infinity) return 0; let sum = x, term = x; if (Math.abs(x) > 7) return x > 0 ? 1 : 0; for (let k = 1; k < 200 && Math.abs(term) > 1e-16; k++) { term *= (x * x) / (2 * k + 1); sum += term; } return 0.5 + sum * phi(x); }
/** The best k steps for a normal number with the deviation 1: borders, values and the mean square of the error (Lloyd's way: a value is the mean of its piece, a border is halfway). */
export const lloyd = memo((k) => {
  let v = Array.from({ length: k }, (_, j) => (k === 1 ? 0 : -2 + (4 * j) / (k - 1))), b = [];
  for (let step = 0; step < 3000; step++) {
    b = [-Infinity, ...v.slice(1).map((x, j) => (x + v[j]) / 2), Infinity];
    const next = v.map((_, j) => { const mass = under(b[j + 1]) - under(b[j]), d = (x) => (Number.isFinite(x) ? phi(x) : 0); return (d(b[j]) - d(b[j + 1])) / mass; }), move = Math.max(...next.map((x, j) => Math.abs(x - v[j]))); v = next;
    if (move < 1e-12) break;
  }
  const D = 1 - v.reduce((s, x, j) => s + x * x * (under(b[j + 1]) - under(b[j])), 0);
  return { v, b, D };
});
export const distortion = (k) => lloyd(whole(1, 64, k)).D;
export const quantize = { // quantize(k): a normal number is told by one of k values
  args: 1, color: needed, make: ([k]) => ({ k: whole(1, 64, k), ...lloyd(whole(1, 64, k)) }),
  describe: ({ k, D }) => [T`бит: ${show(Math.log2(k), 4)}, средний квадрат ошибки: ${show(D, 4)}`, T`предел при стольких битах: ${show(1 / k ** 2, 4)}`],
  draw(plane, { v, b }) {
    const [x0, x1] = plane.bounds;
    v.forEach((x, j) => { const from = Math.max(x0, b[j]), to = Math.min(x1, b[j + 1]); if (to <= from) return; const line = Array.from({ length: 31 }, (_, i) => { const u = from + ((to - from) * i) / 30; return [u, phi(u)]; }); plane.line([[from, 0], ...line, [to, 0]], { closed: true, fill: j % 2 ? extra() : needed(), alpha: 0.3, width: 0 }); });
    plane.line(Array.from({ length: 241 }, (_, i) => { const u = x0 + ((x1 - x0) * i) / 240; return [u, phi(u)]; }), { width: 2 });
    b.filter(Number.isFinite).forEach((x) => plane.line([[x, 0], [x, phi(x)]], { width: 1.5 }));
    v.forEach((x) => plane.dot([x, 0], v.length > 20 ? 3 : 5, needed()));
    if (v.length <= 8) v.forEach((x) => put(plane, show(x, 3), [x, -18 * plane.scaleY], Infinity, colors.label, 14));
  },
};
