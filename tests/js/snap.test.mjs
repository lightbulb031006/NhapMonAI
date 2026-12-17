// Chạy: node --test tests/js/snap.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DETACH_R, GRID_R, SNAP_R, canAttach, curveName, dependents, directionGuide, gridPoint,
  intersectionsNear, nearestOn, nearlyParallel, pairIntersect, rayHits, snapAlong, snapPoint, stepRefs,
} from '../../boards/static/boards/js/snap.js';
import { dist } from '../../boards/static/boards/js/geom.js';
import { solveFigure } from '../../boards/static/boards/js/construct.js';

// Sân mẫu: tam giác ABC (toạ độ bảng, y hướng xuống) + đường tròn tâm O.
const P = (key, name, x, y, extra = {}) => ({ key, name, at: { x, y }, figId: 'f1', drag: true, ...extra });
const SEG = (key, a, b, name) => ({ key, figId: 'f1', kind: 'seg', a, b, name, ref: { step: key } });
const CIR = (key, c, r, name) => ({ key, figId: 'f1', kind: 'circle', c, r, name, ref: { step: key } });

function triScene(grid = 0) {
  const A = { x: 100, y: 100 }, B = { x: 100, y: 300 }, C = { x: 400, y: 300 };
  return {
    grid,
    points: [P('f1:A', 'A', A.x, A.y), P('f1:B', 'B', B.x, B.y), P('f1:C', 'C', C.x, C.y)],
    curves: [SEG('f1:AB', A, B, 'AB'), SEG('f1:BC', B, C, 'BC'), SEG('f1:CA', C, A, 'CA')],
  };
}

test('nearestOn: trên đoạn và trên đường tròn', () => {
  const s = SEG('s', { x: 0, y: 0 }, { x: 100, y: 0 }, 'AB');
  const n = nearestOn(s, { x: 40, y: 20 });
  assert.ok(dist(n.at, { x: 40, y: 0 }) < 1e-9);
  assert.equal(n.inside, true);
  assert.equal(nearestOn(s, { x: 180, y: 0 }).inside, false); // ngoài đoạn
  const c = CIR('c', { x: 0, y: 0 }, 50, '(O)');
  assert.ok(dist(nearestOn(c, { x: 80, y: 0 }).at, { x: 50, y: 0 }) < 1e-9);
});

test('pairIntersect: đoạn–đoạn, đoạn–đường tròn, đường tròn–đường tròn', () => {
  const h = SEG('h', { x: 0, y: 50 }, { x: 100, y: 50 }, 'h');
  const v = SEG('v', { x: 40, y: 0 }, { x: 40, y: 100 }, 'v');
  const x1 = pairIntersect(h, v);
  assert.equal(x1.length, 1);
  assert.ok(dist(x1[0], { x: 40, y: 50 }) < 1e-6);
  // Hai đoạn không chạm nhau (giao của đường THẲNG nằm ngoài phần vẽ ra) → không tính.
  assert.equal(pairIntersect(h, SEG('v2', { x: 200, y: 0 }, { x: 200, y: 100 })).length, 0);
  const c = CIR('c', { x: 40, y: 50 }, 20, '(O)');
  assert.equal(pairIntersect(h, c).length, 2);
  assert.equal(pairIntersect(c, CIR('c2', { x: 70, y: 50 }, 20)).length, 2);
  assert.equal(pairIntersect(c, CIR('c3', { x: 500, y: 50 }, 20)).length, 0);
});

test('snapPoint: ưu tiên điểm có sẵn rồi mới tới đường', () => {
  const sc = triScene();
  const a = snapPoint({ x: 104, y: 97 }, sc);
  assert.equal(a.kind, 'point');
  assert.equal(a.point.name, 'A');
  const on = snapPoint({ x: 250, y: 306 }, sc); // sát cạnh BC
  assert.equal(on.kind, 'on');
  assert.equal(on.curve.name, 'BC');
  assert.ok(Math.abs(on.at.y - 300) < 1e-6);
  assert.equal(snapPoint({ x: 600, y: 600 }, sc).kind, 'free');
});

