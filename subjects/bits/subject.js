// Bits: a scene is about a distribution itself, typed as a vector p = (0.5, 0.25, 0.25), while the mode "Chance" throws experiments.
// The segment from 0 to 1 is divided between the outcomes, height is always measured in bits, so areas are average bits.
// Blue is bits that are needed, orange is what is paid above that, see columns.js. Rows never get these two colors.
import { T } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { isVector, number } from '../../engine/values.js';
import { coin, stream } from './average.js';
import { bits, curve, treePanel } from './columns.js';
import { code, huffman, inside, kraft, merge, power, shannon, spread, tree, typical } from './codes.js';
import { again, arithmetic, learn, phrases, price, readAt, sample, zipped } from './streams.js';
import { I, average, cascade, faces, flip, given, joint, ofX, ofY, shares, slices, table, tilted } from './tables.js';
import { elbo, fitted, levels, pace, posterior, pull, reader, record, softmax, steady, totals } from './learning.js';
import { evidence, wealth } from './luck.js';
import { CE, KL, bell, compare, cross, mark } from './models.js';
import { questions, search, surprise } from './search.js';
import { H, weight } from './law.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const shapes = { bits, cross, code, given, slices, compare, faces, table, shares, cascade, pull, record, reader, totals, levels, fitted, tree, merge, typical, arithmetic, learn, phrases, questions, search, stream, wealth, evidence, coin, surprise, mark };
/** Figures that draw their own scales, and the names of the motions. */
const BARE = ['questions', 'search', 'stream', 'wealth', 'evidence', 'tree', 'merge', 'arithmetic', 'learn', 'phrases', 'table', 'shares', 'cascade', 'faces', 'pull', 'record', 'reader', 'totals'], MOTIONS = { bits: () => T`Разровнять`, questions: () => T`Спрашивать`, search: () => T`Открывать`, stream: () => T`Получать`, cross: () => T`Подменить модель`, wealth: () => T`Играть`, evidence: () => T`Наблюдать`, merge: () => T`Сливать`, arithmetic: () => T`Читать буквы`, learn: () => T`Получать`, phrases: () => T`Читать буквы`, given: () => T`Узнать Y`, cascade: () => T`Передавать дальше`, record: () => T`Получать` };

export const subject = {
  id: 'bits', label: 'Биты', title: 'Распределения и коды: сколько бит несёт ответ', layout: 'under',
  language: {
    places: false,
    graph: { name: 'y', of: ['x'] },
    shapes,
    functions: { h: { args: 1, f: (p) => weight(number(p)) }, H: { args: 1, f: H }, KL: { args: 2, f: KL }, CE: { args: 2, f: CE }, bell: { args: 3, f: bell },
      I: { args: 1, f: I }, ofX: { args: 1, f: ofX }, ofY: { args: 1, f: ofY }, joint: { args: 2, f: joint }, flip: { args: 1, f: flip }, tilted: { args: 2, f: tilted }, average: { args: 1, f: average },
      softmax: { args: [1, 2], f: softmax }, steady: { args: 1, f: steady }, pace: { args: 1, f: pace }, posterior: { args: 1, f: posterior }, elbo: { args: 2, f: elbo },
      kraft: { args: 1, f: kraft }, huffman: { args: 1, f: huffman }, shannon: { args: 1, f: shannon }, power: { args: 2, f: power }, inside: { args: 3, f: inside }, spread: { args: 3, f: spread },
      read: { args: 3, f: readAt }, sample: { args: 3, f: sample }, again: { args: 2, f: again }, price: { args: 1, f: price }, zipped: { args: 1, f: zipped } },
  },
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'p = (0.5, 0.25, 0.25)',
  reservedColors: 2,
  keys: [['p = ( )', (texts) => (texts.some((t) => t.trim()) ? ['p = (0.5, 0.25, 0.25)'] : ['p = (0.5, 0.25, 0.25)', 'bits(p)']), 'Новое распределение'], ['bits( )', 'bits('], ['H( )', 'H('], ['log₂', 'log2(']],
  options: [{ key: 'seed', label: 'Другой случай', title: 'Другие случайные исходы с теми же вероятностями', value: 1, next: true, when: (items) => ofType(items, 'stream', 'wealth', 'evidence', 'record', 'fitted', 'totals').length > 0 }],

  draws: (it) => it.kind === 'shape' || (it.kind === 'func' && it.vars.length === 1),

  describe(it, scene, options) {
    if (it.shape) return shapes[it.shape.type].describe?.(it.shape, it, scene, options) ?? [];
    return isVector(it.value) && it.value.length > 9 ? T`исходов: ${it.value.length}` : undefined;
  },

  draw(plane, now) {
    const types = now.items.map((it) => it.shape?.type);
    if (!types.length || types.some((type) => !BARE.includes(type))) plane.axes({ grid: types.length > 0 });
    for (const it of now.items) if (it.kind === 'func') curve(plane, it);
    paint(plane, shapes, now);
    return { runs: MOTIONS[types.find((type) => MOTIONS[type])]?.() ?? '' };
  },

  panels: { tree: treePanel },
};
