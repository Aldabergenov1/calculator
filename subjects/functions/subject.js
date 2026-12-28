// Calculus on two floors: the plane and the panel under it have the same x and the same scale.
// Orange is a rate, blue is an accumulated amount, see graph.js. Rows never get these two colors.
import { T } from '../../engine/i18n.js';
import { ofType, paint } from '../../engine/figures.js';
import { isVector, pair } from '../../engine/values.js';
import { graph, isGraph, numbers } from './graph.js';
import { AREAS, areaPanel, bodyPanel, swapPanel } from './areas.js';
import { EQUATIONS } from './equations.js';
import { LIMITS } from './limits.js';
import { SLOPES, drawChain, slopePanel } from './slopes.js';
import { integral } from './integral.js';
import { EXAMPLES } from './examples.js';
import { GUIDE } from './guide.js';
import './i18n.js';

const shapes = { // in the order of drawing
  ...AREAS,
  ...EQUATIONS,
  ...LIMITS,
  ...SLOPES,
  segment: { args: 2, make: (ends) => ({ points: ends.map(pair) }), draw(plane, { points }, { item }) { plane.line(points, { color: item.color }); } },
};

export const language = {
  shapes,
  graph: { name: 'y', of: ['x'] },
  functions: {
    integral: { args: 3, bind: 'x', f: (f, a, b) => { numbers(a, b); return integral(f, a, b); } }, // integral(f, 0, 1)
    sum: { // sum(1/n^2, 1, 50)
      args: 3, bind: 'n', repeats: true, f: (f, from, to) => {
        numbers(from, to);
        if (to - from > 1e5 || Math.max(Math.abs(from), Math.abs(to)) > 1e15) throw new Error(T`Слишком много слагаемых`); // above 2^53 n + 1 is n again
        let s = 0;
        for (let n = Math.ceil(from); n <= to; n++) s += f(n);
        return s;
      },
    },
    factorial: { args: 1, f: (n) => { numbers(n); if (n < 0 || !Number.isInteger(n)) return NaN; if (n > 170) return Infinity; let p = 1; for (let k = 2; k <= n; k++) p *= k; return p; } },
    piece: { args: 4, f: (x, at, left, right) => (x < at ? left : right) }, // piece(x, 1, x^2, 2 - x): one formula before 1, another after it
  },
};

export const subject = {
  id: 'functions', label: 'Функции', title: 'Графики, производная, интеграл, ряды и дифференциальные уравнения', layout: 'under',
  language,
  examples: EXAMPLES,
  guide: GUIDE,
  sample: 'y = x^2',
  reservedColors: 2,
  keys: [['x²', '^2'], ['√', 'sqrt('], ['π', 'π'], ['|x|', '|x|'], ['ε', 'ε'], ['δ', 'δ'], ['∫', 'integral(f, 0, 1)']],
  options: [{ key: 'grid', label: 'Сетка', title: 'Линии координатной сетки', value: true }],

  draw(plane, now) {
    const { items, scene, options } = now, [chain] = ofType(items, 'chain'), has = (type) => ofType(items, type).length > 0;
    if (chain) { drawChain(plane, chain, scene); return {}; } // rulers instead of axes
    plane.axes({ grid: options.grid });
    paint(plane, shapes, now, 'under');
    for (const it of items) if (isGraph(it)) { plane.fade = it.fade; plane.line(graph(plane, it.fn), { color: it.color }); }
    paint(plane, shapes, now);
    for (const it of items) if (isVector(it.value) && it.kind === 'value') { plane.fade = it.fade; plane.dot(it.value, 5, it.color); if (it.name) plane.tag(it.name, it.value); }
    paint(plane, shapes, now, 'over');
    return { runs: has('area') ? T`Накопить` : has('lens') ? T`Приблизить` : has('chord') ? T`Сдвинуть хорду` : '' };
  },

  panels: { area: areaPanel, slope: slopePanel, swap: swapPanel, body: bodyPanel },
};
