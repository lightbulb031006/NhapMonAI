// R2 – ẩn nét dựng sau khi vẽ xong (aids.js) + số đo đề cho đặt sát đúng đoạn (labels.js). Chạy: node --test tests/js/aids.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { AID_OPS, constructionSteps, measureAnchored } from '../../boards/static/boards/js/aids.js';
import { LESSONS, lessonSteps } from '../../boards/static/boards/js/lessons.js';
import { triangleSteps, TRI_CASES } from '../../boards/static/boards/js/triangle.js';
import { figureBounds, solveFigure } from '../../boards/static/boards/js/construct.js';
import { lengthTextSpots, placeLabels } from '../../boards/static/boards/js/labels.js';

const lesson = (ten) => lessonSteps(LESSONS.find((b) => b.ten === ten).id);
// Những gì còn vẽ khi nét dựng ẩn: bước không ẩn, không phải nét dựng.
const visibleCurves = (steps) => {
  const aids = constructionSteps(steps);
  return steps.filter((s) => !s.hidden && !aids.has(s)
    && ['line', 'parallel', 'perpendicular', 'perp_bisector', 'angle_bisector', 'tangent', 'circle', 'arc', 'angle_ray'].includes(s.op));
};

test('bài mẫu "Hình bình hành", "Tam giác đều", c.g.c: xong chỉ còn đỉnh, cạnh, kí hiệu', () => {
  for (const ten of ['Hình bình hành', 'Hình bình hành (dấu hiệu 1: các cạnh đối bằng nhau)', 'Tam giác đều',
    'Tam giác đều (ba góc 60°)', 'Hai tam giác bằng nhau (c.g.c)', 'Hai tam giác bằng nhau (c.c.c)',
    'Hình bình hành (định nghĩa: các cạnh đối song song)', 'Hình chữ nhật (định nghĩa: bốn góc vuông)']) {
    assert.deepEqual(visibleCurves(lesson(ten)).map((s) => s.id), [], ten);
  }
});

test('mọi cung compa và tia thước đo góc trong bài mẫu đều là nét dựng', () => {
  for (const b of LESSONS) {
    const aids = constructionSteps(b.steps);
    for (const s of b.steps) if (AID_OPS.has(s.op) && !s.hidden) assert.ok(aids.has(s), `${b.ten}: ${s.id}`);
  }
});

test('"Tam giác theo số đo" dựng từng bước: mọi trường hợp xong chỉ còn tam giác + số đo', () => {
  for (const G of TRI_CASES) {
    const { steps } = triangleSteps(G.k, G.def, undefined, { construct: true });
    assert.deepEqual(visibleCurves(steps).map((s) => s.id), [], G.k);
    assert.ok(constructionSteps(steps).size > 0, G.k);
  }
});

test('cờ construction ghi rõ thắng suy luận theo thao tác; dữ liệu cũ không cờ vẫn suy ra được', () => {
  const steps = [
    { op: 'point', id: 'A', at: [0, 0] }, { op: 'point', id: 'B', at: [4, 0] },
    { op: 'circle', id: 'c', center: 'A', radius: 3, construction: true }, // vòng tròn phụ AI đánh dấu
    { op: 'arc', id: 'k', center: 'B', radius: 3 }, // dữ liệu cũ: cung compa
    { op: 'arc', id: 'keep', center: 'B', radius: 2, construction: false },
    { op: 'line', id: 'd', through: ['A', 'B'] },
    { op: 'arc', id: 'h', center: 'B', radius: 1, hidden: true },
  ];
  assert.deepEqual([...constructionSteps(steps)].map((s) => s.id).sort(), ['c', 'k']);
});

test('khung hình bỏ nét dựng đang ẩn (hình gọn, không phình vì cung compa)', () => {
  const steps = lesson('Tam giác đều');
  const solved = solveFigure(steps);
  const full = figureBounds(solved), tight = figureBounds(solved, constructionSteps(steps));
  assert.ok(tight.maxY < full.maxY - 1e-6 || tight.minX > full.minX + 1e-6);
  assert.equal(figureBounds(solved, new Set()).maxY, full.maxY);
});

test('số đo "5 cm" chỉ hiện sát đoạn đang vẽ; không bám đoạn nào thì là số đo dùng để dựng', () => {
  const segs = [[{ x: 0, y: 0 }, { x: 200, y: 0 }], [{ x: 0, y: 0 }, { x: 0, y: 100 }]];
  assert.ok(measureAnchored({ x: 0, y: 0 }, { x: 200, y: 0 }, segs));
  assert.ok(measureAnchored({ x: 50, y: 0 }, { x: 120, y: 0 }, segs)); // một phần cạnh (vd. AD trên AB)
  assert.ok(!measureAnchored({ x: 0, y: 100 }, { x: 200, y: 0 }, segs)); // đoạn không vẽ → lơ lửng
  assert.ok(!measureAnchored(null, { x: 0, y: 0 }, segs));
});

test('chỗ ghi độ dài: thử phía ngoài hình trước (away = tâm hình)', () => {
  const A = { x: 0, y: 0 }, B = { x: 100, y: 0 }, center = { x: 50, y: 60 }; // tâm hình ở phía dưới (y bảng hướng xuống)
  const [first] = lengthTextSpots(A, B, { text: '5 cm', away: center });
  assert.ok(first.y < 0, 'chỗ đầu tiên ở phía trên, xa tâm hình');
  const [plain] = lengthTextSpots(B, A, { text: '5 cm', away: center });
  assert.ok(plain.y < 0, 'không phụ thuộc chiều đoạn');
});

test('K-37: tên đường có pad không đặt sát tên điểm đã đặt', () => {
  // Tên điểm B đặt trước; chỗ thứ nhất của tên đường "a" chạm sát (không đè) ô chữ B → có pad thì chọn chỗ khác.
  const items = [
    { key: 'p:B', text: 'B', spots: [{ x: 100, y: 100 }] },
    { key: 'c:0', text: 'a', spots: [{ x: 118, y: 100 }, { x: 60, y: 140 }], pad: 5 },
  ];
  const r = placeLabels(items, {});
  assert.deepEqual(r.spots.get('c:0'), { x: 60, y: 140 });
  const r0 = placeLabels(items.map((it) => ({ ...it, pad: 0 })), {});
  assert.deepEqual(r0.spots.get('c:0'), { x: 118, y: 100 }); // trước đây: dính chữ B
});
