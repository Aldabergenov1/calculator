// The network itself: units in columns, wires between them. Blue goes forward: what every unit says. Orange goes back: how the loss answers to it.
// Thick wires have large weights, dashed ones have negative weights, gray ones carry nothing because their unit is silent.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { isNumber, show } from '../../engine/values.js';
import { backward, forward, netOf, valueOf } from './net.js';

export const ahead = () => colors.series[1]; // blue
export const back = () => colors.series[0];  // orange
const MOST = 8; // units of one column that still can be read

/** One input on its way through the network f; with an answer after it, at = (x, y) or (x₁, x₂, y), the loss goes back. */
export const wires = {
  args: 2, color: ahead,
  make([f, at]) {
    const { sizes } = netOf(f), all = [at].flat(), d = sizes[0];
    if (sizes.at(-1) !== 1 || !all.every(isNumber) || (all.length !== d && all.length !== d + 1)) throw new Error(d === 1 ? T`Нужен вход x или пара из входа и ответа: (1, 2)` : T`Нужны ${d} входа, а с ответом на одно число больше`);
    return { f, x: all.slice(0, d), y: all[d] ?? null };
  },
  describe({ f, x, y }) { const out = valueOf(f.net, ...x); return y === null ? [T`на выходе ${show(out, 4)}`] : [T`на выходе ${show(out, 4)}, потеря ${show((out - y) ** 2, 4)}`]; },
  over(plane, { f, x, y }) {
    if (x.length !== 1) { if (x.length === 2) plane.dot(x, 6, ahead()); return; }
    const out = valueOf(f.net, ...x);
    plane.line([[x[0], 0], [x[0], out]], { color: ahead(), width: 1.4, dash: [4, 4] });
    if (y !== null) { plane.line([[x[0], out], [x[0], y]], { color: back(), width: 3 }); plane.dot([x[0], y], 6, colors.ink); }
    plane.dot([x[0], out], 6, ahead());
  },
};

export const wiresPanel = {
  label: 'Провода', title: 'Синее идёт вперёд: что говорит каждый узел. Оранжевое идёт назад: как потеря отвечает на его изменение', when: (items) => ofType(items, 'wires').length > 0,
  draw(plane, { items, s }) {
    const [shape] = ofType(items, 'wires');
    if (!shape) return { empty: T`Напиши wires(f, 1), и здесь появится сеть с числами в узлах.` };
    const { net } = shape.f, { sizes, W } = net, run = forward(net, shape.x), miss = shape.y === null ? null : backward(net, run, [2 * (run.a.at(-1)[0] - shape.y)]);
    if (Math.max(...sizes) > MOST) return { empty: T`Больше ${MOST} узлов в слое здесь не прочитать.` };
    plane.view = { x: 0, y: 0, scale: 1 };
    const last = sizes.length - 1, high = Math.min(74, (plane.h - 30) / Math.max(...sizes)), wide = (plane.w - 110) / last, r = Math.max(9, Math.min(21, 0.38 * wide, 0.5 * high - (miss ? 11 : 4)));
    const place = (k, j) => [(k - last / 2) * wide, ((sizes[k] - 1) / 2 - j) * high];
    const stage = s * (miss ? 2 : 1) * last, went = (k) => Math.min(1, Math.max(0, stage - k)), came = (k) => Math.min(1, Math.max(0, stage - last - (last - 1 - k))); // how far the wave is along the wires after the layer k
    const along = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], thick = (w) => Math.min(6, 1 + 1.6 * Math.abs(w));
    W.forEach((w, k) => w.forEach((row, i) => row.forEach((v, j) => {
      if (!v) return;
      const [p, q] = [place(k, j), place(k + 1, i)], silent = k > 0 && run.a[k][j] === 0, style = { width: thick(v), dash: v < 0 ? [7, 6] : [] };
      plane.line([p, q], { ...style, color: colors.axis, alpha: 0.8 });
      if (!silent && went(k)) plane.line([p, along(p, q, went(k))], { ...style, color: ahead(), alpha: 0.75 });
      if (miss && came(k) && miss.dz[k + 1][i]) { const lift = 0.5 * thick(v) + 2.5, up = ([x, y]) => [x, y - lift]; plane.line([up(q), up(along(q, p, came(k)))], { color: back(), width: 1.8, dash: style.dash }); }
    })));
    const { ctx } = plane;
    sizes.forEach((n, k) => { for (let j = 0; j < n; j++) {
      const at = place(k, j), known = k === 0 || went(k - 1) === 1, quiet = k > 0 && k < last && run.a[k][j] === 0, [x, y] = plane.px(at);
      plane.dot(at, r, colors.paper, known ? (quiet ? colors.axis : ahead()) : colors.grid, 2.4);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (known) plane.write(show(run.a[k][j], 3), x, y, quiet ? colors.label : ahead());
      if (miss && (k === last ? went(last - 1) === 1 : came(k) === 1)) plane.write(show(miss.da[k][j], 3), x, y + r + 10, back());
    } });
    return { title: miss ? T`Вперёд синие значения, назад оранжевые производные` : T`Серые узлы молчат` };
  },
};
export const isNet = (v) => Boolean(v?.net) && !isNumber(v);
