// Checks answers and calculator tasks with the same engine that evaluates the rows.
import { NOTATION, buildScene } from './scene.js';
import { latin } from './parser.js';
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
        if (!NOTATION.has(m.name) && (Object.hasOwn(language.functions || {}, m.name) || ['dot', 'det', 'inverse', 'transpose'].includes(m.name))) refuse(m.name);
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

// ---------- what people type ----------

const DEGREES = /^(.*[\d)π])\s*(?:[°º]|градус\p{L}*|degrees?|deg)$/u;
const LATIN_UNIT = String.raw`(?:bits?|nats?|dB|Hz|km|cm|mm|kg|min|sec|m|s|h|g|J|N|W|V)`;
/** A number and after it a unit or any Russian word: 5 бит, 12 м/с, 3 m/s^2. A single е is the number e in the Russian layout. */
const UNIT = new RegExp(String.raw`^(.*[\d)!π])\s*(?!е$)(?:кв\.\s*ед|[а-яё]+|${LATIN_UNIT}(?![\p{L}\p{Nd}]))(?:\^?[23]|[²³])?(?:\s*/\s*(?:[а-яё]+|${LATIN_UNIT})(?:\^?[23]|[²³])?)*\.?$`, 'iu');

/** "x = 2", "x ≈ 0.33", "31.25%", "60°" and "5 bits" are understood: { left: what stands before the sign, body, percent, degrees }. */
function tidy(text, variable) {
  const [left, right] = sidesOf(text.replace(/≈/g, '=')), out = { left: left.trim(), body: right.trim().replace(/[.,;]$/, ''), percent: false, degrees: false };
  if (variable) return out;
  if (/^[^%]*%$/.test(out.body)) return { ...out, body: out.body.slice(0, -1).trim(), percent: true };
  const angle = DEGREES.exec(out.body);
  if (angle && !/[°º]/.test(angle[1])) return { ...out, body: angle[1], degrees: true };
  return { ...out, body: UNIT.exec(out.body)?.[1] ?? out.body };
}

/**
 * How the typed text can be read, the likeliest first. A comma may stand inside a number or between numbers: (0,6; 0,8) has two of them and
 * (1, 2; 3) three, so the reading that has the expected shape wins. 20 000 is one number, and so is 20,000 if this is the answer.
 */
