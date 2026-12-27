// Tree -> text with as few brackets as possible: shows the reader how his formula was understood, e^-2x is e^(−2x).
const LEVEL = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 };
const level = (n) => (n.k === 'op' ? LEVEL[n.op] : n.k === 'neg' ? 1 : 5);
const inside = (n, least) => (level(n) >= least ? write(n) : `(${write(n)})`);
/** Two signs do not stand side by side: a − (−b). */
const after = (n, least) => { const text = inside(n, least); return text.startsWith('−') ? `(${text})` : text; };
const first = (n) => (n.k === 'neg' ? write(n) : inside(n, 2));
const list = (all) => all.map(write).join(', ');
/** 2x and 3(x + 1) go without a sign, 2·3 and x·y with it. */
const glued = (a, b) => a.k === 'num' && !(b.k === 'num' || (b.k === 'op' && /^[\d.]/.test(inside(b, 3))));

export function write(n) {
  switch (n.k) {
    case 'num': return String(n.v);
    case 'name': return n.name;
    case 'neg': return `−${after(n.a, 2)}`;
    case 'abs': return `|${write(n.a)}|`;
    case 'vec': return `(${list(n.items)})`;
    case 'mat': return `[${n.rows.map(list).join('; ')}]`;
    case 'call': return n.name === 'factorial' ? `${inside(n.args[0], 5)}!` : `${n.name}(${list(n.args)}${n.given?.length ? ` | ${list(n.given)}` : ''})`;
    case 'compare': return n.list.map((x, k) => write(x) + (n.ops[k] ? ` ${n.ops[k]} ` : '')).join('');
    default:
  }
  const { op, a, b } = n;
  if (op === '^') return `${inside(a, 5)}^${b.k === 'num' || b.k === 'name' ? write(b) : `(${write(b)})`}`;
  if (op === '*') return `${first(a)}${glued(a, b) ? '' : '·'}${inside(b, 3)}`;
  if (op === '/') return `${first(a)}/${inside(b, 3)}`;
  return `${write(a)} ${op === '-' ? '−' : '+'} ${after(b, 2)}`;
}
