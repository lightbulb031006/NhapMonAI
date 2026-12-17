import assert from 'node:assert/strict';
import test from 'node:test';

import { isMath, layoutText } from '../../boards/static/boards/js/typeset.js';

// Đo giả: mỗi ký tự rộng 0,5 × cỡ; mực chữ cao 0,9 × cỡ (0,7 trên baseline, 0,2 dưới).
const measure = (t, size) => ({ width: t.length * size * 0.5, ascent: size * 0.7, descent: size * 0.2 });
const inkHeight = (size) => size * 0.9;

test('chiều cao mực chữ in bằng chiều cao nét viết tay (không phóng to)', () => {
  const box = { minX: 100, minY: 50, w: 400, h: 60 };
  const lay = layoutText(['Bài 1'], box, measure);
  assert.ok(Math.abs(inkHeight(lay.size) - 60) < 0.5);
  assert.equal(lay.x, 100);
  // mực chữ nằm đúng trong khung: đỉnh = minY, chân = maxY
  assert.ok(Math.abs(lay.baselines[0] - lay.size * 0.7 - 50) < 0.5);
});

test('nhiều dòng chia đều chiều cao', () => {
  const lay = layoutText(['a', 'b'], { minX: 0, minY: 0, w: 300, h: 120 }, measure);
  assert.ok(Math.abs(inkHeight(lay.size) - 60) < 0.5);
  assert.ok(lay.baselines[1] - lay.baselines[0] > 55);
});

test('không rộng hơn nét gốc quá 10%', () => {
  const text = 'Chứng minh rằng tam giác ABC cân';
  const lay = layoutText([text], { minX: 0, minY: 0, w: 200, h: 60 }, measure);
  assert.ok(measure(text, lay.size).width <= 200 * 1.1 + 1e-6);
});

test('khung rất thấp vẫn có cỡ tối thiểu đọc được', () => {
  assert.equal(layoutText(['x'], { minX: 0, minY: 0, w: 50, h: 4 }, measure).size, 12);
});

test('nhận biết công thức vs chữ thường', () => {
  assert.ok(isMath({ kind: 'function', expr: 'x^2' }));
  assert.ok(isMath({ kind: 'text', latex: '\\frac{1}{2}' }));
  assert.ok(!isMath({ kind: 'text', text: 'Bài 1', latex: 'Bài 1' }));
});

import * as ts from '../../boards/static/boards/js/typeset.js';

test('S4-13: chữ Việt có dấu (ổ, ử…) trong \\text{} ở mức ngoài cùng được tách ra khỏi công thức KaTeX', () => {
  assert.equal(typeof ts.splitVietText, 'function', 'typeset.js phải có splitVietText');
  const tex = 'S_{xq} = p\\cdot d \\approx 35{,}78\\ (\\text{cm}^2)\\ \\ (p\\ \\text{là nửa chu vi đáy})';
  const parts = ts.splitVietText(tex);
  // phần chữ Việt thành chữ thường, phần còn lại vẫn là công thức
  assert.deepEqual(parts.filter((p) => p.text !== undefined).map((p) => p.text), ['là nửa chu vi đáy']);
  assert.equal(parts.map((p) => p.tex ?? `\\text{${p.text}}`).join(''), tex, 'ghép lại phải đúng công thức cũ');
  for (const p of parts) if (p.tex !== undefined) assert.ok(!/[Ḁ-ỿ]/.test(p.tex), 'công thức không còn chữ ngoài bảng mã KaTeX');
  // \text{đáy}, \text{cm}: chữ KaTeX có số đo → giữ nguyên trong công thức
  assert.deepEqual(ts.splitVietText('S_{\\text{đáy}} = a^2'), [{ tex: 'S_{\\text{đáy}} = a^2' }]);
  // ở giữa công thức
  const mid = ts.splitVietText('S_{xq} = \\text{tổng diện tích các mặt bên} = 48');
  assert.deepEqual(mid, [{ tex: 'S_{xq} = ' }, { text: 'tổng diện tích các mặt bên' }, { tex: ' = 48' }]);
  // nằm trong ngoặc nhọn (chỉ số dưới) thì không tách được: giữ nguyên
  assert.deepEqual(ts.splitVietText('S_{\\text{tổng}}'), [{ tex: 'S_{\\text{tổng}}' }]);
});
