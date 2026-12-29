/** Scenes of the list in the header. title and hint are translated in i18n.js; the rest is a scene, see load() in engine/workbench.js. */
export const EXAMPLES = [
  { title: 'Сеть учится по точкам', hint: 'Веди n: ломаная подходит к точкам. Потом потяни любую точку.', rows: [['n = 400', 0, 2000, 10], ['h = 8', 1, 20, 1], 'graph(f)', 'gaps(f, D)', 'f = trained(start(h), D, n)', 'D = points((-3, -1), (-2, 1), (-1, 1.5), (0, 0), (1, -1), (2, 0), (3, 2))'], size: 3.4 },
  { title: 'Сигнал идёт по проводам', hint: 'Нажми «Пустить сигнал»: синие числа идут вперёд, оранжевые производные назад.', rows: [['x = 1.5', -3, 3, 0.1], 'graph(f)', 'wires(f, (x, 2))', 'f = shallow(0, (1, 0, 1), (1, -1, -2), (1, -2, 1))'], x: 0.5, y: 0.6, size: 2.6, panel: 'wires' },
  { title: 'Отрезок, сложенный пять раз', hint: 'Меняй n: каждая складка удваивает число слоёв ленты.', rows: [['n = 5', 1, 8, 1], ['x = 0.3', 0, 1, 0.05], 'glued(f, x)', 'graph(f)', 'f = times(t, n)', 't = shallow(0, (1, 0, 2), (1, -0.5, -4))'], x: 0.5, y: 0.45, size: 0.8, panel: 'ribbon' },
  { title: 'Прямые окружают круг', hint: 'Меняй число узлов m и случайное начало k.', rows: [['m = 3', 1, 8, 1], ['k = 3', 1, 20, 1], 'border(f, D)', 'regions(f)', 'f = trained(deep((2, m, 1), k), D, 1000)', 'D = rings(60)'], size: 3.8 },
];
