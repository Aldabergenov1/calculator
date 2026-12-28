/** Scenes of the list in the header. title and hint are translated in i18n.js; the rest is a scene, see load() in engine/workbench.js. */
const BESIDE = { x: 0.58, y: 0, size: 1.65 };
export const EXAMPLES = [
  { title: 'Спросить кубит', hint: 'Двигай углы состояния t и вопроса u. Сто опытов складываются в два столбика.', rows: [['t = 60', 0, 180, 1], ['u = 0', 0, 180, 1], 'a = ket(t deg)', 'd = ket(u deg)', 'measure(a, d)'], ...BESIDE },
  { title: 'Смесь двух состояний', hint: 'Двигай p. Чем ближе точка к центру, тем больше площадь столбиков.', rows: [['p = 0.5', 0, 1, 0.01], ['t = 90', 0, 180, 1], 'a = ket(0)', 'b = ket(t deg)', 'mixture(p, a, b)'], ...BESIDE },
  { title: 'Запутанная пара', hint: 'При t = 45 каждая половина стоит в центре шара, а ответы вдоль одного направления совпадают всегда.', rows: [['t = 45', 0, 90, 1], ['u = 0', 0, 180, 1], ['v = 0', 0, 180, 1], 'pair(t deg, u deg, v deg)'], x: 0, y: -0.62, size: 2.3 },
  { title: 'Сколько унесёт кубит', hint: 'Двигай направление измерения u: столбик не поднимается выше пунктира.', rows: [['t = 90', 0, 180, 1], ['u = 0', -90, 180, 1], 'a = ket(0)', 'b = ket(t deg)', 'd = ket(u deg)', 'holevo(0.5, a, b, d)'], ...BESIDE },
  { title: 'Шар после канала', hint: 'Двигай силу помех g. Попробуй depolar и dephase вместо damp.', rows: [['g = 0.4', 0, 1, 0.01], 'C = damp(g)', 'a = ket(120deg)', 'through(C, a)'], x: 0, y: 0, size: 1.35 },
];
