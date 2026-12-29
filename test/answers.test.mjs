// How answers of the reader are read and when they are right.
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';
import { parse } from '../engine/parser.js';
import { write } from '../engine/write.js';

const { checkAnswer, checkScene } = harness('functions');
const status = (answer, text, variable) => checkAnswer({ answer, variable }, text).status;

test('a whole number is expected exactly, another one may have three digits', () => {
  for (const [answer, text] of [['601', '601'], ['4/pi', '1,27'], ['4/pi', '1.273'], ['5/36*exp(0)', '0.139'], ['22/1024', '0.0215'], ['12exp(-12)', '7.37e-5'], ['0.0737', '0.074'], ['-1/3', '-0,333'], ['1234.567', '1235'], ['0', '0'], ['2', 'sqrt(4)'], ['(1/3, 2)', '(0.333, 2)']]) assert.equal(status(answer, text), 'right', `${text} for ${answer}`);
  for (const [answer, text] of [['601', '600'], ['1068', '1066'], ['12exp(-12)', '0'], ['12exp(-12)', 'exp(-12)'], ['0.3', '0.4'], ['(1/3, 2)', '(0.333, 3)']]) assert.equal(status(answer, text), 'wrong', `${text} for ${answer}`);
});

test('a number rounded too much is not an attempt', () => {
  for (const [answer, text] of [['0.1552', '0,16'], ['14/33', '0.42'], ['exp(-2)', '0.14'], ['22/1024', '0.02']]) { const r = checkAnswer({ answer }, text); assert.equal(r.status, 'error', text); assert.match(r.say, /три значащие/); }
  assert.equal(checkAnswer({ answer: '0.1552', wrong: [{ value: '0.16', say: 'trap' }] }, '0.16').say, 'trap');
});

test('per cent, combinations, a constant and an equation', () => {
  for (const [answer, text] of [['5/16', '31,25%'], ['31.25', '31.25 %'], ['35', '7!/(3!4!)']]) assert.equal(status(answer, text), 'right', text);
  assert.equal(status('5/16', '30%'), 'wrong');
  for (const text of ['C(7,3)', 'C_7^3', 'binom(7,3)']) assert.match(checkAnswer({ answer: '35' }, text).say, /сочетаний/, text);
  assert.match(checkAnswer({ answer: '3 + 2exp(-2x)', variable: 'x' }, '3+Ce^(-2x)').say, /Постоянную C/);
  assert.match(checkAnswer({ answer: 'ln(exp(x) + 2)', variable: 'x' }, 'e^y = e^x + 2').say, /Слева/);
  for (const text of ['y = 2x', 'y(x) = 2x', "y' = 2x", '2x']) assert.equal(status('2x', text, 'x'), 'right', text);
  assert.equal(status('1/6', 'P(X = 3) = 1/6'), 'right');
});

test('e^-2x takes the letters, and the reader sees it', () => {
  for (const text of ['3-3e^-2x', '3 - 3e^(-2x)', '3-3exp(-2x)']) assert.equal(status('3 - 3exp(-2x)', text, 'x'), 'right', text);
  assert.equal(checkAnswer({ answer: 'x', variable: 'x' }, '3-3e^-2x').shown, '3 − 3e^(−2x)');
  for (const [text, shown] of [['e^2x cos(x)', 'e^(2x)·cos(x)'], ['e^2 x', 'e^2·x'], ['e^2sin(x)', 'e^2·sin(x)'], ['e^-x', 'e^(−x)'], ['x^2y', 'x^2·y'], ['e^x^2', 'e^(x^2)'], ['-(x+1)/2', '−(x + 1)/2'], ['a-(b-c)', 'a − (b − c)'], ['a/(b c)', 'a/(b·c)'], ['(a^b)^c', '(a^b)^c'], ['2(3)', '2·3'], ['3(x+1)', '3(x + 1)'], ['e^(-(x+1))', 'e^(−(x + 1))']]) assert.equal(write(parse(text)), shown, text);
});

test('a slider is set to a whole number exactly, a small number is not lost', () => {
  assert.ok(checkScene(['n = 385'], ['n = 385'])); assert.ok(!checkScene(['n = 378'], ['n = 385']));
  assert.ok(checkScene(['r = 0.105'], ['r = 0.105'])); assert.ok(!checkScene(['r = 0.12'], ['r = 0.105']));
  assert.ok(checkScene(['p = (1.01, 1.99)'], ['p = (1, 2)']), 'a hand is not exact');
});

