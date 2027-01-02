// The world on the plane: cells, values in blue, arrows of a policy, and one cell taken apart: where its value comes from.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isVector, show } from '../../engine/values.js';
import { MOVES, actionValue, cellOf, indexOf, inside, isEnd, isOpen, near, placeIn, policyOf, step, tableOf, worldOf } from './world.js';

export const FONT = '"CMU Serif", "Cambria Math", Cambria, Georgia, serif';
export const blue = () => colors.series[1];   // what the program thinks
export const orange = () => colors.series[0]; // what the world answered
/** A number for a cell: whole ones as they are, the others with so many digits that they fit. */
export const brief = (x) => { const r = Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2); return (Number(r) === Math.round(x) && Math.abs(x - Math.round(x)) < 5e-3 ? String(Math.round(x) + 0) : r).replace('-', '−'); };
const signed = (x) => (x > 0 ? `+${brief(x)}` : brief(x));
export const square = ([x, y], h = 0.5) => [[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]];
export const centered = (plane, text, x, y, color, size, style = '') => { plane.ctx.textAlign = 'center'; plane.ctx.textBaseline = 'middle'; plane.write(text, x, y, color, `${style} ${size}px ${FONT}`.trim()); };

/** Handles of the points of a figure: the arguments from the number `from` on are cells, and the hand moves them from cell to cell. */
/** corner: the point stands in the corner of its cell, so that the number in the middle can be read. */
export const cellHandles = (w, points, from, corner = false) => points.map((z, k) => ({ arg: from + k, parts: [0, 1], at: corner ? [near(z)[0] - 0.34, near(z)[1] + 0.34] : near(z), value: (to) => { const [x, y] = near(to); return [Math.max(1, Math.min(w.w, x)), Math.max(1, Math.min(w.h, y))]; } }));

/** Cells with walls and rewards. numbers: false where the values are written into the cells. */
function drawLand(plane, w, side) {
  for (let y = 1; y <= w.h; y++) for (let x = 1; x <= w.w; x++) {
    const k = indexOf(w, [x, y]);
    if (!isOpen(w, k)) plane.line(square([x, y]), { color: colors.axis, width: 1, closed: true, fill: colors.axis });
    else plane.line(square([x, y]), { color: colors.grid, width: 1.4, closed: true });
  }
  plane.line([[0.5, 0.5], [w.w + 0.5, 0.5], [w.w + 0.5, w.h + 0.5], [0.5, w.h + 0.5]], { color: colors.ink, width: 2, closed: true });
  if (side > 26) { // numbers of columns and rows, the names of cells in the formulas
    for (let x = 1; x <= w.w; x++) { const [a, b] = plane.px([x, 0.5]); centered(plane, String(x), a, b + 11, colors.label, 13); }
    for (let y = 1; y <= w.h; y++) { const [a, b] = plane.px([0.5, y]); centered(plane, String(y), a - 11, b, colors.label, 13); }
  }
}
function drawRewards(plane, w, side) {
  for (const [k, { r, end, back }] of w.cells) {
    const z = cellOf(w, k), [x, y] = plane.px(z);
    if (back) plane.line(square(z, 0.5), { width: 0, closed: true, fill: orange(), alpha: 0.22 });
    else plane.line(square(z, end ? 0.44 : 0.3), { color: orange(), width: end ? 2.6 : 1.6, closed: true, dash: end ? [] : [4, 4] });
    centered(plane, signed(r), x, y - (side > 24 ? side * 0.27 : 0), orange(), Math.max(11, Math.min(20, side * 0.34)));
  }
}

