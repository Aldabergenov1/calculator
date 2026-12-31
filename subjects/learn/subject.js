// Learning: a sample with answers, what is learned from it, and how often it is wrong. Blue is what the program has seen and learned, orange is the
// world it has not seen, a red ring is a wrong answer. A thrown sample lives in worlds numbered by the seed, see sample.js: "Another sample" takes
// the next one, and everything learned from it moves, while the orange stays.
//   sample.js      what a sample is, how it is typed, thrown and drawn     lines.js   straight lines and their two errors
//   perceptron.js  the first learning algorithm and why it stops           worlds.js  all functions that agree with the examples
//   noise.js       answers that are random, thresholds and prices          curves.js  regression over a line
//   linear.js      logistic regression and the losses                      groups.js  many classes, softmax
//   glm.js         generalized linear models                               regions.js the plane painted by any rule
//   paint.js       answers of a model on given points, the bound of Vapnik and Chervonenkis
//   swarm.js       one model on many samples: bias, variance, learning curves
//   tame.js        penalties and early stopping                            folds.js    held-out parts, cross-validation, errors against anything
//   wide.js        more weights than examples                              drift.js    another world, choosing by looking at everything
//   metrics.js     four parts of the answers, precision and recall, calibration, one number in many samples
//   neighbors.js   the k nearest, many features                            portraits.js every class by its center and spread: lda, qda, naive
//   trees.js       one tree, its cuts and questions, a forest               boost.js     stumps on weighted examples, small trees on what is left
//   margin.js      support vectors, with a kernel too                       kernels.js   regression with a kernel, a mean with weights
//   process.js     a probability on functions and on the weights of a line
//   clusters.js    groups without answers: k means, clouds, merges, islands, silhouettes
//   squeeze.js     fewer numbers in place of many, a small network
//   solve.js       least squares and linear systems
import { T, tr } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { isHidden, isMatrix, isNumber, isVector, show } from '../../engine/values.js';
import { SAMPLE, across, current, farApart, hasten, median, drawSample, isClasses, isGroups, isTable, scoreAt } from './sample.js';
import { LINES, LINE_SHAPES } from './lines.js';
import { PERCEPTRON, PERCEPTRON_SHAPES, racePanel } from './perceptron.js';
import { hitsPanel, worlds } from './worlds.js';
import { NOISE, choice, riskPanel } from './noise.js';
import { CURVES, CURVE_SHAPES } from './curves.js';
import { LINEAR, LINEAR_SHAPES } from './linear.js';
import { GROUPS, areas, sharesPanel } from './groups.js';
import { GLM, link } from './glm.js';
import { PAINT, longest, paint as painted, paintPanel, rise } from './paint.js';
import { graph, school, swarm } from './swarm.js';
import { TAME, paths, valley } from './tame.js';
import { FOLDS, average, fresh, inside, outside } from './folds.js';
import { WIDE } from './wide.js';
import { DRIFT } from './drift.js';
import { METRICS, calibration, confusion, prcurve, samples } from './metrics.js';
import { NEIGHBORS, asked } from './neighbors.js';
import { PORTRAITS, bells } from './portraits.js';
import { TREES, cuts, treePanel } from './trees.js';
import { BOOST, boosting } from './boost.js';
import { MARGIN, road } from './margin.js';
import { KERNELS, attend } from './kernels.js';
import { PROCESS, band, beliefPanel, draws, fan } from './process.js';
import { CLUSTERS, centers, dense, fits, fitsPanel, mergePanel, merges } from './clusters.js';
import { NET, SQUEEZE, layer, layerPanel, squeeze } from './squeeze.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const shapes = { areas, asked, bells, cuts, boosting, road, attend, band, fan, draws, centers, merges, dense, fits, squeeze, layer, ...LINEAR_SHAPES, ...LINE_SHAPES, ...PERCEPTRON_SHAPES, choice, worlds, paint: painted, longest, rise, swarm, school, graph, link, valley, paths, average, inside, outside, fresh, confusion, prcurve, calibration, samples, ...CURVE_SHAPES }; // in the order of drawing
const SAMPLES = 100; // for "on average": the learned thing is trained anew on every one of them

