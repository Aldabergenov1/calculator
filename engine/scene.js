// Rows of the calculator -> items with values. A row may use names defined in any other row.
import { PATIENCE, tick, within } from './patience.js';
import { explain } from './faults.js';
import { children, parseRow } from './parser.js';
import * as V from './values.js';
import { T, getLang } from './i18n.js';

const one = (f) => ({ args: 1, f: (x) => { if (!V.isNumber(x)) throw new Error(T`Здесь нужно число`); return f(x); } });
const CONSTANTS = { pi: Math.PI, π: Math.PI, e: Math.E };
/** name -> { args: count, f, bind? }. A subject adds its own in src/subject.js. With bind: 'x' the first argument comes to f as a function of x. */
const FUNCTIONS = {
  sin: one(Math.sin), cos: one(Math.cos), tan: one(Math.tan), asin: one(Math.asin), acos: one(Math.acos), atan: one(Math.atan),
  tg: one(Math.tan), cot: one((x) => 1 / Math.tan(x)), ctg: one((x) => 1 / Math.tan(x)), arcsin: one(Math.asin), arccos: one(Math.acos), arctan: one(Math.atan), arctg: one(Math.atan),
  exp: one(Math.exp), ln: one(Math.log), lg: one(Math.log10), log: one(Math.log10), log2: one(Math.log2), sqrt: one(Math.sqrt), sign: one(Math.sign), floor: one(Math.floor),
  abs: { args: 1, f: V.length }, dot: { args: 2, f: V.dot }, det: { args: 1, f: V.det }, inverse: { args: 1, f: V.inverse }, transpose: { args: 1, f: V.transpose },
};
/** Functions that are a way to write a number, unlike those that solve a problem, such as det. */
export const NOTATION = new Set([...Object.keys(FUNCTIONS).filter((name) => !['dot', 'det', 'inverse', 'transpose'].includes(name)), 'factorial']);
const OPS = { '+': V.add, '-': V.sub, '*': V.mul, '/': V.div, '^': V.pow };
/** The same for two numbers, without looking at their shapes. */
const NUMERIC = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => (1 / b) * a, '^': (a, b) => a ** b };

