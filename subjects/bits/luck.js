// Numbers that grow by a random step at every trial: the logarithm of a fortune, the score in favour of a hypothesis. The mean step is counted in bits.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { hash, seedOf, uniform } from '../chance/trials.js';
import { FONT, extra, needed, put, ruler } from './columns.js';
import { weight, whole } from './law.js';
import { pairOf } from './models.js';

const ROADS = 40, PLAYERS = hash('players');
/** Sums of the steps after 0, 1, …, n trials for several players: step k is steps[j] with the probability law[j]. Ruin is a step of −∞. */
export function roads(law, steps, n, seed, count = ROADS) {
  return Array.from({ length: count }, (_, player) => {
    const out = [0];
    for (let k = 0; k < n; k++) { let u = uniform(seed, PLAYERS + player, k + 1), j = 0; while (j < law.length - 1 && u >= law[j]) u -= law[j++]; out.push(out[k] + steps[j]); }
    return out;
  });
}
const middle = (list) => { const all = [...list].sort((a, b) => a - b); return (all[(all.length - 1) >> 1] + all[all.length >> 1]) / 2; };

/** Roads over the segment from 0 to 1, which is n trials, and the line of the mean. */
function draw(plane, { law, steps, n, mean }, { options, s, item }, color) {
  const all = roads(law, steps, n, seedOf(options)), got = Math.round(n * s), skip = Math.max(1, Math.floor(n / 400)), [, , y0, y1] = plane.bounds;
  ruler(plane);
  plane.line([[0, 0], [1, 0]], { color: colors.axis, width: 1.5 });
  for (const part of [0.5, 1]) put(plane, String(Math.round(n * part)), [part, -13 * plane.scaleY], Infinity, colors.label, 14);
  all.forEach((road, k) => plane.line(road.slice(0, got + 1).map((y, x) => [x / n, y]).filter((_, x) => x % skip === 0 || x === got).map((z) => (z[1] > y0 - (y1 - y0) ? z : null)), { color, width: k ? 1 : 2.5, alpha: k ? 0.35 : 1 }));
  if (Number.isFinite(mean)) {
    plane.line([[0, 0], [1, n * mean]], { color: item.color === color ? colors.ink : item.color, width: 2.5, dash: [7, 5] });
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    plane.write(show(n * mean, 3), ...plane.px([1, n * mean]).map((v, i) => v + (i ? 0 : 7)), colors.ink, `italic 17px ${FONT}`);
  }
}
const meanOf = (law, steps) => law.reduce((sum, p, k) => sum + (p ? p * steps[k] : 0), 0);

export const wealth = { // wealth(p, f, n): n bets of the share f of the fortune, each won with the probability p and paid one to one; the height is log2 of the fortune
  args: 3, color: needed,
  make([p, f, n]) {
    if (!(number(p) >= 0 && p <= 1)) throw new Error(T`Вероятность лежит от 0 до 1`);
    if (!(number(f) >= 0 && f <= 1)) throw new Error(T`Доля ставки лежит от 0 до 1`);
    const law = [p, 1 - p], steps = [Math.log2(1 + f), f < 1 ? Math.log2(1 - f) : -Infinity];
    return { law, steps, n: whole(1, 5000, n), mean: meanOf(law, steps) };
  },
  describe(shape, item, scene, options) {
    const { mean, n, law, steps } = shape, half = middle(roads(law, steps, n, seedOf(options), 201).map((r) => r.at(-1)));
    return [Number.isFinite(mean) ? T`рост за ставку, бит: ${show(mean, 3)}` : T`первый же проигрыш разоряет`, Number.isFinite(half) ? T`у медианного игрока капитал умножился на ${show(2 ** half, 3)}` : T`медианный игрок разорён`];
  },
  draw(plane, shape, now) { draw(plane, shape, now, needed()); },
};

export const evidence = { // evidence(p, q, n): outcomes come from p; the height is the score log2 p(x)/q(x) after every one of n outcomes
  args: 3, color: needed,
  make([p, q, n]) {
    const [law, model] = pairOf(p, q), steps = law.map((a, k) => (a ? (model[k] > 0 ? weight(model[k]) - weight(a) : Infinity) : 0));
    if (steps.includes(Infinity)) throw new Error(T`Бесконечно: q даёт ноль тому, что случается`);
    return { law, steps, n: whole(1, 5000, n), mean: meanOf(law, steps) };
  },
  describe(shape, item, scene, options) {
    const ends = roads(shape.law, shape.steps, shape.n, seedOf(options), 201).map((r) => r.at(-1));
    return [T`в среднем за опыт, бит: ${show(shape.mean, 3)}`, T`перевес больше 1000 : 1 набрали ${ends.filter((x) => x > Math.log2(1000)).length} из 201`];
  },
  draw(plane, shape, now) {
    draw(plane, shape, now, needed());
    const goal = Math.log2(1000);
    plane.line([[0, goal], [1, goal]], { color: extra(), width: 2 });
    plane.ctx.textAlign = 'left'; plane.ctx.textBaseline = 'middle';
    plane.write('1000 : 1', plane.px([0, 0])[0] + 6, plane.px([0, goal])[1] - 11, extra());
  },
};
