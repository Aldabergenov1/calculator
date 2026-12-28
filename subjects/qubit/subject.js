// The qubit: states as points of a ball, questions as its diameters, channels as what they do to the ball.
// Blue is what is known or carried, orange is what is put in or lost, as in "Bits", where entropy and mutual information come from.
import { T } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { curve } from '../bits/columns.js';
import { H } from '../bits/law.js';
import { mark } from '../bits/models.js';
import { I } from '../bits/tables.js';
import { globe, holevo, measure, mixture, small, state } from './ball.js';
import { capacity, damp, dephase, depolar, pass, read, through } from './noise.js';
import { answers, dense, half, pair, win } from './pairs.js';
import { S, chance, chi, eigen, gain, ket, reach, rho, sharpest, stateOf } from './states.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import '../bits/i18n.js';
import '../channel/i18n.js';
import './i18n.js';

const shapes = { through, mixture, holevo, measure, state, pair, dense, read, mark };
const BALL = ['through', 'mixture', 'holevo', 'measure', 'state'], SPACE = [...BALL, 'pair', 'dense'];
const MOTIONS = { measure: () => T`Измерять`, read: () => T`Измерять`, through: () => T`Пропустить через канал` };
const hasSpace = (items) => ofType(items, ...SPACE).length > 0;

export const subject = {
  id: 'qubit', label: 'Кубит', title: 'Состояния кубита, измерения, запутанность и квантовые каналы', layout: 'under',
  language: {
    places: false,
    graph: { name: 'y', of: ['x'] },
    constants: { deg: Math.PI / 180 },
    shapes,
    functions: {
      ket: { args: [1, 2], f: ket }, chance: { args: 2, f: chance }, eigen: { args: 1, f: eigen }, S: { args: 1, f: S }, rho: { args: 1, f: rho },
      chi: { args: 3, f: chi }, gain: { args: 4, f: gain }, reach: { args: 3, f: reach }, sharpest: { args: 3, f: (p, a, b) => sharpest(p, stateOf(a), stateOf(b)) },
      half: { args: 1, f: half }, answers: { args: 3, f: answers }, win: { args: 3, f: win },
      depolar: { args: 1, f: depolar }, dephase: { args: 1, f: dephase }, damp: { args: 1, f: damp }, pass: { args: 2, f: pass }, capacity: { args: 1, f: capacity },
      H: { args: 1, f: H }, I: { args: 1, f: I },
    },
  },
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'state(ket(60deg))',
  reservedColors: 2,
  solid: ({ space }) => space,
  turn: { yaw: 0.35, tilt: 0.22 },
  keys: [['ket( )', 'ket('], ['state( )', 'state('], ['S( )', 'S('], ['°', 'deg'], ['√', 'sqrt(']],
  options: [
    { key: 'space', label: 'Поворот', title: 'Тянуть чертёж мышью или пальцем, чтобы повернуть шар', value: true, when: hasSpace },
    { key: 'seed', label: 'Другие опыты', title: 'Те же кубиты, другой случай', value: 1, next: true, when: (items) => ofType(items, 'measure', 'read').length > 0 },
  ],

  draws: (it) => it.kind === 'shape' || (it.kind === 'func' && it.vars.length === 1),
  describe: (it, scene, options) => (it.shape ? shapes[it.shape.type].describe?.(it.shape, it, scene, options) ?? [] : undefined),

  draw(plane, now) {
    const types = now.items.map((it) => it.shape?.type);
    if (!types.some((type) => SPACE.includes(type) || type === 'read')) plane.axes({ grid: types.length > 0 });
    if (types.some((type) => BALL.includes(type))) globe(plane, now.turn, small(plane) && types.some((type) => ['measure', 'mixture', 'holevo'].includes(type)));
    for (const it of now.items) if (it.kind === 'func') curve(plane, it);
    paint(plane, shapes, now);
    return { runs: MOTIONS[types.find((type) => MOTIONS[type])]?.() ?? '' };
  },
  panels: {},
};
