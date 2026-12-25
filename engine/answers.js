// Checks answers and calculator tasks with the same engine that evaluates the rows.
import { buildScene } from './scene.js';
import { same, shapeOf, show } from './values.js';
import { T } from './i18n.js';

const SAMPLES = [0.37, 1.43, -0.71, 2.19, -1.31]; // points for comparing functions, in general position

// Keyboard input: "0,5" and "x = 2" are understood too. A comma between digits is decimal only outside brackets.
const tidy = (text) => {
  const body = text.trim().replace(/^[^=]*=/, '');
  return /[([]/.test(body) ? body : body.replace(/(\d),(\d)/g, '$1.$2');
};

/** Checker for a subject; language is the one of buildScene. */
export function createChecker(language) {
  function read(text, variable) {
    const body = tidy(text);
    if (!body.trim()) throw new Error(T`Введи ответ`);
    const [it] = buildScene([{ id: 0, text: variable ? `answer(${variable}) = ${body}` : body }], language).items;
    if (it.error) throw new Error(it.error);
    if (!variable && it.value === undefined) throw new Error(T`Нужно значение, а не фигура`);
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
        given = read(text, spec.variable);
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
        const sides = check.split('=').map((text, k) => ({ id: `check${k}`, text }));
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
