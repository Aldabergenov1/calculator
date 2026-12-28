// Descent: a land f(x, y) seen from above, the part of it that is allowed, and methods that go down step by step. Functions of one variable are graphs.
// The map, the surface and the figures of slopes come from the mode "Surfaces". Blue is the function itself, orange a slope or a step.
import { T, tr } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { isVector, show } from '../../engine/values.js';
import { drawMap, isLand } from '../surfaces/relief.js';
import { drawLand } from '../surfaces/standing.js';
import { LAND, sectionPanel } from '../surfaces/land.js';
import { EXTREMA, dataPanel } from '../surfaces/extrema.js';
import { body } from '../surfaces/vector.js';
import { CONVEX, drawChord, landOf, landRow } from './convex.js';
import { RUN, errorPanel, isWay } from './run.js';
import { BOWL, stepPanel } from './bowl.js';
import { LINE, drawLines, isLine } from './line.js';
import { LIMITS } from './limits.js';
import { DUAL, dualPanel, pricePanel } from './dual.js';
import { CORNERS, routePanel } from './corners.js';
import { NOISE } from './noise.js';
import { NETWORK, isDeep, layersPanel, tapePanel } from './network.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import '../surfaces/i18n.js';
import './i18n.js';

const { region, hull, ...convex } = CONVEX.shapes, { level, segment, slice, tangent, gradient } = LAND.shapes, { taylor, normal, critical, fit } = EXTREMA.shapes, { grad, height } = LAND.functions;
const shapes = { region, hull, level, segment, slice, ...LINE.shapes, ...CORNERS.shapes, tangent, taylor, ...BOWL.shapes, normal, ...DUAL.shapes, ...LIMITS.shapes, fit, ...NOISE.shapes, ...NETWORK.shapes, ...convex, ...RUN.shapes, critical, gradient }; // in the order of drawing

const isPoint = (it) => isVector(it.value) && it.value.length === 2;
/** What is blue: the land, and among graphs the one called f. */
const isMain = (it) => isLand(it) || (isLine(it) && it.name === 'f');

const surfacePanel = {
  label: 'Поверхность', title: 'Та же местность в объёме, поворачивается мышкой', turns: true, when: (items) => Boolean(landOf(items)),
  draw: (plane, now) => (landOf(now.items) ? drawLand(plane, now, { row: landRow(now.items), shapes }) : { empty: T`Напиши функцию f(x, y), и здесь появится её поверхность.` }),
};
const cutPanel = {
  ...sectionPanel, when: (items) => ofType(items, 'slice', 'chord').length > 0,
  draw(plane, now) { const [chord] = ofType(now.items, 'chord'); return chord ? drawChord(plane, chord, now.s) : sectionPanel.draw(plane, now); },
};

export const subject = {
  id: 'descent', label: 'Спуск', title: 'Самая низкая точка: области, выпуклость и методы спуска', layout: 'equal',
  language: {
    shapes,
    graph: { name: 'z', of: ['x', 'y'] },
    functions: { grad, height, hessian: EXTREMA.functions.hessian, ...CONVEX.functions, ...RUN.functions, ...BOWL.functions, ...LINE.functions, ...LIMITS.functions, ...DUAL.functions, ...CORNERS.functions, ...NOISE.functions, ...NETWORK.functions },
  },
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'z = x^2 + 4y^2',
  reservedColors: 2,
  keys: [['x²', '^2'], ['√', 'sqrt('], ['|x|', '|x|'], ['( , )', '(1, 1)'], ['∇', 'grad(f, p)']],
  options: [{ key: 'tint', label: 'Высота', title: 'Чем выше, тем гуще синий', value: true, when: (items) => Boolean(landOf(items)) }],

  draw(plane, now) {
    const { items, options } = now, f = landOf(items);
    drawMap(plane, f, { tint: options.tint });
    plane.axes({ grid: !f });
    if (!f) drawLines(plane, items);
    paint(plane, shapes, now);
    for (const it of items) if (isPoint(it) && it.kind === 'value') { plane.dot(it.value, 5, it.color); if (it.name) plane.tag(it.name, it.value); }
    return { runs: tr(items.some(isWay) ? 'Скатиться' : ofType(items, 'chord').length || isDeep(items) ? 'Пройти' : '') };
  },
  panels: { surface: surfacePanel, section: cutPanel, error: errorPanel, step: stepPanel, dual: dualPanel, pairs: pricePanel, route: routePanel, data: dataPanel, tape: tapePanel, layers: layersPanel },
  draws: (it) => Boolean(it.shape) || isLand(it) || isLine(it) || isPoint(it),
  colorOf: (it) => (isMain(it) ? body() : undefined),
  readout(z, { items }) {
    const f = landOf(items), at = `(${z.map((v) => show(v, 3)).join(', ')})`, high = f?.(...z);
    return Number.isFinite(high) ? T`${at}  высота ${show(high, 3)}` : at;
  },
};
