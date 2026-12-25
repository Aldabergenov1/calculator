// Formula text -> tree. Nodes remember their place in the text (from, to), so that a dragged point can rewrite itself.
//   2x, A v, (a+b)(c+d)   products; between names a space is needed
//   f(x), det(A)          a call: the bracket follows the name at once
//   (1, 2)  [1, 2; 3, 4]  vector and matrix;  |v| length;  f'(x) derivative
import { T } from './i18n.js';

const TOKEN = /\s*(?:(\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+)|([\p{L}_][\p{L}\p{N}_]*'?)|(.))/uy;
const SAME = { '−': '-', '–': '-', '·': '*', '×': '*', '⋅': '*' };

function tokens(text) {
  const out = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.trimEnd().length) {
    const m = TOKEN.exec(text), to = TOKEN.lastIndex, raw = m[1] ?? m[2] ?? m[3];
    out.push({ k: m[1] ? 'num' : m[2] ? 'name' : 'sign', v: SAME[raw] || raw, from: to - raw.length, to });
  }
  return out;
}

/** Expression as a tree; throws an Error with a message for the reader. */
export function parse(text) {
  const list = tokens(text);
  let i = 0, bars = 0;
  const peek = () => list[i], is = (v) => list[i]?.k === 'sign' && list[i].v === v;
  const take = (v, message) => { if (!is(v)) throw new Error(message); return list[i++]; };
  const place = (node, from) => Object.assign(node, { from, to: list[i - 1].to });
  const starts = () => { const t = peek(); return t && (t.k !== 'sign' || t.v === '(' || t.v === '[' || t.v === '√' || (t.v === '|' && !bars)); };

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
    const from = peek()?.from, a = atom();
    if (!is('^')) return a;
    i++;
    return place({ k: 'op', op: '^', a, b: sign() }, from);
  }
  function items(close) {
    const out = [sum()];
    while (is(',')) { i++; out.push(sum()); }
    if (close) take(close, T`Не закрыта скобка`);
    return out;
  }
  function atom() {
    const t = peek();
    if (!t) throw new Error(T`Формула оборвана`);
    i++;
    if (t.k === 'num') return place({ k: 'num', v: +t.v }, t.from);
    if (t.k === 'name') {
      if (is('(') && peek().from === t.to) { const outer = bars; bars = 0; i++; const args = items(')'); bars = outer; return place({ k: 'call', name: t.v, args }, t.from); }
      return place({ k: 'name', name: t.v }, t.from);
    }
    const outer = bars;
    if (t.v === '√') return place({ k: 'call', name: 'sqrt', args: [atom()] }, t.from);
    if (t.v === '(') { bars = 0; const all = items(')'); bars = outer; return all.length === 1 ? all[0] : place({ k: 'vec', items: all }, t.from); }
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
  const tree = sum();
  if (i < list.length) throw new Error(list[i].v === ')' || list[i].v === ']' ? T`Лишняя скобка` : T`Непонятно: ${list[i].v}`);
  return tree;
}

/** Row -> { name?, params?, ast, start }: start is where the right side begins. "a = …" and "f(x, y) = …" are definitions. */
export function parseRow(text) {
  const m = /^\s*([\p{L}_][\p{L}\p{N}_]*)(?:\(([^()]*)\))?\s*=(?!=)/u.exec(text), start = m ? m[0].length : 0;
  const move = (n) => { // positions in the right side -> positions in the row
    if (!n || typeof n !== 'object') return;
    if (Number.isInteger(n.from)) { n.from += start; n.to += start; }
    for (const child of [n.a, n.b, ...(n.args || []), ...(n.items || []), ...(n.rows || []).flat()]) move(child);
  };
  const ast = parse(text.slice(start));
  move(ast);
  const params = m?.[2]?.split(',').map((p) => p.trim());
  if (params?.some((p) => !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(p))) throw new Error(T`Аргументы функции: имена через запятую`);
  return { name: m?.[1], params, ast, start };
}
