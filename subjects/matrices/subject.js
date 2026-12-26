// Linear algebra on the plane. A visible 2x2 matrix moves the whole plane: the grid, typed vectors and figures travel with it.
// Several matrices act one after another in the order of rows. Computed vectors (w = A v) belong to the plane after the
// motion and stay in place, so an arrow that has arrived lands exactly on its computed image.
// kernel(A) and solutions(A, b) are the points that A sends to 0 and to b: they travel with the plane and fall together.
// image(A) is where the plane can get, so it stays in place. With the switch 3D the same goes on in space, see solid.js.
import { T } from '../../engine/i18n.js';
import * as V from '../../engine/values.js';
import { FLAT, axisColors, drawCell, drawGrid, drawItems, isArrow, projection, written } from './flat.js';
import { cross, drawSolid, foot, fromColumns, isSolid, solidShapes, spin } from './solid.js';
import { fit, integral } from './data.js';
import { center, covariance, left, mean, night, pinv, right, singular, stretch } from './svd.js';
import { eigenvalues, rank } from './spaces.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

export const language = {
  functions: {
    rotation: { args: 1, f: (a) => V.matrix([[Math.cos(a), -Math.sin(a)], [Math.sin(a), Math.cos(a)]]) },
    columns: { args: 3, f: fromColumns },
    basis: { args: 2, f: (u, v) => V.fromColumns([V.pair(u), V.pair(v)]) },
    rank: { args: 1, f: rank },
    eigenvalues: { args: 1, f: eigenvalues },
    fit: { args: 1, f: fit },
    singular: { args: 1, f: singular },
    left: { args: 1, f: left },
    right: { args: 1, f: right },
    stretch: { args: 1, f: stretch },
    pinv: { args: 1, f: pinv },
    mean: { args: 1, f: mean },
    center: { args: 1, f: center },
    covariance: { args: 1, f: covariance },
    night: { args: 2, f: night },
    integral: { args: 3, bind: 'x', f: integral },
    trace: { args: 1, f: (a) => { V.det(a); return a.m.reduce((s, row, k) => s + row[k], 0); } },
    cross: { args: 2, f: cross },
    spin: { args: 2, f: spin },
    foot: { args: 3, f: foot },
    proj: { args: 2, f: projection },
    column: { args: 2, f: (a, k) => V.columns(a)[k - 1] ?? [NaN] },
  },
  shapes: { ...FLAT, ...solidShapes },
};

const isMap = (it, size = 2) => V.isMatrix(it.value) && V.shapeOf(it.value) === `${size}x${size}`;

/** Matrix of the plane at the moment s: each matrix grows from the identity in its share of the time. */
export function motionAt(matrices, s, size = 2) {
  return matrices.reduce((m, a, k) => {
    const part = Math.max(0, Math.min(1, s * matrices.length - k)), I = V.identity(size);
    return V.mul(V.add(I, V.mul(part, V.sub(a, I))), m);
  }, V.identity(size));
}

/** Visible matrices of the right size and where they have brought the plane or space by the moment s. */
function motion(items, { space }, s) {
  const size = space ? 3 : 2, maps = items.filter((it) => isMap(it, size) && it.fade > 0.5);
  return { maps, m: motionAt(maps.map((it) => it.value), s, size) };
}
const hasMap = (items) => items.some((it) => !it.error && (isMap(it) || isMap(it, 3)));
/** Something to show in space. Rows of equations are also written as three numbers, but there is nothing to see there. */
const hasSolid = (items) => items.some((it) => !it.error && (isMap(it, 3) || isSolid(it.shape) || (V.isVector(it.value) && it.value.length === 3))) && !items.some((it) => it.shape?.equation);

