// How a computed value is made of simpler ones. 3 G + V - 0.7 is a sum of independent terms, so its law, mean and variance follow from theirs without an
// integral over all sources at once. The engine keeps only a function and what it depends on, so an operation is recognized by trying a few numbers:
// every value is made of elementary operations, and those have no surprises between the numbers tried.
import { Hidden, isHidden } from '../../engine/values.js';
import { normalLaw } from './laws.js';

/** Sources on which the values depend, parameters first; null if some of them have no exact law together. */
export function sourcesOf(values) {
  const found = new Map(), seen = new Set(), inside = new Set();
  let fine = true;
  (function look(list) {
    for (const v of list) {
      if (!isHidden(v) || seen.has(v)) continue;
      seen.add(v);
      if (v.many) { fine = false; continue; }
      if (v.inside) { for (const x of v.inside) { if (inside.has(x)) fine = false; inside.add(x); } } else look(v.of);
      if (v.label) found.set(v.label, v);
    }
  })(values);
  if ([...inside].some((x) => seen.has(x) || (x.label && found.has(x.label)))) fine = false; // two numbers of one sample know about each other
  return fine ? [...found.values()] : null;
}

const kidsOf = (node) => [...new Set(node.of.filter(isHidden))];
/** The value of a node when the values it is made of are these numbers; null if it is not a number. */
function tried(node, kids, xs) {
  const own = kids.map((k) => k.at);
  kids.forEach((k, j) => { k.at = () => xs[j]; });
  try { const y = node.at({}); return typeof y === 'number' && Number.isFinite(y) ? y : null; } catch { return null; } finally { kids.forEach((k, j) => { k.at = own[j]; }); }
}
const PLACES = [2.7, -3.3, 1000.3, -777.7, 0.013, -0.5, 41, 0.9, 3e6, -5e6, 7e10, -2e10];
/** [constant, coefficients of the kids] if the operation is linear, otherwise null. */
function linear(node, kids) {
  if (!kids.length || kids.length > 2) return null;
  const zero = kids.map(() => 0), c = tried(node, kids, zero), ks = kids.map((_, j) => tried(node, kids, zero.map((x, i) => +(i === j))));
  if (c === null || ks.includes(null)) return null;
  const by = ks.map((k) => k - c);
  if (!by.some(Boolean)) { // 0 Y is a constant; X = 6 gives 0 for all numbers tried too, but not a NaN for infinity
    const own = kids.map((k) => k.at); kids.forEach((k) => { k.at = () => Infinity; });
    try { if (!Number.isNaN(node.at({})) || PLACES.some((x) => tried(node, kids, kids.map(() => x)) !== c)) return null; } catch { return null; } finally { kids.forEach((k, j) => { k.at = own[j]; }); }
    return [c, by];
  }
  for (let j = 0; j < PLACES.length; j++) { const xs = kids.map((_, i) => PLACES[(j + 3 * i) % PLACES.length]), y = tried(node, kids, xs), wait = xs.reduce((s, x, i) => s + by[i] * x, c); if (y === null || Math.abs(y - wait) > 1e-10 * Math.max(1, Math.abs(c), ...xs.map((x, i) => Math.abs(by[i] * x)))) return null; }
  return [c, by];
}

const forms = new WeakMap();
/** { c, terms: Map(node -> coefficient) }: the value is c plus the sum of coefficient times node; a term cannot be taken apart any more. */
export function formOf(node) {
  if (!isHidden(node)) return { c: node, terms: new Map() };
  if (forms.has(node)) return forms.get(node);
  let form = { c: 0, terms: new Map([[node, 1]]) };
  if (node.label) {
    const [m, s] = node.args ?? [];
    if (node.lawOf?.plain === normalLaw && isHidden(m) && typeof s === 'number') { // normal(M, 2) is M plus a noise of its own
      const noise = Object.assign(new Hidden((world) => node.at(world) - m.at(world), []), { label: node.label, name: node.name, args: [0, s], law: normalLaw(0, s), noise: true });
      form = joined([[formOf(m), 1], [{ c: 0, terms: new Map([[noise, 1]]) }, 1]]);
    }
  } else if (!node.many) {
    const kids = kidsOf(node), line = linear(node, kids);
    if (line) form = joined(kids.map((k, j) => [formOf(k), line[1][j]]), line[0]);
  }
  forms.set(node, form);
  return form;
}
function joined(list, c = 0) {
  const terms = new Map();
  for (const [form, k] of list) { c += k * form.c; for (const [node, a] of form.terms) terms.set(node, (terms.get(node) || 0) + k * a); }
  for (const [node, k] of terms) if (Math.abs(k) < 1e-14) terms.delete(node);
  return { c, terms };
}
/** Keeps a sum made here together with its form. */
function made(form) {
  const all = [...form.terms];
  if (all.length === 1 && all[0][1] === 1 && !form.c && !all[0][0].noise) return all[0][0];
  const node = new Hidden((world) => all.reduce((s, [t, k]) => s + k * t.at(world), form.c), all.map(([t]) => t));
  forms.set(node, form);
  return node;
}

