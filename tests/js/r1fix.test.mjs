// Đợt R1 (07/12/2026): công thức, đồ thị — test tái hiện K-01, K-02, K-31, K-24, K-30, K-09.
import assert from 'node:assert/strict';
import test from 'node:test';

import { compile, pretty } from '../../boards/static/boards/js/mathparse.js';
import { fitAxes, fmtCoord, xIntercepts } from '../../boards/static/boards/js/graphtable.js';
import { exprToLatex, labelSpot } from '../../boards/static/boards/js/plotlabel.js';

const close = (a, b, e = 1e-9) => Math.abs(a - b) < e;

test('K-01: "x2" (AI đọc thiếu dấu mũ) là x², không phải 2x', () => {
  const f = compile('x2-3');
  assert.ok(close(f(1), -2) && close(f(2), 1) && close(f(-2), 1), 'parabol x² − 3');
  assert.ok(close(compile('X2 - 3')(3), 6));
  assert.ok(close(compile('2x2+1')(2), 9), '2x2 = 2x²');
  assert.ok(close(compile('x3')(2), 8));
  assert.ok(close(compile('2x')(3), 6), '2x vẫn là 2·x');
});

test('K-01: latex dựng từ expr (KaTeX không in chuỗi thô "x2")', () => {
  assert.equal(exprToLatex('x^2-3'), 'x^{2}-3');
  assert.equal(exprToLatex('x2-3'), 'x^{2}-3');
  assert.equal(exprToLatex('sqrt(x)+1'), '\\sqrt{x}+1');
  assert.equal(exprToLatex('2*x+pi'), '2\\cdot x+\\pi');
  assert.equal(exprToLatex('sin(2x)'), '\\sin(2x)');
  assert.equal(exprToLatex('cbrt(x)'), '\\sqrt[3]{x}');
  assert.equal(exprToLatex('abs(x-1)'), '\\left|x-1\\right|');
  assert.equal(exprToLatex('x^(1/2)'), 'x^{1/2}');
});

test('K-02: đối số lượng giác viết liền: sin 2x = sin(2x); căn bậc ba của số âm', () => {
  assert.ok(close(compile('sin 2x')(0.7), Math.sin(1.4)));
  assert.ok(close(compile('sin2x')(0.7), Math.sin(1.4)));
  assert.ok(close(compile('cos 3x + 1')(0.5), Math.cos(1.5) + 1), 'dừng ở dấu +');
  assert.ok(close(compile('sin x cos x')(0.4), Math.sin(0.4) * Math.cos(0.4)), 'dừng ở hàm tiếp theo');
  assert.ok(close(compile('2sin x')(0.4), 2 * Math.sin(0.4)));
  assert.ok(close(compile('sin(2)x')(3), Math.sin(2) * 3), 'có ngoặc thì theo ngoặc');
  assert.ok(close(compile('sin^2 x')(0.4), Math.sin(0.4) ** 2));
  assert.ok(close(compile('|sin x|')(-1), Math.abs(Math.sin(-1))));
  assert.ok(close(compile('√2x')(3), Math.SQRT2 * 3), 'căn không đổi quy ước');
  assert.ok(close(compile('cbrt(x)')(-8), -2));
  assert.ok(close(compile('∛x')(-27), -3));
  assert.ok(close(compile('sign(x)')(-3), -1));
  assert.equal(pretty('cbrt(x)'), '∛(x)');
});

test('K-31: số viết sai báo lỗi tiếng Việt; số khoa học đọc đúng', () => {
  for (const bad of ['5.', '..5', '1..2', '3x.', '1.2.3']) {
    assert.throws(() => compile(bad), (e) => !(e instanceof TypeError) && /số/i.test(e.message), bad);
  }
  assert.ok(close(compile('1e3')(0), 1000));
  assert.ok(close(compile('x^2+1e-13')(0), 1e-13, 1e-20));
  assert.ok(close(compile('2.5E2')(0), 250));
  assert.ok(close(compile('.5x')(2), 1));
  assert.ok(close(compile('2e^x')(1), 2 * Math.E), 'e là hằng số khi không theo sau bởi số');
  assert.ok(close(compile('ex')(1), Math.E));
});

