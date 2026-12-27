// One equation y' = g(x, y): the field of slopes and everything that lives in it.
import { T } from '../../engine/i18n.js';
import { ofType } from '../../engine/figures.js';
import { derivative } from '../../engine/scene.js';
import { colors } from '../../engine/theme.js';
import { isNumber, number, pair, show } from '../../engine/values.js';
import { between, body, graph, only, rate, whole } from './base.js';
import { METHODS, inside, picard, reach, steps, trace, valueAt, trouble } from './solver.js';
import { timePanel } from './time.js';

// ---------- the field ----------

/** Ends of a mark with the given slope and length in pixels. */
export function mark(plane, [x, y], slope, long) {
  const across = 1 / plane.view.scale, up = slope / plane.scaleY, k = long / 2 / Math.hypot(across, up);
  return [[x - k, y - k * slope], [x + k, y + k * slope]];
}
export function drawField(plane, g, { gap = 36, alpha = 0.62 } = {}) {
  const lines = [];
  for (let i = (plane.w % gap) / 2; i <= plane.w; i += gap) for (let j = (plane.h % gap) / 2; j <= plane.h; j += gap) {
    const p = plane.at(i, j), slope = g(...p);
    if (Number.isFinite(slope)) lines.push(...mark(plane, p, slope, 0.58 * gap), null);
  }
  plane.line(lines, { color: rate(), width: 1.6, alpha });
}

/** The line where F = c, by squares of a grid: pairs of points with gaps between them. */
export function contour(plane, F, c, cell = 7) {
  const nx = Math.ceil(plane.w / cell), ny = Math.ceil(plane.h / cell), at = (i, j) => plane.at(i * cell, j * cell), row = nx + 1, values = new Float64Array(row * (ny + 1)), out = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) values[j * row + i] = F(...at(i, j)) - c;
  const ring = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = ring.map(([a, b]) => values[(j + b) * row + i + a]), cuts = [];
    if (!v.every(Number.isFinite)) continue;
    const size = Math.max(...v.map(Math.abs));
    for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; if (v[k] > 0 !== v[m] > 0) { const s = v[k] / (v[k] - v[m]); cuts.push(at(i + ring[k][0] + s * (ring[m][0] - ring[k][0]), j + ring[k][1] + s * (ring[m][1] - ring[k][1]))); } }
    if (cuts.length && Math.abs(F(...cuts[0]) - c) > 0.9 * size) continue; // a jump through infinity is not a zero
    for (let k = 0; k + 1 < cuts.length; k += 2) out.push(cuts[k], cuts[k + 1], null);
  }
  return out;
}

// ---------- solutions ----------