test('snapPoint: giao điểm hai đường chưa có điểm được ưu tiên trước điểm trên đường', () => {
  const sc = triScene();
  // đường cao từ A xuống BC và đường trung bình: lấy một đường thẳng cắt BC ở (250, 300)
  sc.curves.push(SEG('f1:d', { x: 250, y: 150 }, { x: 250, y: 360 }, 'd'));
  const hit = snapPoint({ x: 252, y: 297 }, sc);
  assert.equal(hit.kind, 'intersect');
  assert.ok(dist(hit.at, { x: 250, y: 300 }) < 1e-6);
  assert.deepEqual(hit.curves.map((c) => c.name).sort(), ['BC', 'd']);
  // Đã có điểm H đặt ở giao điểm → không gợi ý giao điểm nữa, trả về chính điểm H.
  sc.points.push(P('f1:H', 'H', 250, 300));
  assert.equal(snapPoint({ x: 252, y: 297 }, sc).kind, 'point');
});

test('snapPoint: bắt giao ô lưới khi nền ô li, tắt được', () => {
  const sc = triScene(28);
  const g = snapPoint({ x: 557, y: 614 }, sc);
  assert.equal(g.kind, 'grid');
  assert.deepEqual(g.at, { x: 560, y: 616 });
  assert.equal(snapPoint({ x: 557, y: 614 }, sc, { grid: false }).kind, 'free');
  assert.equal(snapPoint({ x: 574, y: 630 }, sc).kind, 'free'); // giữa ô: xa hơn ngưỡng
  assert.ok(GRID_R < SNAP_R);
  assert.equal(gridPoint({ x: 10, y: 10 }, 0), null);
});

test('intersectionsNear: không lấy giao của hai hình khác nhau', () => {
  const sc = triScene();
  sc.curves.push({ ...SEG('f2:d', { x: 250, y: 150 }, { x: 250, y: 360 }, 'd'), figId: 'f2' });
  assert.equal(intersectionsNear({ x: 250, y: 300 }, sc, 40).length, 0);
});

test('directionGuide: hút vuông góc và song song với cạnh có sẵn', () => {
  // Tam giác thường (không có cạnh nào thẳng đứng): kéo từ A gần như thẳng đứng xuống → đường cao AH
  const A = { x: 140, y: 100 }, B = { x: 100, y: 300 }, C = { x: 400, y: 300 };
  const sc = {
    grid: 0,
    points: [P('f1:A', 'A', A.x, A.y), P('f1:B', 'B', B.x, B.y), P('f1:C', 'C', C.x, C.y)],
    curves: [SEG('f1:AB', A, B, 'AB'), SEG('f1:BC', B, C, 'BC'), SEG('f1:CA', C, A, 'CA')],
  };
  const g = directionGuide(A, { x: 144, y: 260 }, sc);
  assert.equal(g.kind, 'perp');
  assert.equal(g.curve.name, 'BC');
  assert.ok(Math.abs(g.at.x - 140) < 1e-6, 'điểm cuối được chiếu về đúng hướng gợi ý');
  assert.match(g.label, /Vuông góc với BC/);
  // Kéo từ một điểm ngoài hình theo hướng gần ngang, sân chỉ có cạnh BC → song song với BC
  const only = { grid: 0, points: [], curves: [SEG('f1:BC', { x: 100, y: 300 }, { x: 400, y: 300 }, 'BC')] };
  const g2 = directionGuide({ x: 150, y: 500 }, { x: 350, y: 494 }, only);
  assert.ok(g2 && g2.kind === 'parallel', 'phải gợi ý song song');
  assert.match(g2.label, /Song song với BC/);
  // Điểm đầu nằm TRÊN cạnh thì không gợi ý song song với chính cạnh đó (chỉ vuông góc)
  const g3 = directionGuide({ x: 250, y: 300 }, { x: 420, y: 296 }, only);
  assert.equal(g3, null);
  // Lệch nhiều thì không gợi ý
  assert.equal(directionGuide(A, { x: 220, y: 250 }, sc), null);
  // Nét quá ngắn thì chưa gợi ý
  assert.equal(directionGuide(A, { x: 104, y: 112 }, sc), null);
});

