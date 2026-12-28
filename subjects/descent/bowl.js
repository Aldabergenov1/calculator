// The shape of a bowl and the choice of one step along the slope.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { number, pair, show } from '../../engine/values.js';
import { BIND, add, body, ink, rate, size } from '../surfaces/vector.js';
import { armijo, bend, eigen, lineSearch, slope } from './ways.js';
import { startOf } from './run.js';

const searchOf = ([f, p, h, c = 0.25]) => { const start = startOf(p), d = slope(f, start).map((x) => -x), tried = armijo(f, start, d, number(h), number(c)); return { f, start, d, c, h, tried, best: lineSearch(f, start, d), search: true }; };

export const BOWL = {
  functions: {
    accepted: { args: [3, 4], bind: BIND, f: (...all) => searchOf(all).tried.at(-1) }, // the step that is taken after the halvings
    beststep: { args: 2, bind: BIND, f: (f, p) => { const start = startOf(p); return lineSearch(f, start, slope(f, start).map((x) => -x)); } },
  },
  shapes: {
    axes: { // the eigenvectors of the Hessian at p, each as long as the level line of a unit height goes along it
      args: 2, bind: BIND, color: ink, make: ([f, p]) => ({ at: pair(p), ...eigen(bend(f, p)) }),
      describe: ({ values: [a, b] }) => (a > 1e-9 ? T`собственные значения ${show(a, 4)} и ${show(b, 4)}, отношение ${show(b / a, 4)}` : T`собственные значения ${show(a, 4)} и ${show(b, 4)}`),
      draw(plane, { at, values, vectors }) {
        values.forEach((v, k) => { if (v > 1e-9) { const r = Math.sqrt(2 / v); plane.line([add(at, vectors[k], -r), add(at, vectors[k], r)], { color: k ? rate() : ink(), width: 3 }); } });
        plane.dot(at, 4.5, ink());
      },
    },
    search: { // the steps tried from p against the gradient: h, h/2, … until the height falls enough
      args: [3, 4], bind: BIND, color: rate, make: searchOf,
      describe: ({ tried, best }) => T`проб ${tried.length}, взят шаг ${show(tried.at(-1), 4)}, самый низкий был бы ${show(best, 4)}`,
      draw(plane, { f, start, d, tried }) {
        const at = (t) => { const p = add(start, d, t); return p.length === 1 ? [p[0], f(p[0])] : p; };
        if (start.length === 2) plane.line([at(0), at(1.3 * tried[0])], { color: ink(), width: 1.8, dash: [6, 5] });
        tried.forEach((t, k) => plane.dot(at(t), k === tried.length - 1 ? 7 : 4.5, k === tried.length - 1 ? rate() : colors.label));
        plane.dot(at(0), 5, ink());
      },
    },
  },
};

export const stepPanel = {
  label: 'Вдоль шага', title: 'Высота в зависимости от длины шага против градиента', when: (items) => items.some((it) => it.shape?.search),
  draw(plane, { items }) {
    const shape = items.find((it) => it.shape?.search)?.shape;
    if (!shape) return { empty: T`Напиши search(f, p, 1), и здесь появится высота вдоль шага.` };
    const { f, start, d, c, tried, best } = shape, at = (t) => f(...add(start, d, t)), reach = Math.max(1.15 * tried[0], 1.6 * best), g = size(d) ** 2, line = (t) => at(0) - c * t * g;
    const ts = Array.from({ length: 241 }, (_, k) => (reach * (k - 12)) / 228), low = Math.min(at(best), line(Math.min(reach, 1.6 * best))), high = at(0) + 0.9 * (at(0) - low), room = high - low || 1, scale = (1.14 * reach) / plane.w;
    plane.view = { x: 0.46 * reach, y: (low + high) / 2, scale, tall: (0.86 * plane.h * scale) / room };
    plane.axes();
    plane.line(ts.map((t) => [t, at(t)]), { color: body(), width: 3 });
    plane.line([[0, at(0)], [reach, at(0) - reach * g]], { color: rate(), width: 1.6, dash: [4, 5] });
    plane.line([[0, at(0)], [reach, line(reach)]], { color: rate(), width: 2.6 });
    tried.forEach((t, k) => plane.dot([t, at(t)], k === tried.length - 1 ? 7 : 4.5, k === tried.length - 1 ? rate() : colors.label));
    plane.dot([0, at(0)], 5, ink());
    return { title: T`Нужно попасть под сплошную прямую: взят шаг ${show(tried.at(-1), 4)}` };
  },
};
