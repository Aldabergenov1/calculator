// Sequences, limits and roots. Limits are neutral: a gray band is what is allowed, hollow points and golden pieces of a graph are outside of it.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { colors } from '../../engine/theme.js';
import { show } from '../../engine/values.js';
import { between, clamp, defined, guide, numbers, onGraph, positive } from './graph.js';

/** Halving [a, b] n times: at each step the half with different signs at its ends stays. Returns all the segments. */
export function halve(f, a, b, n) {
  if (!(f(a) * f(b) < 0)) throw new Error(T`На концах отрезка нужны разные знаки`);
  const steps = [[a, b]], left = Math.sign(f(a));
  for (let k = 0; k < Math.min(50, n); k++) { const m = (a + b) / 2; if (Math.sign(f(m)) === left) a = m; else b = m; steps.push([a, b]); }
  return steps;
}

/** The number from which all the shown terms are inside the band; null if the last one is outside. */
export function entry(terms, { level, e }) {
  const last = terms.findLastIndex((y) => !(Math.abs(y - level) < e));
  return last === terms.length - 1 ? null : last + 2;
}
const termsOf = (count, f) => { numbers(count); return { terms: Array.from({ length: clamp(Math.floor(count), 1, 2000) }, (_, k) => f(k + 1)) }; };

function fillBand(plane, level, e) {
  const [x0, x1] = plane.bounds;
  plane.line([[x0, level - e], [x1, level - e], [x1, level + e], [x0, level + e]], { closed: true, fill: colors.label, width: 0, alpha: 0.18 });
  plane.line([[x0, level], [x1, level]], { color: colors.label, width: 1.5, dash: [6, 5] });
}
/** Terms as points over 1, 2, 3, …; with a band on the plane the ones outside of it are hollow. */
function drawTerms(plane, { terms }, { items, item: { color } }) {
  const [band] = ofType(items, 'band'), r = clamp(0.3 / plane.view.scale, 1.8, 4.5), from = band && entry(terms, band);
  if (from) guide(plane, from);
  terms.forEach((y, k) => { if (Number.isFinite(y)) plane.dot([k + 1, y], r, band && !(Math.abs(y - band.level) < band.e) ? colors.paper : color, color, 1.6); });
}
const lastTerm = ({ terms }) => T`член номер ${terms.length}: ${show(terms.at(-1), 8)}`;

