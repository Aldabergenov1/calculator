// Differential equations: the reader writes y' = x - y or x' = y, y' = -x, and the field and its solutions are drawn.
// systems.js: which equations go together; base.js: what a system and its figures are; one file for each kind of system.
// Orange is a rate, blue is a solution. Rows never get these two colors.
import { T } from '../../engine/i18n.js';
import { paint } from '../../engine/figures.js';
import { isMatrix, isVector } from '../../engine/values.js';
import { PARAMETER, diagramPanel, hillPanel } from './axis.js';
import { graph, rate, shared } from './base.js';
import { bodiesPanel } from './coupled.js';
import { FIELD, areasPanel, changePanel, errorsPanel, gapPanel, slopePanel } from './line.js';
import { LINEARITY, tracePanel } from './linearity.js';
import { NONLINEAR, lensPanel, pendulumPanel } from './nonlinear.js';
import { PLANE, kicksPanel, responsePanel, rootsPanel, springPanel } from './planar.js';
import { equations } from './systems.js';
import { timePanel } from './time.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const shapes = { // in the order of drawing
  ...NONLINEAR.shapes, ...LINEARITY.shapes, ...FIELD, ...PARAMETER, ...PLANE,
  picard: shared('picard', [2, 3], { color: undefined }), orbit: shared('orbit', [1, 3]),
};
const functions = {
  ...LINEARITY.functions, ...NONLINEAR.functions,
  flow: { args: 2, field: true, f: (system, p, t) => system.flow(p, t) },
};
export const language = { shapes, equations, graph: { name: 'y', of: ['x'] }, functions };

const isGraph = (it) => it.kind === 'func' && it.vars.length === 1 && it.vars[0] === 'x'; // f(t) is a force, it has no place over x

export const subject = {
  id: 'flows', label: 'Траектории', title: 'Дифференциальные уравнения: поле и его траектории', layout: 'equal',
  language,
  examples: EXAMPLES,
  guide: GUIDE,
  sample: "y' = x - y",
  reservedColors: 2,
  keys: [["y'", "y' = "], ["x'", "x' = "], ["x''", "x'' = "], ['x²', '^2'], ['√', 'sqrt('], ['π', 'π'], ['θ', 'θ'], ['eˣ', 'exp('], ['( , )', '(0, 1)']],
  options: [],

  draw(plane, now) {
    const { items, scene: { system } } = now, equation = items.find((it) => it.kind === 'rate');
    if (equation && system) { plane.fade = equation.fade; system.draw(plane, now); plane.fade = 1; } else plane.axes();
    for (const it of items) if (isGraph(it)) { plane.fade = it.fade; plane.line(graph(plane, it.fn), { color: it.color }); }
    paint(plane, shapes, now);
    for (const it of items) if (isVector(it.value) && it.kind === 'value' && it.value.length === 2) { plane.fade = it.fade; plane.dot(it.value, 5, it.color); if (it.name) plane.tag(it.name, it.value); }
    paint(plane, shapes, now, 'over');
    const runs = items.map((it) => it.shape?.runs).find(Boolean);
    return { runs: runs === 'along' ? T`Провести` : runs ? T`Пустить` : '' };
  },

  panels: { slope: slopePanel, time: timePanel, change: changePanel, areas: areasPanel, gap: gapPanel, errors: errorsPanel, diagram: diagramPanel, hill: hillPanel, spring: springPanel, roots: rootsPanel, trace: tracePanel, bodies: bodiesPanel, lens: lensPanel, pendulum: pendulumPanel, response: responsePanel, kicks: kicksPanel },
  draws: (it) => (it.kind !== 'func' || isGraph(it)) && !isMatrix(it.value), // a matrix is a number for other rows
  colorOf: (it) => (it.kind === 'rate' ? rate() : undefined),
  readout: (z, { scene }) => scene.system?.readout?.(z) ?? '',
};
