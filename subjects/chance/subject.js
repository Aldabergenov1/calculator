// Chance: a scene is one experiment repeated many times. A row with a random value means the same number everywhere within one experiment, so
// X + X is twice X, while two throws are two rows, X and Y. Next to every exact answer stands what the experiments have given.
// Blue is what has come out, orange is the exact answer, see hist.js. Rows never get these two colors.
import { T } from '../../engine/i18n.js';
import { paint } from '../../engine/figures.js';
import { isHidden, number } from '../../engine/values.js';
import { cut, cutPanel, dots, ellipse, level, levelPanel, rects } from './cloud.js';
import { balance, board, hats } from './steps.js';
import { days, paths } from './count.js';
import { imagePanel, pull, quantile, stop, strips } from './continuous.js';
import { firstThrows, hist, law, orderPanel, sumPanel } from './hist.js';
import { cells, mosaic } from './square.js';
import { funnel, funnelPanel, ruin, walk } from './many.js';
import { bets, chain, chainPanel, credible, em, emPanel, marks, shrink, update, weigh } from './bayes.js';
import { SAMPLES } from './samples.js';
import { data, errors, fan, groups, intervals, likelihood, likelihoodPanel, slopePanel } from './statistics.js';
import { SOURCES } from './sources.js';
import { NUMBERS, P, told } from './numbers.js';
import { choose, whole } from './count.js';
import { hasten } from './trials.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const shapes = { weigh, update, marks, credible, bets, shrink, em, chain, errors, likelihood, intervals, fan, groups, funnel, walk, ruin, level, cut, dots, rects, ellipse, cells, mosaic, strips, hist, pull, stop, law, balance, board, hats, paths, days, data };

const share = (p) => { if (number(p) < 0 || p > 1) throw new Error(T`Вероятность лежит от 0 до 1`); return p; };
export const language = {
  events: true,
  shapes,
  functions: {
    ...SOURCES, ...SAMPLES,
    P, ...NUMBERS,
    quantile: { args: 2, whole: true, f: ([value, q]) => quantile(value, q) },
    not: { args: 1, f: (a) => 1 - share(a) },
    or: { args: [2, 9], f: (...all) => Math.max(...all.map(share)) },
    max: { args: [2, 9], f: (...all) => Math.max(...all.map(number)) },
    min: { args: [2, 9], f: (...all) => Math.min(...all.map(number)) },
    choose: { args: 2, f: choose },
    factorial: { args: 1, f: (n) => { whole(0, 170, n); let p = 1; for (let k = 2; k <= n; k++) p *= k; return p; } },
  },
};

/** Figures that change when the experiments are thrown, and the name of their motion. */
const THROWN = ['hist', 'cells', 'mosaic', 'board', 'hats', 'pull', 'stop', 'dots', 'level', 'rects', 'funnel', 'intervals', 'credible', 'groups', 'fan'], OTHER_MOTION = { weigh: () => T`Взвесить`, update: () => T`Добавлять данные`, shrink: () => T`Стянуть`, em: () => T`Шагать`, chain: () => T`Идти`, walk: () => T`Идти`, ruin: () => T`Играть`, paths: () => T`Перебрать пути`, days: () => T`Впускать по одному` };
/** Figures that need no axes. */
const BARE = ['intervals', 'credible', 'shrink', 'paths', 'days', 'hats', 'stop'];

/** A key that throws something: a new value under a free name; on an empty scene its columns too, so that there is something to press at once. */
const throwing = (source) => (texts) => {
  const taken = new Set(texts.map((t) => /^\s*([\p{L}_][\p{L}\p{Nd}_]*)\s*=/u.exec(t)?.[1])), name = ['X', 'Y', 'Z', 'W', 'V', ...Array.from({ length: 200 }, (_, k) => `X${k + 1}`)].find((n) => !taken.has(n)), row = `${name} = ${source}`;
  return texts.some((t) => t.trim()) ? [row] : [row, `hist(${name})`];
};
export const subject = {
  id: 'chance', label: 'Случай', title: 'События и случайные величины: точный ответ и тысяча опытов', layout: 'under',
  language,
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'X = die(6)',
  reservedColors: 2,
  keys: [['кость', throwing('die(6)'), 'Новая величина: бросок кости'], ['монета', throwing('coin(0.5)'), 'Новая величина: бросок монеты'], ['P( )', 'P('], ['|', ' | '], ['≤', ' ≤ '], ['≥', ' ≥ '], ['=', ' = ']],
  options: [
    { key: 'seed', label: 'Бросить заново', title: 'Другие опыты с той же сценой', value: 1, next: true, when: random },
    { key: 'many', label: 'Опытов', title: 'Сколько раз повторить опыт', value: 1000, choices: [[100, '100'], [1000, '1000'], [10000, '10000 опытов']], when: random },
    { key: 'exact', label: 'Точный ответ', title: 'Показать оранжевым, куда должны прийти столбики', value: true, when: (items) => items.some((it) => ['hist', 'pull', 'dots', 'level', 'cut', 'funnel', 'walk', 'fan', 'chain'].includes(it.shape?.type)) },
  ],

  draws: (it) => it.kind === 'shape',
  hasten,
  describe(it, scene, options) {
    if (it.shape) return shapes[it.shape.type].describe?.(it.shape, it, scene, options) ?? [];
    try {
      if (isHidden(it.value)) return firstThrows(it.value, options);
      return (it.call && told(it.call, options)) ?? undefined;
    } catch (e) { return e.message; } // an outcome for which the formula has no value
  },

  draw(plane, now) {
    const types = now.items.map((it) => it.shape?.type), has = (names) => types.some((type) => names.includes(type));
    if (types.some((type) => !BARE.includes(type)) || !types.length) plane.axes({ grid: !has(['cells', 'mosaic']) });
    paint(plane, shapes, now);
    paint(plane, shapes, now, 'over');
    return { runs: has(THROWN) ? T`Бросать` : OTHER_MOTION[types.find((type) => OTHER_MOTION[type])]?.() ?? '' };
  },

  panels: { order: orderPanel, sum: sumPanel, image: imagePanel, level: levelPanel, cut: cutPanel, funnel: funnelPanel, likelihood: likelihoodPanel, slopes: slopePanel, em: emPanel, chain: chainPanel },
};

function random(items) { return items.some((it) => isHidden(it.value) || ['mosaic', 'days', 'stop', 'walk', 'ruin', 'fan', 'credible', 'shrink', 'em', 'chain'].includes(it.shape?.type)); }
