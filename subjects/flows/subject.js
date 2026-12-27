// Differential equations: the reader writes y' = x - y, and the field and its solutions are drawn.
// Orange is a rate, blue is a solution, see line.js. Rows never get these two colors.
import { T } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { isVector, show } from '../../engine/values.js';
import { LINE, areasPanel, changePanel, drawField, errorsPanel, gapPanel, graph, rate, slopePanel } from './line.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const { shapes } = LINE;
/** What the left sides mean together; the kind of the picture follows from them. */
const equations = {
  vars(names) { if (names.join() !== "y'") throw new Error(T`Так уравнения вместе не решаются. Напиши одно: y' = x - y`); return ['x', 'y']; },
  build(rates) { const g = rates["y'"]; if (!g) throw new Error(T`Нужно уравнение: напиши строку y' = x - y`); return { g }; },
};
export const language = { shapes, equations, graph: { name: 'y', of: ['x'] }, functions: LINE.functions };

const isGraph = (it) => it.kind === 'func' && it.vars.length === 1;

export const subject = {
  id: 'flows', label: 'Траектории', title: 'Дифференциальные уравнения: поле и его траектории', layout: 'equal',
  language,
  examples: EXAMPLES,
  guide: GUIDE,
  sample: "y' = x - y",
  reservedColors: 2,
  keys: [["y'", "y' = "], ['x²', '^2'], ['√', 'sqrt('], ['π', 'π'], ['eˣ', 'exp('], ['( , )', '(0, 1)']],
  options: [],

  draw(plane, now) {
    const { items, scene } = now, equation = items.find((it) => it.kind === 'rate');
    plane.axes({ grid: !equation });
    if (equation && scene.system) { plane.fade = equation.fade; drawField(plane, scene.system.g); plane.fade = 1; }
    for (const it of items) if (isGraph(it)) { plane.fade = it.fade; plane.line(graph(plane, it.fn), { color: it.color }); }
    paint(plane, shapes, now);
    for (const it of items) if (isVector(it.value) && it.kind === 'value') { plane.fade = it.fade; plane.dot(it.value, 5, it.color); if (it.name) plane.tag(it.name, it.value); }
    return { runs: ofType(items, 'orbit').length ? T`Пустить` : ofType(items, 'areas', 'gap').length ? T`Провести` : '' };
  },

  panels: { slope: slopePanel, change: changePanel, areas: areasPanel, gap: gapPanel, errors: errorsPanel },
  draws: (it) => it.kind !== 'func' || isGraph(it),
  colorOf: (it) => (it.kind === 'rate' ? rate() : undefined),
  readout(z, { scene }) {
    const at = `(${z.map((v) => show(v, 3)).join(', ')})`, slope = scene.system?.g(...z);
    return Number.isFinite(slope) ? T`${at}  наклон ${show(slope, 3)}` : at;
  },
};
