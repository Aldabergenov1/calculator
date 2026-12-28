// Two qubits in the state cos t |00⟩ + sin t |11⟩ and what they answer to separate questions.
import { T } from '../../engine/i18n.js';
import { Space } from '../../engine/space.js';
import { colors } from '../../engine/theme.js';
import { matrix, number, show } from '../../engine/values.js';
import { box, extra, needed, put } from '../bits/columns.js';
import { whole } from '../bits/law.js';
import { I } from '../bits/tables.js';
import { arrow, axis, first, globe, second, shifted, small } from './ball.js';
import { ket, S } from './states.js';

/** The state of one of the two, when nothing is known about the other. */
export const half = (t) => [0, 0, Math.cos(2 * number(t))];
/** Joint probabilities of the answers yes and no: the first one is asked along the angle u, the second one along v. */
export function answers(t, u, v) {
  const [cu, su, cv, sv] = [Math.cos(number(u)), Math.sin(u), Math.cos(number(v)), Math.sin(v)], z = Math.cos(2 * number(t)), both = cu * cv + Math.sin(2 * t) * su * sv;
  return matrix([1, -1].map((a) => [1, -1].map((b) => Math.max(0, (1 + z * (a * cu + b * cv) + a * b * both) / 4))));
}
const agree = ({ m }) => m[0][0] + m[1][1];
/** The game: each player gets a random bit and answers with a bit; the answers must differ if both have got 1, otherwise agree. The first asks along 0 or u, the second along v or −v. */
export const win = (t, u, v) => (agree(answers(t, 0, v)) + agree(answers(t, 0, -v)) + agree(answers(t, u, v)) + 1 - agree(answers(t, u, -v))) / 4;

const APART = 1.35;
export const pair = { // pair(t, u, v): two balls, each with its half of the pair, and under them how often the answers meet
  args: [1, 3], color: needed,
  make([t, u = 0, v = 0]) { const J = answers(t, u, v); return { r: half(t), u: ket(u), v: ket(v), J, same: agree(J) }; },
  describe: ({ r, J, same }) => [T`вся пара: 0 бит, половина: ${show(S(r), 4)}`, T`ответы совпадают с вероятностью ${show(same, 4)}, общая информация ${show(I(J), 4)}`],
  draw(plane, { r, u, v, J }, { turn }) {
    [[-APART, u, first(), 'A'], [APART, v, second(), 'B']].forEach(([x, d, color, name]) => { const here = shifted(plane, [x, 0]); globe(here, turn, small(plane)); axis(here, turn, d, color); arrow(here, turn, r, needed()); plane.tag(name, [x - 0.85, 0.85], -10, -6, color); });
    J.m.forEach((row, i) => row.forEach((p, j) => {
      const x = 0.62 * (j - 0.5), y = -1.72 - 0.62 * (i - 0.5), side = 0.3 * Math.sqrt(p);
      box(plane, x - 0.3, x + 0.3, y - 0.3, y + 0.3, { color: colors.axis, width: 1 }); box(plane, x - side, x + side, y - side, y + side, { fill: i === j ? needed() : extra(), alpha: 0.45, width: 0 });
      put(plane, show(p, 3), [x, y], 0.6 / plane.view.scale + 14, colors.ink, small(plane) ? 11 : 15);
    }));
    [T`да`, T`нет`].forEach((text, k) => { put(plane, text, [-0.62 - 14 * plane.view.scale, -1.72 - 0.62 * (k - 0.5)], Infinity, first(), 15); put(plane, text, [0.62 * (k - 0.5), -1.1 + 12 * plane.view.scale], Infinity, second(), 15); });
  },
};

// A pair whose halves are both in the centre is a point of a tetrahedron: x, y, z are the mean products of the answers along the same axes.
const CORNERS = [[1, -1, 1], [1, 1, -1], [-1, 1, 1], [-1, -1, -1]], WORDS = ['00', '01', '10', '11'], MOVES = [() => T`ничего`, () => T`поворот на 180° вокруг x`, () => T`поворот на 180° вокруг z`, () => T`оба поворота`];
export const dense = { // dense(k): one of the four entangled pairs; a turn of one half leads from one to another
  args: 1, color: needed, make: ([k]) => ({ k: whole(0, 3, k) }),
  describe: ({ k }) => [T`первая половина: ${MOVES[k]()}; сообщение ${WORDS[k]}`, T`средние произведения ответов по осям x, y, z: ${show(CORNERS[k], 2)}`],
  draw(plane, { k }, { turn }) {
    const space = new Space(plane, turn), ends = [-1, 1];
    for (const a of ends) for (const b of ends) for (const line of [[[a, b, -1], [a, b, 1]], [[a, -1, b], [a, 1, b]], [[-1, a, b], [1, a, b]]]) space.line(line, { color: colors.axis, width: 1 });
    for (let skip = 0; skip < 4; skip++) space.face(CORNERS.filter((_, i) => i !== skip), { color: needed(), alpha: 0.1 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) space.line([CORNERS[i], CORNERS[j]], { color: needed(), width: 1.8 });
    if (k) space.arrow(CORNERS[0], CORNERS[k], { color: first(), width: 3.5 });
    CORNERS.forEach((at, i) => { space.dot(at, i === k ? 9 : 5, i === k ? extra() : needed()); space.tag(WORDS[i], at, i === k ? extra() : colors.ink, 11, -12); });
    [['x', [1.25, 0, 0]], ['y', [0, 1.25, 0]], ['z', [0, 0, 1.25]]].forEach(([text, at]) => { space.line([[0, 0, 0], at], { color: colors.label, width: 1, dash: [4, 4] }); space.tag(text, at, colors.label, 5, -6); });
    space.render();
  },
};