test('directionGuide: kéo dọc một cạnh đã có thì KHÔNG gợi ý vuông góc / song song', () => {
  // Tam giác vuông tại B: kéo từ B dọc cạnh BA. BA ⟂ BC nên dễ bị nhận là "vuông góc với BC",
  // dựng kiểu đó sẽ cho hai đường trùng nhau (không có giao điểm) → phải bỏ gợi ý.
  const sc = triScene();
  assert.equal(directionGuide({ x: 100, y: 300 }, { x: 102, y: 140 }, sc), null);
  // Kéo dọc cạnh BC cũng vậy
  assert.equal(directionGuide({ x: 100, y: 300 }, { x: 330, y: 303 }, sc), null);
});

test('nearlyParallel: chặn việc lấy giao điểm của hai đường song song', () => {
  const bc = SEG('bc', { x: 100, y: 300 }, { x: 400, y: 300 }, 'BC');
  assert.equal(nearlyParallel({ x: 1, y: 0 }, bc), true);
  assert.equal(nearlyParallel({ x: -1, y: 0.01 }, bc), true);
  assert.equal(nearlyParallel({ x: 0, y: 1 }, bc), false);
  assert.equal(nearlyParallel({ x: 1, y: 0 }, CIR('c', { x: 0, y: 0 }, 5)), false);
});

test('directionGuide: phân giác góc tại điểm đầu', () => {
  const sc = triScene();
  // Tại B: tia BA hướng lên (−90°), tia BC hướng phải (0°) → phân giác −45°
  const g = directionGuide({ x: 100, y: 300 }, { x: 240, y: 158 }, sc, { vertexName: 'B' });
  assert.equal(g.kind, 'bisector');
  assert.equal(g.label, 'Phân giác góc ABC');
  assert.ok(Math.abs(g.dir.x - Math.SQRT1_2) < 1e-6 && Math.abs(g.dir.y + Math.SQRT1_2) < 1e-6);
});

test('rayHits + snapAlong: kéo dài đoạn gặp đường khác', () => {
  const sc = triScene();
  sc.curves.push(SEG('f1:d', { x: 250, y: 60 }, { x: 250, y: 400 }, 'd'));
  // Kéo dài AC (A(100,100) → C(400,300)) : hướng (3, 2)/√13
  const hits = rayHits({ x: 100, y: 100 }, { x: 3, y: 2 }, sc, { exclude: ['f1:A'] });
  assert.ok(hits.length >= 2);
  assert.ok(hits.some((h) => h.point && h.point.name === 'C'));
  assert.ok(hits.some((h) => h.curve && h.curve.name === 'd'));
  const dTarget = dist({ x: 100, y: 100 }, { x: 250, y: 200 });
  const snapped = snapAlong(hits, dTarget + 5);
  assert.ok(snapped.curve && snapped.curve.name === 'd');
  assert.equal(snapAlong(hits, 10, 4), null);
});

test('stepRefs / dependents / canAttach: không tạo vòng phụ thuộc', () => {
  const steps = [
    { op: 'point', id: 'A', at: [0, 0] },
    { op: 'point', id: 'B', at: [4, 0] },
    { op: 'line', id: 'd', through: ['A', 'B'] },
    { op: 'point', id: 'M', at: [1, 2] },
    { op: 'perpendicular', id: 'p', through: 'M', to: 'd' },
    { op: 'intersect', id: 'H', of: ['p', 'd'] },
  ];
  assert.deepEqual(stepRefs(steps[2]).sort(), ['A', 'B']);
  assert.deepEqual(stepRefs({ op: 'foot', id: 'K', from: 'M', to: 'AB' }).sort(), ['A', 'AB', 'B', 'M']);
  assert.deepEqual([...dependents(steps, 'M')].sort(), ['H', 'M', 'p']);
  assert.equal(canAttach(steps, 'M', ['d']), true); // M nằm trên d: được
  assert.equal(canAttach(steps, 'M', ['p']), false); // p lại dựng từ M: vòng
  assert.equal(canAttach(steps, 'A', ['d']), false);
});