const USUAL = 20; // how far to the left and to the right a solution is followed at first
/** The solution through a point. arms: to the left and to the right, followed farther when the view asks for it. */
export function solution(g, from) {
  const f = (x, [y]) => [g(x, y)], follow = (to) => trace(f, from[0], [from[1]], to), arms = [follow(from[0] - USUAL), follow(from[0] + USUAL)];
  const self = {
    from,
    /** Ends of its life, infinite if it lives as long as we looked. */
    get life() { return arms.map((arm, k) => (['infinity', 'wall'].includes(arm.end) ? arm.ts.at(-1) : [-Infinity, Infinity][k])); },
    arm(k, x) { const now = arms[k]; if (!now.end && (x - now.ts.at(-1)) * (k ? 1 : -1) > 0) arms[k] = follow(x); return arms[k]; },
    at(x) { return valueAt(self.arm(+(x >= from[0]), x), x)?.[0] ?? NaN; },
    ends: () => arms.map((arm) => arm.end),
    get trouble() { return [...new Set(arms.map(trouble).filter(Boolean))]; },
  };
  return self;
}
/** Points of one arm in the visible part, close enough to look smooth. */
function armPoints(plane, sol, k, stop) {
  const [x0, x1] = plane.bounds, edge = stop ?? (k ? x1 : x0), path = sol.arm(k, edge), { ts, ys } = path, out = [], low = Math.min(x0, x1) - plane.view.scale, high = x1 + plane.view.scale;
  for (let i = 0; i < ts.length; i++) {
    const [a, b] = [ts[i], ts[i + 1]];
    if (stop !== undefined && (k ? a > stop : a < stop)) break;
    out.push([a, ys[i][0]]);
    if (b === undefined || Math.max(a, b) < low || Math.min(a, b) > high) continue;
    const n = Math.min(80, Math.ceil(Math.abs(b - a) / plane.view.scale / 3));
    for (let j = 1; j < n; j++) { const t = a + ((b - a) * j) / n; if (stop === undefined || (k ? t <= stop : t >= stop)) out.push([t, inside(path, i, t)[0]]); }
  }
  return out;
}
/** The curve; with s < 1 only as far as the point has gone. Returns that point. */
function drawSolution(plane, sol, s = 1, look = {}) {
  const [x0, x1] = plane.bounds, start = Math.max(x0, sol.from[0]), last = Math.min(x1, sol.life[1]), style = { color: body(), width: 2.8, ...look };
  if (s >= 1 || last <= start) {
    plane.line([...armPoints(plane, sol, 0).reverse(), ...armPoints(plane, sol, 1)], style);
    sol.ends().forEach((end, k) => { if (end === 'infinity') { const x = sol.life[k], [, , a, b] = plane.bounds; plane.line([[x, a], [x, b]], { color: colors.label, width: 1.3, dash: [4, 6] }); } });
    return null;
  }
  const x = start + (last - start) * s;
  plane.line(armPoints(plane, sol, 0), { ...style, alpha: 0.25 });
  plane.line(armPoints(plane, sol, 1, x), style);
  return [x, sol.at(x)];
}
/** The moving point with the direction that the field gives it. */
function drawMover(plane, g, p) {
  if (!p || !p.every(Number.isFinite)) return;
  const [, tip] = mark(plane, p, g(...p), 92);
  if (tip.every(Number.isFinite)) plane.arrow(p, tip, { color: rate(), width: 3 });
  plane.dot(p, 6, body());
}
/** "lives for a < x < b", nothing if it lives everywhere we looked. */
function lifeOf({ life: [a, b], trouble: bad }) {
  if (bad.length) return bad;
  const [p, q] = [a, b].map((x) => show(+x.toFixed(4)));
  if (Number.isFinite(a) && Number.isFinite(b)) return T`живёт при ${p} < x < ${q}`;
  return Number.isFinite(a) ? T`живёт при x > ${p}` : Number.isFinite(b) ? T`живёт при x < ${q}` : [];
}

// ---------- comparing a function with the field ----------

/** Does the graph of f go along the field? The worst of the whole x from -3 to 3, null if everything agrees. */
function disagreement(f, g) {
  let worst = null;
  for (const x of [...between(-3, 3, 6), ...between(-2.7, 2.6, 23)]) {
    const own = derivative(f, x), asked = g(x, f(x)), miss = Math.abs(own - asked) / (1 + Math.abs(asked));
    if (Number.isFinite(miss) && miss > 1e-5 && (!worst || (Number.isInteger(x) && miss > worst.miss) || !Number.isInteger(worst.x))) worst = { x, own, asked, miss };
  }
  return worst;
}

// ---------- figures ----------

const point = (p) => `(${p.map((v) => show(v, 4)).join(', ')})`;
const stepOf = (h) => { if (!number(h)) throw new Error(T`Шаг не должен быть нулём`); return h; };
const byStep = (name, color) => ({
  args: 3, field: true, color, make: ([p, h, n], { g }) => ({ points: steps(name, g, pair(p), stepOf(h), whole(n, 2000)) }),
  describe: ({ points }) => T`последняя точка ${point(points.at(-1))}`,
  draw(plane, { points }, { item }) { plane.line(points, { color: item.color, width: 2.4 }); if (points.length < 120) points.forEach((p) => plane.dot(p, 3.4, item.color, null)); },
});

