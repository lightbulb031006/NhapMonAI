// Chạy: node --test tests/js/adjust.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  anchorInfo, measureAngle, measureLength, parseNumber, setAngle, setLength,
} from '../../boards/static/boards/js/adjust.js';
import { solveFigure } from '../../boards/static/boards/js/construct.js';

const tri = () => ([
  { op: 'point', id: 'A', at: [1, 4] },
  { op: 'point', id: 'B', at: [0, 0] },
  { op: 'point', id: 'C', at: [6, 0] },
  { op: 'polygon', of: ['A', 'B', 'C'] },
]);
const P = (steps, id) => solveFigure(steps).objs.get(id);
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const samePt = (p, q) => { close(p.x, q.x, 1e-9); close(p.y, q.y, 1e-9); };

test('parseNumber nhận dấu phẩy và dấu chấm', () => {
  assert.equal(parseNumber('3,5'), 3.5);
  assert.equal(parseNumber(' 4.25 '), 4.25);
  assert.equal(parseNumber('7'), 7);
  assert.ok(Number.isNaN(parseNumber('abc')));
  assert.ok(Number.isNaN(parseNumber('')));
});

test('mức neo: phụ thuộc 3 > on 2 > tự do nối nhiều đường 1 > tự do 0', () => {
  const steps = [
    ...tri(),
    { op: 'midpoint', id: 'M', of: ['B', 'C'] },
    { op: 'line', id: 'd', through: ['B', 'C'], hidden: true },
    { op: 'on', id: 'N', of: 'd', near: [2, 0] },
    { op: 'point', id: 'P', at: [9, 9] },
  ];
  assert.equal(anchorInfo(steps, 'M').level, 3);
  assert.equal(anchorInfo(steps, 'N').level, 2);
  assert.equal(anchorInfo(steps, 'A').level, 1);
  assert.equal(anchorInfo(steps, 'P').level, 0);
});

test('đặt độ dài cạnh tam giác: dời đúng một đầu, phần còn lại giữ nguyên', () => {
  const steps = tri();
  const res = setLength(steps, ['A', 'B'], 5);
  assert.ok(!res.error, res.error);
  close(measureLength(solveFigure(res.steps), ['A', 'B']), 5);
  // Cùng mức neo → giữ đầu thứ nhất (A), dời đầu thứ hai (B); C không đổi.
  assert.equal(res.fixed, 'A');
  assert.equal(res.moved, 'B');
  samePt(P(res.steps, 'A'), P(steps, 'A'));
  samePt(P(res.steps, 'C'), P(steps, 'C'));
  // Không sửa mảng đưa vào.
  assert.deepEqual(steps[1].at, [0, 0]);
});

test('đặt số đo góc: xoay cạnh còn lại quanh đỉnh, giữ chiều', () => {
  const steps = tri();
  const res = setAngle(steps, ['A', 'B', 'C'], 30);
  assert.ok(!res.error, res.error);
  close(measureAngle(solveFigure(res.steps), ['A', 'B', 'C']), 30);
  assert.equal(res.moved, 'C');
  samePt(P(res.steps, 'A'), P(steps, 'A'));
  samePt(P(res.steps, 'B'), P(steps, 'B'));
  close(measureLength(solveFigure(res.steps), ['B', 'C']), 6); // cạnh BC giữ độ dài
  // C nằm cùng phía cũ so với BA (góc vẫn mở theo chiều cũ): hướng BC = hướng BA − 30°.
  const c = P(res.steps, 'C');
  close(Math.atan2(c.y, c.x) * 180 / Math.PI, Math.atan2(4, 1) * 180 / Math.PI - 30);
});

test('đường cao AH: chỉnh độ dài AH, H vẫn là chân đường vuông góc', () => {
  const steps = [...tri(), { op: 'foot', id: 'H', from: 'A', to: 'BC' }, { op: 'segment', of: ['A', 'H'] }];
  const res = setLength(steps, ['A', 'H'], 2.5);
  assert.ok(!res.error, res.error);
  const S = solveFigure(res.steps);
  close(measureLength(S, ['A', 'H']), 2.5);
  assert.equal(res.moved, 'A');
  close(measureAngle(S, ['A', 'H', 'C']), 90);
});

test('tam giác vuông dựng (C trên đường vuông góc tại A): chỉnh cạnh vẫn giữ góc vuông', () => {
  const steps = [
    { op: 'point', id: 'A', at: [0, 0] },
    { op: 'point', id: 'B', at: [4, 0] },
    { op: 'line', id: '#d1', through: ['A', 'B'], hidden: true },
    { op: 'perpendicular', id: '#p1', through: 'A', to: '#d1', hidden: true },
    { op: 'on', id: 'C', of: '#p1', near: [0, 3] },
    { op: 'polygon', of: ['A', 'B', 'C'] },
  ];
  for (const [pair, v] of [[['A', 'C'], 2], [['B', 'C'], 6], [['A', 'B'], 7]]) {
    const res = setLength(steps, pair, v);
    assert.ok(!res.error, res.error);
    const S = solveFigure(res.steps);
    close(measureLength(S, pair), v);
    close(measureAngle(S, ['B', 'A', 'C']), 90);
  }
});

test('điểm di động trên đường tròn: chỉnh góc ở tâm bằng cách trượt điểm trên đường tròn', () => {
  const steps = [
    { op: 'point', id: 'O', at: [0, 0] },
    { op: 'circle', id: 'c', center: 'O', radius: 3 },
    { op: 'on', id: 'A', of: 'c', near: [3, 0] },
    { op: 'on', id: 'B', of: 'c', near: [0, 3] },
    { op: 'segment', of: ['O', 'A'] },
    { op: 'segment', of: ['O', 'B'] },
  ];
  const res = setAngle(steps, ['A', 'O', 'B'], 120);
  assert.ok(!res.error, res.error);
  const S = solveFigure(res.steps);
  close(measureAngle(S, ['A', 'O', 'B']), 120);
  close(measureLength(S, ['O', 'B']), 3);
  samePt(P(res.steps, 'A'), P(steps, 'A'));
});

test('không dời được: hai đầu đều là điểm phụ thuộc → báo lỗi dễ hiểu', () => {
  const steps = [...tri(), { op: 'midpoint', id: 'M', of: ['A', 'B'] }, { op: 'midpoint', id: 'N', of: ['A', 'C'] },
    { op: 'segment', of: ['M', 'N'] }];
  const res = setLength(steps, ['M', 'N'], 2);
  assert.match(res.error, /không dời trực tiếp được/);
});

test('số không hợp lệ và số đã đúng', () => {
  assert.match(setLength(tri(), ['A', 'B'], -1).error, /lớn hơn 0/);
  assert.match(setAngle(tri(), ['A', 'B', 'C'], 200).error, /nhỏ hơn 180/);
  assert.equal(setLength(tri(), ['B', 'C'], 6).same, true);
});

// ---- Đợt sửa lỗi S2 ----
test('S2-7: parseNumber nhận dấu trừ Unicode (ô "Độ dài trục" điền sẵn "−5")', () => {
  assert.equal(parseNumber('−5'), -5);
  assert.equal(parseNumber('–2,5'), -2.5);
  assert.equal(parseNumber('-3'), -3);
  assert.equal(parseNumber('1.250'), 1.25);
  assert.ok(Number.isNaN(parseNumber('1 250'))); // dấu cách giữa hai số: không ghép thành 1250
  assert.ok(Number.isNaN(parseNumber('1e3')));
});
