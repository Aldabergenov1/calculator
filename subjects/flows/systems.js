// Which equations go together and what they make. The kind of the picture follows from the left sides.
import { T } from '../../engine/i18n.js';
import { axis, circle } from './axis.js';
import { space } from './chaos.js';
import { coupled } from './coupled.js';
import { line } from './line.js';
import { planar, second } from './planar.js';
import { flowing, waving } from './rod.js';
import { curve } from './series.js';

const KINDS = { "y'": line, "x'": axis, "θ'": circle, "x',y'": planar, "x''": second, "y''": curve, "x'',y''": coupled, "x',y',z'": space, u_t: flowing, u_tt: waving };
const kindOf = (names) => {
  const kind = KINDS[[...names].sort().join()];
  if (!kind) throw new Error(T`Так уравнения вместе не решаются. Можно y' = …, x' = …, x'' = …, y'' = …, u_t = …, u_tt = … или x' и y' вместе`);
  return kind;
};
export const equations = {
  names: ['u_t', 'u_tt'],
  vars: (names) => kindOf(names).vars,
  build(rates) { const names = Object.keys(rates); if (!names.length) throw new Error(T`Нужно уравнение: напиши строку y' = x - y`); return kindOf(names).build(rates); },
};
