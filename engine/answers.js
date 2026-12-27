// Checks answers and calculator tasks with the same engine that evaluates the rows.
import { NOTATION, buildScene } from './scene.js';
import { flat, isHidden, same, shapeOf, show } from './values.js';
import { write } from './write.js';
import { T } from './i18n.js';

/**
 * Throws if the answer leaves the work to the calculator: integral(x^2, 1, 3) is the problem itself. Arithmetic and functions such as ln stay,
 * they are a way to write a number; a product or a power of matrices is not.
 */
function refuseWork(n, language) {
  const refuse = (what) => { throw new Error(T`${what} посчитает за тебя. Введи результат`); };
  /** Shape of what is typed: 'mat', 'vec' or 'num'. */
  const look = (m) => {
    switch (m.k) {
      case 'mat': m.rows.flat().forEach(look); return 'mat';
      case 'vec': m.items.forEach(look); return 'vec';
      case 'neg': return look(m.a);
      case 'abs': if (look(m.a) !== 'num') refuse('|…|'); return 'num';
      case 'call': {
        if (!NOTATION.has(m.name) && (m.name in (language.functions || {}) || ['dot', 'det', 'inverse', 'transpose'].includes(m.name))) refuse(m.name);
        const inside = m.args.map(look);
        if (m.name === 'abs' && inside[0] !== 'num') refuse(m.name);
        return 'num';
      }
      case 'op': {
        const a = look(m.a), b = look(m.b);
        if (a === 'mat' && (m.op === '^' || (m.op === '*' && b !== 'num'))) refuse(m.op === '^' ? T`Степень матрицы` : T`Умножение матриц`);
        return a === 'num' ? b : a;
      }
      default: return 'num';
    }
  };
  look(n);
}

const SAMPLES = [0.37, 1.43, -0.71, 2.19, -1.31]; // points for comparing functions, in general position

