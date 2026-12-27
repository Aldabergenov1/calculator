// Checks answers and calculator tasks with the same engine that evaluates the rows.
import { NOTATION, buildScene } from './scene.js';
import { isHidden, same, shapeOf, show } from './values.js';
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

/** "x = 2" is understood too. */
const tidy = (text) => text.trim().replace(/^[^=]*=/, '');

/** The two sides of a check: the last sign = outside brackets divides them, P(X = 3) = 1/6. */
export function sidesOf(check) {
  let depth = 0, at = -1;
  [...check].forEach((c, k) => { if ('(['.includes(c)) depth++; else if (')]'.includes(c)) depth--; else if (c === '=' && !depth) at = k; });
  return [check.slice(0, at), check.slice(at + 1)];
}

/** Checker for a subject; language is the one of buildScene. */
export function createChecker(language) {
  const plain = { ...language, graph: undefined, plotter: undefined, equations: undefined, solver: undefined }; // here x + 1 is an answer, right or wrong, and never a graph
  /** own: typed by the reader, not by the author. */
  function read(text, variable, own = false) {
    const body = tidy(text);
    if (!body.trim()) throw new Error(T`Введи ответ`);
    const [it] = buildScene([{ id: 0, text: variable ? `answer(${variable}) = ${body}` : body }], plain).items;
    if (own && it.ast) refuseWork(it.ast, language);
    if (it.error) throw new Error(it.error);
    if (!variable && it.value === undefined) throw new Error(T`Нужно значение, а не фигура`);
    if (isHidden(it.value)) throw new Error(T`Нужно значение, а не фигура`);
    return variable ? (x) => it.fn(...variable.split(',').map((_, k) => x + 0.6 * k)) : it.value;
  }
  const equal = (given, expected, variable) => (variable ? SAMPLES.every((x) => same(given(x), expected(x), 1e-6)) : same(given, expected, 2e-3));

  return {
    /**
     * spec: { answer, variable?: 'x' or 'x, y', wrong?: [{ value, say }] }.
     * Returns { status: right | wrong | error, say, shown }; shown tells how the answer was read.
     */
    checkAnswer(spec, text) {
      let given;
      try {
        given = read(text, spec.variable, true);
        if (spec.variable) SAMPLES.forEach((x) => given(x));
        const right = read(spec.answer, spec.variable);
        if (!spec.variable && shapeOf(given) !== shapeOf(right)) return { status: 'error', say: T`Ответ другого вида: ожидается ${kind(right)}`, shown: '' };
        const shown = spec.variable ? '' : show(given);
        if (equal(given, right, spec.variable)) return { status: 'right', say: '', shown };
        return { status: 'wrong', say: spec.wrong?.find((w) => equal(given, read(w.value, spec.variable), spec.variable))?.say || '', shown };
      } catch (e) { return { status: 'error', say: e.message, shown: '' }; }
    },
    /**
     * A task "make it happen": checks such as "det(A) = 2" must hold in the scene, and the rows from keep must stay untouched.
     * Tolerance 0.02: points are moved with a mouse.
     */
    checkScene(rows, checks, keep = []) {
      if (changedRows(rows, keep).length) return false;
      return checks.every((check) => {
        const sides = sidesOf(check).map((text, k) => ({ id: `check${k}`, text }));
        const [a, b] = buildScene([...rows.map((text, id) => ({ id, text })), ...sides], language).items.slice(-2);
        return !a.error && !b.error && a.value !== undefined && b.value !== undefined && same(a.value, b.value, 0.02);
      });
    },
  };
}

/** Rows from keep that are no longer in the scene. */
export function changedRows(rows, keep) {
  const bare = (s) => s.replace(/\s/g, ''), texts = rows.map(bare);
  return keep.filter((k) => !texts.includes(bare(k)));
}

const kind = (v) => (shapeOf(v) === 'number' ? T`число` : shapeOf(v).startsWith('vector') ? T`вектор вида (1, 2)` : T`матрица вида [1, 2; 3, 4]`);
