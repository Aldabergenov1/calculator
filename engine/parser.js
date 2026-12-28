// Formula text -> tree. Nodes remember their place in the text (from, to), so that a dragged point can rewrite itself.
//   2x, A v, (a+b)(c+d)   products; between names a space is needed
//   f(x), det(A)          a call: the bracket follows the name at once
//   (1, 2)  [1, 2; 3, 4]  vector and matrix;  |v| length;  f'(x) derivative
//   x' = …  x'' = …       a row with a derivative on the left is an equation, see scene.js
//   X > 2, 1 < X < 3, X = 3   comparisons, and P(A | B) with a condition: only with { events: true }, other subjects keep = for definitions
// What people write by hand is read too: x², 5!, 2,5, sin x, cos^2(x), sin 2x cos x, (1; 2), х and у typed in the Russian layout,
// e^-2x and e^2x as e^(2x): only after e, and only while nothing but letters follows the number at once.
import { T } from './i18n.js';

const TOKEN = /\s*(?:(\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+)|([\p{L}_][\p{L}\p{Nd}_]*['’′]?)|([⁰¹²³⁴-⁹⁻]+)|(.))/uy;
const DECIMAL = /\s*(\d+),(\d+)/y; // 2,5 outside brackets, where a comma cannot divide anything
const SAME = { '−': '-', '–': '-', '·': '*', '×': '*', '⋅': '*', '÷': '/' };
const RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹⁻';
/** Functions that may go without a bracket. */
const PLAIN = /^(sin|cos|tan|tg|cot|ctg|asin|acos|atan|arcsin|arccos|arctan|arctg|ln|lg|log2?|exp|sqrt)$/;

const GLUED = /^(sin|cos|tan|tg|cot|ctg|ln|lg|sqrt|exp)(?=\d)/; // sin2x, ln5; log2 could be another function

/** Russian letters that look like Latin ones become Latin in a single letter and in a mixed name: the eye cannot tell them apart. */
const TWINS = Object.fromEntries([...'асеорхуАВСЕНКМОРТХУ'].map((c, k) => [c, 'aceopxyABCEHKMOPTXY'[k]]));
export const latin = (name) => (/^.$|[A-Za-z]/u.test(name.replace(/'$/, '')) ? name.replace(/\p{Script=Cyrillic}/gu, (c) => TWINS[c] ?? c) : name);

function tokens(text) {
  const out = [], end = text.trimEnd().length;
  let depth = 0;
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < end) {
    DECIMAL.lastIndex = TOKEN.lastIndex;
    const comma = depth ? null : DECIMAL.exec(text);
    if (comma) { const to = DECIMAL.lastIndex; out.push({ k: 'num', v: `${comma[1]}.${comma[2]}`, from: to - comma[1].length - comma[2].length - 1, to }); TOKEN.lastIndex = to; continue; }
    const m = TOKEN.exec(text), to = TOKEN.lastIndex, raw = m[1] ?? m[2] ?? m[3] ?? m[4], from = to - raw.length;
    if (m[3]) { // x² is x^2
      const power = raw.replace(/./gu, (c) => (c === '⁻' ? '-' : RAISED.indexOf(c)));
      out.push({ k: 'sign', v: '^', from, to });
      if (power[0] === '-') out.push({ k: 'sign', v: '-', from, to });
      if (/\d/.test(power)) out.push({ k: 'num', v: power.replace(/-/g, ''), from, to });
      continue;
    }
    const glued = m[2] && GLUED.exec(latin(raw))?.[1];
    if (glued) { out.push({ k: 'name', v: glued, from, to: from + glued.length }); TOKEN.lastIndex = from + glued.length; continue; }
    if (raw === '(' || raw === '[') depth++; else if (raw === ')' || raw === ']') depth--;
    out.push({ k: m[1] ? 'num' : m[2] ? 'name' : 'sign', v: m[2] ? latin(raw.replace(/[’′]$/, "'")) : SAME[raw] || raw, from, to });
  }
  return out;
}

/** Everything a node consists of. */
export const children = (n) => [n.a, n.b, ...(n.args || []), ...(n.given || []), ...(n.list || []), ...(n.items || []), ...(n.rows || []).flat()].filter(Boolean);

const COMPARE = { '<': '<', '>': '>', '=': '=', '≤': '<=', '≥': '>=', '≠': '!=' };

/** Expression as a tree; throws an Error with a message for the reader. */
export function parse(text, { events = false } = {}) {
  const list = tokens(text);
  let i = 0, bars = 0, condition = false; // condition: a bar here divides an event from its condition, it does not open a modulus
  const peek = () => list[i], is = (v) => list[i]?.k === 'sign' && list[i].v === v;
  const take = (v, message) => { if (!is(v)) throw new Error(message); return list[i++]; };
  const place = (node, from) => Object.assign(node, { from, to: list[i - 1].to });
  const starts = () => { const t = peek(); return t && (t.k !== 'sign' || t.v === '(' || t.v === '[' || t.v === '√' || (t.v === '|' && !bars && !condition)); };

  /** A sum or a comparison of several: 1 < X < 3. */
  function relation() {
    const from = peek()?.from, parts = [sum()], ops = [];
    while (events && peek()?.k === 'sign' && COMPARE[peek().v]) {
      let op = COMPARE[list[i++].v];
      if ((op === '<' || op === '>') && is('=')) { i++; op += '='; }
      ops.push(op); parts.push(sum());
    }
    return ops.length ? place({ k: 'compare', list: parts, ops }, from) : parts[0];
  }
  function sum() {
    const from = peek()?.from;
    let a = product();
    while (is('+') || is('-')) { const op = list[i++].v; a = place({ k: 'op', op, a, b: product() }, from); }
    return a;
  }
  function product() {
    const from = peek()?.from;
    let a = sign();
    for (;;) {
      if (is('*') || is('/')) { const op = list[i++].v; a = place({ k: 'op', op, a, b: sign() }, from); }
      else if (starts()) a = place({ k: 'op', op: '*', a, b: power() }, from);
      else return a;
    }
  }
  function sign() {
    const from = peek()?.from;
    if (is('-')) { i++; return place({ k: 'neg', a: sign() }, from); }
    if (is('+')) { i++; return sign(); }
    return power();
  }
  function power() {
    const from = peek()?.from;
    let a = atom();
    while (is('!')) { i++; a = place({ k: 'call', name: 'factorial', args: [a] }, from); }
    if (!is('^')) return a;
    i++;
    return place({ k: 'op', op: '^', a, b: a.k === 'name' && /^\p{L}?e$/u.test(a.name) ? exponent() : sign() }, from);
  }
  /** What stands after e^: a number takes the letters glued to it. */
  function exponent() {
    const from = peek()?.from, minus = is('-');
    if (minus) i++;
    const bare = peek()?.k === 'num', glued = () => peek()?.k === 'name' && peek().from === list[i - 1].to && !PLAIN.test(peek().v) && !(list[i + 1]?.v === '(' && list[i + 1].from === peek().to);
    let a = minus && !bare ? sign() : bare ? power() : sign();
    while (bare && glued()) a = place({ k: 'op', op: '*', a, b: power() }, a.from);
    return minus ? place({ k: 'neg', a }, from) : a;
  }
  function items(close, end = Boolean(close)) {
    const out = [relation()];
    while (is(',') || (close && is(';'))) { i++; out.push(relation()); }
    if (end) take(close, T`Не закрыта скобка`);
    return out;
  }
  /** Arguments of a call and what stands after the bar: P(A, B | C). */
  function call(t) {
    const outer = [bars, condition], given = [];
    bars = 0; condition = events; i++;
    const args = items(')', false);
    if (condition && is('|')) { i++; given.push(...items(')', false)); }
    if (condition && is('|')) throw new Error(T`Черта в этих скобках отделяет условие. Перед модулем поставь звёздочку: 2*|X|`);
    take(')', T`Не закрыта скобка`);
    [bars, condition] = outer;
    return place({ k: 'call', name: t.v, args, given }, t.from);
  }
  /** sin x, sin 2x, cos^2(x): the argument goes on to the next sign or the next such function. */
  function bare(t) {
    let degree = null;
    if (is('^') && list[i + 1]?.k === 'num') { i++; const n = list[i++]; degree = place({ k: 'num', v: +n.v }, n.from); }
    if (!starts()) { if (degree) throw new Error(T`После ${t.v} нужна скобка`); return place({ k: 'name', name: t.v }, t.from); } // the function itself: area(sin, 0, 1)
    const from = peek().from;
    let args;
    if (is('(')) { const outer = bars; bars = 0; i++; args = items(')'); bars = outer; } else {
      let a = power();
      while (starts() && !is('(') && !(peek().k === 'name' && PLAIN.test(peek().v))) a = place({ k: 'op', op: '*', a, b: power() }, from);
      args = [a];
    }
    const call = place({ k: 'call', name: t.v, args }, t.from);
    return degree ? place({ k: 'op', op: '^', a: call, b: degree }, t.from) : call;
  }
  function atom() {
    const t = peek();
    if (!t) throw new Error(T`Формула оборвана`);
    i++;
    if (t.k === 'num') return place({ k: 'num', v: +t.v }, t.from);
    if (t.k === 'name') {
      if (is('(') && peek().from === t.to) return call(t);
      if (PLAIN.test(t.v)) return bare(t);
      return place({ k: 'name', name: t.v }, t.from);
    }
    const outer = bars, before = condition;
    if (t.v === '√') return place({ k: 'call', name: 'sqrt', args: [atom()] }, t.from);
    if (t.v === '(') { bars = 0; condition = false; const all = items(')'); bars = outer; condition = before; return all.length === 1 ? all[0] : place({ k: 'vec', items: all }, t.from); }
    if (t.v === '[') {
      bars = 0;
      const rows = [items()];
      while (is(';')) { i++; rows.push(items()); }
      take(']', T`Не закрыта скобка`); bars = outer;
      if (rows.some((r) => r.length !== rows[0].length)) throw new Error(T`Строки матрицы разной длины`);
      return place({ k: 'mat', rows }, t.from);
    }
    if (t.v === '|') { bars++; const a = sum(); take('|', T`Не закрыт модуль`); bars--; return place({ k: 'abs', a }, t.from); }
    throw new Error(T`Непонятно: ${t.v}`);
  }

  if (!list.length) throw new Error(T`Пустая формула`);
  const tree = relation();
  if (i < list.length) throw new Error(list[i].v === ')' || list[i].v === ']' ? T`Лишняя скобка` : list[i].v === '=' ? T`Слева от знака = стоит имя: a = 2, f(x) = x^2 или f(x, y) = x + y` : T`Непонятно: ${list[i].v}`);
  return tree;
}

/**
 * Row -> { name?, params?, order?, ast, start }: start is where the right side begins. "a = …" and "f(x, y) = …" are definitions.
 * "x' = …" and "x'' = …" are equations: order is 1 or 2, and the name keeps its primes.
 */
export function parseRow(text, options) {
  const m = /^\s*([\p{L}_][\p{L}\p{N}_]*)(?:(['’′]{1,2}|["”″])|\(([^()]*)\))?\s*=(?!=)/u.exec(text), start = m ? m[0].length : 0, order = m?.[2] && (/["”″]/.test(m[2]) ? 2 : m[2].length);
  const move = (n) => { // positions in the right side -> positions in the row
    if (!n || typeof n !== 'object') return;
    if (Number.isInteger(n.from)) { n.from += start; n.to += start; }
    children(n).forEach(move);
  };
  const ast = parse(text.slice(start), options);
  move(ast);
  const params = m?.[3]?.split(',').map((p) => latin(p.trim()));
  if (params?.some((p) => !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(p))) throw new Error(T`Аргументы функции: имена через запятую`);
  return { name: m && latin(m[1]) + "'".repeat(order || 0), params, order, ast, start };
}