export const subject = {
  id: 'matrices', label: 'Матрицы', title: 'Векторы и матрицы на плоскости и в пространстве', layout: 'beside',
  language,
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'v = (1, 2)',
  reservedColors: ({ space }) => (space ? 3 : 2),
  solid: ({ space }) => space,
  turn: { yaw: 0.6, tilt: 0.4 },
  keys: [['[ ; ]', '[1, 0; 0, 1]'], ['( , )', '(1, 0)'], ['A⁻¹', '^-1'], ['√', 'sqrt('], ['π', 'π']],
  options: [
    { key: 'grid', label: 'Сетка', title: 'Сетка, которая движется вместе с плоскостью', value: true },
    { key: 'cell', label: 'Клетка', title: 'Образ единичного квадрата и его площадь со знаком', value: false, when: hasMap },
    { key: 'ghosts', label: 'След', title: 'Бледно показать, где фигуры были до преобразования', value: true, when: hasMap },
    { key: 'space', label: '3D', title: 'Пространство: векторы из трёх чисел, матрицы 3×3', value: false, when: hasSolid },
  ],

  draws: (it, { space }) => !V.isVector(it.value) || it.value.length === 2 || (space && it.value.length === 3), // on the plane three numbers are an equation, not an arrow

  draw(plane, { items, options, s, turn, view, panel }) {
    const size = options.space ? 3 : 2, { maps, m } = motion(items, options, s), done = Math.ceil(s * maps.length - 1e-9);
    const name = maps.slice(0, done).map((it) => it.name || '').reverse().join(' '), result = { runs: maps.length > 0 && T`Преобразовать` };
    if (options.space) { drawSolid(plane, { items, maps, m, turn, size: view.size, options, name, axes: panel === 'graph' ? ['1', 'x', 'x²'] : undefined }); return result; }
    plane.axes({ grid: options.grid });
    if (maps.length && options.grid) drawGrid(plane, m);
    if (options.cell) drawCell(plane, m);
    if (maps.length) V.columns(m).forEach((column, k) => plane.arrow([0, 0], column, { color: axisColors()[k], width: 3.5 * (1 + 0.4 * Math.max(...maps.map((it) => it.mark))) }));
    drawItems(plane, items, m, { ghosts: options.ghosts, name });
    return result;
  },

  panels: {
    before: {
      label: 'До', title: 'Плоскость до преобразования', when: hasMap,
      draw(plane, { items, view, options, turn }) {
        plane.view = { x: view.x, y: view.y, scale: (2 * view.size) / Math.min(plane.w, plane.h) };
        if (options.space) { drawSolid(plane, { items: items.filter((it) => it.shape || it.kind === 'point'), maps: [], m: V.identity(3), turn, size: view.size, options }); return { title: T`Пространство до преобразования` }; }
        plane.axes({ grid: false });
        if (options.grid) drawGrid(plane, V.identity(2));
        if (options.cell) drawCell(plane, V.identity(2));
        drawItems(plane, items.filter((it) => it.shape || it.kind === 'point'), V.identity(2));
        for (const it of items) if (it.kind === 'point' && isArrow(it)) plane.tag(it.name, it.value);
        return { title: T`Плоскость до преобразования` };
      },
    },
    /** The same motion as it is seen by one who counts steps along the arrows b1 and b2: these arrows are the usual axes here. */
    basis: {
      label: 'В базисе b₁, b₂', title: 'То же движение, записанное в координатах базиса из строк b1 и b2', when: (items) => ['b1', 'b2'].every((name) => items.some((it) => it.name === name)),
      draw(plane, { scene, items, options, s, view }) {
        const [b1, b2] = ['b1', 'b2'].map((name) => scene.byName.get(name)?.value), known = [b1, b2].every((b) => V.isVector(b) && b.length === 2);
        if (!known || options.space || Math.abs(V.det(V.fromColumns([b1, b2]))) < 1e-9) return { empty: T`Нужны строки b1 и b2: две стрелки не на одной прямой` };
        const b = V.fromColumns([b1, b2]), back = V.inverse(b), { maps, m } = motion(items, options, s), here = V.mul(back, V.mul(m, b));
        plane.view = { x: 0, y: 0, scale: (2 * view.size) / Math.min(plane.w, plane.h) };
        plane.axes({ grid: false });
        drawGrid(plane, here);
        V.columns(here).forEach((column, k) => plane.arrow([0, 0], column, { color: axisColors()[k], width: 3.5 }));
        drawItems(plane, items.filter((it) => isArrow(it) && it.name !== 'b1' && it.name !== 'b2').map((it) => ({ ...it, value: V.mul(back, it.value) })), here, { ghosts: options.ghosts });
        return { title: maps.length ? T`Матрица в этом базисе ${V.show(V.mul(back, V.mul(maps.reduce((all, it) => V.mul(it.value, all), V.identity(2)), b)), 3)}` : T`Те же точки, адреса по b₁ и b₂` };
      },
    },
    /** Vectors as functions: three numbers are a + bx + cx², two numbers are a cos x + b sin x. */
    graph: {
      label: 'График', title: 'Вектор как функция: (a, b, c) это a + bx + cx², а (a, b) это a cos x + b sin x', when: hasSolid, // for flat arrows the tab is there only if the scene opens it: they are rarely functions
      draw(plane, { items, options, s }) {
        const size = options.space ? 3 : 2, { m } = motion(items, options, s), shown = items.filter((it) => V.isVector(it.value) && it.value.length === size);
        if (!shown.length) return { empty: T`Нужен вектор из двух или трёх чисел` };
        plane.view = { x: 0, y: size === 3 ? 0.8 : 0, scale: 7 / Math.min(plane.w, plane.h) };
        plane.axes();
        const [x0, x1] = plane.bounds, f = size === 3 ? ([a, b, c], x) => a + b * x + c * x * x : ([a, b], x) => a * Math.cos(x) + b * Math.sin(x);
        for (const it of shown) {
          const v = it.kind === 'point' ? V.mul(m, it.value) : it.value;
          plane.fade = it.fade;
          plane.line(Array.from({ length: 181 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / 180; return [x, f(v, x)]; }), { color: it.color, width: 2.5 });
        }
        plane.fade = 1;
        return { title: size === 3 ? T`Те же векторы: a + bx + cx²` : T`Те же векторы: a cos x + b sin x` };
      },
    },
  },

  describe(it, scene, { space } = {}) {
    if (isSolid(it.shape) && !space) return [T`видно в пространстве: включи 3D`];
    if (it.shape?.equation) {
      const [a, b, c] = it.shape.equation, note = a || b ? '' : V.round(c, 9) === 0 ? T`подходит любая точка` : T`таких точек нет`;
      return [written(it.shape.equation) + (note && `: ${note}`)];
    }
    if (it.shape?.note) return [it.shape.note];
    if (!isMap(it) && !isMap(it, 3)) return undefined;
    const area = T`определитель ${V.show(V.det(it.value), 4)}`;
    return it.kind === 'matrix' ? [area] : [`= ${V.show(it.value, 4)}`, area];
  },
};