/**
 * Independent groups of sources behind the values: [{ parts: [part of every value, a node or 0], given: conditions that belong here }] and the constants.
 * Every value is its constant plus the sum of its parts over all groups. null if nothing can be separated.
 */
export function groupsOf(values, given = []) {
  if (!sourcesOf([...values, ...given])) return null;
  const list = values.map(formOf), sets = new Map(), add = (node) => { if (sets.has(node)) return true; const s = node.noise ? [node] : sourcesOf([node]); if (!s) return false; sets.set(node, new Set(s.map((x) => x.label))); return true; };
  for (const { terms } of list) for (const node of terms.keys()) if (!add(node)) return null;
  for (const g of given) if (isHidden(g) && !add(g)) return null;
  const groups = [];
  for (const [node, labels] of sets) {
    const mine = groups.filter((g) => [...labels].some((x) => g.labels.has(x))), whole = { labels: new Set(labels), nodes: [node] };
    for (const g of mine) { g.labels.forEach((x) => whole.labels.add(x)); whole.nodes.push(...g.nodes); groups.splice(groups.indexOf(g), 1); }
    groups.push(whole);
  }
  return {
    constants: list.map((f) => f.c),
    groups: groups.map(({ nodes }) => ({
      parts: list.map(({ terms }) => { const mine = new Map([...terms].filter(([t]) => nodes.includes(t))); return mine.size ? made({ c: 0, terms: mine }) : 0; }),
      given: given.filter((g) => nodes.includes(g)),
    })),
  };
}

/** 'max' or 'min' of independent values, null for other nodes. */
export function orderOf(node) {
  if (node.label || node.many) return null;
  const kids = kidsOf(node);
  if (kids.length < 2 || kids.length !== node.of.length) return null;
  const sets = kids.map((k) => sourcesOf([k])?.map((s) => s.label));
  if (sets.includes(undefined) || new Set(sets.flat()).size < sets.flat().length) return null;
  for (const f of [Math.max, Math.min]) if (PLACES.every((_, j) => { const xs = kids.map((_, i) => PLACES[(j + 3 * i) % PLACES.length]); return tried(node, kids, xs) === f(...xs); })) return { name: f === Math.max ? 'max' : 'min', kids };
  return null;
}

/** An event that compares two random values, X < Y, as an event about their difference; other events come back as they are. */
export function aboutOne(event) {
  if (!isHidden(event) || event.label) return event;
  const kids = kidsOf(event);
  if (kids.length !== 2) return event;
  const at = (x, y) => tried(event, kids, [x, y]), said = [[5.3, 2.1], [-3, -7.7], [41, 40.9], [2.1, 5.3], [-7.7, -3], [40.9, 41]].map(([x, y]) => at(x, y));
  if (said.slice(0, 3).some((x) => x !== said[0]) || said.slice(3).some((x) => x !== said[3]) || said[0] + said[3] !== 1 || ![0, 1].includes(said[0])) return event;
  const gap = made(joined([[formOf(kids[0]), 1], [formOf(kids[1]), -1]])), same = at(4.4, 4.4);
  return new Hidden((world) => { const d = gap.at(world); return d > 0 ? said[0] : d < 0 ? said[3] : same; }, [gap]);
}

/** Does the value only take 0 and 1? */
export function isEvent(node) {
  const kids = node.label || node.many ? [] : kidsOf(node);
  return kids.length > 0 && PLACES.every((_, j) => [0, 1].includes(tried(node, kids, kids.map((k, i) => PLACES[(j + 3 * i) % PLACES.length]))));
}

/** The only node through which all the values depend on chance, if it is not a source itself: X - Y in |X - Y| < 1. */
export function rootOf(values) {
  const found = new Set(), seen = new Set();
  (function look(list) {
    for (const v of list) {
      if (!isHidden(v) || seen.has(v)) continue;
      seen.add(v);
      const form = v.many ? null : formOf(v);
      if (v.label || v.many || orderOf(v) || !form.terms.has(v)) found.add(v); else look(v.of);
    }
  })(values);
  const [root] = found;
  if (found.size !== 1 || root.many) return null;
  const under = sourcesOf([root]);
  return under?.length === 1 ? under[0] : root; // -ln(U) depends on U alone, and its law is known better
}
/** Does something while a node is a source with a law of its own. */
export function asSource(node, law, work) {
  const own = { ...node }, label = '#root';
  Object.assign(node, { label, law, args: [], of: [], inside: undefined, lawOf: undefined, at: (world) => (world.known ? world.known.get(label) : own.at(world)) });
  try { return work(); } finally { for (const key of Object.keys(node)) if (!(key in own)) delete node[key]; Object.assign(node, own); }
}
