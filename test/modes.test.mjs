// Modes one by one, as the courses take them: a part of the calculator has to be whole without the rest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filesOf, indexOf } from '../modes.mjs';
import { SUBJECTS } from '../subjects/index.js';

const root = new URL('../', import.meta.url), read = (path) => readFileSync(new URL(path, root), 'utf8'), all = SUBJECTS.map((s) => s.id);
const STRING = /\bT`((?:[^`$]|\$\{(?:[^{}]|\{[^}]*\})*\})*)`/g, HOLE = /\$\{(?:[^{}]|\{[^}]*\})*\}/g;

test('the index keeps the chosen modes in their order', () => {
  assert.equal(indexOf(root, all), read('subjects/index.js'));
  const two = indexOf(root, ['qubit', 'bits']);
  assert.match(two, /^export const SUBJECTS = \[bits, qubit\];$/m);
  assert.equal(two.match(/^import \{ subject as/gm).length, 2);
  assert.throws(() => indexOf(root, ['nothing']), /No mode nothing/);
});

/** Everything a mode says with T`…`, in its guide, on its buttons and in its examples. */
function said(subject, files) {
  const inCode = files.flatMap((f) => [...read(f).matchAll(STRING)].map(([, text]) => text.replace(HOLE, '{}')));
  const { label, title, guide, keys = [], options = [], panels = {}, examples } = subject;
  return [...inCode, label, title, guide.note, ...guide.rows.map((r) => r[1]), ...keys.flatMap(([name, , hint]) => [name, hint]),
    ...options.flatMap((o) => [o.label, o.title, ...(o.choices || []).map((c) => c[1])]), ...Object.values(panels).flatMap((p) => [p.label, p.title]),
    ...examples.flatMap((e) => [e.title, e.hint, ...(e.steps || []).map((step) => step.say)])].filter((s) => /[А-Яа-я]/.test(s || ''));
}

for (const subject of SUBJECTS) test(`${subject.id} alone has all its translations`, () => {
  const files = filesOf(root, [subject.id]), words = ['engine/i18n.js', ...files.filter((f) => /(i18n|index)\.js$/.test(f))].map(read).join('\n').replaceAll("\\'", "'");
  assert.deepEqual([...new Set(said(subject, files))].filter((s) => !["'", '"', '`'].some((q) => words.includes(q + s + q))), []);
});