const isSample = (v) => isClasses(v) || isGroups(v) || isTable(v), isPoint = (v) => isVector(v) && v.length === 2;
/** What a hidden value is: now in this sample, and a number also on average over many samples. */
function told(value, options) {
  const now = current(value, options);
  if (now === null) { try { across(value, options, 1); } catch (e) { return e.message; } }
  if (isClasses(now)) return T`точек ${now.m.length}, из них с ответом +1: ${now.m.filter((e) => e[2] > 0).length}`;
  if (isSample(now)) return T`точек ${now.m.length}`;
  if (now?.about) return now.about();
  if (!isNumber(now)) return T`в этой выборке ${show(now, 4)}`;
  try { const all = across(value, options, SAMPLES), mean = all.reduce((a, b) => a + b, 0) / all.length, middle = median(all); return [T`в этой выборке ${show(now, 4)}`, T`в среднем по ${all.length} выборкам ${show(mean, 3)}`, ...(farApart(mean, middle) ? [T`у половины выборок меньше ${show(middle, 3)}`] : [])]; } catch { return T`в этой выборке ${show(now, 4)}`; }
}

export const subject = {
  id: 'learn', label: 'Обучение', title: 'Выборка, модель и две её ошибки: на примерах и в мире', layout: 'beside',
  language: { shapes, functions: { ...SAMPLE, ...LINES, ...PERCEPTRON, ...NOISE, ...CURVES, ...LINEAR, ...GROUPS, ...GLM, ...PAINT, ...TAME, ...FOLDS, ...WIDE, ...DRIFT, ...METRICS, ...NEIGHBORS, ...PORTRAITS, ...TREES, ...BOOST, ...MARGIN, ...KERNELS, ...PROCESS, ...CLUSTERS, ...SQUEEZE, ...NET } },
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'D = classes(20, (0, 1, 1))',
  reservedColors: 2,
  hasten,
  keys: [['( , )', '(1, 1)'], ['( , , )', '(0, 1, 1)'], ['D', (texts) => { const k = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => !texts.some((t) => t.trim().startsWith(`D${n} `))) ?? 10; return [`D${k} = classes(20, (0, 1, 1))`]; }, 'Новая выборка: двадцать случайных точек']],
  options: [{ key: 'seed', label: 'Другая выборка', title: 'Бросить точки заново: мир тот же, примеры другие', value: 1, next: true, when: (items) => items.some((it) => isHidden(it.value) || it.shape?.random || Object.values(it.shape ?? {}).some(isHidden)) }],

  draws: (it) => Boolean(it.shape) || (isHidden(it.value) ? isSample(current(it.value, {})) : isSample(it.value) || it.kind === 'point' && isPoint(it.value)),
  describe(it, scene, options) {
    if (it.shape) return shapes[it.shape.type].describe?.(it.shape, it, scene, options) ?? [];
    if (isHidden(it.value)) return told(it.value, options);
    if (it.value?.about) return it.value.about();
    if (it.kind === 'value' && isClasses(it.value)) return T`точек ${it.value.m.length}, из них с ответом +1: ${it.value.m.filter((e) => e[2] > 0).length}`;
  },

  draw(plane, now) {
    const { items, options } = now;
    if (!ofType(items, 'worlds', 'longest').length) plane.axes();
    paint(plane, shapes, now, 'under');
    paint(plane, shapes, now);
    if (!ofType(items, 'inside', 'outside', 'average', 'paths', 'prcurve', 'calibration', 'samples').length) for (const it of items) { const D = current(it.value, options); if (isSample(D)) { plane.fade = it.fade; drawSample(plane, D); } }
    plane.fade = 1;
    paint(plane, shapes, now, 'over');
    return { runs: tr(ofType(items, 'learning').length ? 'Учить' : ofType(items, 'paint').length ? 'Перебирать' : '') };
  },
  panels: { race: racePanel, hits: hitsPanel, risk: riskPanel, shares: sharesPanel, colorings: paintPanel, questions: treePanel, belief: beliefPanel, merges: mergePanel, fits: fitsPanel, layer: layerPanel },
  readout(z, { items, options }) {
    const at = `(${z.map((v) => show(v, 3)).join(', ')})`, [shape] = ofType(items, 'side'), w = shape && current(shape.w, options);
    return w ? T`${at}  счёт ${show(scoreAt(w, ...z), 3)}` : at;
  },
};