// Các bước mà main.js ghi vào figure sau khi bắt điểm phải giải lại được (đúng cú pháp construct.js).
test('quan hệ ghi vào hình: perpendicular + intersect = chân đường vuông góc', () => {
  const steps = [
    { op: 'point', id: 'A', at: [1, 3] }, { op: 'point', id: 'B', at: [0, 0] }, { op: 'point', id: 'C', at: [4, 0] },
    { op: 'polygon', of: ['A', 'B', 'C'] },
    { op: 'line', id: '#d1', through: ['B', 'C'], hidden: true, show: 'segment' },
    { op: 'perpendicular', id: '#p1', through: 'A', to: '#d1', hidden: true },
    { op: 'intersect', id: 'H', of: ['#p1', '#d1'], near: [1, 0] },
    { op: 'segment', of: ['A', 'H'] },
  ];
  const { objs, errors } = solveFigure(steps);
  assert.deepEqual(errors, []);
  const H = objs.get('H');
  assert.ok(Math.abs(H.x - 1) < 1e-9 && Math.abs(H.y) < 1e-9, `H = (${H.x}, ${H.y})`);
});

test('quan hệ ghi vào hình: điểm `on` cạnh bị giữ trong cạnh, phân giác dựng được', () => {
  const steps = [
    { op: 'point', id: 'A', at: [0, 3] }, { op: 'point', id: 'B', at: [0, 0] }, { op: 'point', id: 'C', at: [4, 0] },
    { op: 'polygon', of: ['A', 'B', 'C'] },
    { op: 'line', id: '#d1', through: ['B', 'C'], hidden: true, show: 'segment' },
    { op: 'on', id: 'M', of: '#d1', near: [9, 0] }, // kéo ra ngoài cạnh → bị giữ ở đầu mút C
    { op: 'angle_bisector', id: '#b1', of: ['B', 'A', 'C'], hidden: true },
    { op: 'intersect', id: 'K', of: ['#b1', '#d1'], near: [1, 0] },
  ];
  const { objs, errors } = solveFigure(steps);
  assert.deepEqual(errors, []);
  assert.ok(Math.abs(objs.get('M').x - 4) < 1e-9);
  const K = objs.get('K');
  assert.ok(K.y === 0 && K.x > 0 && K.x < 4, `K = (${K.x}, ${K.y})`);
});

test('hằng số ngưỡng hợp lí cho ngón tay', () => {
  assert.ok(SNAP_R >= 16);
  assert.ok(DETACH_R >= 30);
  assert.equal(curveName(CIR('c', { x: 0, y: 0 }, 5)), 'đường tròn');
  assert.equal(curveName(SEG('s', { x: 0, y: 0 }, { x: 1, y: 0 }, 'AB')), 'AB');
});

// ---------------------------------------------------------------- Đợt sửa lỗi S1
test('S1-11: kéo điểm gần điểm khác (avoidPoints) — không hút vào điểm có sẵn', () => {
  const sc = triScene();
  const p = { x: 108, y: 296 }; // sát B
  assert.equal(snapPoint(p, sc).kind, 'point'); // công cụ Đoạn thẳng vẫn bắt vào điểm như cũ
  const s = snapPoint(p, sc, { avoidPoints: true });
  assert.equal(s.kind, 'free', `không được hút vào ${s.point?.name || s.kind}`);
  assert.ok(dist(s.at, p) < 1e-9);
  // xa các điểm: vẫn hút vào đường như cũ
  assert.equal(snapPoint({ x: 250, y: 306 }, sc, { avoidPoints: true }).kind, 'on');
});
