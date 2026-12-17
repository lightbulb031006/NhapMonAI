import assert from 'node:assert/strict';
import test from 'node:test';

import { compile, pretty } from '../../boards/static/boards/js/mathparse.js';

const close = (a, b) => Math.abs(a - b) < 1e-9;

test('các cách viết thường gặp', () => {
  const cases = [
    ['y = x² − 3', 2, 1],
    ['x^2 - 3', -1, -2],
    ['2x + 1', 3, 7],
    ['-x^2', 2, -4],
    ['3sin(x)', Math.PI / 2, 3],
    ['sin x', Math.PI / 2, 1],
    ['√x', 9, 3],
    ['|x - 2|', -1, 3],
    ['1,5x', 2, 3],
    ['2^x', 3, 8],
    ['(x+1)(x-1)', 3, 8],
    ['f(x) = πx', 1, Math.PI],
    ['e^x', 0, 1],
    ['1/x', 4, 0.25],
  ];
  for (const [src, x, want] of cases) assert.ok(close(compile(src)(x), want), `${src} tại x=${x}`);
});

test('biểu thức sai báo lỗi, không chạy mã', () => {
  for (const bad of ['alert(1)', 'x +', '(x', 'x;y', '']) assert.throws(() => compile(bad));
});

test('tham số: y = A sin x + B', () => {
  const f = compile('y = Asinx + B');
  assert.deepEqual(f.params, ['A', 'B']);
  assert.ok(close(f(Math.PI / 2, { A: 2, B: 3 }), 5));
  assert.ok(close(f(Math.PI / 2), 2), 'tham số mặc định = 1');
  assert.deepEqual(compile('a*x^2 + b*x + c').params, ['a', 'b', 'c']);
  assert.deepEqual(compile('x^2').params, []);
});

test('pretty', () => {
  assert.equal(pretty('x^2 - 3'), 'x² − 3');
});
