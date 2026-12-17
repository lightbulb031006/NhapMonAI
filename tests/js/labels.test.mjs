// Chạy: node --test tests/js/labels.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  angleDeg, angleTextSpots, arcRadius, bestSpot, boxesOverlap, circleHitsBox, fmtDeg, fmtLen,
  labelBox, labelSize, labelSpots, lengthTextSpots, placeLabels, pointInBox, segHitsBox, spotScore,
} from '../../boards/static/boards/js/labels.js';

test('labelSize: chữ dài hơn thì ô rộng hơn, cỡ chữ nhỏ thì ô nhỏ hơn', () => {
  const a = labelSize('A'), ab = labelSize('AB');
  assert.ok(ab.w > a.w);
  assert.ok(labelSize('A', 10).w < a.w);
  assert.ok(labelSize('').w > 0); // chữ rỗng vẫn có bề rộng tối thiểu
});

test('segHitsBox: đoạn cắt ô, đoạn ở ngoài, đoạn nằm trong', () => {
  const box = { x0: 0, x1: 10, y0: 0, y1: 10 };
  assert.equal(segHitsBox({ x: -5, y: 5 }, { x: 15, y: 5 }, box), true);
  assert.equal(segHitsBox({ x: -5, y: -5 }, { x: -1, y: -1 }, box), false);
  assert.equal(segHitsBox({ x: 2, y: 2 }, { x: 8, y: 8 }, box), true);
  assert.equal(segHitsBox({ x: -5, y: 20 }, { x: 15, y: 20 }, box), false);
  // đoạn đi chéo ngoài góc ô: khung bao chồng nhau nhưng đoạn không cắt ô
  assert.equal(segHitsBox({ x: -10, y: 5 }, { x: 5, y: -10 }, box), false);
});

test('circleHitsBox: chỉ đường viền mới tính là va chạm', () => {
  const box = { x0: -1, x1: 1, y0: -1, y1: 1 };
  assert.equal(circleHitsBox({ x: 0, y: 0 }, 50, box), false); // ô nằm sâu trong đường tròn
  assert.equal(circleHitsBox({ x: 0, y: 0 }, 1, box), true);
  assert.equal(circleHitsBox({ x: 100, y: 0 }, 5, box), false);
  assert.equal(circleHitsBox({ x: 10, y: 0 }, 9.5, box), true);
});

test('pointInBox / boxesOverlap', () => {
  const box = { x0: 0, x1: 10, y0: 0, y1: 10 };
  assert.equal(pointInBox({ x: 5, y: 5 }, box), true);
  assert.equal(pointInBox({ x: 12, y: 5 }, box), false);
  assert.equal(pointInBox({ x: 12, y: 5 }, box, 3), true);
  assert.equal(boxesOverlap(box, { x0: 9, x1: 20, y0: 9, y1: 20 }), true);
  assert.equal(boxesOverlap(box, { x0: 11, x1: 20, y0: 0, y1: 10 }), false);
});

test('labelSpots: chỗ đầu tiên là trên–phải kiểu SGK, có 33 chỗ', () => {
  const sp = labelSpots({ x: 100, y: 100 }, 'A');
  assert.equal(sp.length, 33);
  assert.ok(sp[0].x > 100 && sp[0].y < 100);
});

test('spotScore: ô đè nét vẽ bị trừ điểm, ô trống không bị trừ', () => {
  const seg = [[{ x: 0, y: 0 }, { x: 200, y: 0 }]];
  assert.ok(spotScore(labelBox('A', { x: 100, y: 0 }), { segs: seg }) >= 10); // đè nét + sát nét
  assert.equal(spotScore(labelBox('A', { x: 100, y: -60 }), { segs: seg }), 0);
  // chưa đè nét nhưng còn sát nét: chỉ bị điểm trừ mềm
  const soft = spotScore(labelBox('A', { x: 100, y: -14 }), { segs: seg });
  assert.ok(soft > 0 && soft < 3, `điểm trừ mềm bất thường: ${soft}`);
});

test('bestSpot: tên điểm ra ngoài góc, không chen vào trong hai cạnh', () => {
  // Đỉnh B(0,0) của góc vuông: một cạnh sang phải, một cạnh lên trên (y âm là lên) → tên phải ra phía ngoài góc.
  const obs = { segs: [[{ x: 0, y: 0 }, { x: 200, y: 0 }], [{ x: 0, y: 0 }, { x: 0, y: -200 }]], points: [{ x: 0, y: 0 }] };
  const b = bestSpot(labelSpots({ x: 0, y: 0 }, 'B'), 'B', obs, [], 20, { x: 0, y: 0 });
  assert.ok(b.score < 1, `còn va chạm: ${b.score}`);
  assert.ok(!(b.spot.x > 2 && b.spot.y < -2), `tên chen vào trong góc: ${JSON.stringify(b.spot)}`);
});