/** The system of the row y' = g(x, y). */
export const line = {
  vars: ['x', 'y'],
  build(rates) {
    const g = rates["y'"];
    return {
      kind: 'line', g,
      draw(plane) { plane.axes({ grid: false }); drawField(plane, g); },
      flow(p, x) { const [a, b] = pair(p); return reach((t, [y]) => [g(t, y)], a, [b], number(x))[0]; }, // the value at x of the solution through p
      readout(z) { const at = `(${z.map((v) => show(v, 3)).join(', ')})`, slope = g(...z); return Number.isFinite(slope) ? T`${at}  наклон ${show(slope, 3)}` : at; },
      figures: {
        orbit([p]) { const sol = solution(g, pair(p)); return { g, sol, runs: true, lines: () => lifeOf(sol), draw(plane, { s }) { drawMover(plane, g, drawSolution(plane, sol, s)); } }; },
        picard([p, count]) { // the n-th approximation; the previous ones are pale
          const [x, y] = pair(p), n = whole(count, 12);
          return {
            draw(plane, { item }) {
              const [a, b] = plane.bounds, low = Math.min(a, x), high = Math.max(b, x), half = Math.max(1e-9, (high - low) / 500), left = Math.round((x - low) / half), ts = Array.from({ length: left + Math.round((high - x) / half) + 1 }, (_, k) => x + (k - left) * half);
              const all = picard(g, ts, left, y, n);
              all.forEach((ys, k) => plane.line(ts.map((t, i) => (Math.abs(ys[i]) < 1e6 ? [t, ys[i]] : null)), k === n ? { color: item.color, width: 2.8 } : { color: item.color, width: 1.4, alpha: 0.2 + (0.35 * k) / n }));
            },
          };
        },
      },
    };
  },
};