/** "x = 2" and "31.25%" are understood too: { left: what stands before the sign, body, percent }. */
function tidy(text) {
  const [left, right] = sidesOf(text), body = right.trim(), percent = /%$/.test(body);
  return { left: left.trim(), body: percent ? body.slice(0, -1).trim() : body, percent };
}
const NAMED = /^[\p{L}_][\p{L}\p{Nd}_]*['’′]*\s*(\(.*\))?$/u; // y, y', f(x), P(X = 3)
/** C(7, 3), C_7^3, binom(7, 3) */
const CHOOSE = /(^|[^\p{L}])([CС]\s*(\(|_|\d)|binom\s*\()/u;
const CONSTANT = /(^|[^\p{L}])[CС]($|[^\p{L}(])|(^|[^\p{L}])[CС]e/u;

// ---------- when a number is right ----------

const whole = (x) => Math.abs(x - Math.round(x)) < 1e-9 * Math.max(1, Math.abs(x));
const rounds = (x, right, digits) => right !== 0 && Math.abs(x - +right.toPrecision(digits)) <= 1e-9 * Math.abs(x);
/**
 * A whole number is expected exactly, up to the noise of a calculation. Another one may be rounded: three significant digits are enough,
 * or three digits after the point if the second significant one has survived.
 */
function near(x, right) {
  const miss = Math.abs(x - right), size = Math.abs(right);
  if (whole(right)) return miss <= 2e-3;
  return miss <= 2e-3 * size || rounds(x, right, 3) || miss <= Math.min(5e-4, 0.01 * size);
}
/** The method is right, and the number is rounded too much. */
function almost(x, right) {
  const size = Math.abs(right);
  if (whole(right)) return false;
  return Math.abs(x - right) <= 0.01 * size || rounds(x, right, 2) || (size < 0.1 && rounds(x, right, 1));
}
const each = (test, a, b) => { const x = flat(a), y = flat(b); return shapeOf(a) === shapeOf(b) && x.every((v, i) => test(v, y[i])); };

/** The two sides of a check: the last sign = outside brackets divides them, P(X = 3) = 1/6. */
export function sidesOf(check) {
  let depth = 0, at = -1;
  [...check].forEach((c, k) => { if ('(['.includes(c)) depth++; else if (')]'.includes(c)) depth--; else if (c === '=' && !depth) at = k; });
  return [check.slice(0, Math.max(0, at)), check.slice(at + 1)];
}

/** Checker for a subject; language is the one of buildScene. */
export function createChecker(language) {
  const plain = { ...language, graph: undefined, plotter: undefined, equations: undefined, solver: undefined }; // here x + 1 is an answer, right or wrong, and never a graph
  /** own: typed by the reader, not by the author. Returns { given: number, vector, matrix or a function, ast }. */
  function read(body, variable, own = false) {
    if (!body) throw new Error(T`Введи ответ`);
    const [it] = buildScene([{ id: 0, text: variable ? `answer(${variable}) = ${body}` : body }], plain).items;
    if (own && it.ast) refuseWork(it.ast, language);
    if (own && it.error && CHOOSE.test(body)) throw new Error(T`Число сочетаний посчитай сам. Введи результат`);
    if (own && it.error && variable && CONSTANT.test(body)) throw new Error(T`Постоянную C найди из условия: в ответе её быть не должно`);
    if (it.error) throw new Error(it.error);
    if (!variable && it.value === undefined) throw new Error(T`Нужно значение, а не фигура`);
    if (isHidden(it.value)) throw new Error(T`Нужно значение, а не фигура`);
    return { given: variable ? (x) => it.fn(...variable.split(',').map((_, k) => x + 0.6 * k)) : it.value, ast: it.ast };
  }
  const author = (text, variable) => read(tidy(text).body, variable).given;
  const equal = (given, expected, variable) => (variable ? SAMPLES.every((x) => same(given(x), expected(x), 1e-6)) : each(near, given, expected));

  return {
    /**
     * spec: { answer, variable?: 'x' or 'x, y', wrong?: [{ value, say }] }.
     * Returns { status: right | wrong | error, say, shown }; shown tells how the answer was read. An error does not count as an attempt:
     * the answer was not understood, or it is right and rounded too much.
     */
    checkAnswer(spec, text) {
      let shown = '';
      try {
        const { variable } = spec, { left, body, percent } = tidy(text), all = read(body, variable, true);
        let { given } = all;
        if (variable) SAMPLES.forEach((x) => given(x));
        const right = author(spec.answer, variable);
        if (!variable && shapeOf(given) !== shapeOf(right)) return { status: 'error', say: T`Ответ другого вида: ожидается ${kind(right)}`, shown };
        shown = variable ? write(all.ast) : show(given) + (percent ? ' %' : '');
        if (percent && typeof given === 'number' && !equal(given, right)) given /= 100; // the question may be about a share or about per cent
        if (equal(given, right, variable)) return { status: 'right', say: '', shown };
        const trap = spec.wrong?.find((w) => equal(given, author(w.value, variable), variable));
        if (trap) return { status: 'wrong', say: trap.say, shown };
        if (left && !NAMED.test(left)) return { status: 'error', say: T`Слева от знака = оставь только саму величину`, shown };
        if (!variable && each((x, y) => near(x, y) || almost(x, y), given, right)) return { status: 'error', say: T`Близко. Дай точное выражение или хотя бы три значащие цифры`, shown };
        return { status: 'wrong', say: '', shown };
      } catch (e) { return { status: 'error', say: e.message, shown }; }
    },
    /**
     * A task "make it happen": checks such as "det(A) = 2" must hold in the scene, and the rows from keep must stay untouched.
     * Points are moved with a mouse, so the tolerance is 0.02, relative for numbers above 1 and stricter for small ones. A slider is set
     * to a whole number exactly: "the least n" has no neighbours.
     */
    checkScene(rows, checks, keep = []) {
      if (changedRows(rows, keep).length) return false;
      return checks.every((check) => {
        const sides = sidesOf(check).map((text, k) => ({ id: `check${k}`, text }));
        const { items } = buildScene([...rows.map((text, id) => ({ id, text })), ...sides], language), [a, b] = items.slice(-2);
        return !a.error && !b.error && a.value !== undefined && b.value !== undefined && reached(a, b, items);
      });
    },
  };
}

function reached(a, b, items) {
  if (typeof b.value !== 'number' || typeof a.value !== 'number') return same(a.value, b.value, 0.02);
  const slider = a.ast?.k === 'name' && items.some((it) => it.kind === 'slider' && it.name === a.ast.name), miss = Math.abs(a.value - b.value), size = Math.abs(b.value);
  if (slider && whole(b.value)) return miss <= 0.02;
  return miss <= (size && size < 0.2 ? 0.1 * size : 0.02 * Math.max(1, size));
}

/** Rows from keep that are no longer in the scene. */
export function changedRows(rows, keep) {
  const bare = (s) => s.replace(/\s/g, ''), texts = rows.map(bare);
  return keep.filter((k) => !texts.includes(bare(k)));
}

const kind = (v) => (shapeOf(v) === 'number' ? T`число` : shapeOf(v).startsWith('vector') ? T`вектор вида (1, 2)` : T`матрица вида [1, 2; 3, 4]`);
