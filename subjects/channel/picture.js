// A picture of black and white dots goes through a channel. Black and white are what is right, orange is what has come out wrong.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { seedOf } from '../chance/trials.js';
import { box, extra, needed, put } from '../bits/columns.js';
import { whole } from '../bits/law.js';
import { decode, encode } from './codes.js';
import { memo, randoms } from './noise.js';

export const N = 64;
/** The cat: 1 is a black dot. */
export const CAT = (() => {
  const inside = (x, y, a, b, r, q = r) => ((x - a) / r) ** 2 + ((y - b) / q) ** 2 <= 1, side = (x, y, a, b, c, d) => (c - a) * (y - b) - (d - b) * (x - a);
  const ear = (x, y) => { const u = Math.abs(x - 32); return side(u, y, 9, 20, 24, 5) >= 0 && side(u, y, 24, 5, 25, 32) >= 0 && u > 7 && y < 34; };
  return Uint8Array.from({ length: N * N }, (_, k) => {
    const x = (k % N) + 0.5, y = Math.floor(k / N) + 0.5, u = Math.abs(x - 32);
    if (inside(u, y, 11, 33, 5, 6)) return +inside(u, y, 11, 33, 1.7, 4.6); // eyes
    if (inside(x, y, 32, 43, 3.4, 2.3)) return 0;
    if (y > 45 && y < 51 && Math.abs(Math.hypot(u - 4.5, y - 45.5) - 4) < 0.8) return 0;
    for (const [a, b] of [[41, 0.05], [44.5, 0.2]]) if (u > 14 && u < 30 && Math.abs(y - a - b * (u - 14)) < 0.55) return +!inside(x, y, 32, 36, 25, 22);
    return +(inside(x, y, 32, 36, 25, 22) || ear(x, y));
  });
})();
const flipped = (bits, f, seed, copy) => { const u = randoms(seed, `copy ${copy}`, bits.length); return bits.map((b, k) => (u[k] < f ? 1 - b : b)); };
const wrong = (bits) => bits.reduce((sum, b, k) => sum + (b !== CAT[k]), 0) / bits.length;

/** One pane of N by N dots with the left lower corner at x0, 0 and the side 1; only the first shown share of rows. gaps[k] marks a dot that is not known. */
export function pane(plane, bits, x0, shown = 1, gaps = null, n = N) {
  const { ctx } = plane, [left, top] = plane.px([x0, 1]), side = 1 / plane.view.scale, d = side / n, rows = Math.round(n * shown), layers = [[], [], [], []]; // black, wrong black, wrong white, unknown
  for (let y = 0; y < rows; y++) for (let x = 0; x < n;) {
    const at = (c) => { const k = y * n + c; return gaps?.[k] ? 3 : n === N && bits[k] !== CAT[k] ? (bits[k] ? 1 : 2) : bits[k] ? 0 : -1; }, kind = at(x); let to = x + 1;
    while (to < n && at(to) === kind) to++;
    if (kind >= 0) layers[kind].push([x, y, to - x]); x = to;
  }
  box(plane, x0, x0 + 1, 0, 1, { color: colors.axis, width: 1 });
  [[colors.ink, 1], [extra(), 1], [extra(), 0.45], [colors.label, 0.5]].forEach(([color, alpha], k) => {
    if (!layers[k].length) return;
    ctx.globalAlpha = alpha * plane.fade; ctx.fillStyle = color; ctx.beginPath();
    for (const [x, y, w] of layers[k]) ctx.rect(left + x * d, top + y * d, w * d + 0.3, d + 0.3);
    ctx.fill(); ctx.globalAlpha = 1;
  });
}
const caption = (plane, x0, text) => put(plane, text, [x0 + 0.5, -14 * plane.view.scale], 1 / plane.view.scale + 40, colors.label, 15);
export const noiseOf = (f) => { if (!(number(f) >= 0 && f <= 1)) throw new Error(T`Вероятность лежит от 0 до 1`); return f; };
const percent = (x) => `${show(100 * x, 3)} %`;
const BESIDE = 1.12; // where the second pane begins