const LINE = { // in the order of drawing
    isocline: { // where the slope is c
      args: 1, field: true, make: ([c], { g }) => ({ g, c: number(c) }),
      draw(plane, { g, c }, { item }) {
        const line = contour(plane, g, c), lines = [];
        plane.line(line, { color: item.color, width: 2.4 });
        const taken = [];
        for (const p of line) if (p) { const [x, y] = plane.px(p); if (taken.every(([a, b]) => Math.hypot(a - x, b - y) > 30)) { taken.push([x, y]); lines.push(...mark(plane, p, c, 24), null); } }
        plane.line(lines, { color: rate(), width: 2.6 });
      },
    },
    level: { // F = c, or the line of F through a point
      args: 2, bind: ['x', 'y'], color: () => colors.label, make: ([F, c]) => ({ F, c: isNumber(c) ? c : number(F(...pair(c))) }), describe: ({ c }) => T`на линии F = ${show(c, 5)}`,
      draw(plane, { F, c }) { plane.line(contour(plane, F, c), { color: colors.label, width: 5, alpha: 0.55 }); }, // wide and pale: a solution on it is seen
    },
    areas: { // y' = f(x) h(y): the area under f and the area under 1/h grow together, see areasPanel
      args: 4, bind: ['x', 'y'], functions: 2, field: true, color: body,
      make: ([f, h, p, b], { g }) => {
        const from = pair(p), own = (x, y) => f(x, x) * h(y, y);
        for (const [x, y] of [[0.37, 0.61], [1.3, 1.7], [-0.8, 2.3]]) if (Math.abs(own(x, y) - g(x, y)) > 1e-9 * (1 + Math.abs(g(x, y)))) throw new Error(T`Уравнение другое: нужно y' = f(x) h(y)`);
        return { f, h, from, runs: 'along', to: number(b), sol: solution(g, from), handles: [{ arg: 3, at: [b, from[1]], value: (z) => z[0] }] };
      },
      draw(plane, { sol, to, from }, { s }) {
        drawSolution(plane, sol);
        const x = from[0] + (to - from[0]) * s, y = sol.at(x);
        if (!Number.isFinite(y)) return;
        plane.line([from, [x, from[1]]], { color: body(), width: 5, alpha: 0.45 }); plane.line([[x, from[1]], [x, y]], { color: body(), width: 5, alpha: 0.45 });
        plane.dot([x, y], 5.5, body());
      },
    },
    gap: { // two solutions and the distance between them
      args: 2, field: true, color: body, make: ([p, q], { g }) => ({ runs: 'along', two: [p, q].map((z) => solution(g, pair(z))) }),
      describe: ({ two: [a, b] }) => { const x = Math.max(a.from[0], b.from[0]), bad = [...new Set([...a.trouble, ...b.trouble])]; if (bad.length) return bad; return T`разность: при x = ${show(x, 3)} она ${show(a.at(x) - b.at(x), 4)}, при x = ${show(x + 2, 3)} уже ${show(a.at(x + 2) - b.at(x + 2), 4)}`; },
      draw(plane, { two }, { s }) {
        two.forEach((sol) => drawSolution(plane, sol));
        const [x0, x1] = plane.bounds, low = Math.max(x0, Math.min(...two.map((z) => z.from[0]))), x = low + (x1 - low) * s * 0.985;
        plane.line(two.map((sol) => [x, sol.at(x)]), { color: colors.ink, width: 4 });
      },
    },
    change: { args: 1, bind: ['x', 'y'], field: true, color: () => colors.label, make: ([u], { g }) => { number(u(0.37, 0.61)); return { g, u, aside: true }; } }, // the field with u(x, y) instead of y, see changePanel
    euler: byStep('euler', rate), heun: byStep('heun'), runge: byStep('runge'),
    errors: { // of the three methods at x = to, for all steps, see errorsPanel; h is the step that is marked
      args: 3, field: true, color: () => colors.ink, make: ([p, to, h], { g }) => {
        const from = pair(p), way = number(to) - from[0], n = Math.max(1, Math.round(way / number(h)));
        if (!(way > 0)) throw new Error(T`Второе число должно быть правее точки`); if (!(h > 0)) throw new Error(T`Шаг должен быть больше нуля`); if (n > 20000) throw new Error(T`Шаг слишком мал: понадобилось бы больше 20000 шагов`);
        const exact = reach((t, [y]) => [g(t, y)], from[0], [from[1]], to)[0];
        return { from, h, to, aside: true, lines: errorLines(g, from, to, exact), now: Object.keys(METHODS).map((name) => missOf(name, g, from, to, n, exact)) };
      },
      describe: ({ now }) => now.map((e, k) => `${[T`Эйлер`, T`Хойн`, T`Рунге–Кутта`][k]}: ${e.toExponential(1).replace('.', '.').replace(/e([+-])(\d+)/, (_, sign, n) => ` · 10^${sign === '-' ? '−' : ''}${n}`)}`),
    },
    compare: { // the slope of the field along the graph of f
      args: 1, bind: 'x', field: true, color: rate, make: ([f], { g }) => ({ f, g, wrong: disagreement(f, g) }),
      describe: ({ wrong }) => (wrong ? T`не решение: при x = ${show(wrong.x, 3)} наклон кривой ${show(wrong.own, 3)}, а поля ${show(wrong.asked, 3)}` : T`решение: наклон везде как у поля`),
      draw(plane, { f, g }) {
        for (let i = 24; i < plane.w; i += 52) { const [x] = plane.at(i, 0), y = f(x), slope = g(x, y); if (Number.isFinite(slope) && Number.isFinite(y)) { plane.line(mark(plane, [x, y], slope, 40), { color: rate(), width: 3.4 }); plane.dot([x, y], 3.2, colors.ink, null); } }
      },
    },
};

// ---------- the second plane ----------

/** The slope of each solution against x: the height here is the slope of the blue curve above. */
export const FIELD = Object.fromEntries(Object.entries(LINE).map(([name, rule]) => [name, name === 'level' ? rule : only('line', rule)]));

export const slopePanel = {
  label: 'Наклон', title: 'Наклон решения как график', when: (items) => ofType(items, 'orbit').some((o) => o.sol),
  draw(plane, now) {
    const { items, main, s } = now, all = ofType(items, 'orbit').filter((o) => o.sol);
    if (now.scene.system && now.scene.system.kind !== 'line') return timePanel.draw(plane, now); // it is the usual tab, and here it has nothing to do
    if (!all.length) return { empty: T`Напиши orbit((0, 1)), и здесь появится наклон решения.` };
    plane.view = { ...main.view, y: 0 };
    plane.axes();
    const [x0, x1] = main.bounds;
    for (const { g, sol } of all) {
      plane.line(graph(plane, (x) => g(x, sol.at(x))), { color: rate(), width: 2.6 });
      const start = Math.max(x0, sol.from[0]), last = Math.min(x1, sol.life[1]), x = s < 1 && last > start ? start + (last - start) * s : sol.from[0], y = g(x, sol.at(x));
      if (Number.isFinite(y)) { plane.line([[x, 0], [x, y]], { color: rate(), width: 1.4, dash: [4, 5] }); plane.dot([x, y], 5, rate()); }
    }
    return { title: T`Наклон решения: высота здесь равна y'` };
  },
};