test('placeLabels: hai điểm rất gần nhau thì hai tên không đè nhau', () => {
  const items = [
    { key: 'p:A', text: 'A', at: { x: 100, y: 100 } },
    { key: 'p:B', text: 'B', at: { x: 108, y: 100 } },
  ];
  const { spots, boxes } = placeLabels(items, { points: items.map((i) => i.at) });
  assert.equal(spots.size, 2);
  assert.equal(boxesOverlap(boxes[0], boxes[1]), false);
});

test('placeLabels: bỏ qua nhãn rỗng, giữ đúng thứ tự ưu tiên', () => {
  const items = [
    { key: 'a', text: '', at: { x: 0, y: 0 } },
    { key: 'b', text: null, at: { x: 0, y: 0 } },
    { key: 'c', text: 'C', at: { x: 0, y: 0 } },
  ];
  const { spots } = placeLabels(items, {});
  assert.deepEqual([...spots.keys()], ['c']);
});

test('placeLabels: nhận danh sách chỗ cho sẵn (số đo góc, độ dài)', () => {
  const far = { x: 500, y: 500 };
  const { spots } = placeLabels([{ key: 'm', text: '40°', size: 16, spots: [{ x: 0, y: 0 }, far] }],
    { segs: [[{ x: -50, y: 0 }, { x: 50, y: 0 }]] });
  assert.deepEqual(spots.get('m'), far); // chỗ đầu đè nét vẽ nên chọn chỗ sau
});

test('fmtDeg / fmtLen: dấu phẩy thập phân, một chữ số, số nguyên thì gọn', () => {
  assert.equal(fmtDeg(36.87), '36,9°');
  assert.equal(fmtDeg(90), '90°');
  assert.equal(fmtLen(3.25), '3,3 cm');
  assert.equal(fmtLen(4), '4 cm');
  assert.equal(fmtLen(4, ''), '4');
});

test('angleDeg: góc vuông, góc bẹt, cạnh suy biến', () => {
  assert.equal(angleDeg({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }), 90);
  assert.equal(Math.round(angleDeg({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: -1, y: 0 })), 180);
  assert.equal(angleDeg({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }), 0);
  assert.ok(Math.abs(angleDeg({ x: 4, y: 0 }, { x: 0, y: 0 }, { x: 4, y: 3 }) - 36.8699) < 1e-3);
});

test('arcRadius: 1–3 cung đồng tâm, kẹp trong khoảng', () => {
  assert.equal(arcRadius(1), 22);
  assert.equal(arcRadius(3), 33);
  assert.equal(arcRadius(99), 33);
  assert.equal(arcRadius(0), 22);
});

test('angleTextSpots: số đo nằm trong góc, góc nhọn thì lùi xa đỉnh hơn', () => {
  const V = { x: 0, y: 0 };
  const wide = angleTextSpots(V, { x: 100, y: 0 }, { x: 0, y: 100 }, { text: '90°' })[0];
  assert.ok(wide.x > 0 && wide.y > 0, 'phải nằm trong góc (phía phân giác)');
  const narrow = angleTextSpots(V, { x: 100, y: 0 }, { x: 100, y: 12 }, { text: '7°' })[0];
  assert.ok(Math.hypot(narrow.x, narrow.y) > Math.hypot(wide.x, wide.y));
  const sp = angleTextSpots(V, { x: 100, y: 0 }, { x: 0, y: 100 }, { text: '90°' });
  assert.equal(sp.length, 3);
  assert.ok(Math.hypot(sp[2].x, sp[2].y) > Math.hypot(sp[0].x, sp[0].y));
});

test('lengthTextSpots: hai bên đoạn, cách đều đoạn', () => {
  const sp = lengthTextSpots({ x: 0, y: 0 }, { x: 100, y: 0 }, { text: '5 cm' });
  assert.equal(sp.length, 6);
  assert.ok(sp[0].x === 50 && sp[1].x === 50);
  assert.ok(sp[0].y * sp[1].y < 0, 'hai chỗ đầu phải ở hai phía của đoạn');
  assert.ok(Math.abs(sp[0].y) === Math.abs(sp[1].y));
});
