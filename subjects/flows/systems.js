// Which equations go together and what they make. The kind of the picture follows from the left sides.
import { T } from '../../engine/i18n.js';
import { axis, circle } from './axis.js';
import { line } from './line.js';

const KINDS = { "y'": line, "x'": axis, "θ'": circle };
const kindOf = (names) => {
  const kind = KINDS[[...names].sort().join()];
  if (!kind) throw new Error(T`Так уравнения вместе не решаются. Можно y' = x - y или x' = x - x^2`);
  return kind;
};
export const equations = {
  vars: (names) => kindOf(names).vars,
  build(rates) { const names = Object.keys(rates); if (!names.length) throw new Error(T`Нужно уравнение: напиши строку y' = x - y`); return kindOf(names).build(rates); },
};
