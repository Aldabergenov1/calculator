/** Scenes of the list in the header. title and hint are translated in i18n.js; the rest is a scene, see load() in engine/workbench.js. */
export const EXAMPLES = [
  { title: 'Выученная прямая и мир', hint: 'Нажимай «Другая выборка»: синяя прямая прыгает, оранжевая стоит на месте.', rows: [['N = 20', 5, 100, 5], 'Eout(g, f)', 'target(f)', 'side(g)', 'g = perceptron(D, 3000)', 'f = (0.5, 1, -1)', 'D = classes(N, f)'], size: 4.6 },
  { title: 'Проведи прямую рукой', hint: 'Двигай точки p и q, пока не исчезнут красные кольца.', rows: ['p = (-3, -2)', 'q = (3, -1)', 'g = through(p, q)', 'wrong(g, D)', 'side(g)', 'D = classes(16, (-1, 1, 2))'], size: 4.6 },
  { title: 'Перцептрон по шагам', hint: 'Нажми «Учить». Справа видно, почему исправления когда-нибудь кончатся.', rows: ['learning(D)', 'race(D, f)', 'f = (1, -1, 2)', 'D = data(yes((2, 1), (0, 3)), no((3, 0), (1, -1)))'], x: 1, y: 1, size: 3.6, s: 0, panel: 'race' },
  { title: 'Подозреваемые функции', hint: 'Увеличивай k: каждый новый пример вычёркивает половину функций.', rows: [['k = 5', 0, 8, 1], 'worlds((0, 1, 1, 0, 1, 0, 0, 1), k, (0, 1, 1, 0, 1, 1, 1, 1))'], panel: 'hits' },
  { title: 'Цена ошибки двигает порог', hint: 'Меняй b и ищи порог с самой низкой ценой.', rows: [['b = 4', 0.5, 10, 0.5], ['t = 0', -4, 4, 0.1], 'choice(1/(1 + exp(-2x)), t, 1, b)'], y: 0.5, size: 2.2, tall: 3.6, panel: 'risk' },
];