const received = memo((f, seed) => flipped(CAT, f, seed, 0));
export const send = { // send(f): what comes out of a channel that flips a dot with the probability f
  args: 1, color: needed, make: ([f]) => ({ f: noiseOf(f) }),
  describe: ({ f }, item, scene, options) => T`неверных точек: ${percent(wrong(received(f, seedOf(options))))}`,
  draw(plane, { f }, { options, s }) { pane(plane, CAT, 0); pane(plane, received(f, seedOf(options)), BESIDE, s); caption(plane, 0, T`послано`); caption(plane, BESIDE, T`принято`); },
};

const voted = memo((f, n, seed) => { const sum = new Uint8Array(CAT.length); for (let c = 0; c < n; c++) flipped(CAT, f, seed, c).forEach((b, k) => { sum[k] += b; }); return Uint8Array.from(sum, (x) => +(2 * x > n)); });
export const repeat = { // repeat(f, n): every dot is sent n times, the majority wins
  args: 2, color: needed,
  make([f, n]) { whole(1, 25, n); if (n % 2 === 0) throw new Error(T`Число повторов должно быть нечётным, иначе бывает ничья`); return { f: noiseOf(f), n }; },
  describe: ({ f, n }, item, scene, options) => [T`неверных точек: ${percent(wrong(voted(f, n, seedOf(options))))}`, T`бит картинки на один переданный: 1/${n}`],
  draw(plane, { f, n }, { options, s }) { pane(plane, received(f, seedOf(options)), 0); pane(plane, voted(f, n, seedOf(options)), BESIDE, s); caption(plane, 0, T`одна копия`); caption(plane, BESIDE, T`голосование, копий: ${n}`); },
};

const corrected = memo((f, seed) => {
  const u = randoms(seed, 'hamming', (CAT.length / 4) * 7), out = new Uint8Array(CAT.length);
  for (let k = 0; k < CAT.length; k += 4) out.set(decode(encode(Array.from(CAT.subarray(k, k + 4))).map((b, j) => (u[(k / 4) * 7 + j] < f ? 1 - b : b))).slice(0, 4), k);
  return out;
});
export const hamming = { // hamming(f): the same picture in Hamming's code, 7 bits for every 4 dots
  args: 1, color: needed, make: ([f]) => ({ f: noiseOf(f) }),
  describe: ({ f }, item, scene, options) => [T`неверных точек: ${percent(wrong(corrected(f, seedOf(options))))}`, T`бит картинки на один переданный: 4/7`],
  draw(plane, { f }, { options, s }) { pane(plane, received(f, seedOf(options)), 0); pane(plane, corrected(f, seedOf(options)), BESIDE, s); caption(plane, 0, T`без кода`); caption(plane, BESIDE, T`код Хэмминга`); },
};

const coarse = memo((k) => Uint8Array.from(CAT, (_, place) => {
  const x0 = Math.floor((place % N) / k) * k, y0 = Math.floor(Math.floor(place / N) / k) * k; let sum = 0, all = 0;
  for (let y = y0; y < Math.min(N, y0 + k); y++) for (let x = x0; x < Math.min(N, x0 + k); x++) { sum += CAT[y * N + x]; all++; }
  return +(2 * sum >= all);
}));
export const blur = { // blur(k): one bit for every square of k by k dots
  args: 1, color: needed, make: ([k]) => ({ k: whole(1, 16, k) }),
  describe: ({ k }) => [T`бит на точку: ${show(Math.ceil(N / k) ** 2 / N ** 2, 3)}`, T`неверных точек: ${percent(wrong(coarse(k)))}`],
  draw(plane, { k }) { pane(plane, CAT, 0); pane(plane, coarse(k), BESIDE); caption(plane, 0, T`как было`); caption(plane, BESIDE, T`один бит на квадрат ${k} × ${k}`); },
};