/** The same field after a change of the unknown: x stays, the height is u(x, y). */
export const changePanel = {
  label: 'После замены', title: 'То же поле, но по высоте отложена новая неизвестная', when: (items) => ofType(items, 'change').length > 0,
  draw(plane, { items, main }) {
    const [shape] = ofType(items, 'change');
    if (!shape) return { empty: T`Напиши change(u), и здесь появится поле для u.` };
    const { g, u } = shape, [x0, x1, y0, y1] = main.bounds, sort = [];
    for (const x of between(x0, x1, 16)) for (const y of between(y0, y1, 24)) { const v = u(x, y); if (Number.isFinite(v)) sort.push(v); }
    sort.sort((a, b) => a - b);
    const [low, high] = [0.12, 0.88].map((k) => sort[Math.floor(k * (sort.length - 1))] ?? 0), scale = (x1 - x0) / plane.w;
    plane.view = { x: (x0 + x1) / 2, y: (low + high) / 2, scale, tall: (0.8 * plane.h * scale) / Math.max(high - low, 1e-6) };
    plane.axes({ grid: false });
    const gap = 36, taken = new Set(), lines = [], e = 1e-4;
    for (let i = (plane.w % gap) / 2; i <= plane.w; i += gap) for (const y of between(y0 - 2 * (y1 - y0), y1 + 2 * (y1 - y0), 300)) {
      const [x] = plane.at(i, 0), v = u(x, y), slope = g(x, y), row = Math.floor(plane.px([x, v])[1] / gap), key = `${i} ${row}`;
      if (!(row >= 0 && row <= plane.h / gap) || taken.has(key) || !Number.isFinite(slope)) continue;
      const turned = (u(x + e, y + e * slope) - u(x - e, y - e * slope)) / (2 * e);
      if (Number.isFinite(turned)) { taken.add(key); lines.push(...mark(plane, [x, v], turned, 0.58 * gap), null); }
    }
    plane.line(lines, { color: rate(), width: 1.6, alpha: 0.62 });
    for (const sol of [...ofType(items, 'orbit').map((o) => o.sol).filter(Boolean), ...ofType(items, 'gap').flatMap((o) => o.two)]) {
      plane.line([...armPoints(main, sol, 0).reverse(), ...armPoints(main, sol, 1)].map(([x, y]) => [x, u(x, y)]), { color: body(), width: 2.8 });
      plane.dot([sol.from[0], u(...sol.from)], 5, body());
    }
    return { title: T`По высоте отложена новая неизвестная u` };
  },
};

