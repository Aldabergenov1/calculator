// node build.mjs           calculator.html, one file that opens with a double click
// node build.mjs --pages   the same file as _site/index.html for GitHub Pages
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { page } from './bundle.mjs';

const root = new URL('./', import.meta.url), name = process.argv.includes('--pages') ? '_site/index.html' : 'calculator.html';
const html = page(root);
mkdirSync(new URL('./', new URL(name, root)), { recursive: true });
writeFileSync(new URL(name, root), html);
if (name.startsWith('_site')) copyFileSync(new URL('preview.jpg', root), new URL('_site/preview.jpg', root)); // the picture of a link
console.log(`${name}: ${(html.length / 1024).toFixed(0)} KB`);
