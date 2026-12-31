// Two languages. The Russian string itself is the translation key, substitutions are written as {}.
// T`…${x}…` is for strings with substitutions, tr('…') for ready strings.
let lang = 'ru';
export const setLang = (value) => { lang = value === 'en' ? 'en' : 'ru'; };
export const getLang = () => lang;

// Strings of the workbench; a subject adds its own.
const EN = {
  'Формула': 'Formula',
  'Удалить строку': 'Delete the line',
  'Значение': 'Value',
  'Минимум': 'Minimum',
  'Максимум': 'Maximum',
  'Показать': 'Show',
  'Скрыть': 'Hide',
  'Формулы': 'Formulas',
  'Пауза': 'Pause',
  'Назад': 'Back',
  'Дальше': 'Next',
  'Показать всё подряд': 'Play everything',
  'Место в рассказе': 'Place in the story',
  'Скопировано': 'Copied',
  'В адресе': 'In the address',
  'Ссылка': 'Link',
  'Примеры': 'Examples',
  'Пустая сцена': 'Empty scene',
  'Скопировать ссылку на эту сцену': 'Copy a link to this scene',
  'Тёмная или светлая тема': 'Dark or light theme',
  '+ строка': '+ line',
  'Что можно писать': 'What you can write',
  'Вид': 'View',
  'Положение движения': 'Position of the motion',
  'Отменить (Ctrl+Z)': 'Undo (Ctrl+Z)',
  'Вернуть (Ctrl+Shift+Z)': 'Redo (Ctrl+Shift+Z)',
  'Сохранить картинку PNG': 'Save the picture as PNG',
  'Сохранить эту картинку PNG': 'Save this picture as PNG',
  'Вернуть вид': 'Reset the view',
  'Что показывать': 'What to show',
  'Введи ответ': 'Enter an answer',
  'Число сочетаний посчитай сам. Введи результат': 'Compute the number of combinations yourself. Enter the result',
  'Постоянную C найди из условия: в ответе её быть не должно': 'Find the constant C from the conditions: the answer must not have it',
  'Слева от знака = оставь только саму величину': 'Leave only the quantity itself to the left of the sign =',
  'Близко. Дай точное выражение или хотя бы три значащие цифры': 'Close. Give an exact expression or at least three significant digits',
  'Введи само значение, без знаков сравнения': 'Enter the value itself, without signs of comparison',
  'Слева от знака = стоит имя: a = 2, f(x) = x^2 или f(x, y) = x + y': 'A name stands to the left of the sign =: a = 2, f(x) = x^2 or f(x, y) = x + y',
  'Почти. Здесь нужно точное значение': 'Almost. The exact value is needed here',
  'Ответ запиши формулой от {}': 'Write the answer as a formula in {}',
  'Ответ запиши так: (1, 2) или (0,5; 2)': 'Write the answer like this: (1, 2)',
  'Ответ запиши так: [1, 2; 3, 4]': 'Write the answer like this: [1, 2; 3, 4]',
  'Ответ запиши числом или выражением, например 3/4 или 0,75': 'Write the answer as a number or an expression, for example 3/4 or 0.75',
  '{} посчитает за тебя. Введи результат': '{} would do the work for you. Enter the result',
  'Умножение матриц': 'A product of matrices',
  'Степень матрицы': 'A power of a matrix',
  'Точки двигают и клавиатурой: меняй числа в строках.': 'Points can be moved from the keyboard too: change the numbers in the rows.',
  'Автор: Махамбет Алдабергенов': 'By Makhambet Aldabergenov',
  'Графики строит режим «{}»': 'Graphs are drawn in the mode “{}”', 'Уравнения решает режим «{}»': 'Equations are solved in the mode “{}”', 'Уравнений здесь нет': 'There are no equations here',
  'Рядом, но ответ не целый. Проверь ход решения и дай хотя бы три значащие цифры': 'Close by, but the answer is not a whole number. Check the solution and give at least three significant digits',
  'Здесь нет переменной x. График функции рисует {}(2x + 1)': 'There is no variable x here. The graph of a function is drawn by {}(2x + 1)',
  'Это не удалось посчитать': 'This could not be computed',
  'Слишком долгий счёт. Возьми меньше слагаемых, примеров или короче отрезок': 'This takes too long. Try fewer terms or examples, or a shorter segment',
  'Нужно значение, а не фигура': 'A value is needed, not a figure',
  'Ответ другого вида: ожидается {}': 'The answer is of another kind: {} is expected',
  'число': 'a number',
  'запись вида {}': 'the form {}',
  'матрица вида [1, 2; 3, 4]': 'a matrix like [1, 2; 3, 4]',
  'Не закрыта скобка': 'A bracket is not closed',
  'Не закрыт модуль': 'The modulus is not closed',
  'Формула оборвана': 'The formula breaks off',
  'Строки матрицы разной длины': 'The rows of the matrix have different lengths',
  'Сравнивать можно только числа': 'Only numbers can be compared',
  'Черта с условием здесь не нужна': 'No condition after a bar is needed here',
  'Черта в этих скобках отделяет условие. Перед модулем поставь звёздочку: 2*|X|': 'The bar in these brackets divides off a condition. Put an asterisk before a modulus: 2*|X|',
  'Непонятно: {}': 'Not clear: {}',
  'Пустая формула': 'Empty formula',
  'Лишняя скобка': 'An extra bracket',
  'Аргументы функции: имена через запятую': 'Arguments of a function: names separated by commas',
  'Здесь нужно число': 'A number is needed here',
  'Имя {} уже занято': 'The name {} is taken',
  'Имя {} занято самим калькулятором': 'The name {} belongs to the calculator',
  'Строки ссылаются друг на друга по кругу': 'The rows refer to each other in a circle',
  'У {} другое число аргументов': '{} takes another number of arguments',
  'Значение не определено': 'The value is undefined',
  'Внутри вектора и матрицы нужны числа': 'Numbers are needed inside a vector or a matrix',
  'У функции {} нет аргумента': 'The function {} has no argument',
  '{} нельзя подставить в формулу': '{} cannot be used in a formula',
  'После {} нужна скобка': '{} needs a bracket after it',
  '{} пишется отдельной строкой': '{} is written in a row of its own',
  'Неизвестное имя {}. Произведение букв пиши через пробел': 'Unknown name {}. Write a product of letters with a space',
  '{} есть в режиме «{}»': '{} belongs to the mode “{}”',
  'У {} аргументов должно быть {}': '{} takes {} arguments',
  'Производная берётся у функции одной переменной': 'A derivative is taken of a function of one variable',
  'Складывать можно только одинаковые по размеру величины': 'Only quantities of the same size can be added',
  'Нужны два вектора одной размерности': 'Two vectors of the same dimension are needed',
  'Два вектора перемножает dot(u, v)': 'Two vectors are multiplied by dot(u, v)',
  'Вектор умножается на матрицу слева: A v': 'A vector is multiplied by a matrix on the left: A v',
  'Размеры не подходят: столбцов слева {}, строк справа {}': 'The sizes do not match: {} columns on the left, {} rows on the right',
  'Делить можно только на число': 'One can divide only by a number',
  'Нужна квадратная матрица': 'A square matrix is needed',
  'Обратной матрицы нет: определитель равен нулю': 'There is no inverse matrix: the determinant is zero',
  'Здесь нужно число': 'A number is needed here',
  'Нужна точка плоскости: (1, 2)': 'A point of the plane is needed: (1, 2)',
  'Нужна точка пространства: (1, 2, 3)': 'A point of space is needed: (1, 2, 3)',
  'Нужна матрица': 'A matrix is needed',
  'Показатель степени должен быть числом': 'The exponent must be a number',
  'В такую степень это не возводится': 'This cannot be raised to such a power',
};
/** Adds translations of a subject and returns the whole dictionary. Subjects share it, so one Russian string has one translation. */
export function addTranslations(more) {
  for (const [key, text] of Object.entries(more)) if (key in EN && EN[key] !== text) throw new Error(`Two translations of "${key}": "${EN[key]}" and "${text}"`);
  return Object.assign(EN, more);
}

export const tr = (text) => (lang === 'en' ? EN[text] ?? text : text);

export function T(strings, ...values) {
  const parts = tr(strings.join('{}')).split('{}');
  return parts.map((p, k) => p + (k < parts.length - 1 ? values[k] : '')).join('');
}

const originals = new WeakMap(); // node or element -> Russian text

/** Translates ready markup: texts and tooltips. Nodes with data-raw are left alone. */
export function translatePage(root) {
  const swap = (node, slot, get, set) => {
    if (!originals.has(node)) originals.set(node, {});
    const saved = originals.get(node);
    saved[slot] ??= get();
    const core = saved[slot].trim().replace(/\s+/g, ' ');
    if (core in EN) set(saved[slot].replace(saved[slot].trim(), () => tr(core)));
  };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (!n.parentElement.closest('[data-raw], script, style')) swap(n, 'text', () => n.data, (v) => { n.data = v; });
  }
  for (const e of root.querySelectorAll('[title], [aria-label]')) {
    if (e.closest('[data-raw]')) continue;
    for (const a of ['title', 'aria-label']) if (e.hasAttribute(a)) swap(e, a, () => e.getAttribute(a), (v) => e.setAttribute(a, v));
  }
}
