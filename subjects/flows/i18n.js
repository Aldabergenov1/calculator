// Translations of everything the subject writes. The Russian string is the key, substitutions are written as {}.
// Strings of the workbench itself are in engine/i18n.js.
import { addTranslations } from '../../engine/i18n.js';
export const EN = addTranslations({
  // errors
  'Так уравнения вместе не решаются. Можно y\' = x - y или x\' = x - x^2': 'These equations cannot be solved together. Try y\' = x - y or x\' = x - x^2',
  'Для этих уравнений такой фигуры нет: {}': 'There is no such figure for these equations: {}', 'Эта фигура для других уравнений': 'This figure is for other equations', 'Время должно быть больше нуля': 'The time has to be greater than zero',
  'Нужно уравнение: напиши строку y\' = x - y': 'An equation is needed: write a row y\' = x - y',
  'Решение слишком быстро растёт': 'The solution grows too fast',
  'Решение туда не доходит: оно кончается у {}': 'The solution does not get there: it ends near {}',
  'Уравнение другое: нужно y\' = f(x) h(y)': 'The equation is different: it has to be y\' = f(x) h(y)',
  // lines under the rows
  'живёт при {} < x < {}': 'lives for {} < x < {}', 'живёт при x > {}': 'lives for x > {}', 'живёт при x < {}': 'lives for x < {}',
  'последняя точка {}': 'the last point is {}', 'на линии F = {}': 'on the line F = {}',
  'разность: при x = {} она {}, при x = {} уже {}': 'the difference: at x = {} it is {}, at x = {} already {}',
  'не решение: при x = {} наклон кривой {}, а поля {}': 'not a solution: at x = {} the slope of the curve is {}, of the field {}',
  'решение: наклон везде как у поля': 'a solution: the slope is that of the field everywhere',
  'уходит в бесконечность при t = {}': 'goes to infinity at t = {}', 'при t = {} точка в {}': 'at t = {} the point is at {}', 'x = {}, скорость {}': 'x = {}, velocity {}', 'за это время {} оборота': 'in this time {} of a turn', 'при {} = {} равновесий {}': 'for {} = {} the number of equilibria is {}',
  // panels and motion
  'Во времени': 'In time', 'То же движение как график от времени': 'The same motion as a graph against time', 'Напиши orbit(…), и здесь появится движение как график от t.': 'Write orbit(…), and the motion will appear here as a graph against t.', 't = {}, x = {}': 't = {}, x = {}', 't = {}': 't = {}',
  'Диаграмма': 'Diagram', 'Равновесия при всех значениях параметра': 'Equilibria for all values of the parameter', 'Напиши diagram(f, -2, 2) для f(x, r), и здесь появятся равновесия при всех r.': 'Write diagram(f, -2, 2) for f(x, r), and the equilibria for all r will appear here.', 'Вправо {}, вверх равновесия x: сплошные устойчивы': 'To the right {}, upwards the equilibria x: solid ones are stable',
  'Яма': 'Well', 'Потенциал: точка сползает вниз': 'The potential: the point slides down', 'Потенциал есть у одного уравнения x\' = f(x).': 'A potential belongs to one equation x\' = f(x).', 'Рельеф V(x), скорость равна −V\'(x)': 'The relief V(x), the velocity is −V\'(x)',
  'Пустить': 'Let it go', 'Провести': 'Move along',
  'После замены': 'After the change', 'То же поле, но по высоте отложена новая неизвестная': 'The same field with the new unknown as the height',
  'Напиши change(u), и здесь появится поле для u.': 'Write change(u), and the field for u will appear here.', 'По высоте отложена новая неизвестная u': 'The height is the new unknown u',
  'Две площади': 'Two areas', 'Площадь под f(x) и площадь под 1/h(y) всё время равны': 'The area under f(x) and the area under 1/h(y) are always equal',
  'Напиши areas(f, h, p, b), и здесь появятся две площади.': 'Write areas(f, h, p, b), and two areas will appear here.', 'Сюда решение не доходит.': 'The solution does not get here.', 'Обе площади равны {}': 'Both areas are {}',
  'Разность': 'Difference', 'Разность двух решений': 'The difference of two solutions', 'Напиши gap(p, q), и здесь появится разность двух решений.': 'Write gap(p, q), and the difference of two solutions will appear here.',
  'Наклон': 'Slope', 'Наклон решения как график': 'The slope of the solution as a graph', 'Напиши orbit((0, 1)), и здесь появится наклон решения.': 'Write orbit((0, 1)), and the slope of the solution will appear here.', 'Наклон решения: высота здесь равна y\'': 'The slope of the solution: the height here is y\'',
  'Эйлер': 'Euler', 'Хойн': 'Heun', 'Рунге–Кутта': 'Runge–Kutta', 'Второе число должно быть правее точки': 'The second number has to be to the right of the point',
  'Ошибка': 'Error', 'Ошибка трёх методов в зависимости от шага, оси логарифмические': 'Errors of the three methods against the step, logarithmic axes', 'Напиши errors(p, 4, 0.1), и здесь появятся ошибки методов.': 'Write errors(p, 4, 0.1), and the errors of the methods will appear here.', 'Вправо lg h, вверх lg ошибки при x = {}': 'To the right lg h, upwards lg of the error at x = {}',
  'ошибки трёх методов при x = 4, отмечен шаг 0.1': 'errors of the three methods at x = 4, the step 0.1 is marked',
  '{}  наклон {}': '{}  slope {}',
  // guide
  'уравнение без t справа: точка движется по прямой': 'an equation without t: a point moves along a line', 'угол: точка движется по окружности': 'an angle: a point moves along a circle', 'движение из этой точки; второе число — сколько времени': 'the motion from this point; the second number is the time',
  'равновесия при r от -2 до 2': 'equilibria for r from -2 to 2', 'r медленно идёт туда и обратно, точка начинает из -1': 'r goes slowly there and back, the point starts from -1',
  'уравнение: поле наклонов': 'an equation: a field of slopes', 'решение через точку, точку можно тащить': 'the solution through a point, the point can be dragged',
  'число: высота этого решения при x = 2': 'a number: the height of this solution at x = 2', 'слайдер': 'slider', 'график, чтобы сравнить с полем': 'a graph to compare with the field',
  'идёт ли график f по полю': 'does the graph of f go along the field', 'где наклон поля равен 1': 'where the slope of the field is 1', 'два решения и расстояние между ними': 'two solutions and the distance between them',
  'для y\' = u(x) h(y): две равные площади от точки p до x = b': 'for y\' = u(x) h(y): two equal areas from the point p to x = b', 'поле, если вместо y взять новую неизвестную x y': 'the field if the new unknown x y is taken instead of y',
  'линия уровня функции F(x, y) через точку p': 'the level line of the function F(x, y) through the point p', 'третье приближение Пикара': 'the third approximation of Picard',
  '8 шагов длины b: методы Эйлера, Хойна, Рунге–Кутты': '8 steps of length b: the methods of Euler, Heun, Runge and Kutta', 'точка, таскается мышкой': 'a point, drag it',
  'Оранжевое — скорость: чёрточки поля. Синее — решение.': 'Orange is a rate: the marks of the field. Blue is a solution.',
  // examples
  'Движение по прямой': 'Motion along a line', 'Высота графика — скорость. Тащи точку и смотри, к какому кружку она придёт.': 'The height of the graph is the velocity. Drag the point and see to which circle it comes.',
  'Прыжок и возвращение': 'A jump and the way back', 'Нажми «Пустить»: параметр идёт вправо и обратно, а точка прыгает в разных местах.': 'Press “Let it go”: the parameter goes to the right and back, and the point jumps in different places.',
  'Брось точку в поле': 'Drop a point into the field', 'Тащи точку: решение само находит дорогу по чёрточкам. Кнопка внизу пускает точку вперёд.': 'Drag the point: the solution finds its way along the marks. The button below lets the point go.',
  'Проверка подстановкой': 'A check by substitution', 'Оранжевые отрезки показывают, какой наклон требует поле. При любом C кривая идёт по ним.': 'The orange segments show the slope that the field asks for. For any C the curve goes along them.',
  'Две равные площади': 'Two equal areas', 'Нажми «Провести». Площадь под f(x) и площадь под 1/h(y) растут вместе.': 'Press “Move along”. The area under f(x) and the area under 1/h(y) grow together.',
  'Разность тает': 'The difference melts', 'Тащи обе точки: решения всегда сбегаются, на второй плоскости видно, как быстро.': 'Drag both points: the solutions always come together, and the panel shows how fast.',
  'Кривое поле стало простым': 'A curved field has become simple', 'На второй плоскости вместо y стоит 1/y: логистические кривые превратились в экспоненты.': 'The panel has 1/y instead of y: the logistic curves have turned into exponentials.',
});