/** Area under f from a to b on a part of the panel, the height is chosen so that the graph fits. */
function drawArea(plane, [top, tall], f, a, b, [x0, x1], name) {
  const part = Object.assign(Object.create(plane), { h: tall }), { ctx } = plane, seen = between(x0, x1, 80).map(f).filter(Number.isFinite).sort((p, q) => p - q);
  const low = Math.min(0, seen[Math.floor(0.04 * seen.length)] ?? 0), high = Math.max(0.2, seen[Math.floor(0.93 * seen.length)] ?? 1), scale = (x1 - x0) / plane.w;
  part.view = { x: (x0 + x1) / 2, y: (low + high) / 2, scale, tall: (0.68 * tall * scale) / (high - low) };
  ctx.save(); ctx.translate(0, top); ctx.beginPath(); ctx.rect(0, 0, plane.w, tall); ctx.clip();
  part.axes({ grid: false });
  part.line([[a, 0], ...between(a, b, 120).map((x) => [x, f(x)]), [b, 0]], { closed: true, fill: body(), width: 0, alpha: 0.35 });
  part.line(graph(part, f), { color: colors.ink, width: 2.4 });
  part.write(name, 14, 20, colors.ink, 'italic 18px "CMU Serif", Georgia, serif');
  ctx.restore();
}
export const areasPanel = {
  label: 'Две площади', title: 'Площадь под f(x) и площадь под 1/h(y) всё время равны', when: (items) => ofType(items, 'areas').length > 0,
  draw(plane, { items, s, main }) {
    const [shape] = ofType(items, 'areas');
    if (!shape) return { empty: T`Напиши areas(f, h, p, b), и здесь появятся две площади.` };
    const { f, h, from: [a, c], to, sol } = shape, x = a + (to - a) * s, y = sol.at(x), half = plane.h / 2;
    if (!Number.isFinite(y)) return { empty: T`Сюда решение не доходит.` };
    drawArea(plane, [0, half], (t) => f(t, t), a, x, main.bounds.slice(0, 2), 'f(x)');
    const [low, high] = [Math.min(c, y), Math.max(c, y)], room = Math.max(0.6, 0.25 * (high - low));
    drawArea(plane, [half, half], (t) => 1 / h(t, t), c, y, [low - room, high + room], '1/h(y)');
    plane.line([plane.at(0, half), plane.at(plane.w, half)], { color: colors.axis, width: 1 });
    const n = 400, sum = between(a, x, n).reduce((all, t, k) => all + (k === 0 || k === n ? 1 : k % 2 ? 4 : 2) * f(t, t), 0) * ((x - a) / n / 3);
    return { title: T`Обе площади равны ${show(sum, 4)}` };
  },
};
const missOf = (name, g, from, to, n, exact) => { const end = steps(name, g, from, (to - from[0]) / n, n).at(-1)[1]; return Math.abs(end - exact) || 1e-17; };
/** For each method: decimal logarithms of the step and of the error. */
function errorLines(g, from, to, exact) {
  const counts = Array.from({ length: 22 }, (_, k) => Math.round(2 ** (1 + k / 2)));
  return Object.keys(METHODS).map((name) => counts.map((n) => [Math.log10((to - from[0]) / n), Math.log10(missOf(name, g, from, to, n, exact))]).filter(([, e]) => e > -9 && e < 3));
}
export const errorsPanel = {
  label: 'Ошибка', title: 'Ошибка трёх методов в зависимости от шага, оси логарифмические', when: (items) => ofType(items, 'errors').length > 0,
  draw(plane, { items }) {
    const [shape] = ofType(items, 'errors');
    if (!shape) return { empty: T`Напиши errors(p, 4, 0.1), и здесь появятся ошибки методов.` };
    plane.view = { x: -1.25, y: -3.6, scale: 3.3 / plane.w, tall: (3.3 / plane.w) / (10.4 / plane.h) };
    plane.axes();
    shape.lines.forEach((line, k) => {
      const color = colors.series[[0, 2, 3][k]];
      plane.line(line, { color, width: 2.6 });
      const mark = Math.log10(shape.now[k]), end = line[Math.floor(line.length * 0.55)];
      if (mark > -9) plane.dot([Math.log10(shape.h), mark], 5, color);
      if (end) plane.tag([T`Эйлер`, T`Хойн`, T`Рунге–Кутта`][k], end, 8, 14, color);
    });
    const x = Math.log10(shape.h), [, , low, high] = plane.bounds;
    plane.line([[x, low], [x, high]], { color: colors.label, width: 1.3, dash: [4, 5] });
    return { title: T`Вправо lg h, вверх lg ошибки при x = ${show(shape.to, 3)}` };
  },
};
export const gapPanel = {
  label: 'Разность', title: 'Разность двух решений', when: (items) => ofType(items, 'gap').length > 0,
  draw(plane, { items, main }) {
    const [shape] = ofType(items, 'gap');
    if (!shape) return { empty: T`Напиши gap(p, q), и здесь появится разность двух решений.` };
    const { view } = main, [a, b] = shape.two;
    plane.view = { ...view, y: 0.55 * plane.h * (view.scale / (view.tall || 1)) * 0.6 };
    plane.axes();
    plane.line(graph(plane, (x) => a.at(x) - b.at(x)), { color: body(), width: 2.8 });
    return { title: T`Разность двух решений` };
  },
};
