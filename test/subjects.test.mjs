// Every mode keeps its promises: what the guide says can be typed is computed and drawn, everything is documented and translated.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildScene } from '../engine/scene.js';
import { decode, encode } from '../engine/link.js';
import { Plane, freePlace } from '../engine/plane.js';
import { colors } from '../engine/theme.js';
import { addTranslations } from '../engine/i18n.js';
import { SUBJECTS } from '../subjects/index.js';
import { harness, player } from './harness.mjs';

const EN = addTranslations({}), text = (r) => (Array.isArray(r) ? r[0] : r);

// ---------- a canvas that only counts strokes ----------

let strokes = 0;
const context = () => new Proxy({}, {
  get(target, name) {
    if (name in target) return target[name];
    if (name === 'measureText') return (text) => ({ width: 8 * String(text).length });
    if (name === 'getTransform') return () => ({ a: 1 });
    if (name === 'createImageData') return (width, height) => ({ width, height, data: new Uint8ClampedArray(4 * width * height) });
    return (...args) => {
      if (['stroke', 'fill', 'drawImage', 'fillText'].includes(name)) strokes++;
      for (const x of args) if (typeof x === 'number') assert.ok(!Number.isNaN(x), `NaN in ${String(name)}()`);
    };
  },
  set(target, name, value) { assert.notEqual(value, undefined, `${String(name)} is set to undefined`); target[name] = value; return true; },
});
const canvas = () => { const ctx = context(); return { width: 600, height: 400, getContext: () => ctx }; };
globalThis.document = { createElement: canvas, fonts: { check: () => true } };
const makePlane = (view) => Object.assign(new Plane(canvas()), { w: 600, h: 400, view: { x: 0, y: 0, scale: (2 * view.size) / 400, tall: 1 } });

/** Draws the rows as the workbench does, with every panel; returns how many strokes the main plane has taken. */
function drawAll(subject, rows, options = {}) {
  const usual = Object.fromEntries(subject.options.map((o) => [o.key, o.value])), view = { x: 0, y: 0, size: 4, tall: 1 };
  let count = 0;
  for (const s of [0, 0.4, 1]) {
    const scene = buildScene(rows.map((r, id) => ({ id, text: text(r) })), subject.language), all = { ...usual, ...options };
    const items = scene.items.filter((it) => !it.error && it.kind !== 'empty' && typeof it.value !== 'number' && (subject.draws?.(it, all) ?? true)).map((it) => Object.assign(it, { color: colors.series[2], fade: 1, mark: 0 }));
    const main = makePlane(view), now = { scene, items, options: all, s, running: false, turn: { yaw: -0.5, tilt: 0.35 }, view, main, panel: null };
    strokes = 0;
    subject.draw(main, now);
    count = Math.max(count, strokes);
    for (const panel of Object.values(subject.panels)) panel.draw(makePlane(view), now);
  }
  return count;
}