export const LIMITS = {
  band: { // a band of the half-width e around a level
    args: 2, color: () => colors.label,
    make: ([level, e]) => { numbers(level); positive(e); return { level, e, handles: [{ arg: 1, at: [0, level + e], value: (z) => Math.abs(z[1] - level) }] }; },
    describe(shape, it, scene) {
      const { terms } = scene.items.find((x) => x.shape?.terms)?.shape || {}, from = terms && entry(terms, shape);
      return !terms ? [] : from ? T`с номера ${from} все точки на экране внутри` : T`последняя точка ещё снаружи`;
    },
    under(plane, { level, e }, { nth }) { if (!nth) fillBand(plane, level, e); },
  },
  box: { // box(f, a, L, e, d): the band around L and the window around a from the definition of a limit
    args: 5, bind: 'x', color: () => colors.label,
    make: ([f, a, L, e, d]) => {
      numbers(a, L); positive(e, d);
      const out = (x) => x !== a && Math.abs(f(x) - L) >= e; // where f has no value there is nothing to leave the band
      const fits = !Array.from({ length: 400 }, (_, k) => d * ((k + 0.5) / 400) ** 2).some((h) => out(a - h) || out(a + h)) && !out(a - 0.9999 * d) && !out(a + 0.9999 * d);
      return { f, a, L, e, d, out, fits, handles: [{ arg: 3, at: [a, L + e], value: (z) => Math.abs(z[1] - L) }, { arg: 4, at: [a + d, L], value: (z) => Math.abs(z[0] - a) }] };
    },
    describe: ({ fits }) => (fits ? T`в окне график не выходит из полосы` : T`в окне график выходит из полосы`),
    under(plane, { a, L, e, d }) {
      const [, , y0, y1] = plane.bounds;
      fillBand(plane, L, e);
      plane.line([[a - d, y0], [a - d, y1], [a + d, y1], [a + d, y0]], { closed: true, fill: colors.label, width: 0, alpha: 0.18 });
      for (const side of [-1, 1]) plane.line([[a + side * d, y0], [a + side * d, y1]], { color: colors.label, width: 1.2 });
    },
    draw(plane, { f, a, L, d, out }) {
      plane.line(between(a - d, a + d, 600).map((x) => (out(x) ? [x, f(x)] : null)), { color: colors.series[4], width: 6 });
      plane.dot([a, L], 5, colors.paper, colors.ink, 2); // the value at a itself does not matter
    },
  },
  bisect: {
    args: 4, bind: 'x', make: ([f, a, b, n]) => { numbers(a, b, n); return { steps: halve(f, a, b, n) }; },
    describe: ({ steps }) => { const [a, b] = steps.at(-1); return T`от ${show(a, 8)} до ${show(b, 8)}`; },
    under(plane, { steps }, { item: { color } }) { // the segment that is left, and under the axis all the steps that led to it
      const [, , y0, y1] = plane.bounds, [a, b] = steps.at(-1), base = plane.px([0, 0])[1] + 32;
      plane.line([[a, y0], [a, y1], [b, y1], [b, y0]], { closed: true, fill: color, color, width: 1, alpha: 0.25 });
      steps.forEach((ends, k) => plane.line(ends.map((x) => [x, plane.at(0, base + 7 * k)[1]]), { color, width: 4, alpha: k === steps.length - 1 ? 1 : 0.5 }));
    },
  },
  sequence: { args: 2, bind: 'n', make: ([f, count]) => termsOf(count, f), describe: lastTerm, draw: drawTerms }, // sequence(1/n, 40)
  partial: { // sums of the first 1, 2, … terms
    args: 2, bind: 'n', make: ([f, count]) => { let s = 0; return termsOf(count, (n) => (s += f(n))); },
    describe: ({ terms }) => T`сумма первых ${terms.length}: ${show(terms.at(-1), 8)}`, draw: drawTerms,
  },
  iterate: { // each term is f of the previous one
    args: 3, bind: 'x', make: ([f, first, count]) => { numbers(first, count); const terms = [first]; while (terms.length < Math.min(count, 2000)) terms.push(f(terms.at(-1))); return { terms }; },
    describe: lastTerm, draw: drawTerms,
  },
  cobweb: { // x, g(x), g(g(x)), … between the graph of g and the line y = x: up to the graph, across to the line
    args: 3, bind: 'x', make: ([g, first, n]) => { numbers(first, n); const terms = [first]; while (terms.length <= Math.min(n, 200)) terms.push(g(terms.at(-1))); return { terms, handles: [{ arg: 1, at: [first, 0], value: (z) => z[0] }] }; },
    describe: ({ terms }) => (Number.isFinite(terms.at(-1)) ? T`шагов ${terms.length - 1}, точка ${show(terms.at(-1), 9)}` : T`точка ушла туда, где у функции нет значения`),
    draw(plane, { terms }, { item: { color } }) {
      const web = terms.flatMap((x, k) => (k ? [[terms[k - 1], x], [x, x]] : [[x, 0]]));
      plane.line(web.map((p) => (p.every((v) => Math.abs(v) < 1e6) ? p : null)), { color, width: 2 });
      const last = terms.at(-1);
      if (Math.abs(last) < 1e6) plane.dot([last, last], 5, color);
    },
  },
  mark: { // a point on a graph
    args: 2, bind: 'x', color: () => colors.ink,
    make: ([f, a]) => { numbers(a); return { at: a, value: defined(f(a)), handles: [onGraph(1, f, a)] }; },
    describe: ({ value }) => T`высота ${show(value)}`,
    draw(plane, { at, value }) { plane.line([[at, 0], [at, value], [0, value]], { color: colors.label, width: 1.5, dash: [4, 5] }); },
  },
};