test('K-24: giao Ox có nghiệm bội chẵn (tiếp xúc)', () => {
  const xs = (src, a = -10, b = 10) => xIntercepts(compile(src), undefined, a, b).map((p) => p.x);
  const r1 = xs('(x-1/7)^2(x+2)');
  assert.equal(r1.length, 2, JSON.stringify(r1));
  assert.ok(close(r1[0], -2, 1e-7) && close(r1[1], 1 / 7, 1e-6));
  const r2 = xs('(x-0.25)^4');
  assert.equal(r2.length, 1, JSON.stringify(r2));
  assert.ok(close(r2[0], 0.25, 1e-4));
  assert.deepEqual(xs('1-cos(x)', -1, 7).map((x) => +x.toFixed(4)), [0, 6.2832]);
  assert.deepEqual(xs('x^4+0.001'), [], 'cực tiểu dương: không phải nghiệm');
  assert.deepEqual(xs('(x-1)^3(x+1)', -5, 5).map((x) => +x.toFixed(6)), [-1, 1], 'không đếm trùng');
  assert.deepEqual(xs('x^2(x-3)', -5, 5).map((x) => +x.toFixed(6)), [0, 3]);
});

test('K-30: fitAxes không vượt maxW / maxH', () => {
  const r = fitAxes({ x0: -200, x1: 200, y0: -200, y1: 200 });
  assert.ok(r.w <= 900 && r.h <= 620, `${r.w}×${r.h}`);
  assert.ok(r.view.ppu > 0);
  const s = fitAxes({ x0: -300, x1: 10, y0: -1, y1: 1 }, { maxW: 600, maxH: 400 });
  assert.ok(s.w <= 600 && s.h <= 400, `${s.w}×${s.h}`);
});

test('K-09: nghiệm vô tỉ ghi ±√3 hoặc ≈', () => {
  assert.equal(fmtCoord(Math.sqrt(3)), '√3');
  assert.equal(fmtCoord(-Math.sqrt(3)), '−√3');
  assert.equal(fmtCoord(2 * Math.sqrt(2)), '2√2');
  assert.equal(fmtCoord(1.5), '1,5');
  assert.equal(fmtCoord(-2), '−2');
  assert.equal(fmtCoord(0), '0');
  assert.equal(fmtCoord(1 / 3), '1/3');
  assert.equal(fmtCoord(-2 / 3), '−2/3');
  assert.equal(fmtCoord(Math.PI), '≈ 3,14');
  assert.equal(fmtCoord((1 + Math.sqrt(5)) / 2), '≈ 1,62');
});

test('K-09: nhãn tránh đường cong và trục', () => {
  // Chấm tại (300, 200); đường cong đi chéo lên bên phải qua chấm, trục Ox ngang qua chấm.
  const curve = [];
  for (let t = -150; t <= 150; t += 3) curve.push({ x: 300 + t, y: 200 - t });
  const spot = labelSpot({ px: 300, py: 200, tw: 80, th: 15 }, {
    placed: [], curves: curve, axes: { x: 100, y: 200 }, frame: { x: 0, y: 0, w: 600, h: 400 },
  });
  const bb = spot;
  const hitCurve = curve.some((p) => p.x >= bb.x - 2 && p.x <= bb.x + bb.w + 2 && p.y >= bb.y - 2 && p.y <= bb.y + bb.h + 2);
  assert.ok(!hitCurve, `nhãn ${JSON.stringify(bb)} đè đường cong`);
  assert.ok(!(bb.y < 200 && bb.y + bb.h > 200), 'nhãn đè trục Ox');
  assert.ok(bb.x >= 0 && bb.y >= 0 && bb.x + bb.w <= 600 && bb.y + bb.h <= 400);
});