// What the letters in the guides mean. A guide may say it itself: letters and special, as here.
const LETTERS = {
  functions: ['f(x) = x^2/2 - 1', 'g(x) = x^2', 'u(x) = x + 1', 'v(x) = x^2 + 1', 'a = 1', 'b = 2', 'h = 0.5', 'n = 4', 'L = -0.5', 'ε = 0.3', 'δ = 0.2', 'p = (1, 2)'],
  matrices: ['A = [1, 2; 3, 4]', 'B = [1, 0; 0, 1; 1, 1]', 'C = [1, 0, 1; 0, 1, 1]', 'M = [2, 0, 0; 0, 1, 0; 0, 0, 1]', 'P = [0, 1, 2; 1, 2, 2.5]', 'S = [1, 0; 0, 2]', 'a = 1', 'b = 2', 'c = 1', 'k = 2', 'n = 3', 'f(x) = x^2', 'p = (1, 2)', 'q = (2, 0)', 'r = (0, 2)', 'u = (1, 1)', 'v = (1, 2)', 'd = (1, 0.5)', 'w = (0, 1)', 'x = 0.5', 'y = 1', 'l = (1, 1, 2)'],
  surfaces: ['f(x, y) = 3 - x^2/4 - y^2/2', 'g(x, y) = (x + y/2, x y)', 'F(x, y) = (-y, x)', 'r(t) = (cos(t), sin(t))', 'D = [0, 1; 1, 2; 2, 4]', 'a = 0.6', 'h = 1', 'p = (1, 1)', 'u = (1, 2, 0)', 'v = (0, 1, 1)', 'n = (0, 0, 1)', 'd = (1, 1, 0)'],
  chance: ['X = die(6)', 'Y = die(6)', 'A = X > 4', 'B = X + Y = 7', 'n = 4', 'k = 2'],
};
/** Letters that mean something else in these formulas. */
const OTHER = {
  functions: { 'grow(u, v, 0.3, 0.2)': ['u = 2', 'v = 1'] },
  matrices: {
    'image(A)': ['A = [1, 2; 2, 4]'], 'solutions(A, b)': ['b = (5, 11)'], 'plane(n, d)': ['n = (1, 1, 1)', 'd = 1'], 'spin(n, a)': ['n = (1, 1, 1)'], 'foot(p, n, d)': ['p = (1, 1, 1)', 'n = (1, 1, 1)', 'd = 1'], 'picture(f, k)': ['f(x, y) = night(x, y)'],
    ...Object.fromEntries(['box(u, v, w)', 'span(u, v)', 'lattice(u, v, w)', 'tile(u, v)', 'cross(u, v)', 'columns(u, v, w)', 'bridge(p, u, q, v)'].map((f) => [f, ['u = (1, 0, 0)', 'v = (0, 1, 1)', 'w = (0, 0, 1)', 'p = (0, 0, 1)', 'q = (1, 0, 0)']])),
  },
  surfaces: {
    'plane(n, p)': ['p = (1, 1, 0)'], 'line(p, d)': ['p = (1, 1, 0)'], 'normal(g, p)': ['g(x, y) = x^2 + y^2'],
    ...Object.fromEntries(['sheet(r, 0, 1, 0, 2)', 'area(r, 0, 1, 0, 2)', 'flood(r, F, 0, 1, 0, 2)', 'flux(r, F, 0, 1, 0, 2)'].map((f) => [f, ['r(u, v) = (u, v, u^2)', 'F(x, y, z) = (x, y, z)']])),
  },
};
const headOf = (row) => /^\s*([\p{L}_]+'*)/u.exec(row)[1], isEquation = (row) => /^\s*(\p{L}+'+|u_tt?)\s*=/u.test(row);

for (const subject of SUBJECTS) {
  const { functions = {}, shapes = {} } = subject.language, formulas = subject.guide.rows.flatMap(([all]) => all);

  test(`${subject.id}: everything in the guide can be typed and is drawn`, () => {
    for (const formula of formulas) {
      const special = OTHER[subject.id]?.[formula] || subject.guide.special?.[formula] || [], taken = new Set([...special, ...(/^\p{L}+(\([^)]*\))?\s*=/u.test(formula) ? [formula] : [])].map(headOf));
      const own = [...special, formula].some(isEquation), rows = [...(LETTERS[subject.id] || subject.guide.letters).filter((r) => !taken.has(headOf(r)) && !(own && isEquation(r))), ...special, formula]; // equations are one system
      const it = buildScene(rows.map((r, id) => ({ id, text: r })), subject.language).items.at(-1);
      assert.equal(it.error, undefined, `${formula}: ${it.error}`);
      const traces = (subject.solid ? [{}, { space: true }] : [{}]).map((options) => drawAll(subject, rows, options) - drawAll(subject, rows.slice(0, -1), options));
      assert.ok(!it.shape || it.shape.type === 'fit' || it.shape.aside || traces.some(Boolean), `${formula} leaves no trace on the plane`); // fit lives in a panel, as all shapes that call themselves aside
    }
  });

  test(`${subject.id}: every function and figure is in the guide`, () => {
    for (const name of [...Object.keys(functions), ...Object.keys(shapes)]) assert.ok(formulas.some((f) => new RegExp(`(^|\\W)${name}\\(`).test(f)), name);
    for (const name of Object.keys(functions)) assert.ok(!(name in shapes), `${name} is both a function and a figure`);
  });

  test(`${subject.id}: the examples open, are drawn and survive a link`, () => {
    const { testScene } = harness(subject.id);
    for (const e of subject.examples) {
      testScene({ title: e.title, scene: e });
      assert.ok(drawAll(subject, e.rows, e.options) > 0, e.title);
      assert.deepEqual(decode(encode(e)), JSON.parse(JSON.stringify(e)));
      if (e.steps) { const p = player(e); for (let k = 0; k <= p.end; k++) { p.seek(k); drawAll(subject, e.rows.map((r, i) => p.moment.rows[i] ?? r), e.options); } }
    }
  });
}

