// Chạy: node --test tests/js/regions.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { findRegion, inFill } from '../../boards/static/boards/js/regions.js';

const pt = (id, x, y) => ({ id, x, y });
const seg = (p, q) => ({ a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y }, ref: { pair: [p.id, q.id] } });
const poly = (...ps) => ps.map((p, i) => seg(p, ps[(i + 1) % ps.length]));
const ids = (res) => res.ring.map((v) => v.id || '?').sort().join('');

const A = pt('A', 1, 4), B = pt('B', 0, 0), C = pt('C', 6, 0), H = pt('H', 1, 0);

test('tam giác có đường cao: chạm mỗi bên ra đúng tam giác con', () => {
  const scene = { segs: [...poly(A, B, C), seg(A, H)], circles: [], points: [A, B, C, H] };
  const left = findRegion(scene, { x: 0.7, y: 1 });
  assert.equal(left.kind, 'poly');
  assert.equal(ids(left), 'ABH');
  const right = findRegion(scene, { x: 3, y: 1 });
  assert.equal(ids(right), 'ACH');
  // đỉnh theo chiều ngược kim đồng hồ, diện tích đúng
  assert.ok(Math.abs(right.area - (5 * 4) / 2) < 1e-9);
});

test('tứ giác có hai đường chéo: miền nhỏ có đỉnh là giao điểm chưa đặt tên', () => {
  const Q = [pt('A', 0, 0), pt('B', 4, 0), pt('C', 4, 3), pt('D', 0, 3)];
  const scene = { segs: [...poly(...Q), seg(Q[0], Q[2]), seg(Q[1], Q[3])], circles: [], points: Q };
  const r = findRegion(scene, { x: 2, y: 0.4 }); // tam giác dưới: A, B, giao điểm
  assert.equal(r.kind, 'poly');
  assert.equal(r.ring.length, 3);
  assert.equal(ids(r), '?AB');
  const x = r.ring.find((v) => !v.id);
  assert.ok(Math.abs(x.x - 2) < 1e-9 && Math.abs(x.y - 1.5) < 1e-9);
  assert.equal(x.segs.length, 2); // hai đường chéo đi qua → dựng được giao điểm
});

test('chạm ngoài hình hoặc miền hở → không tô', () => {
  const scene = { segs: [...poly(A, B, C)], circles: [], points: [A, B, C] };
  assert.equal(findRegion(scene, { x: 10, y: 10 }).error, 'open');
  const vShape = { segs: [seg(B, A), seg(A, C)], circles: [], points: [A, B, C] };
  assert.equal(findRegion(vShape, { x: 2, y: 2 }).error, 'open');
});

test('hình tròn: chạm trong hình tròn → tô cả hình tròn; có dây cung chia ra → chưa tô được', () => {
  const O = pt('O', 0, 0);
  const circ = { id: 'c', c: { x: 0, y: 0 }, r: 3 };
  assert.deepEqual(findRegion({ segs: [], circles: [circ], points: [O] }, { x: 1, y: 1 }).kind, 'circle');
  // Bán kính OA không chia hình tròn → vẫn tô cả hình tròn.
  const Ar = pt('A', 3, 0);
  assert.equal(findRegion({ segs: [seg(O, Ar)], circles: [circ], points: [O, Ar] }, { x: -1, y: 1 }).kind, 'circle');
  // Tam giác nội tiếp: chạm trong tam giác → tam giác; chạm phần viên phân → 'mixed'.
  const P1 = pt('P', 3, 0), P2 = pt('Q', -1.5, 2.598076211353316), P3 = pt('R', -1.5, -2.598076211353316);
  const scene = { segs: poly(P1, P2, P3), circles: [circ], points: [P1, P2, P3] };
  assert.equal(findRegion(scene, { x: 0, y: 0 }).kind, 'poly');
  assert.equal(findRegion(scene, { x: 2.5, y: 1 }).error, 'mixed');
});

test('đường tròn nội tiếp: chạm giữa tam giác và đường tròn → tam giác chừa hình tròn', () => {
  // Tam giác vuông cạnh 3-4-5 có r = 1, tâm (1, 1).
  const T = [pt('A', 0, 0), pt('B', 4, 0), pt('C', 0, 3)];
  const scene = { segs: poly(...T), circles: [{ id: 'i', c: { x: 1, y: 1 }, r: 1 }], points: T };
  const r = findRegion(scene, { x: 2.6, y: 0.3 });
  assert.equal(r.kind, 'poly');
  assert.deepEqual(r.holes, [{ kind: 'circle', id: 'i' }]);
  assert.equal(findRegion(scene, { x: 1, y: 1 }).kind, 'circle');
  // inFill: điểm trong lỗ không thuộc miền đã tô
  const shape = { ring: T }, holes = [{ c: { x: 1, y: 1 }, r: 1 }];
  assert.equal(inFill({ x: 2.6, y: 0.3 }, shape, holes), true);
  assert.equal(inFill({ x: 1, y: 1 }, shape, holes), false);
});
