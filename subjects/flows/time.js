// The panel "In time": the same motion against t. Figures give their lines in shape.time, see base.js.
import { T } from '../../engine/i18n.js';
import { show } from '../../engine/values.js';
import { between, rate } from './base.js';

export const timePanel = {
  label: 'Во времени', title: 'То же движение как график от времени', when: (items) => items.some((it) => it.shape?.time),
  draw(plane, { items, scene, main, s }) {
    const all = items.filter((it) => it.shape?.time).map((it) => it.shape.time);
    if (!all.length) return { empty: T`Напиши orbit(…), и здесь появится движение как график от t.` };
    const long = Math.max(...all.map((a) => a.T)), values = all.flatMap(({ T: end, lines }) => lines.flatMap(({ at }) => between(0, end, 160).map(at))).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
    let [low, high] = scene.system?.range?.(main) ?? [values[0] ?? -1, values.at(-1) ?? 1];
    if (!scene.system?.range) { const pad = 0.12 * (high - low) || 1; low -= pad; high += pad; }
    const scale = (1.08 * long) / plane.w;
    plane.view = { x: long * 0.48, y: (low + high) / 2, scale, tall: (plane.h * scale) / (high - low) };
    const { field } = all[0];
    plane.axes({ grid: !field });
    if (field) {
      const marks = [], gap = 38;
      for (let i = gap / 2; i < plane.w; i += gap) for (let j = gap / 2; j < plane.h; j += gap) { const [t, x] = plane.at(i, j), v = field(t, x), k = 10 / Math.hypot(1 / plane.view.scale, v / plane.scaleY); if (Number.isFinite(v) && t >= 0) marks.push([t - k, x - k * v], [t + k, x + k * v], null); }
      plane.line(marks, { color: rate(), width: 1.4, alpha: 0.45 });
    }
    for (const { T: end, lines } of all) for (const { at, color, name, width = 2.8 } of lines) {
      const now = end * s, walk = (a, b) => between(a, b, Math.ceil(plane.w / 1.5)).map((t) => [t, at(t)]);
      if (s < 1) plane.line(walk(now, end), { color, width: 1.4, alpha: 0.25 });
      plane.line(walk(0, now), { color, width }); if (Number.isFinite(at(now))) plane.dot([now, at(now)], 5, color);
      if (name && Number.isFinite(at(0.04 * end))) plane.tag(name, [0.04 * end, at(0.04 * end)], 6, -14, color);
    }
    if (all.length > 1 || all[0].lines.length > 1) return { title: T`t = ${show(long * s, 3)}` };
    const x = all[0].lines[0].at(long * s);
    return { title: Number.isFinite(x) ? T`t = ${show(long * s, 3)}, x = ${show(x, 4)}` : T`t = ${show(long * s, 3)}, решения уже нет` };
  },
};
