// Networks: what goes through the wires. Blue goes forward and is what the network says, orange goes back and is what the loss asks to change.
//   net.js    weights, the way forward, the way back      train.js  training, sets of points
//   wires.js  the picture of the network with numbers     line.js   a network over the line: a broken graph, a folded ribbon
//   back.js   the way back: a batch, copies of a weight, checks, memory
//   depth.js  the size of a signal in deep networks, bends, paths, normalization
//   crowd.js  units switched off, many networks, the path of descent, equal networks
//   conv.js   windows over rows and pictures, a network that reads digits; data-*.js were trained in advance
//   attend.js attention, places, a transformer that reads a digit as patches
//   sense.js  words, digits in two numbers, pairs, low rank, graphs, symmetries
//   plane.js  a network with two inputs: pieces of the plane, a boundary
import { T } from '../../engine/i18n.js';
import { paint } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isMatrix, show } from '../../engine/values.js';
import { NET, hand } from './net.js';
import { TRAIN, isClasses } from './train.js';
import { LINE_SHAPES, ribbonPanel } from './line.js';
import { PLANE_SHAPES, drawClasses, outputAt } from './plane.js';
import { BACK, BACK_SHAPES, batchPanel } from './back.js';
import { DEPTH, DEPTH_SHAPES } from './depth.js';
import { CROWD, CROWD_SHAPES } from './crowd.js';
import { CONVS, CONV_SHAPES } from './conv.js';
import { ATTEND, ATTEND_SHAPES, sharesPanel } from './attend.js';
import { SENSE, SENSE_SHAPES } from './sense.js';
import { isNet, wires, wiresPanel } from './wires.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const shapes = { ...PLANE_SHAPES, ...LINE_SHAPES, ...BACK_SHAPES, ...DEPTH_SHAPES, ...CROWD_SHAPES, ...CONV_SHAPES, ...ATTEND_SHAPES, ...SENSE_SHAPES, wires }; // in the order of drawing
const BARE = ['ledger', 'groups', 'image', 'strip', 'cone', 'overlap', 'reading', 'table', 'clocks', 'patched', 'pairs', 'mesh', 'pattern', 'atlas']; // figures that need no axes
const isPoints = (v) => isMatrix(v) && v.m[0].length === 2;

export const subject = {
  id: 'layers', label: 'Слои', title: 'Нейронные сети: что идёт по проводам вперёд и что возвращается назад', layout: 'beside',
  language: { grapher: 'curve', shapes, functions: { ...NET, ...TRAIN, ...BACK, ...DEPTH, ...CROWD, ...CONVS, ...ATTEND, ...SENSE } },
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'f = shallow(0, (1, 0, 1))',
  reservedColors: 2,
  keys: [['f', (texts) => (texts.some((t) => t.trim()) ? ['f = shallow(0, (1, 0, 1), (1, -1, -2))'] : ['graph(f, 1)', 'f = shallow(0, (1, 0, 1), (1, -1, -2))']), 'Новая сеть: два скрытых узла'], ['( , , )', '(1, 0, 1)'], ['graph( )', 'graph('], ['wires( )', 'wires(']],
  options: [],
  hasten: (on) => { hand.quick = on; hand.left = 2e6; },
  draws: (it) => Boolean(it.shape) || isPoints(it.value) || isClasses(it.value),
  describe(it, scene, options) {
    if (it.shape) return shapes[it.shape.type].describe?.(it.shape, it, scene, options) ?? [];
    if (isNet(it.value)) return it.value.about();
    return isMatrix(it.value) && it.value.m.length * it.value.m[0].length > 16 && !isPoints(it.value) ? T`таблица ${it.value.m.length} × ${it.value.m[0].length}` : undefined;
  },
  draw(plane, now) {
    const has = (type) => now.items.some((it) => it.shape?.type === type);
    if (!BARE.some(has)) plane.axes();
    paint(plane, shapes, now, 'under');
    paint(plane, shapes, now);
    for (const it of now.items) if (isPoints(it.value) && !has('mesh')) { plane.fade = it.fade; for (const z of it.value.m) plane.dot(z, 5.5, colors.ink); } else if (isClasses(it.value)) { plane.fade = it.fade; drawClasses(plane, it.value.m); }
    plane.fade = 1;
    paint(plane, shapes, now, 'over');
    return { runs: has('glued') ? T`Сложить ленту` : has('wires') ? T`Пустить сигнал` : has('ledger') ? T`Считать` : '' };
  },
  panels: { wires: wiresPanel, ribbon: ribbonPanel, batch: batchPanel, attention: sharesPanel },
  readout(z, { items }) {
    const at = `(${z.map((v) => show(v, 3)).join(', ')})`, shape = items.find((it) => ['regions', 'border'].includes(it.shape?.type))?.shape;
    return shape ? T`${at}  выход ${outputAt(shape.f, z)}` : at;
  },
};
