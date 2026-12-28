// An answer that is itself random: p(x) is the probability of "yes" at x. The program says "yes" to the right of the threshold t. A false yes
// costs a, a missed yes costs b, and inputs come evenly from the world.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { number, show } from '../../engine/values.js';
import { WORLD, beyond, seen } from './sample.js';

const N = 800, inside = (x) => Math.max(-WORLD, Math.min(WORLD, x));
const cost = (c) => { if (!(number(c) >= 0)) throw new Error(T`Цена не бывает отрицательной`); return c; };
const chance = (p) => { for (const x of [-WORLD, -1.3, 0, 1.3, WORLD]) { const y = p(x); if (!(y >= -1e-9 && y <= 1 + 1e-9)) throw new Error(T`p(x) должна лежать от 0 до 1 при x от −4 до 4`); } return p; };
/** Integral over a part of the world, by the midpoints. */
const sum = (f, a, b) => { const h = (b - a) / N; let s = 0; for (let k = 0; k < N; k++) s += f(a + h * (k + 0.5)); return s * h; };
export const riskOf = (p, t, a, b) => { const c = inside(t); return (b * sum(p, -WORLD, c) + a * sum((x) => 1 - p(x), c, WORLD)) / (2 * WORLD); };

export const NOISE = { risk: { args: [2, 4], bind: 'x', f: (p, t, a = 1, b = 1) => riskOf(chance(p), number(t), cost(a), cost(b)) } };
export const choice = {
  args: [2, 4], bind: 'x', color: seen,
  make([p, t, a = 1, b = 1]) {
    chance(p); cost(a); cost(b);
    if (!(a + b > 0)) throw new Error(T`Хотя бы одна цена должна быть больше нуля`);
    return { p, t: number(t), a, b, risk: riskOf(p, t, a, b), handles: [{ arg: 1, at: [t, 0], value: (z) => inside(z[0]) }] };
  },
  describe: ({ risk, a, b }) => [T`средняя цена ${show(risk, 4)}`, T`говорить «да» выгодно там, где p(x) больше ${show(a / (a + b), 4)}`],
  under(plane, { p, t, a, b }) {
    const c = inside(t), most = Math.max(a, b), xs = (from, to) => Array.from({ length: 81 }, (_, k) => from + ((to - from) * k) / 80);
    plane.line([[-WORLD, 0], ...xs(-WORLD, c).map((x) => [x, p(x)]), [c, 0]], { closed: true, fill: seen(), width: 0, alpha: 0.08 + (0.5 * b) / most }); // missed
    plane.line([[c, 1], ...xs(c, WORLD).map((x) => [x, p(x)]), [WORLD, 1]], { closed: true, fill: seen(), width: 0, alpha: 0.08 + (0.5 * a) / most }); // false
    plane.line([[-WORLD, 1], [WORLD, 1]], { color: colors.axis, width: 1 });
  },
  draw(plane, { p, t, a, b }) {
    const fair = a / (a + b);
    plane.line([[-WORLD, fair], [WORLD, fair]], { width: 1.6, dash: [5, 5] });
    plane.line(Array.from({ length: 161 }, (_, k) => { const x = -WORLD + (k * WORLD) / 80; return [x, p(x)]; }), { color: beyond(), width: 3 });
    plane.line([[t, 0], [t, 1]], { color: seen(), width: 3 });
    plane.ctx.textBaseline = 'middle'; plane.ctx.textAlign = 'right'; const [x, y] = plane.px([t, 1]); plane.write(T`нет`, x - 8, y - 22, seen()); plane.ctx.textAlign = 'left'; plane.write(T`да`, x + 8, y - 22, seen());
  },
};
export const riskPanel = {
  label: 'Цена', title: 'Средняя цена ошибок при каждом пороге', when: (items) => ofType(items, 'choice').length > 0,
  draw(plane, { items }) {
    const [shape] = ofType(items, 'choice');
    if (!shape) return { empty: T`Напиши choice(p, t, 1, 1), и здесь появится цена при каждом пороге.` };
    const { p, a, b, t, risk } = shape, points = Array.from({ length: 81 }, (_, k) => { const x = -WORLD + (k * WORLD) / 40; return [x, riskOf(p, x, a, b)]; }), high = Math.max(...points.map(([, y]) => y)), scale = (2.3 * WORLD) / plane.w;
    plane.view = { x: 0, y: 0.45 * high, scale, tall: (plane.h * scale) / (1.3 * high) };
    plane.axes();
    plane.line(points, { color: beyond(), width: 2.6 });
    plane.line([[inside(t), 0], [inside(t), risk]], { color: seen(), width: 1.6, dash: [4, 5] });
    plane.dot([inside(t), risk], 6, seen());
    return { title: T`Порог ${show(t, 3)}, средняя цена ${show(risk, 3)}` };
  },
};