/** Names met in a tree. A long name may turn out to be a product of letters, so its letters count too. */
function mentions(n, out = new Set()) {
  if (!n || typeof n !== 'object') return out;
  if (n.name) { const name = n.name.replace(/'$/, ''); out.add(name); for (const c of name) out.add(c); }
  for (const child of children(n)) mentions(child, out);
  return out;
}
/** What evaluate() writes into an item. */
const RESULT = ['kind', 'value', 'fn', 'vars', 'shape', 'call'];

/** Is the argument number k of a rule a function? */
const takes = (rule, k) => Boolean(rule?.bind) && k < (rule.functions ?? 1);
/** Does the rule allow this number of arguments? args is a number or [min, max]. */
const allows = (rule, n) => { const [min, max = min] = [rule.args].flat(); return n >= min && n <= max; };
const literal = (n) => (n.k === 'num' ? n.v : n.k === 'neg' && n.a.k === 'num' ? -n.a.v : null);

/**
 * rows: [{ id, text }]; language: { functions?, constants?, shapes?, graph?, foreign?(name), plotter? } of the subject; foreign tells which other mode
 *   knows the name, plotter is the mode that draws y = x^2.
 *   graph: { name: 'y', of: ['x'] }: a row "y = x^2" or just "x^2" is a graph. Several rows may be called y. If x is defined by a row, "y = …" also has
 *   a value for other rows, and an expression without a name stays a value.
 *   A drawable with fixed: true has no handles at the points typed in its arguments: they are not places on the picture.
 *   shapes: name -> { args: count or [min, max], bind?: name of the variable in the first argument, make(args) -> anything drawable }.
 *   repeats: true says that the function in the first argument is called many times with the same few values, as the term of a sum.
 *   With functions: 2 the first two arguments are functions, by default only one. bind: ['x', 'y'] makes a function of two variables.
 *   Such an argument of a rule with bind is an expression or the name of a function: area(x^2, 0, 1), area(f, 0, 1).
 *   equations: { vars(names), build(rates), names? }: the subject understands rows "x' = …" and those called as in names, such as "u_t = …". names are the left sides that are present, such as ["x'", "y'"];
 *   vars gives the variables of all right sides or throws a message if such equations do not go together; build takes { name: function of vars }
 *   and makes the system out of them. A rule with field: true gets this system without naming it: make(args, system), f(system, …args).
 *   solver, like plotter, is the mode that understands equations, for the others.
 *   A drawable may have handles: [{ arg, part?, at: [x, y], value(z) }], points that change the argument number arg when dragged, or the
 *   component number part of this argument if it is a typed vector, see grips(). With parts: [0, 1] two components at once, value(z) gives both.
 * places: false says that typed vectors and matrices are not places on the plane, so they have no handles; those of the shapes stay.
 * events: true lets rows compare: X > 2 is 1 or 0, and P(A | B) has a condition, see parser.js.
 *   Some values may be hidden, see values.js; arithmetic and ordinary functions pass them on. A function of the language may have
 *   whole: true   f(args, given) gets the hidden values themselves, given is what stands after the bar; a row that is such a call keeps it in item.call
 *   source: true  f(args, label) makes a hidden value; label is the name of the row and the number of the source in it, the same in every build
 *   given: true   the bar is allowed; the same in shapes, where make(args, system, given) gets it.
 * before: the scene built from the previous state of the same rows. Its results are taken for rows that depend on nothing that has changed: while
 *   a slider moves, an integral in another row is not computed at every step.
 * Returns { items, byName, system }, system is null without equations. Item: { id, text, name, kind, value, fn, params, shape, ast, start, error }.
 *   kind: 'empty', 'slider' (a = 2), 'point' (p = (1, 2)), 'matrix' (typed numbers), 'value' (computed), 'func', 'shape', 'rate' (an equation, fn and vars as in a function).
 *   A function has vars, the names of its arguments, whether it was written as f(x) = … or as a graph; params are only in the first case.
 */
export function buildScene(rows, language = {}, before = null) {
  const functions = { __proto__: null, ...FUNCTIONS, ...language.functions }, constants = { __proto__: null, ...CONSTANTS, ...language.constants }, shapes = { __proto__: null, ...language.shapes }, { graph } = language; // no prototype: "constructor" is nobody's name
  const items = rows.map(({ id, text }) => {
    const item = { id, text, kind: 'empty' };
    if (!text.trim()) return item;
    try { Object.assign(item, parseRow(text, language)); item.kind = 'value'; if (!item.params && language.equations?.names?.includes(item.name)) item.order = 1; } catch (e) { item.error = explain(e); item.kind = 'value'; }
    return item;
  });
  const byName = new Map();
  for (const it of items) {
    if (!it.name || it.error) continue;
    if (byName.has(it.name) && it.name === graph?.name) it.twin = true; // one more graph
    else if (byName.has(it.name)) it.error = T`Имя ${it.name} уже занято`;
    else if (it.name in functions || it.name in shapes || it.name in constants) it.error = T`Имя ${it.name} занято самим калькулятором`;
    else byName.set(it.name, it);
  }

  const { equations } = language, rates = items.filter((it) => it.order && !it.error), ratesOf = (list) => list.map((it) => it.name).sort().join();
  let system; // built when it is first asked for
  /** Variables of the right sides of all equations. */
  function rateVars() {
    if (!equations) throw new Error(language.solver ? T`Уравнения решает режим «${language.solver}»` : T`Уравнений здесь нет`);
    return equations.vars(rates.map((it) => it.name));
  }
  function solve() {
    if (system) return system;
    if (!equations) rateVars();
    rates.forEach(settle);
    return (system = sameSystem() ? old.system : equations.build(Object.fromEntries(rates.map((it) => [it.name, it.fn]))));
  }

  const old = before?.language === language && before.lang === getLang() ? before : null, oldById = new Map(old?.items.map((it) => [it.id, it])), checked = new Map();
  /** Do the row and everything it refers to read the same as in the previous scene? */
  function same(it, was) {
    if (!was || was.error || it.text !== was.text || it.twin !== was.twin || !it.ast) return false;
    if (checked.has(it)) return checked.get(it);
    checked.set(it, false); // for rows that refer to each other in a circle
    const names = mentions(it.ast);
    if (it.order && !sameNames) return false;
    if ([...names].some((name) => (functions[name] || shapes[name])?.field) && !sameSystem()) return false;
    for (const name of graph?.of || ['x']) names.add(name);
    const answer = [...names].every((name) => { const [a, b] = [byName.get(name), old.byName.get(name)]; return a === it ? b === was : a ? same(a, b) : !b; });
    checked.set(it, answer);
    return answer;
  }

  const sameNames = old && ratesOf(rates) === ratesOf(old.items.filter((it) => it.order && !it.error));
  /** Do all equations read the same as before? */
  function sameSystem() { return Boolean(old?.system && sameNames && rates.every((it) => same(it, oldById.get(it.id)))); }

  const busy = new Set();
  let owner = '', sources = 0; // the row being computed and how many sources it has already made
  let steady = -1; // place of the variable of the innermost sum, see kept()
  let seen = null; // places of the outer variables met by compile, while uses() asks
  function settle(it) {
    if (it.ready || it.error || it.kind === 'empty') { if (it.error) throw new Error(it.error); return; }
    if (busy.has(it)) throw new Error(T`Строки ссылаются друг на друга по кругу`);
    busy.add(it);
    const outer = seen, row = [owner, sources];
    const sum = steady;
    seen = null; steady = -1; // variables of this row are its own business
    owner = it.name || it.text.trim(); sources = 0;
    try { within(PATIENCE, () => evaluate(it)); it.ready = true; } catch (e) { it.error = explain(e); throw e; } finally { busy.delete(it); seen = outer; steady = sum; [owner, sources] = row; }
  }

  function evaluate(it) {
    const was = oldById.get(it.id);
    if (old && same(it, was)) { for (const key of RESULT) if (key in was) it[key] = was[key]; return; }
    const n = it.ast, numbers = n.k === 'vec' ? n.items.map(literal) : n.k === 'mat' ? n.rows.flat().map(literal) : [literal(n)];
    if (it.order) { it.kind = 'rate'; it.vars = rateVars(); const f = compile(n, it.vars); it.fn = (...args) => f(args); return; }
    if (it.params) { it.kind = 'func'; it.vars = it.params; const f = compile(n, it.params); it.fn = (...args) => { tick(); return f(args); }; return; }
    if (n.k === 'call' && shapes[n.name]) {
      const rule = shapes[n.name], given = conditions(n, rule, []);
      if (!allows(rule, n.args.length)) throw new Error(T`У ${n.name} другое число аргументов`);
      it.kind = 'shape';
      it.shape = { type: n.name, ...rule.make(n.args.map((a, k) => (takes(rule, k) ? bound(a, rule.bind, []) : compile(a, []))([])), rule.field && solve(), given([])) };
      return;
    }
    if (graph && (!it.name || it.name === graph.name) && plot(it)) return;
    if (it.twin) throw new Error(T`Имя ${it.name} уже занято`);
    if (it.name === 'y' && !graph && language.plotter && !byName.has('x') && uses(n, ['x']).names.length) throw new Error(T`Графики строит режим «${language.plotter}»`);
    if (n.k === 'call' && functions[n.name]?.whole) {
      const rule = functions[n.name], given = conditions(n, rule, []);
      count(n, rule);
      it.call = { name: n.name, args: n.args.map((a) => compile(a, [])([])), given: given([]) };
      it.value = rule.f(it.call.args, it.call.given);
    } else it.value = compile(n, [])([]);
    if (!V.finite(it.value)) throw new Error(T`Значение не определено`);
    if (it.name && numbers.every((x) => x !== null)) it.kind = V.isNumber(it.value) ? 'slider' : V.isVector(it.value) ? 'point' : 'matrix';
  }

  const count = (n, rule) => { if (!allows(rule, n.args.length)) throw new Error(T`У ${n.name} аргументов должно быть ${[rule.args].flat().join('–')}`); };
  /** What stands after the bar in a call, as a function of the environment. */
  function conditions(n, rule, params) {
    const list = (n.given || []).map((a) => compile(a, params));
    if (list.length && !rule?.given) throw new Error(T`Черта с условием здесь не нужна`);
    return (env) => list.map((f) => f(env));
  }

  /** Compiles the tree as a function of vars: { f, names: those of vars that it depends on }. */
  function uses(n, vars) {
    const outer = seen;
    seen = new Set();
    try { const f = compile(n, vars); return { f, names: vars.filter((_, k) => seen.has(k)) }; } finally { seen = outer; }
  }
  /** Turns a row into a graph; false if it does not depend on the variables of the plane. */
  function plot(it) {
    const { f, names } = uses(it.ast, graph.of), given = names.every((name) => byName.has(name));
    if (!names.length || (given && !it.name)) return false;
    it.kind = 'func'; it.vars = graph.of; it.fn = (...args) => f(args);
    if (given && !it.twin) it.value = compile(it.ast, [])([]);
    return true;
  }

  /** Is the name defined somewhere? */
  const known = (name, params) => params.includes(name) || byName.has(name.replace(/'$/, '')) || name in functions || name in shapes || name in constants;
  /**
   * A name nobody has defined may be several ones without spaces: xe is x e, xsin is x sin, sinx is sin x. Returns the function that puts
   * the tree back together from its last piece, which may already have a power: xe^2 is x e^2; null if the name cannot be read so.
   */
  function pieces(name, params) {
    if (known(name, params)) return null;
    const single = (c) => params.includes(c) || (byName.has(c) && !byName.get(c).params) || c in constants, letters = [...name], tree = (c) => ({ k: 'name', name: c });
    const times = (list, last) => list.map(tree).reduceRight((b, a) => ({ k: 'op', op: '*', a, b }), last);
    for (let k = 1; k < letters.length; k++) {
      const [head, tail] = [letters.slice(0, k), letters.slice(k).join('')];
      if (head.every(single) && (functions[tail] || byName.get(tail)?.params)) return { last: tail, whole: (last) => times(head, last) };
      if (functions[head.join('')] && k === letters.length - 1 && single(tail)) return { last: tail, whole: (last) => ({ k: 'call', name: head.join(''), args: [last] }) };
    }
    return letters.length > 1 && letters.every(single) ? { last: letters.at(-1), whole: (last) => times(letters.slice(0, -1), last) } : null;
  }

  /** Is name( a call of a function? Otherwise the bracket is multiplied by the value of the name. */
  const called = (name) => Boolean(byName.get(name.replace(/'$/, ''))?.params || functions[name] || shapes[name]);

  /**
   * In sum((-1)^n x^n/factorial(n), 0, 20) the parts (-1)^n and factorial(n) are the same at every x: a part of the term that depends on nothing
   * but n is computed once for every n.
   */
  function kept(n, params) {
    const outer = seen, own = seen = new Set();
    let f;
    try { f = translate(n, params); } finally { seen = outer; own.forEach((k) => outer?.add(k)); }
    if (own.size !== 1 || !own.has(steady)) return f;
    const place = steady, known = new Map();
    return (env) => { const k = env[place]; let x = known.get(k); if (x === undefined) known.set(k, x = f(env)); return x; };
  }
  /** Tree -> function of the list of values of params. It runs tens of thousands of times for one picture, so nothing is looked up by name there. */
  const compile = (n, params) => (steady >= 0 && (n.k === 'op' || n.k === 'call' || n.k === 'neg') ? kept(n, params) : translate(n, params));
  function translate(n, params) {
    const base = n.k === 'op' && n.op === '^' ? n.a : n, parts = base.k === 'name' || base.k === 'call' ? pieces(base.name, params) : null;
    if (parts) { const last = { ...base, name: parts.last }; return compile(parts.whole(base === n ? last : { ...n, a: last }), params); }
    switch (n.k) {
      case 'num': return () => n.v;
      case 'neg': { const a = compile(n.a, params); return (env) => V.lift(V.neg, [a(env)]); }
      case 'abs': { const a = compile(n.a, params); return (env) => V.lift(V.length, [a(env)]); }
      case 'op': {
        if (n.op === '^' && n.a.k === 'call' && !called(n.a.name)) { // x(x + 1)^2 is x times a square, while f(x + 1)^2 is a square of f
          const { name, args } = n.a, inside = args.length === 1 ? args[0] : { k: 'vec', items: args };
          return compile({ k: 'op', op: '*', a: { k: 'name', name }, b: { ...n, a: inside } }, params);
        }
        const a = compile(n.a, params), b = compile(n.b, params), op = OPS[n.op], plain = NUMERIC[n.op];
        return (env) => { const x = a(env), y = b(env); return typeof x === 'number' && typeof y === 'number' ? plain(x, y) : V.lift(op, [x, y]); };
      }
      case 'vec': { const all = n.items.map((x) => compile(x, params)); return (env) => V.lift((...xs) => xs.map(need), all.map((f) => f(env))); }
      case 'compare': { const all = n.list.map((x) => compile(x, params)), check = (...xs) => +n.ops.every((op, k) => V.compare(op, xs[k], xs[k + 1])); return (env) => V.lift(check, all.map((f) => f(env))); }
      case 'mat': { const all = n.rows.map((r) => r.map((x) => compile(x, params))); return (env) => V.matrix(all.map((r) => r.map((f) => need(f(env))))); }
      case 'name': return variable(n.name, params);
      default: return call(n, params);
    }
  }
  /** A function argument of a rule with bind -> function of the environment that returns a function of the variables. */
  function bound(n, bind, params, repeats = false) {
    const names = [bind].flat(), outside = steady;
    if (n.k === 'name' && !names.includes(n.name) && !params.includes(n.name)) {
      const it = byName.get(n.name), own = functions[n.name];
      if (it && graph && it.name === graph.name) settle(it); // only then it is clear whether it is a graph
      if ((it?.vars ?? it?.params)?.length <= names.length) { settle(it); return () => it.fn; } // a function of x alone will do for (x, y)
      if (!it && own?.args === 1) return () => own.f;
    }
    const from = params.length;
    let f;
    steady = repeats ? from : -1;
    try { f = compile(n, [...params, ...names]); } finally { steady = outside; }
    return (env) => { const inner = env.slice(0, from); return (...values) => { tick(); for (let k = 0; k < names.length; k++) inner[from + k] = values[k]; return f(inner); }; };
  }
  const need = (x) => { if (!V.isNumber(x)) throw new Error(T`Внутри вектора и матрицы нужны числа`); return x; };

  function variable(name, params) {
    const place = params.lastIndexOf(name); // the variable of an inner function hides the outer one
    if (place >= 0) { seen?.add(place); return (env) => env[place]; }
    const it = byName.get(name);
    if (it) {
      settle(it);
      if (it.value === undefined) throw new Error(it.kind === 'func' ? T`У функции ${name} нет аргумента` : T`${name} нельзя подставить в формулу`);
      return () => it.value;
    }
    if (name in constants) return () => constants[name];
    if (name in functions) throw new Error(T`После ${name} нужна скобка`);
    if (name in shapes) throw new Error(T`${name} пишется отдельной строкой`);
    const mode = language.foreign?.(name);
    if (mode) throw new Error(T`${name} есть в режиме «${mode}»`);
    if (name === 'x' && language.grapher) throw new Error(T`Здесь нет переменной x. График функции рисует ${language.grapher}(2x + 1)`);
    throw new Error(T`Неизвестное имя ${name}. Произведение букв пиши через пробел`);
  }

  function call(n, params) {
    const rule = functions[n.name], args = n.args.map((a, k) => (takes(rule, k) ? bound(a, rule.bind, params, rule.repeats) : compile(a, params))), base = n.name.replace(/'$/, ''), it = byName.get(base);
    if (it?.params) {
      conditions(n, null, params);
      settle(it);
      if (base !== n.name) { count(n, { args: 1 }); if (it.params.length !== 1) throw new Error(T`Производная берётся у функции одной переменной`); return (env) => { const x = args[0](env); return hasCorner(it.fn, x) ? NaN : derivative(it.fn, x); }; }
      count(n, { args: it.params.length });
      const [one, two] = args, { fn } = it;
      return args.length === 1 ? (env) => fn(one(env)) : args.length === 2 ? (env) => fn(one(env), two(env)) : (env) => fn(...args.map((f) => f(env)));
    }
    if (rule?.field) { count(n, rule); const field = solve(); return (env) => rule.f(field, ...args.map((f) => f(env))); }
    if (rule) {
      const [one] = args, given = conditions(n, rule, params);
      count(n, rule);
      if (rule.source) { const label = `${owner}/${sources++}`; return (env) => rule.f(args.map((f) => f(env)), label); }
      if (rule.whole) return (env) => rule.f(args.map((f) => f(env)), given(env));
      if (args.length === 1) return (env) => { const x = one(env); return typeof x === 'number' ? rule.f(x) : V.lift(rule.f, [x]); };
      return (env) => V.lift(rule.f, args.map((f) => f(env)));
    }
    if (shapes[n.name]) throw new Error(T`${n.name} пишется отдельной строкой`);
    const left = variable(n.name, params), right = args.length === 1 ? args[0] : (env) => args.map((f) => need(f(env))); // a(b+c), A(1, 2)
    conditions(n, null, params);
    return (env) => V.lift(V.mul, [left(env), right(env)]);
  }

  for (const it of items) { try { settle(it); } catch { /* the message is in the item */ } }
  try { if (rates.length) solve(); } catch { system = null; } // an equation says itself what is wrong with it
  return { items, byName, system: system ?? null, language, lang: getLang() };
}

/** Central difference of the fourth order. */
export function derivative(f, x) {
  const h = 1e-3 * Math.max(1, Math.sqrt(Math.abs(x))), slope = slopeBy(f, x, h);
  if (V.finite(slope) || !V.finite(f(x))) return slope;
  for (let k = h / 10; k > 1e-12; k /= 10) if (V.finite(slopeBy(f, x, k))) return slopeBy(f, x, k / 10); // the edge of the domain is near, and at k itself it is still too near
  return slope;
}
/** Do the slopes ahead and behind stay different however small the step is, as for |x| at zero? */
function hasCorner(f, x) {
  const at = f(x);
  if (typeof at !== 'number') return false;
  const jump = (h) => Math.abs(f(x + h) + f(x - h) - 2 * at) / h, unit = Math.max(1, Math.abs(x)), near = jump(1e-5 * unit);
  return near > 1e-3 && near > 0.5 * jump(1e-4 * unit);
}
function slopeBy(f, x, h) {
  const a = f(x + h), b = f(x - h), c = f(x + 2 * h), d = f(x - 2 * h);
  const slope = (p, q, r, s) => (8 * (p - q) - (r - s)) / (12 * h);
  if (typeof a === 'number' && typeof b === 'number' && typeof c === 'number' && typeof d === 'number') return slope(a, b, c, d); // thousands of times for one surface
  if (V.isVector(a) && [b, c, d].every((v) => V.isVector(v) && v.length === a.length)) return a.map((y, k) => slope(y, b[k], c[k], d[k]));
  return V.div(V.sub(V.mul(8, V.sub(a, b)), V.sub(c, d)), 12 * h);
}

// ---------- dragging ----------

/**
 * Typed points of the scene that can be dragged: [{ id, at: [x, y], edits(z) -> [[from, to, number]], of? }].
 * p = (1, 2) gives a point, A = [1, 0; 0, 1] with two rows gives its columns, a shape gives the points typed in its arguments
 * and its handles. In space (size = 3) the points are (1, 2, 3) and the matrices have three rows. A handle edits a typed number or, if the argument is the name of a slider, the row id of that slider; of is the row of the shape.
 */
export function grips(scene, size = 2) {
  const out = [];
  const point = (it, nodes, label) => {
    const at = nodes.map(literal);
    if (nodes.length === size && at.every((x) => x !== null)) out.push({ id: it.id, at, label, edits: (z) => nodes.map((n, k) => [n.from, n.to, z[k]]) });
  };
  const places = scene.language.places !== false;
  for (const it of scene.items) {
    if (it.error || it.params || !it.ast) continue;
    if (places && it.kind === 'point') point(it, it.ast.items, it.name);
    if (places && it.kind === 'matrix' && it.ast.rows.length === size) it.ast.rows[0].forEach((_, j) => point(it, it.ast.rows.map((r) => r[j]), ''));
    if (places && it.kind === 'shape' && !it.shape.fixed) for (const a of it.ast.args) if (a.k === 'vec') point(it, a.items, '');
    if (size === 2) for (const h of it.shape?.handles || []) {
      const arg = it.ast.args[h.arg], row = arg.k === 'name' ? scene.byName.get(arg.name) : it, whole = arg.k === 'name' ? row?.ast : arg;
      if (h.parts) { // several components of a vector at once; the other ones may be formulas
        const nodes = h.parts.map((k) => whole?.items?.[k]);
        if (nodes.every((n) => n && literal(n) !== null)) out.push({ id: row.id, of: it.id, at: h.at, label: '', edits: (z) => nodes.map((n, k) => [n.from, n.to, h.value(z)[k]]) });
        continue;
      }
      const node = h.part === undefined ? whole : whole?.items?.[h.part];
      if (!node || literal(node) === null || (row !== it && !['slider', 'point'].includes(row.kind))) continue;
      out.push({ id: row.id, of: it.id, at: h.at, label: '', edits: (z) => [[node.from, node.to, h.value(z)]] });
    }
  }
  return out;
}

/** Row text with the point moved to z, rounded to the given number of digits. */
export function moved(text, grip, z, digits) {
  return grip.edits(z).sort((a, b) => b[0] - a[0]).reduce((s, [from, to, x]) => s.slice(0, from) + V.round(x, digits) + s.slice(to), text);
}
