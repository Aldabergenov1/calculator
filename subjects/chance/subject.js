// Chance: a scene is one experiment repeated many times. A row with a random value means the same number everywhere within one experiment, so
// X + X is twice X, while two throws are two rows, X and Y. Next to every exact answer stands what the experiments have given.
// Blue is what has come out, orange is the exact answer, see hist.js. Rows never get these two colors.
import { T } from '../../engine/i18n.js';
import { paint } from '../../engine/figures.js';
import { isHidden, number, show } from '../../engine/values.js';
import { fraction, probability } from './exact.js';
import { choose, days, paths, whole } from './count.js';
import { firstThrows, hist, orderPanel } from './hist.js';
import { cells, mosaic } from './square.js';
import { manyOf, outcomes, seedOf, source } from './trials.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const shapes = { cells, mosaic, hist, paths, days };

const share = (p) => { if (number(p) < 0 || p > 1) throw new Error(T`Вероятность лежит от 0 до 1`); return p; };
export const language = {
  events: true,
  shapes,
  functions: {
    die: { args: 1, source: true, f: ([n], label) => { whole(1, 1000, n); return source({ values: Array.from({ length: n }, (_, k) => k + 1), probs: Array(n).fill(1 / n), pick: (u) => 1 + Math.floor(u * n) }, label); } },
    coin: { args: 1, source: true, f: ([p], label) => { share(p); return source({ values: [0, 1], probs: [1 - p, p], pick: (u) => +(u > 1 - p) }, label); } }, // u grows with the value, as for every law
    P: { args: [1, 9], whole: true, given: true, f: (events, given) => probability(events, given).value },
    not: { args: 1, f: (a) => 1 - share(a) },
    or: { args: [2, 9], f: (...all) => Math.max(...all.map(share)) },
    max: { args: [2, 9], f: (...all) => Math.max(...all.map(number)) },
    min: { args: [2, 9], f: (...all) => Math.min(...all.map(number)) },
    choose: { args: 2, f: choose },
    factorial: { args: 1, f: (n) => { whole(0, 170, n); let p = 1; for (let k = 2; k <= n; k++) p *= k; return p; } },
  },
};

/** How often the events of a row P(…) have happened. */
function frequency({ args, given }, options) {
  const n = manyOf(options), seed = seedOf(options), all = (list) => { const got = list.map((v) => outcomes(v, seed, n)); return (k) => got.every((g) => g[k] === 1); };
  const happened = all(args), counts = all(given);
  let yes = 0, of = 0;
  for (let k = 0; k < n; k++) if (counts(k)) { of++; yes += happened(k); }
  return of ? T`в опытах ${show(yes / of, 3)}: ${yes} из ${of}` : T`в опытах условие ни разу не выполнилось`;
}

export const subject = {
  id: 'chance', label: 'Случай', title: 'События и случайные величины: точный ответ и тысяча опытов', layout: 'under',
  language,
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'X = die(6)',
  reservedColors: 2,
  keys: [['кость', 'die(6)'], ['монета', 'coin(0.5)'], ['P( )', 'P('], ['|', ' | '], ['≤', ' ≤ '], ['≥', ' ≥ '], ['=', ' = ']],
  options: [
    { key: 'seed', label: 'Бросить заново', title: 'Другие опыты с той же сценой', value: 1, next: true, when: random },
    { key: 'many', label: 'Опытов', title: 'Сколько раз повторить опыт', value: 1000, choices: [[100, '100'], [1000, '1000'], [10000, '10000 опытов']], when: random },
    { key: 'exact', label: 'Точный ответ', title: 'Показать оранжевым, куда должны прийти столбики', value: true, when: (items) => items.some((it) => it.shape?.type === 'hist') },
  ],

  draws: (it) => it.kind === 'shape',
  describe(it, scene, options) {
    if (it.shape) return shapes[it.shape.type].describe?.(it.shape, it, scene, options) ?? [];
    try {
      if (isHidden(it.value)) return firstThrows(it.value, options);
      if (it.call?.name !== 'P') return undefined;
      const { value, exact } = probability(it.call.args, it.call.given), simple = fraction(value);
      const answer = !exact ? T`точного ответа нет, 20000 опытов дают ${show(value, 3)}` : simple?.includes('/') ? T`точно ${simple} ≈ ${show(value)}` : T`точно ${simple ?? show(value)}`;
      return [answer, frequency(it.call, options)];
    } catch (e) { return e.message; } // an outcome for which the formula has no value
  },

  draw(plane, now) {
    const types = new Set(now.items.map((it) => it.shape?.type)), has = (...names) => names.some((name) => types.has(name));
    if (!has('paths', 'days') || has('hist')) plane.axes({ grid: !has('cells', 'mosaic') });
    paint(plane, shapes, now);
    return { runs: has('hist', 'cells', 'mosaic') ? T`Бросать` : has('paths') ? T`Перебрать пути` : has('days') ? T`Впускать по одному` : '' };
  },

  panels: { order: orderPanel },
};

function random(items) { return items.some((it) => isHidden(it.value) || ['mosaic', 'days'].includes(it.shape?.type)); }