test('a comma inside a number and between numbers', () => {
  for (const [answer, text] of [['(0.6, 0.8)', '(0,6; 0,8)'], ['(0.6, 0.8)', '(0,6, 0,8)'], ['(0.6, 0.8)', '(0,6,0,8)'], ['(0.6, 0.8)', '0,6; 0,8'], ['(0.6, 0.8, 0.1)', '(0,6,0,8,0,1)'], ['(0.7, 0.3, 0)', '(0,7; 0,3; 0)'], ['(0.7, 0.3)', '(70%; 30%)'], ['(1, 2, 3)', '(1,2,3)'], ['(1, 2, 3)', '1, 2, 3'], ['(1.5, 2.5)', '(1.5,2.5)'], ['(0, 5)', '(0,5)'], ['exp(-0.5)', 'e^(-0,5)'], ['7.37e-5', '7,37e-5'], ['[1, 2; 3, 4]', '[1,2;3,4]'], ['[0.5, 2; 3, 4]', '[0,5, 2; 3, 4]']]) assert.equal(status(answer, text), 'right', `${text} for ${answer}`);
  for (const [answer, text] of [['(0.6, 0.8)', '(0,8; 0,6)'], ['(1, 2, 3)', '(1,2,4)']]) assert.equal(status(answer, text), 'wrong', `${text} for ${answer}`);
});

test('thousands with a space, units, degrees and a ratio', () => {
  for (const [answer, text] of [['20000', '20 000'], ['20480', '20 480'], ['20480', '20,480'], ['20.48', '20,48'], ['1234.5', '1 234,5'], ['1234567', '1 234 567'], ['60', '60°'], ['pi/3', '60°'], ['60', '60 градусов'], ['0.5', 'cos(60°)'], ['5', '5 бит'], ['5', '5 bits'], ['5', '5 кв. ед.'], ['9.8', '9,8 м/с²'], ['2', '2:1'], ['2exp(1)', '2е'], ['1/3', 'x ≈ 0,333']]) assert.equal(status(answer, text), 'right', `${text} for ${answer}`);
  assert.equal(status('20000', '2 000'), 'wrong');
  assert.equal(checkAnswer({ answer: '1048576' }, '1 048 576').shown, '1048576');
  assert.equal(status('60', '50°'), 'wrong');
});

test('a letter before a bracket is multiplied, in an exponent too', () => {
  for (const [answer, text, variable] of [['exp(x)*(x + 2)', 'e^x(x+2)', 'x'], ['exp(2x)*(x + 1)', 'e^2x(x+1)', 'x'], ['exp(-x)*(x + 1)', 'e^-x(x+1)', 'x'], ['x*(x + 1)', 'х(х+1)', 'x'], ['x*y*(x + 1)', 'xy(x+1)', 'x, y'], ['x*sin(x)', 'xsin(x)', 'x']]) assert.equal(status(answer, text, variable), 'right', text);
});

test('a whole number found from a rounded calculation is not an attempt, and errors say what is expected', () => {
  for (const text of ['3.001', '2.9999']) { const r = checkAnswer({ answer: '3' }, text); assert.equal(r.status, 'error', text); assert.match(r.say, /точное/); }
  assert.equal(status('3', '3.1'), 'wrong');
  assert.match(checkAnswer({ answer: '3' }, 'кость').say, /3\/4 или 0,75/);
  assert.match(checkAnswer({ answer: '(1, 2)' }, 'кость').say, /\(1, 2\)/);
  assert.match(checkAnswer({ answer: 'x', variable: 'x' }, 'x +').say, /формулой от x/);
  assert.match(checkAnswer({ answer: '26/3' }, 'integral(x^2, 1, 3)').say, /посчитает за тебя/);
});

test('several numbers named one by one or joined with a word', () => {
  for (const text of ['a=3, b=2', 'a = 3; b = 2', '3 и 2', '3 and 2', '3; 2']) assert.equal(status('(3, 2)', text), 'right', text);
  assert.equal(status('(0.5, 2)', 'x = 0,5; y = 2'), 'right');
  assert.equal(status('(3, 2)', 'a=2, b=3'), 'wrong');
  assert.equal(status('(3, 2)', 'b=2, a=3'), 'error', 'which of them is the first is not known');
  assert.match(checkAnswer({ answer: '(1, 2, 3)' }, '5').say, /\(1, 2, 3\)/);
});

test('a letter in place of the sign of a product, a size as a pair', () => {
  for (const [answer, text] of [['576', '24x24'], ['576', '24 х 24'], ['576', '24X24'], ['72', '2x36'], ['60', '3x4x5'], ['12.5', '2,5x5'], ['(24, 24)', '24x24'], ['(3, 4)', '3 x 4']]) assert.equal(status(answer, text), 'right', `${text} for ${answer}`);
  assert.equal(status('2x', '2x', 'x'), 'right'); assert.equal(status('4*x*3', '4x*3', 'x'), 'right');
});

test('a whole number near an answer that is not whole is not called a rounded one', () => {
  assert.match(checkAnswer({ answer: '25.25' }, '25').say, /не целый/); assert.match(checkAnswer({ answer: '0.1552' }, '0.16').say, /три значащие/);
  assert.equal(checkAnswer({ answer: '24' }, '25').status, 'wrong');
});

test('a mode with its own figure for graphs names it', () => {
  assert.match(harness('layers').scene(['y = 2x + 1']).items[0].error, /curve\(2x \+ 1\)/); assert.match(harness('chance').scene(['2x + 1']).items[0].error, /Неизвестное имя x/);
});
