// An entry for bundle.mjs: the scene builder together with the mode of chance, see chance.test.mjs.
import { buildScene } from '../engine/scene.js';
import { subject } from '../subjects/chance/subject.js';
export const run = (rows) => buildScene(rows.map((text, id) => ({ id, text })), subject.language).items;
