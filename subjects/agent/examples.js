/** Scenes of the list in the header. title and hint are translated in i18n.js; the rest is a scene, see load() in engine/workbench.js. */
export const EXAMPLES = [
  { title: 'Волна от цели', hint: 'Веди n: ценность расходится от цели на клетку за проход. Потом потяни стену w или цель g.', rows: [['n = 4', 0, 14, 1], 'grid(W, g, w)', 'field(V)', 'look(V, p)', 'V = values(W, 0.9, n)', 'W = world(6, 4, end(g, 10), w, (4, 3), (4, 2))', 'g = (6, 4)', 'w = (2, 2)', 'p = (5, 3)'], x: 3.5, y: 2.4, size: 3.5, panel: 'cell' },
  { title: 'Две дороги', hint: 'Веди γ: какая цель выгоднее, близкая или далёкая?', rows: [['γ = 0.9', 0, 1, 0.01], 'trip(W, γ, s, b)', 'trip(W, γ, s, c)', 'grid(W)', 'W = world(6, 3, end(b, 10), end(c, 6))', 's = (3, 1)', 'b = (6, 3)', 'c = (1, 1)'], x: 3.5, y: 1.9, size: 3.5, panel: 'patience' },
  { title: 'Агент бродит наугад', hint: 'Нажми «Пройти дорогу», потом меняй k: это другие эпизоды той же стратегии.', rows: [['k = 1', 1, 50, 1], 'walk(P, 0.9, s, k)', 'grid(W)', 'P = coin(W)', 'W = pay(world(5, 4, end((5, 4), 10), (3, 3)), -1)', 's = (1, 1)'], x: 3, y: 2.4, size: 2.7, panel: 'sum' },
  { title: 'Три рычага', hint: 'Нажми «Нажимать». На второй вкладке средний выигрыш за нажатие.', rows: [['ε = 0.1', 0, 1, 0.01], ['k = 1', 1, 50, 1], 'arms(R, 1)', 'R = play((1, 0.5, 0), ε, 300, k)'], x: 2, y: 0, size: 1.55, tall: 0.42, panel: 'wins' },
];
