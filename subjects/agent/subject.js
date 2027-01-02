// Learning by acting: levers with unknown means and a world of cells. Blue is what the program thinks, orange is what the world answers.
//   world.js  the world, values, policies, trips      grid.js  the world on the plane, one cell taken apart
//   school.js learning from episodes: Monte Carlo, TD, Sarsa, Q-learning, replay
//   features.js values as a sum of features, where TD stops, one weight for two states
//   pole.js   a pole on a cart, networks trained beforehand (data-pole.js)
//   slope.js  the policy itself is learned: gradients, the shelf of PPO, a continuous action
//   games.js  noughts and crosses, a search tree     zero.js  the same tree with a network (data-zero.js)
//   toil.js   how much work a row may take
//   pull.js   buttons that pull a lever on the picture
//   net.js    how the saved networks are read       trust.js  how far a mean over a few runs can be trusted
//   trip.js   ways and episodes, the sum of rewards   arms.js  levers, rules of choice, an estimate of a moving level
import { T } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { show } from '../../engine/values.js';
import { WORLD } from './world.js';
import { GRID_SHAPES, cellPanel } from './grid.js';
import { TRIP_SHAPES, patiencePanel, sumPanel } from './trip.js';
import { ARMS, ARM_SHAPES, leverAxes, lossPanel, weightsPanel, winsPanel } from './arms.js';
import { SCHOOL, SCHOOL_SHAPES, learnPanel } from './school.js';
import { PEAK, PEAK_SHAPES, peakPanel } from './peak.js';
import { GAMES, GAME_SHAPES, treePanel } from './games.js';
import { FEATURES, FEATURE_SHAPES } from './features.js';
import { POLE, POLE_SHAPES, polePanel } from './pole.js';
import { SLOPE, SLOPE_SHAPES, blindPanel } from './slope.js';
import { ZERO } from './zero.js';
import { TRUST, TRUST_SHAPES } from './trust.js';
import { noButtons } from './pull.js';
import { hasten } from './toil.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const shapes = { ...GRID_SHAPES, ...TRIP_SHAPES, ...ARM_SHAPES, ...SCHOOL_SHAPES, ...PEAK_SHAPES, ...GAME_SHAPES, ...FEATURE_SHAPES, ...POLE_SHAPES, ...SLOPE_SHAPES, ...TRUST_SHAPES }; // in the order of drawing

export const subject = {
  id: 'agent', label: 'Мир', title: 'Решения и награды: рычаги, мир из клеток, ценности и стратегии', layout: 'beside',
  language: { shapes, functions: { ...WORLD, ...ARMS, ...SCHOOL, ...PEAK, ...GAMES, ...ZERO, ...TRUST, ...FEATURES, ...POLE, ...SLOPE }, places: false }, // cells are moved by the handles of the figures, from one to another
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'W = world(6, 4, end((6, 4), 10))',
  reservedColors: 2,
  keys: [['W', () => ['W = world(6, 4, end((6, 4), 10))', 'grid(W)'], 'Новый мир: шесть клеток на четыре и цель'], ['end( )', 'end(('], ['trip( )', 'trip(W, 0.9, ('], ['values( )', 'values(W, ']],
  options: [],
  hasten,
  draws: (it) => Boolean(it.shape),
  describe(it) {
    if (it.shape) return shapes[it.shape.type].describe?.(it.shape, it) ?? [];
    return it.value?.about?.(); // worlds, values, policies and runs tell about themselves
  },
  draw(plane, now) {
    const has = (...types) => now.items.some((it) => types.includes(it.shape?.type));
    if (has('follow', 'evidence', 'shadow', 'path', 'fan', 'cloud', 'credits', 'shelf', 'bellcurve', 'steering', 'interval')) plane.axes(); else if (has('arms', 'margins', 'peak', 'bars')) leverAxes(plane); else if (!now.items.length) plane.axes({ grid: false });
    noButtons(plane);
    paint(plane, shapes, now, 'under');
    paint(plane, shapes, now);
    paint(plane, shapes, now, 'over');
    return { runs: has('trip', 'walk', 'study') ? T`Пройти дорогу` : has('pole') ? T`Пустить шест` : ofType(now.items, 'arms').some((it) => it.R.kind === 'mine') ? '' : has('arms') ? T`Нажимать` : '' };
  },
  panels: { sum: sumPanel, patience: patiencePanel, cell: cellPanel, wins: winsPanel, loss: lossPanel, weights: weightsPanel, learn: learnPanel, peaks: peakPanel, tree: treePanel, pole: polePanel, blind: blindPanel },
  readout: (z) => `(${z.map((v) => show(v, 3)).join(', ')})`,
};
