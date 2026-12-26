// Puts a page made of modules into one HTML file that opens with a double click. A course uses it for its own scripts too.
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const idOf = (name) => `m_${name.replace(/\W/g, '_')}`;

/**
 * Module `entry` and everything it imports as one script; root is the URL of the folder. Each module becomes a function, so names do not
 * clash. An import is "import * as a", "import { b, c as d }" or bare, in one line, from a relative path; only const, function and class are exported.
 */
export function script(root, entry) {
  const parts = new Map(); // name -> code, dependencies first
  (function add(name) {
    if (parts.has(name)) return idOf(name);
    parts.set(name, ''); // a circular import finds the place taken
    const names = [], near = (file) => add(posix.join(posix.dirname(name), file));
    const code = readFileSync(new URL(name, root), 'utf8')
      .replace(/^import \* as (\w+) from '(\..+?)';$/gm, (_, as, file) => `const ${as} = ${near(file)};`)
      .replace(/^import \{([^}]+)\} from '(\..+?)';$/gm, (_, list, file) => `const {${list.replace(/ as /g, ': ')}} = ${near(file)};`)
      .replace(/^import '(\..+?)';$/gm, (_, file) => { near(file); return ''; })
      .replace(/^export (const|function|class) ([\w$]+)/gm, (_, kind, n) => { names.push(n); return `${kind} ${n}`; });
    if (/^(import|export) /m.test(code)) throw new Error(`Unparsed import/export in ${name}`);
    parts.delete(name); // back to the end, after the dependencies
    parts.set(name, `const ${idOf(name)} = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();`);
    return idOf(name);
  })(entry);
  const code = `'use strict';\n${[...parts.values()].join('\n')}`;
  new Function(code); // the tests import modules one by one; only here can a mistake of the glued code show up
  const ready = new Set();
  for (const [name, text] of parts) {
    for (const [id] of text.matchAll(/(?<=^const .* = )m_\w+(?=;$)/gm)) if (!ready.has(id)) throw new Error(`${name} uses ${id} before it is defined`);
    ready.add(idOf(name));
  }
  return code;
}

/** A style sheet with its fonts inside; edit(css) changes it before that, for instance drops the fonts that are not needed. */
export function style(root, name, edit = (css) => css) {
  const mime = { woff: 'font/woff', woff2: 'font/woff2' };
  return edit(readFileSync(new URL(name, root), 'utf8')).replace(/url\(([^):]+\.(woff2?))\)/g, (_, file, kind) => `url(data:${mime[kind]};base64,${readFileSync(new URL(posix.join(posix.dirname(name), file), root)).toString('base64')})`);
}

/** index.html of a folder with its style sheets and its script inside. borrowed: a style sheet the page will be given later, its place is marked with FONTS. */
export const FONTS = '/*FONTS*/';
export function page(root, borrowed = '') {
  return readFileSync(new URL('index.html', root), 'utf8')
    .replace(/<link rel="stylesheet" href="(.+?)">/g, (_, name) => `<style>\n${name === borrowed ? FONTS : style(root, name)}</style>`)
    .replace(/<script type="module" src="(.+?)"><\/script>/, (_, entry) => `<script>\n${script(root, entry)}\n</script>`);
}