const sideOf = (plane) => 1 / plane.view.scale;
export const GRID_SHAPES = {
  grid: { // the world; the points after it can be dragged from cell to cell
    args: [1, 9], fixed: true, color: () => colors.ink,
    make([W, ...points]) { const w = worldOf(W); return { w, handles: cellHandles(w, points, 1, true) }; },
    describe: ({ w }) => [[T`шаг стоит ${show(w.step)}`, w.slip ? T`мимо уводит с вероятностью ${show(w.slip)}` : ''].filter(Boolean).join(', ')],
    under(plane, { w }) { drawLand(plane, w, sideOf(plane)); },
    over(plane, { w }) { drawRewards(plane, w, sideOf(plane)); },
  },
  field: { // values: the denser the blue, the more a cell is worth
    args: 1, color: blue,
    make([V]) { return { t: tableOf(V) }; },
    describe: ({ t }) => { const list = t.v.filter((_, k) => isOpen(t.world, k) && !isEnd(t.world, k)); return [T`от ${show(Math.min(...list), 3)} до ${show(Math.max(...list), 3)}`]; },
    under(plane, { t: { world: w, v } }, { items }) {
      const side = sideOf(plane), list = v.filter((_, k) => isOpen(w, k) && !isEnd(w, k)), low = Math.min(0, ...list), high = Math.max(0, ...list), span = high - low || 1, room = items.some((it) => it.shape?.type === 'arrows');
      v.forEach((x, k) => {
        if (!isOpen(w, k) || isEnd(w, k) || w.cells.get(k)?.back) return;
        const z = cellOf(w, k), [a, b] = plane.px(z);
        plane.line(square(z, 0.47), { width: 0, closed: true, fill: blue(), alpha: 0.5 * ((x - low) / span) });
        if (side > 34 && !w.cells.has(k)) centered(plane, brief(x), a, b - (room ? side * 0.2 : 0), colors.ink, Math.max(11, Math.min(18, side * 0.27)));
      });
    },
  },
  arrows: { // moves of a policy; equally good ones are all drawn
    args: 1, color: blue,
    make([P]) { return policyOf(P); },
    draw(plane, { world: w, p }, { items }) {
      const low = items.some((it) => it.shape?.type === 'field') && sideOf(plane) > 34 ? 0.2 : 0, long = low ? 0.2 : 0.3;
      p.forEach((row, k) => {
        if (!isOpen(w, k) || isEnd(w, k) || w.cells.get(k)?.back) return;
        const [x, y] = cellOf(w, k), many = row.filter((c) => c > 0.02).length > 1, most = Math.max(...row);
        row.forEach((chance, a) => { if (chance < 0.02) return; const [dx, dy] = MOVES[a], from = many ? 0 : -long; plane.arrow([x + from * dx, y - low + from * dy], [x + long * dx * (0.4 + 0.6 * chance / most), y - low + long * dy * (0.4 + 0.6 * chance / most)], { color: blue(), width: many ? 1 + 1.6 * chance / most - 0.8 * (chance === most && most < 0.6) : 2.6 }); });
      });
    },
  },
  look: { // one cell for the tab "Cell"
    args: 2, fixed: true, color: blue,
    make([V, z]) { const t = tableOf(V); if (!isVector(z)) throw new Error(T`Нужна клетка: (2, 1)`); return { t, k: placeIn(t.world, z), handles: cellHandles(t.world, [z], 1, true) }; },
    describe: ({ t, k }) => [isEnd(t.world, k) ? T`здесь эпизод кончается` : T`ценность ${show(t.v[k], 4)}`],
    over(plane, { t, k }) { plane.line(square(cellOf(t.world, k), 0.47), { color: blue(), width: 3.4, closed: true }); },
  },
};

/** The equation of Bellman for one cell: four neighbors, what every move is worth, and what comes out of them. */
export const cellPanel = {
  label: 'Клетка', title: 'Откуда взялась ценность клетки: награда за шаг и соседи', when: (items) => ofType(items, 'look').length > 0,
  draw(plane, { items }) {
    const [shape] = ofType(items, 'look');
    if (!shape) return { empty: T`Напиши look(V, (2, 1)), и здесь появится клетка с соседями.` };
    const { t: { world: w, gamma, p, v, before, sweeps }, k } = shape;
    if (isEnd(w, k)) return { empty: T`Здесь эпизод кончается, дальше наград нет.` };
    plane.view = { x: 0, y: 0, scale: 1 };
    const side = Math.min(plane.w / 4.6, (plane.h - 20) / 3.5, 92), far = 1.32 * side, size = Math.max(12, Math.min(18, side * 0.24)), q = MOVES.map((_, a) => actionValue(w, before, gamma, k, a)), top = Math.max(...q);
    const box = (z, style) => plane.line(square([0, 0], side / 2).map(([a, b]) => [a + z[0], b + z[1]]), { closed: true, ...style }), put = (text, z, color, big = size) => { const [x, y] = plane.px(z); centered(plane, text, x, y, color, big); };
    MOVES.forEach(([dx, dy], a) => {
      const z = [dx * (far + (dx ? 0.25 * side : 0)), dy * far], [x, y] = cellOf(w, k), at = [x + dx, y + dy], go = step(w, k, a), wall = go.to === k, used = p ? p[k][a] > 0 : q[a] > top - 1e-9 * Math.max(1, Math.abs(top));
      box(z, { color: wall ? colors.axis : colors.grid, width: 1.6, fill: wall && inside(w, at) ? colors.axis : null, alpha: wall && inside(w, at) ? 0.5 : 1 });
      const thing = go.to !== k && w.cells.get(go.to);
      if (!wall) put(go.end ? T`конец` : brief(before[go.to]), [z[0], z[1] + side * 0.22], go.end ? colors.label : colors.ink);
      else put(T`стена`, [z[0], z[1] + side * 0.22], colors.ink);
      if (thing) plane.line(square([0, 0], side * 0.46).map(([c, d]) => [c + z[0], d + z[1]]), { closed: true, color: orange(), width: 2 });
      put(`${used && !p ? '★ ' : ''}${brief(q[a])}`, [z[0], z[1] - side * 0.2], used ? blue() : colors.label, size * 1.05);
      const from = side * 0.54, to = far + (dx ? 0.25 * side : 0) - side * 0.54;
      if (used) plane.arrow([dx * from, dy * from], [dx * to, dy * to], { color: blue(), width: p && p[k][a] < 1 ? 1.8 : 2.8 });
    });
    box([0, 0], { color: blue(), width: 3 });
    put(brief(v[k]), [0, 0], blue(), size * 1.35);
    const best = q.indexOf(top), one = step(w, k, best);
    if (p) return { title: T`Среднее по ходам стратегии: ${brief(v[k])}` };
    if (w.slip || sweeps === 0) return { title: T`Лучший из четырёх ходов: ${brief(top)}` };
    return { title: one.end ? T`Лучший ход даёт ${brief(one.r)}, и эпизод кончается` : T`Лучший ход: ${brief(one.r)} + ${show(gamma, 3)} · ${brief(before[one.to])} = ${brief(top)}` };
  },
};