test('a damaged link is refused', () => { for (const code of ['', '%%%', 'abc', encode(5), encode({ d: 1 })]) assert.throws(() => decode(code), code); });

test('a name of another mode is recognized', () => {
  const language = { ...SUBJECTS[0].language, foreign: (name) => (name === 'eigen' ? 'Матрицы' : undefined) }, build = (row) => buildScene([{ id: 0, text: row }], language).items[0].error;
  assert.match(build('eigen([1, 2; 3, 4])'), /Матрицы/);
  assert.match(build('nothing(1)'), /Неизвестное имя/);
});

test('every interface string has a translation', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8'), known = (s, where) => { if (s && /[А-Яа-я]/.test(s)) assert.ok(s in EN, `${where}: ${s}`); };
  const files = ['../engine/', ...SUBJECTS.map((s) => `../subjects/${s.id}/`)].flatMap((dir) => readdirSync(new URL(dir, import.meta.url)).map((f) => dir + f));
  for (const file of files) if (!file.endsWith('i18n.js')) for (const m of read(file).matchAll(/\bT`((?:[^`$]|\$\{(?:[^{}]|\{[^}]*\})*\})*)`/g)) known(m[1].replace(/\$\{(?:[^{}]|\{[^}]*\})*\}/g, '{}'), file);
  for (const s of SUBJECTS) {
    for (const line of [s.label, s.title, s.guide.note, ...s.guide.rows.map((r) => r[1])]) known(line, s.id);
    for (const o of s.options) for (const line of [o.label, o.title, ...(o.choices || []).map((c) => c[1])]) known(line, s.id);
    for (const p of Object.values(s.panels)) for (const line of [p.label, p.title]) known(line, s.id);
    for (const e of s.examples) for (const line of [e.title, e.hint, ...(e.steps || []).map((step) => step.say)]) known(line, `${s.id}, ${e.title}`);
  }
  const page = read('../index.html').replace(/<(\w+)[^>]*data-raw[^>]*>[^<]*<\/\1>/g, '');
  for (const m of [...page.matchAll(/>([^<>]+)</g), ...page.matchAll(/(?:title|aria-label)="([^"]+)"/g)]) known(m[1].trim(), 'index.html');
});

test('a land of one height is drawn at once', () => { // its range is zero, and steps between levels must not be
  const surfaces = SUBJECTS.find((s) => s.id === 'surfaces'), from = performance.now();
  for (const rows of [['f(x, y) = 1'], ['f(x, y) = 0', 'sweepy(f, y, 2 - y, 0, 1)']]) drawAll(surfaces, rows);
  assert.ok(performance.now() - from < 5000);
});

const functions = SUBJECTS.find((s) => s.id === 'functions'), said = (...rows) => buildScene(rows.map((text, id) => ({ id, text })), functions.language).items.at(-1);

test('integrals with a narrow peak, a wall and a pole', () => {
  for (const [row, right] of [['integral(exp(-x), 0, 10000)', 1], ['integral(exp(-(x - 3)^2), -1000, 1000)', Math.sqrt(Math.PI)], ['integral(1/x^0.9, 0, 1)', 10], ['integral(1/x^(2/3), 0, 1)', 3], ['integral(1/(2 - x)^0.8, 1, 2)', 5], ['integral(x, 2, 0)', -2]]) {
    const { value } = said(row);
    assert.ok(Math.abs(value - right) < 1e-6, `${row}: ${value}`);
  }
  for (const row of ['tan(x), 0, pi', '1/x, 0, 1', '1/x, -1, 2', '1/x^1.1, 0, 1', '1/(x - 1), 0, 3']) assert.ok(!Number.isFinite(said(`integral(${row})`).value), row);
});

test('matrices count integrals as honestly as functions do', () => {
  const matrices = SUBJECTS.find((s) => s.id === 'matrices'), at = (row) => buildScene([{ id: 0, text: row }], matrices.language).items[0];
  for (const [row, right] of [['integral(tan(x), 0, 1)', -Math.log(Math.cos(1))], ['integral(1/sqrt(x), 0, 1)', 2], ['integral(sign(x) sin(x), -π, π)', 4], ['integral(x^2, 3, 0)', -9]]) assert.ok(Math.abs(at(row).value - right) < 1e-8, `${row}: ${at(row).value}`);
  for (const row of ['integral(tan(x), 0, 2)', 'integral(1/x, -1, 2)', 'area(tan(x), 0, 2)', 'sines(1/x, 5)']) assert.match(at(row).error || '', /не определен/, row);
});

test('a slope next to the edge of the domain', () => {
  assert.ok(Math.abs(said('tangent(sqrt(x), 0.0001)').shape.slope - 50) < 1e-3);
  assert.match(said('tangent(sqrt(x), 0)').error, /нет/);
  for (let k = 0.3; k < 4; k += 0.1) { const { under, left } = said(`parts(x, x^${k.toFixed(1)}, 0, 1)`).shape; assert.ok(Math.abs(under + left - 1) < 1e-4, `k = ${k}: ${under} + ${left}`); }
});

test('huge numbers do not hang the page', () => {
  const from = performance.now();
  assert.equal(said('factorial(10^12)').value, Infinity);
  assert.match(said('sum(n, 10^17, 10^17 + 10)').error, /Слишком много/);
  assert.ok(performance.now() - from < 1000);
});

test('surfaces: great heights, far views, poles and wrong limits', () => {
  const surfaces = SUBJECTS.find((s) => s.id === 'surfaces'), from = performance.now(), last = (...rows) => buildScene(rows.map((text, id) => ({ id, text })), surfaces.language).items.at(-1);
  for (const row of ['f(x, y) = 10^15', 'f(x, y) = 10^20 + x', 'f(x, y) = 10^12 + 0.0001x', 'f(x, y) = 10^7 (cos(x)^2 + sin(x)^2)']) drawAll(surfaces, [row]);
  assert.ok(performance.now() - from < 8000);
  const flux = (c) => last('F(x, y, z) = (x, y, z)/(x^2 + y^2 + z^2)^1.5', `r(u, v) = (${c} + sin(u) cos(v), sin(u) sin(v), cos(u))`, 'flux(r, F, 0, pi, 0, 2pi)');
  for (const c of [0, 0.7, 0.9, 0.95]) assert.ok(Math.abs(flux(c).value - 4 * Math.PI) < 1e-3, `${c}: ${flux(c).value}`);
  for (const c of [1.05, 1.1, 1.3, 2]) assert.ok(Math.abs(flux(c).value) < 1e-3, `${c}: ${flux(c).value}`);
  assert.ok(Math.abs(flux(1).value - 2 * Math.PI) < 0.05); // the charge is on the sphere: a half
  assert.ok(Math.abs(last('volume(exp(-x^2 - y^2), -20, 20, -20, 20)').value - Math.PI) < 1e-6);
  assert.match(last('volume(x + y, 0, y, 0, 2)').error, /volumey/); assert.ok(Math.abs(last('volumey(x + y, 0, y, 0, 2)').value - 4) < 1e-9);
  assert.match(last('tangent(sqrt(x^2 + y^2), (0, 0))').error, /излом/); assert.ok(!last('tangent(x^2 y, (1, 2))').error);
});

test('names in a picture do not lie on each other or behind the edge', () => {
  const at = [100, 100], page = { w: 200, h: 200 }, taken = [];
  const first = freePlace(taken, at, [10, -12], 20, page), second = freePlace(taken, at, [10, -12], 20, page), third = freePlace(taken, at, [10, -12], 20, page);
  assert.deepEqual([first, second, third], [[110, 88], [110, 112], [70, 88]]);
  assert.ok(taken.every(([a, b, c, d], i) => taken.every(([p, q, r, s], j) => i === j || c <= p || a >= r || d <= q || b >= s)));
  assert.deepEqual(freePlace([], [195, 5], [10, -12], 20, page), [165, 17], 'away from the corner');
});
