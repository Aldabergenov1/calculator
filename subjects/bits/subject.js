// Bits: a scene is about a distribution itself, typed as a vector p = (0.5, 0.25, 0.25), while the mode "Chance" throws experiments.
// The segment from 0 to 1 is divided between the outcomes, height is always measured in bits, so areas are average bits.
// Blue is bits that are needed, orange is what is paid above that, see columns.js. Rows never get these two colors.
import { T } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number } from '../../engine/values.js';
import { graph } from '../functions/graph.js';
import { coin, stream } from './average.js';
import { bits, treePanel } from './columns.js';
import { questions, search, surprise } from './search.js';
import { H, weight } from './law.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const shapes = { bits, questions, search, stream, coin, surprise };
/** Figures that draw their own scales, and the names of the motions. */
const BARE = ['questions', 'search', 'stream'], MOTIONS = { bits: () => T`Разровнять`, questions: () => T`Спрашивать`, search: () => T`Открывать`, stream: () => T`Получать` };

export const subject = {
  id: 'bits', label: 'Биты', title: 'Распределения и коды: сколько бит несёт ответ', layout: 'under',
  language: {
    places: false,
    graph: { name: 'y', of: ['x'] },
    shapes,
    functions: { h: { args: 1, f: (p) => weight(number(p)) }, H: { args: 1, f: H } },
  },
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'p = (0.5, 0.25, 0.25)',
  reservedColors: 2,
  keys: [['p = ( )', (texts) => (texts.some((t) => t.trim()) ? ['p = (0.5, 0.25, 0.25)'] : ['p = (0.5, 0.25, 0.25)', 'bits(p)']), 'Новое распределение'], ['bits( )', 'bits('], ['H( )', 'H('], ['log₂', 'log2(']],
  options: [{ key: 'seed', label: 'Другое сообщение', title: 'Другие случайные буквы с теми же вероятностями', value: 1, next: true, when: (items) => ofType(items, 'stream').length > 0 }],

  draws: (it) => it.kind === 'shape' || (it.kind === 'func' && it.vars.length === 1),

  draw(plane, now) {
    const types = now.items.map((it) => it.shape?.type);
    if (!types.length || types.some((type) => !BARE.includes(type))) plane.axes();
    for (const it of now.items) if (it.kind === 'func') { plane.fade = it.fade; plane.line(graph(plane, it.fn), { color: it.color ?? colors.ink, width: 3 }); }
    paint(plane, shapes, now);
    return { runs: MOTIONS[types.find((type) => MOTIONS[type])]?.() ?? '' };
  },

  panels: { tree: treePanel },
};
