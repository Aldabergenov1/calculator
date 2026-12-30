// How far a mean over a few runs can be trusted: results of single runs, their mean and its 95% interval by Student's distribution.
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isNumber, isVector, show } from '../../engine/values.js';
import { blue, orange } from './grid.js';
import { dice } from './trip.js';
import { whole } from './world.js';

const STUDENT = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093]; // for 1 to 19 degrees of freedom
const listOf = (v) => { if (!isVector(v) || !v.every(isNumber) || v.length < 2 || v.length > 20) throw new Error(T`Нужны итоги запусков, от двух до двадцати: (210, 95, 240)`); return [...v]; };
const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
/** Half the width of the 95% interval for the mean. */
const half = (l) => { const m = mean(l), n = l.length; return STUDENT[n - 2] * Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1) / n); };

export const TRUST = {
  results: { args: 1, f: (R) => { if (!R?.fan) throw new Error(T`Нужны запуски: dqnruns(1) или pporuns(1)`); return R.fan.map((l) => mean(l.slice(l.length / 2))); } },
  some: { args: [2, 3], f: (v, n, k = 1) => { const u = dice(whole(k, 1, 100000)), rest = listOf(v), out = []; whole(n, 2, rest.length); while (out.length < n) out.push(rest.splice(Math.floor(u() * rest.length), 1)[0]); return out; } },
  halfwidth: { args: 1, f: (v) => half(listOf(v)) },
};

export const TRUST_SHAPES = {
  interval: { // one line for every row: runs are small points, the mean and its interval are drawn over them
    args: 1, fixed: true, color: orange,
    make([v]) { const list = listOf(v); return { list, m: mean(list), h: half(list) }; },
    describe: ({ m, h, list }) => [T`среднее ${show(m, 4)} ± ${show(h, 3)} по ${list.length} запускам`],
    draw(plane, { list, m, h }, { nth }) {
      const y = -nth, color = nth ? blue() : orange();
      plane.line([[-1e4, y], [1e4, y]], { color: colors.grid, width: 1.2 });
      plane.line([[m - h, y], [m + h, y]], { color, width: 9, alpha: 0.35 }); for (const x of [m - h, m + h]) plane.line([[x, y + 0.16], [x, y - 0.16]], { color, width: 2.6 });
      for (const x of list) plane.dot([x, y], 3.6, colors.ink, null);
      plane.dot([m, y], 7.5, color);
    },
  },
};
