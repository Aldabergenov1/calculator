// The channel: a message, the noise and what can still be read. Rows are short here, the picture itself is the scene.
// Blue is what has come through, orange is what the noise has spoilt, as in the mode "Bits", where the measures of information come from.
import { T } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number } from '../../engine/values.js';
import { graph } from '../functions/graph.js';
import { H, weight } from '../bits/law.js';
import { mark } from '../bits/models.js';
import { I, flip, joint } from '../bits/tables.js';
import { distortion, quantize, stars } from './analog.js';
import { randomCode, votes } from './codes.js';
import { checks, circles, mend, stairs } from './graphs.js';
import { blur, hamming, noiseOf, repeat, send } from './picture.js';
import { best, capacity, clouds, cliff, erase, flow, zed } from './theory.js';
import { whole } from '../bits/law.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const shapes = { send, repeat, hamming, blur, mend, flow, clouds, cliff, stairs, quantize, stars, checks, circles, mark };
const BARE = ['send', 'repeat', 'hamming', 'blur', 'mend', 'flow', 'clouds', 'stars', 'checks', 'circles'], RANDOM = ['send', 'repeat', 'hamming', 'mend', 'stars', 'checks'];
const MOTIONS = { send: () => T`Передавать`, repeat: () => T`Передавать`, hamming: () => T`Передавать`, stars: () => T`Передавать`, mend: () => T`Искать потерянное`, checks: () => T`Искать потерянное`, stairs: () => T`Искать потерянное` };

export const subject = {
  id: 'channel', label: 'Канал', title: 'Сообщение, помехи и коды, которые их исправляют', layout: 'under',
  language: {
    places: false,
    graph: { name: 'y', of: ['x'] },
    shapes,
    functions: {
      h: { args: 1, f: (p) => weight(number(p)) }, H: { args: 1, f: H }, I: { args: 1, f: I }, joint: { args: 2, f: joint },
      flip: { args: 1, f: flip }, erase: { args: 1, f: erase }, zed: { args: 1, f: zed }, capacity: { args: 1, f: capacity }, best: { args: 1, f: best },
      votes: { args: 2, f: (f, n) => votes(noiseOf(f), whole(1, 1001, n)) }, miss: { args: 3, f: (f, R, n) => randomCode(whole(1, 3000, n), number(R), noiseOf(f)) }, distortion: { args: 1, f: distortion },
    },
  },
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'send(0.1)',
  reservedColors: 2,
  keys: [['send( )', 'send('], ['repeat( )', 'repeat('], ['H( )', 'H('], ['log₂', 'log2(']],
  options: [{ key: 'seed', label: 'Другие помехи', title: 'Те же настройки, другой случай', value: 1, next: true, when: (items) => ofType(items, ...RANDOM).length > 0 }],

  draws: (it) => it.kind === 'shape' || (it.kind === 'func' && it.vars.length === 1),
  describe: (it, scene, options) => (it.shape ? shapes[it.shape.type].describe?.(it.shape, it, scene, options) ?? [] : undefined),

  draw(plane, now) {
    const types = now.items.map((it) => it.shape?.type);
    if (!types.length || types.some((type) => !BARE.includes(type))) plane.axes({ grid: types.length > 0 });
    for (const it of now.items) if (it.kind === 'func') { plane.fade = it.fade; plane.line(graph(plane, it.fn), { color: it.color ?? colors.ink, width: 3 }); }
    paint(plane, shapes, now);
    return { runs: MOTIONS[types.find((type) => MOTIONS[type])]?.() ?? '' };
  },
  panels: {},
};
