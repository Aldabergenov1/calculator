// How good a classifier is: four parts of all cases, precision against recall over all thresholds, whether its probabilities can be believed,
// and whether one model is better than another. Scores with answers are a table [score, 0 or 1; …].
import { T } from '../../engine/i18n.js';
import { colors } from '../../engine/theme.js';
import { isHidden, isVector, number, show } from '../../engine/values.js';
import { across, beyond, current, mistake, seen, tableOf } from './sample.js';

const share = (p) => { if (!(number(p) >= 0 && p <= 1)) throw new Error(T`Доля лежит от 0 до 1`); return p; };
const scored = (D) => { const m = tableOf(D); if (!m.every((r) => r[1] === 0 || r[1] === 1)) throw new Error(T`Нужны счёт и ответ 0 или 1: D = [0.9, 1; 0.4, 0]`); return m; };
const precision = (q, a, b) => { const good = share(q) * share(a), all = good + (1 - q) * share(b); if (!all) throw new Error(T`Никто не отмечен: точности нет`); return good / all; };
/** Steps of the threshold from the highest score down: [score, recall, precision, false alarms]; equal scores come together. */
function steps(D) {
  const m = [...scored(D)].sort((x, y) => y[0] - x[0]), yes = m.filter((r) => r[1]).length, out = []; let hit = 0;
  if (!yes || yes === m.length) throw new Error(T`Нужны ответы обоих классов`);
  m.forEach(([s, y], i) => { hit += y; if (i + 1 === m.length || m[i + 1][0] !== s) out.push([s, hit / yes, hit / (i + 1), (i + 1 - hit) / (m.length - yes)]); });
  return out;
}
const area = (D) => { let sum = 0, last = 0; for (const [, r, p] of steps(D)) { sum += (r - last) * p; last = r; } return sum; };
const auc = (D) => { let sum = 0, r0 = 0, f0 = 0; for (const [, r, , f] of steps(D)) { sum += ((f - f0) * (r + r0)) / 2; [r0, f0] = [r, f]; } return sum; };
const at = (D, t) => { const all = steps(D).filter((s) => s[0] > number(t)); return all.length ? all.at(-1) : null; };
const brier = (p, D) => scored(D).reduce((s, [x, y]) => s + (share(p(x)) - y) ** 2, 0) / D.m.length;
/** Groups of examples with close predictions: [mean prediction, share of yes, how many]. */
function groups(p, D, m) {
  if (!Number.isInteger(number(m)) || m < 1 || m > 50) throw new Error(T`Нужно целое число от ${1} до ${50}`);
  const all = Array.from({ length: m }, () => [0, 0, 0]);
  for (const [x, y] of scored(D)) { const v = share(p(x)), g = all[Math.min(m - 1, Math.floor(v * m))]; g[0] += v; g[1] += y; g[2]++; }
  return all.filter((g) => g[2]).map(([v, y, n]) => [v / n, y / n, n]);
}
const ece = (p, D, m) => { const n = scored(D).length; return groups(p, D, m).reduce((s, g) => s + (g[2] * Math.abs(g[0] - g[1])) / n, 0); };
export const METRICS = {
  precision: { args: 3, f: precision },
  fmeasure: { args: 2, f: (p, r) => (share(p) + share(r) ? (2 * p * r) / (p + r) : 0) },
  avgprec: { args: 1, f: area },
  auc: { args: 1, f: auc },
  brier: { args: 2, bind: 'x', f: brier },
  ece: { args: 3, bind: 'x', f: ece },
  tvalue: { args: 1, f(v) { if (!isVector(v) || v.length < 2) throw new Error(T`Нужны хотя бы две разности: (0.02, 0.01)`); const n = v.length, m = v.reduce((a, b) => a + b, 0) / n, s = Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1)); if (!s) throw new Error(T`Все разности одинаковы`); return (m * Math.sqrt(n)) / s; } },
};

