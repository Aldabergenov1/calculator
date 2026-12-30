// The modes of the calculator in the order of the switch. A new subject is a folder here and a line in this list.
import { addTranslations } from '../engine/i18n.js';
import { subject as functions } from './functions/subject.js';
import { subject as matrices } from './matrices/subject.js';
import { subject as surfaces } from './surfaces/subject.js';
import { subject as descent } from './descent/subject.js';
import { subject as flows } from './flows/subject.js';
import { subject as chance } from './chance/subject.js';
import { subject as bits } from './bits/subject.js';
import { subject as channel } from './channel/subject.js';
import { subject as qubit } from './qubit/subject.js';
import { subject as learn } from './learn/subject.js';
import { subject as layers } from './layers/subject.js';
import { subject as agent } from './agent/subject.js';

addTranslations({
  'Чертёж': 'Sketch', 'Режим': 'Mode',
  'Функции': 'Functions', 'Графики, производная, интеграл, ряды и дифференциальные уравнения': 'Graphs, derivatives, integrals, series and differential equations',
  'Матрицы': 'Matrices', 'Векторы и матрицы на плоскости и в пространстве': 'Vectors and matrices in the plane and in space',
  'Поверхности': 'Surfaces', 'Функции двух переменных, поверхности и векторные поля': 'Functions of two variables, surfaces and vector fields',
  'Траектории': 'Trajectories', 'Дифференциальные уравнения: поле и его траектории': 'Differential equations: a field and its trajectories',
  'Случай': 'Chance', 'События и случайные величины: точный ответ и тысяча опытов': 'Events and random values: the exact answer and a thousand experiments',
  'Канал': 'Channel', 'Сообщение, помехи и коды, которые их исправляют': 'A message, the noise and the codes that mend it',
  'Кубит': 'Qubit', 'Состояния кубита, измерения, запутанность и квантовые каналы': 'States of a qubit, measurements, entanglement and quantum channels',
  'Обучение': 'Learning', 'Выборка, модель и две её ошибки: на примерах и в мире': 'A sample, a model and its two errors: on the examples and in the world',
  'Слои': 'Layers', 'Нейронные сети: что идёт по проводам вперёд и что возвращается назад': 'Neural networks: what goes forward through the wires and what comes back',
  'Мир': 'World', 'Решения и награды: рычаги, мир из клеток, ценности и стратегии': 'Decisions and rewards: levers, a world of cells, values and policies',
  'Биты': 'Bits', 'Распределения и коды: сколько бит несёт ответ': 'Distributions and codes: how many bits an answer carries',
});

export const SUBJECTS = [functions, matrices, surfaces, flows, chance, bits, descent, channel, qubit, learn, layers, agent];
