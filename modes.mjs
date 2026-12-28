// A course takes only the modes its scenes live in; the whole set is in this project. sync-shell.mjs of the courses copies what this file names.
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const INDEX = 'subjects/index.js';

/** subjects/index.js with these modes only: the lines of the other ones are gone. */
export function indexOf(root, ids) {
  const all = readFileSync(new URL(INDEX, root), 'utf8'), listed = /^export const SUBJECTS = \[(.+)\];$/m.exec(all)[1].split(', ');
  for (const id of ids) if (!listed.includes(id)) throw new Error(`No mode ${id} in ${INDEX}: ${listed.join(', ')}`);
  return all
    .replace(/^import \{ subject as (\w+) \} from .*\r?\n/gm, (line, id) => (ids.includes(id) ? line : ''))
    .replace(/^export const SUBJECTS = .*$/m, () => `export const SUBJECTS = [${listed.filter((id) => ids.includes(id)).join(', ')}];`);
}

/** Files of subjects/ that the modes are made of, with what they borrow from each other; the index is among them. */
export function filesOf(root, ids) {
  const found = new Set();
  (function add(name, text) {
    if (found.has(name)) return;
    found.add(name);
    for (const [, file] of text.matchAll(/^import .*?'(\..+?)';/gm)) {
      const next = posix.join(posix.dirname(name), file);
      if (next.startsWith('subjects/')) add(next, readFileSync(new URL(next, root), 'utf8'));
    }
  })(INDEX, indexOf(root, ids));
  return [...found].sort();
}