/** All cases as a unit square: on the left the share q of the class "yes", in every column from below those whom the model has marked. */
export const confusion = {
  args: 3, color: seen,
  make([q, a, b]) { [q, a, b].forEach(share); const keep = (v) => Math.min(1, Math.max(0, Math.round(v * 100) / 100)); return { q, a, b, handles: [{ arg: 0, at: [q, 1], value: (z) => keep(z[0]) }, { arg: 1, at: [q / 2, a], value: (z) => keep(z[1]) }, { arg: 2, at: [(1 + q) / 2, b], value: (z) => keep(z[1]) }] }; },
  describe({ q, a, b }) { const marked = q * a + (1 - q) * b; return [marked ? T`точность отметки ${show(precision(q, a, b), 3)}, полнота ${show(a, 3)}` : T`никто не отмечен, полнота ${show(a, 3)}`, T`верных ответов ${show(q * a + (1 - q) * (1 - b), 4)}`]; },
  draw(plane, { q, a, b }) {
    const box = (x0, x1, y0, y1, fill, alpha) => plane.line([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { closed: true, fill, width: 0, alpha });
    box(0, q, 0, a, seen(), 0.75); box(0, q, a, 1, mistake(), 0.3); box(q, 1, 0, b, mistake(), 0.75); box(q, 1, b, 1, colors.label, 0.18);
    plane.line([[0, 0], [1, 0], [1, 1], [0, 1]], { closed: true, width: 2 }); plane.line([[q, 0], [q, 1]], { width: 2 }); plane.line([[0, a], [q, a], null, [q, b], [1, b]], { width: 2 });
  },
};
export const prcurve = { // precision over recall; the point is where the threshold t stands
  args: 2, color: seen,
  make([D, t]) { if (!isHidden(D)) steps(D); number(t); return { D, t, fixed: true }; },
  describe({ D, t }, item, scene, options) { const now = current(D, options); if (!now) return []; const [, r, p] = at(now, t) ?? []; return [r === undefined ? T`никто не отмечен` : T`полнота ${show(r, 3)}, точность ${show(p, 3)}`, T`средняя точность ${show(area(now), 3)}`]; },
  draw(plane, { D, t }, { options }) {
    const now = current(D, options); if (!now) return;
    const all = steps(now), q = now.m.filter((r) => r[1]).length / now.m.length, here = at(now, t);
    plane.line([[0, 0], [1, 0], [1, 1], [0, 1]], { closed: true, color: colors.label, width: 1.2 }); plane.line([[0, q], [1, q]], { color: colors.label, width: 1.6, dash: [5, 5] });
    const path = []; let last = 0; for (const [, r, p] of all) { if (r > last) path.push([last, p], [r, p]); last = r; }
    plane.line(path, { color: seen(), width: 3 }); if (here) plane.dot([here[1], here[2]], 7, seen());
  },
};
export const calibration = { // what was promised and what came true
  args: 3, bind: 'x', color: seen, fixed: true,
  make([p, D, m]) { if (!isHidden(D)) groups(p, D, m); return { p, D, m }; },
  describe({ p, D, m }, item, scene, options) { const now = current(D, options); return now ? [T`средний разрыв ${show(ece(p, now, m), 3)}`, T`средний квадрат ошибки ${show(brier(p, now), 4)}`] : []; },
  draw(plane, { p, D, m }, { options }) {
    const now = current(D, options); if (!now) return; const all = groups(p, now, m), most = Math.max(...all.map((g) => g[2]));
    plane.line([[0, 0], [1, 0], [1, 1], [0, 1]], { closed: true, color: colors.label, width: 1.2 }); plane.line([[0, 0], [1, 1]], { color: beyond(), width: 2, dash: [7, 6] });
    for (const [v, y] of all) plane.line([[v, v], [v, y]], { color: mistake(), width: 2 });
    plane.line(all, { color: seen(), width: 2 }); for (const [v, y, n] of all) plane.dot([v, y], 3 + 7 * Math.sqrt(n / most), seen());
  },
};
const DRAWS = 400;
export const samples = { // the same number in many samples: bars of its values
  args: 1, fixed: true,
  make([v]) { if (!isHidden(v)) throw new Error(T`Нужно число, которое зависит от выборки: Ein(g, D)`); return { v, kept: {} }; },
  of(shape, options) { const seed = options.seed ?? 1; if (shape.kept.seed !== seed) { const all = across(shape.v, options, DRAWS).map(number), mean = all.reduce((a, b) => a + b, 0) / all.length; shape.kept = { seed, all, mean, sd: Math.sqrt(all.reduce((a, x) => a + (x - mean) ** 2, 0) / (all.length - 1)) }; } return shape.kept; },
  describe(shape, item, scene, options) { try { const { mean, sd } = samples.of(shape, options); return [T`в среднем ${show(mean, 3)}, разброс ${show(sd, 3)}`]; } catch (e) { return [e.message]; } },
  draw(plane, shape, { options, item }) {
    let r; try { r = samples.of(shape, options); } catch { return; }
    const low = Math.min(...r.all), high = Math.max(...r.all), wide = (high - low) / 22 || 0.01, bars = new Map(); for (const x of r.all) { const k = Math.round((x - r.mean) / wide); bars.set(k, (bars.get(k) ?? 0) + 1); }
    const color = item.color ?? seen(); for (const [k, n] of bars) { const x = r.mean + k * wide, y = n / (r.all.length * wide); plane.line([[x - 0.46 * wide, 0], [x + 0.46 * wide, 0], [x + 0.46 * wide, y], [x - 0.46 * wide, y]], { closed: true, fill: color, width: 0, alpha: 0.55 }); }
    const now = current(shape.v, options); if (now !== null) plane.dot([now, 0], 6, color);
  },
};
