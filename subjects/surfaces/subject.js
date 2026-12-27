// Functions of two variables: a map with level lines and, in the panel beside it, the same land in space.
// The first visible f(x, y) is the land. Orange is a rate, blue is the land or the surface itself, see vector.js. Rows never get these two.
import { T, tr } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { isVector, show, triple } from '../../engine/values.js';
import { mainRange, sample } from './terrain.js';
import { camera } from './surface.js';
import { drawMap, drawSurface, isLand, landOf, landRow, levelStepOn } from './relief.js';
import { LAND, roundPanel, sectionPanel } from './land.js';
import { EXTREMA, dataPanel } from './extrema.js';
import { FIELD, workPanel } from './field.js';
import { MOTION, moment } from './motion.js';
import { SPACE, drawFrame } from './space.js';
import { VOLUME, drawSolids, slicesPanel } from './volume.js';
import { WARP, sourcePanel } from './warp.js';
import { CONVEX, hasRegion } from './convex.js';
import { body, cross } from './vector.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const { lens, gradient, along, ...land } = LAND.shapes, { region, hull, ...convex } = CONVEX.shapes;
const shapes = { // in the order of drawing
  region, hull, ...FIELD.shapes, ...WARP.shapes, ...VOLUME.shapes, ...SPACE, ...MOTION.shapes, ...land, ...EXTREMA.shapes, ...convex, gradient, along, lens,
};
export const language = {
  shapes,
  graph: { name: 'z', of: ['x', 'y'] },
  functions: { cross: { args: 2, f: (u, v) => cross(triple(u), triple(v)) }, ...LAND.functions, ...EXTREMA.functions, ...FIELD.functions, ...MOTION.functions, ...VOLUME.functions, ...WARP.functions, ...CONVEX.functions },
};

const isPoint = (it) => isVector(it.value) && it.value.length === 2;
const solidsOf = (items) => items.filter((it) => it.shape?.solid).map((it) => it.shape);
const waterOf = (items) => ofType(items, 'water')[0]?.height;
/** Is there something flat that brings a picture of its own, without a land? */
const hasFlat = (items) => ofType(items, 'field', 'stream', 'carry', 'whirls', 'drift').length > 0;

/** Vectors, curves and surfaces in space. */
function drawSpace(plane, now) {
  const { items, turn, view, s } = now, reach = view.size;
  plane.view = { x: 0, y: 0, scale: (2.5 * reach) / Math.min(plane.w, plane.h) };
  const look = camera({ yaw: turn.yaw, tilt: Math.min(1.5, turn.tilt + 0.1) }, [view.x, view.y, 0.2 * reach], 1), at = (p) => look(p).slice(0, 2);
  drawFrame(plane, at, reach);
  paint(plane, shapes, { ...now, look, at, reach }, 'stand');
  const [run] = ofType(items, 'curve');
  if (!run) return { title: T`Пространство` };
  const { t, velocity, acceleration } = moment(run, s);
  return { title: T`t = ${show(t, 3)}, скорость ${show(Math.hypot(...velocity), 3)}, ускорение ${show(Math.hypot(...acceleration), 3)}` };
}

/** The land as a surface with everything that stands on it. */
function drawLand(plane, now) {
  const { items, turn, view, main } = now, row = landRow(items), f = row.fn, half = view.size, region = [view.x - half, view.x + half, view.y - half, view.y + half];
  const [low, top] = mainRange(sample(f, region, 40, 40).z), high = top > low ? top : low + 1, stretch = Math.min(1, (1.3 * half) / (high - low));
  const look = camera({ yaw: turn.yaw, tilt: Math.min(1.5, turn.tilt + 0.2) }, [view.x, view.y, (low + high) / 2], stretch);
  plane.view = { x: 0, y: 0, scale: Math.max((2.95 * half) / plane.w, (2.3 * half) / plane.h) };
  drawSurface(plane, f, region, look, { low, high, step: levelStepOn(main), water: waterOf(items) }, turn);
  const over = (p) => look([...p, f(...p)]), inside = ([x, y]) => x >= region[0] && x <= region[1] && y >= region[2] && y <= region[3];
  paint(plane, shapes, { ...now, f, region, half, low, look, over, inside }, 'lift');
  for (const it of items) if (isPoint(it) && inside(it.value)) { plane.dot(over(it.value), 5.5, it.color); if (it.name) plane.tag(it.name, over(it.value)); }
  return { title: stretch < 0.95 ? T`Поверхность ${row.name || 'z'}, высоты уменьшены в ${show(1 / stretch, 2)} раза` : T`Поверхность ${row.name || 'z'}` };
}

const surfacePanel = {
  label: 'Поверхность', title: 'Та же местность в объёме, поворачивается мышкой', turns: true,
  when: (items) => !items.some((it) => it.shape?.map) && (!(hasFlat(items) || hasRegion(items)) || landOf(items) || items.some((it) => it.shape?.space || it.shape?.solid)),
  draw(plane, now) {
    const { items } = now, solids = solidsOf(items);
    if (solids.length) { const small = drawSolids(plane, solids, now); return { title: small < 0.95 ? T`Тело, высоты уменьшены в ${show(1 / small, 2)} раза` : T`Тело` }; }
    if (items.some((it) => it.shape?.space)) return drawSpace(plane, now);
    return landOf(items) ? drawLand(plane, now) : { empty: T`Напиши функцию f(x, y), и здесь появится её поверхность.` };
  },
};

/** What moves along s: the first of these that is on the plane. */
const MOTIONS = [[['lens'], 'Приблизить'], [['ride', 'curve'], 'Поехали'], [Object.keys(WARP.shapes), 'Изогнуть'], [['descend', 'learn'], 'Скатиться'], [['chord'], 'Пройти'], [['sweep', 'sweepy'], 'Резать'], [['carry'], 'Поехали'], [['drift'], 'Течь'], [['whirls'], 'Сложить']];

export const subject = {
  id: 'surfaces', label: 'Поверхности', title: 'Функции двух переменных, поверхности и векторные поля', layout: 'equal',
  language,
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'z = x^2 - y^2',
  reservedColors: 2,
  keys: [['x²', '^2'], ['√', 'sqrt('], ['π', 'π'], ['( , )', '(1, 1)'], ['∇', 'grad(f, p)']],
  options: [{ key: 'tint', label: 'Высота', title: 'Чем выше, тем гуще синий', value: true, when: (items) => Boolean(landOf(items)) }],

  draw(plane, now) {
    const { items, options } = now, f = landOf(items);
    drawMap(plane, f, { tint: options.tint, water: waterOf(items) });
    plane.axes({ grid: !f && !hasFlat(items) && !ofType(items, ...Object.keys(WARP.shapes)).length });
    paint(plane, shapes, now);
    for (const it of items) if (isPoint(it) && it.kind === 'value') { plane.dot(it.value, 5, it.color); if (it.name) plane.tag(it.name, it.value); }
    paint(plane, shapes, now, 'over');
    return { runs: tr(MOTIONS.find(([types]) => ofType(items, ...types).length)?.[1] ?? '') };
  },
  panels: { surface: surfacePanel, round: roundPanel, section: sectionPanel, source: sourcePanel, data: dataPanel, slices: slicesPanel, work: workPanel },
  draws: (it) => Boolean(it.shape) || isLand(it) || isPoint(it),
  colorOf: (it) => (isLand(it) ? body() : undefined),
  readout(z, { items }) {
    const f = landOf(items), at = `(${z.map((v) => show(v, 3)).join(', ')})`, height = f?.(...z);
    return Number.isFinite(height) ? T`${at}  высота ${show(height, 3)}` : at;
  },
};