function readings(body, shape, variable) {
  const own = new Set(['e', 'π', 'pi', ...(variable?.split(',').map((v) => v.trim()) || [])]), single = (name) => own.has(name) || [...name].every((c) => own.has(c));
  const crossed = variable ? body : body.replace(/(\d)\s*[xXхХ]\s*(?=[\d.])/g, shape === 'vector 2' ? '$1; ' : '$1*'); // 24x24 with a letter in place of the sign ×; as a pair it is a size
  const plain = crossed
    .replace(/(?<![\d.,])\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+(?!\d)/g, (n) => n.replace(/\D/g, ''))
    .replace(/[\p{L}_][\p{L}\p{Nd}_]*(?=\()/gu, (name) => (single(latin(name)) ? `${name} ` : name)); // e^x(x + 2) is a product, x is no function here
  const decimal = plain.replace(/(?<![\d.])(\d+),(\d+)(?![\d.])/g, '$1.$2');
  const all = shape.includes('x') ? [plain, decimal] : [decimal, plain];
  if (/^[-−]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(plain)) all.push(plain.replace(/,/g, ''));
  const signs = (text) => text.replace(/([\d.]+)\s*%/g, '($1/100)').replace(/([\d.]+)\s*[°º]/g, '($1*pi/180)');
  const list = all.map(signs).flatMap((text) => {
    if (shape.startsWith('vector')) return /^[([]/.test(text) ? [text] : [`(${text.replace(/:/g, ';')})`, text]; // the brackets are forgotten
    return [text.replace(/:/g, '/')]; // 2:1
  });
  return [...new Set(list)];
}
/** "a = 3, b = 2" and "-1 и 3" for (3, 2) and (-1, 3). The names must go in the order of the alphabet: otherwise it is not known which number is the first. */
function listed(text, n) {
  const parts = text.split(/[,;]\s*(?=\p{L}[\p{L}\p{Nd}_]*\s*=)/u).map((part) => /^\s*(\p{L}[\p{L}\p{Nd}_]*)\s*=([^=]+)$/u.exec(part));
  if (parts.length === n && n > 1 && parts.every(Boolean) && parts.every((p, k) => !k || parts[k - 1][1] < p[1])) return `(${parts.map((p) => p[2].trim()).join('; ')})`;
  return /^[^\p{L}([]+(?:\s(?:и|and)\s[^\p{L}([]+)+$/u.test(text) ? `(${text.split(/\s(?:и|and)\s/).join('; ')})` : text;
}
const NAMED = /^[\p{L}_][\p{L}\p{Nd}_]*['’′]*\s*(\(.*\))?$/u; // y, y', f(x), P(X = 3)
/** C(7, 3), C_7^3, binom(7, 3) */
const CHOOSE = /(^|[^\p{L}])([CС]\s*(\(|_|\d)|binom\s*\()/u;
const CONSTANT = /(^|[^\p{L}])[CС]($|[^\p{L}(])|(^|[^\p{L}])[CС]e/u;

// ---------- when a number is right ----------

const whole = (x) => Math.abs(x - Math.round(x)) < 1e-9 * Math.max(1, Math.abs(x));
const rounds = (x, right, digits) => right !== 0 && Math.abs(x - +right.toPrecision(digits)) <= 1e-9 * Math.abs(x);
/**
 * A whole number is expected exactly, up to the noise of a calculation: a limit equal to 3 is not 3.001. Another one may be rounded: three
 * significant digits are enough, or three digits after the point if the second significant one has survived.
 */
function near(x, right) {
  const miss = Math.abs(x - right), size = Math.abs(right);
  if (whole(right)) return miss <= 1e-6 * Math.max(1, size);
  return miss <= 2e-3 * size || rounds(x, right, 3) || miss <= Math.min(5e-4, 0.01 * size);
}
/** The method is right, and the number is rounded too much, or something whole has come out of a rounded calculation. */
function almost(x, right) {
  const size = Math.abs(right);
  if (whole(right)) return Math.abs(x - right) <= 2e-3;
  return Math.abs(x - right) <= 0.01 * size || rounds(x, right, 2) || (size < 0.1 && rounds(x, right, 1));
}
const each = (test, a, b) => { const x = flat(a), y = flat(b); return shapeOf(a) === shapeOf(b) && x.every((v, i) => test(v, y[i])); };

/** The two sides of a check: the last sign = outside brackets divides them, P(X = 3) = 1/6. */
export function sidesOf(check) {
  let depth = 0, at = -1;
  [...check].forEach((c, k) => { if ('(['.includes(c)) depth++; else if (')]'.includes(c)) depth--; else if (c === '=' && !depth) at = k; });
  return [check.slice(0, Math.max(0, at)), check.slice(at + 1)];
}

/**
 * A condition of a task: "a = b"; "a = b ± d" with a tolerance of its own, for a value at its top or bottom, where a small miss of the value
 * is a large miss of the point; "a > b" and "a < b", which equal sides do not satisfy. Returns { left, right, sign, own }.
 */
function condition(check) {
  const [left, right] = sidesOf(check);
  if (left) { const [value, own] = right.split('±'); return { left, right: value, sign: '=', own: own === undefined ? null : Number(own) }; }
  let depth = 0;
  const at = [...check].findIndex((c) => { if ('(['.includes(c)) depth++; else if (')]'.includes(c)) depth--; return !depth && '<>'.includes(c); });
  return { left: check.slice(0, at), right: check.slice(at + 1), sign: check[at], own: null };
}

/** Checker for a subject; language is the one of buildScene. */
export function createChecker(language) {
  const plain = { ...language, graph: undefined, grapher: undefined, plotter: undefined, equations: undefined, solver: undefined }; // here x + 1 is an answer, right or wrong, and never a graph
  /** own: typed by the reader, not by the author. Returns { given: number, vector, matrix or a function, ast }. */
  function read(body, variable, own = false, shape = '') {
    if (!body) throw new Error(T`Введи ответ`);
    const [it] = buildScene([{ id: 0, text: variable ? `answer(${variable}) = ${body}` : body }], plain).items;
    if (own && it.ast) refuseWork(it.ast, language);
    if (own && it.error && CHOOSE.test(body)) throw new Error(T`Число сочетаний посчитай сам. Введи результат`);
    if (own && it.error && variable && CONSTANT.test(body)) throw new Error(T`Постоянную C найди из условия: в ответе её быть не должно`);
    if (own && it.error) throw new Error(`${it.error.replace(/[.]$/, '')}. ${howTo(shape, variable)}`);
    if (it.error) throw new Error(it.error);
    if (!variable && it.value === undefined) throw new Error(T`Нужно значение, а не фигура`);
    if (isHidden(it.value)) throw new Error(T`Нужно значение, а не фигура`);
    return { given: variable ? (x) => it.fn(...variable.split(',').map((_, k) => x + 0.6 * k + 0.3 * k * Math.sin(5 * x))) : it.value, ast: it.ast };
  }
  const author = (text, variable) => read(tidy(text).body, variable).given;
  const equal = (given, expected, variable) => (variable ? SAMPLES.every((x) => same(given(x), expected(x), 1e-6)) : each(near, given, expected));

  /** One reading of the answer: { status, say, shown, rank }; the reading with the least rank is taken. */
  function judge(spec, right, body, { left, percent, degrees }) {
    let shown = '';
    try {
      const { variable } = spec, all = read(body, variable, true, shapeOf(right));
      let { given } = all;
      if (variable) SAMPLES.forEach((x) => given(x));
      if (!variable && shapeOf(given) !== shapeOf(right)) return { status: 'error', say: T`Ответ другого вида: ожидается ${kind(right)}`, shown, rank: 4 };
      shown = variable ? write(all.ast) : show(given, flat(given).every(whole) ? 15 : 7) + (percent ? ' %' : degrees ? '°' : '');
      const factor = percent ? 0.01 : degrees ? Math.PI / 180 : 0; // the question may be about a share or about per cent, about degrees or radians
      if (factor && typeof given === 'number' && !equal(given, right)) { if (percent || each((x, y) => near(x, y) || almost(x, y), given * factor, right)) given *= factor; }
      if (equal(given, right, variable)) return { status: 'right', say: '', shown, rank: 0 };
      const trap = spec.wrong?.find((w) => equal(given, author(w.value, variable), variable));
      if (trap) return { status: 'wrong', say: trap.say, shown, rank: 1 };
      if (left && !NAMED.test(left)) return { status: 'error', say: T`Слева от знака = оставь только саму величину`, shown, rank: 2 };
      if (!variable && each((x, y) => near(x, y) || almost(x, y), given, right)) {
        const exactly = flat(right).every((y, k) => near(flat(given)[k], y) || whole(y));
        return { status: 'error', say: exactly ? T`Почти. Здесь нужно точное значение` : flat(given).every(whole) ? T`Рядом, но ответ не целый. Проверь ход решения и дай хотя бы три значащие цифры` : T`Близко. Дай точное выражение или хотя бы три значащие цифры`, shown, rank: 2 };
      }
      return { status: 'wrong', say: '', shown, rank: 3 };
    } catch (e) { return { status: 'error', say: e.message, shown, rank: 5 }; }
  }

  return {
    /**
     * spec: { answer, variable?: 'x' or 'x, y', wrong?: [{ value, say }] }.
     * Returns { status: right | wrong | error, say, shown }; shown tells how the answer was read. An error does not count as an attempt:
     * the answer was not understood, or it is right and rounded too much.
     */
    checkAnswer(spec, text) {
      const { variable } = spec, goal = variable ? null : author(spec.answer), typed = tidy(shapeOf(goal ?? 0).startsWith('vector') ? listed(text, goal.length) : text, variable);
      if (!typed.body) return { status: 'error', say: T`Введи ответ`, shown: '' };
      if (/[<>≤≥]/.test(text)) return { status: 'error', say: T`Введи само значение, без знаков сравнения`, shown: '' };
      const right = author(spec.answer, variable), all = readings(typed.body, variable ? 'formula' : shapeOf(right), variable).map((body) => judge(spec, right, body, typed));
      const { status, say, shown } = all.reduce((best, one) => (one.rank < best.rank ? one : best));
      return { status, say, shown };
    },
    /** A task "make it happen": the checks, see condition(), must hold in the scene, and the rows from keep must stay untouched. */
    checkScene: (rows, checks, keep = []) => !changedRows(rows, keep).length && missOf(rows, checks) <= 1,
    missOf,
  };

  /** How far the scene is from what the checks ask, the worst of them, in units of the tolerance: up to 1 it is accepted. */
  function missOf(rows, checks) {
    return Math.max(...checks.map((check) => {
      const { left, right, sign, own } = condition(check), sides = [left, right].map((text, k) => ({ id: `check${k}`, text }));
      const { items } = buildScene([...rows.map((text, id) => ({ id, text })), ...sides], language), [a, b] = items.slice(-2);
      if (a.error || b.error || a.value === undefined || b.value === undefined || shapeOf(a.value) !== shapeOf(b.value)) return Infinity;
      if (sign !== '=') return (sign === '>' ? a.value > b.value : a.value < b.value) ? 0 : Infinity;
      const y = flat(b.value), miss = Math.max(...flat(a.value).map((v, i) => Math.abs(v - y[i]))) / (own ?? tolerance(a, b, items));
      return Number.isNaN(miss) ? Infinity : miss;
    }));
  }
}

/**
 * Points are moved with a mouse, so the tolerance is 0.02, relative for numbers above 1 and stricter for small ones. A slider is set to a whole
 * number exactly: "the least n" has no neighbours.
 */
function tolerance(a, b, items) {
  if (typeof b.value !== 'number') return 0.02 * Math.max(1, ...flat(b.value).map(Math.abs));
  const slider = a.ast?.k === 'name' && items.some((it) => it.kind === 'slider' && it.name === a.ast.name), size = Math.abs(b.value);
  if (slider && whole(b.value)) return 0.02;
  return size && size < 0.2 ? 0.1 * size : 0.02 * Math.max(1, size);
}

/** Rows from keep that are no longer in the scene. */
export function changedRows(rows, keep) {
  const bare = (s) => s.replace(/\s/g, ''), texts = rows.map(bare);
  return keep.filter((k) => !texts.includes(bare(k)));
}

const kind = (v) => (shapeOf(v) === 'number' ? T`число` : shapeOf(v).startsWith('vector') ? T`запись вида ${`(${v.map((_, k) => k + 1).join(', ')})`}` : T`матрица вида [1, 2; 3, 4]`);
/** What an answer looks like: said together with an error of reading. */
function howTo(shape, variable) {
  if (variable) return T`Ответ запиши формулой от ${variable}`;
  return shape.startsWith('vector') ? T`Ответ запиши так: (1, 2) или (0,5; 2)` : shape.includes('x') ? T`Ответ запиши так: [1, 2; 3, 4]` : T`Ответ запиши числом или выражением, например 3/4 или 0,75`;
}
