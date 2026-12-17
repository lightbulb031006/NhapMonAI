// Chạy: node --test tests/js/locus.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { solveFigure } from '../../boards/static/boards/js/construct.js';
import { describeStep, displaySteps } from '../../boards/static/boards/js/replay.js';
import {
  addTracePoint, ancestors, dependsOn, drivePath, driverKind, pathParam, pathPoint, runParam, traceLocus, withDriver,
} from '../../boards/static/boards/js/locus.js';

// A cố định, M chạy trên đường tròn (O; 3), I là trung điểm AM.
const MID = [
  { id: 'O', op: 'point', at: [0, 0] },
  { id: 'A', op: 'point', at: [5, 1] },
  { id: '#c1', op: 'circle', center: 'O', radius: 3 },
  { id: 'M', op: 'on', of: '#c1', near: [0, 3] },
  { id: 'I', op: 'midpoint', of: ['A', 'M'] },
  { op: 'segment', of: ['A', 'M'] },
];

test('quỹ tích trung điểm AM khi M chạy trên đường tròn là một đường tròn (tâm trung điểm OA, bán kính R/2)', () => {
  const res = traceLocus(MID, { point: 'I', driver: 'M', samples: 120 });
  assert.ok(res && !res.constant);
  assert.equal(res.closed, true);
  assert.equal(res.lines.length, 1);
  const pts = res.lines[0];
  assert.ok(pts.length >= 100);
  const c = { x: 2.5, y: 0.5 };
  for (const q of pts) assert.ok(Math.abs(Math.hypot(q.x - c.x, q.y - c.y) - 1.5) < 1e-9);
  // Đi đủ một vòng: nét khép kín (điểm đầu ≈ điểm cuối) và bắt đầu từ vị trí hiện tại của M (I = trung điểm A(5,1), M(0,3)).
  assert.ok(Math.hypot(pts[0].x - pts.at(-1).x, pts[0].y - pts.at(-1).y) < 1e-9);
  assert.ok(Math.hypot(pts[0].x - 2.5, pts[0].y - 2) < 1e-9);
});

test('điểm chạy trên đoạn thẳng: quỹ tích trung điểm là đoạn song song, đủ hai đầu', () => {
  const steps = [
    { id: 'A', op: 'point', at: [0, 4] },
    { id: 'B', op: 'point', at: [-3, 0] },
    { id: 'C', op: 'point', at: [5, 0] },
    { op: 'polygon', of: ['A', 'B', 'C'] },
    { id: 'M', op: 'on', of: 'BC', near: [1, 0] },
    { id: 'I', op: 'midpoint', of: ['A', 'M'] },
  ];
  const res = traceLocus(steps, { point: 'I', driver: 'M', samples: 80 });
  assert.equal(res.closed, false);
  assert.equal(res.lines.length, 1);
  const pts = res.lines[0];
  for (const q of pts) assert.ok(Math.abs(q.y - 2) < 1e-9);
  const xs = pts.map((q) => q.x);
  assert.ok(Math.abs(Math.min(...xs) + 1.5) < 1e-9 && Math.abs(Math.max(...xs) - 2.5) < 1e-9);
  // Thứ tự liền mạch (từ đầu này sang đầu kia), không quay đầu giữa chừng.
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] > xs[i - 1]);
});

test('điểm tự do + đường đi (cặp điểm) và đường thẳng dài cắt theo khung', () => {
  const steps = [
    { id: 'A', op: 'point', at: [0, 0] },
    { id: 'B', op: 'point', at: [4, 0] },
    { id: 'P', op: 'point', at: [1, 3] },
    { id: 'G', op: 'centroid', of: ['A', 'B', 'P'] },
    { id: '#d1', op: 'line', through: ['A', 'B'] },
  ];
  assert.equal(driverKind(steps, 'P'), 'free');
  assert.equal(driverKind(steps, 'G'), null);
  // Đường đi là đường thẳng AB vô hạn → bị cắt theo khung hình (có lề), nên điểm chạy hữu hạn.
  const S = solveFigure(steps);
  const path = drivePath(S, steps, { driver: 'P', path: '#d1' });
  assert.equal(path.kind, 'seg');
  assert.ok(Math.abs(path.a.y) < 1e-12 && Math.abs(path.b.y) < 1e-12);
  assert.ok(Math.min(path.a.x, path.b.x) < 0 && Math.max(path.a.x, path.b.x) > 4);
  const r2 = traceLocus(steps, { point: 'G', driver: 'P', path: ['A', 'B'], samples: 40 });
  for (const q of r2.lines[0]) assert.ok(Math.abs(q.y) < 1e-9); // G = (A + B + P)/3 với P trên AB
});

test('điểm không phụ thuộc điểm chạy → không có quỹ tích; phụ thuộc đúng', () => {
  assert.equal(dependsOn(MID, 'I', 'M'), true);
  assert.equal(dependsOn(MID, 'A', 'M'), false);
  assert.ok(ancestors(MID, ['I']).has('#c1'));
  const res = traceLocus(MID, { point: 'A', driver: 'M' });
  assert.equal(res.constant, true);
  assert.equal(res.lines.length, 0);
  // Điểm dựng từ điểm khác (trung điểm) không cho chạy được.
  assert.equal(traceLocus(MID, { point: 'M', driver: 'I' }), null);
});

test('giao điểm tạm biến mất thì ngắt nét, không nối ngang', () => {
  // M chạy trên đoạn dài; giao của đường tròn (M; 2) với trục hoành chỉ có khi |My| ≤ 2.
  const steps = [
    { id: 'A', op: 'point', at: [0, -5] },
    { id: 'B', op: 'point', at: [0, 5] },
    { id: 'M', op: 'on', of: 'AB', near: [0, -5] },
    { id: 'X', op: 'point', at: [-10, 0] },
    { id: 'Y', op: 'point', at: [10, 0] },
    { id: '#d', op: 'line', through: ['X', 'Y'] },
    { id: '#c', op: 'circle', center: 'M', radius: 2 },
    { id: 'P', op: 'intersect', of: ['#d', '#c'], near: [2, 0] },
  ];
  const res = traceLocus(steps, { point: 'P', driver: 'M', samples: 200 });
  assert.equal(res.lines.length, 1);
  // Bước locus đã lưu vẫn vẽ được khi P đang tạm biến mất (M ở (0, −5)).
  const S = solveFigure([...steps, { op: 'locus', point: 'P', driver: 'M' }]);
  assert.ok(S.missing.has('P'));
  assert.equal(S.draws.at(-1).op, 'locus');
  for (const q of res.lines[0]) assert.ok(Math.abs(q.y) < 1e-9 && q.x >= -1e-9 && q.x <= 2 + 1e-9);
});

test('đường đi, tham số và đặt điểm chạy', () => {
  const S = solveFigure(MID);
  const path = drivePath(S, MID, { driver: 'M' });
  assert.equal(path.kind, 'circle');
  const q = pathPoint(path, 0.25);
  assert.ok(Math.abs(q.x) < 1e-12 && Math.abs(q.y - 3) < 1e-12);
  assert.ok(Math.abs(pathParam(path, { x: 0, y: -7 }) - 0.75) < 1e-12);
  const moved = withDriver(MID, 'M', { x: 3, y: 0 });
  assert.deepEqual(moved[3].near, [3, 0]);
  assert.deepEqual(MID[3].near, [0, 3]); // không sửa mảng gốc
});

test('tham số khi cho chạy: đi rồi về, vòng tròn, một lượt', () => {
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
  close(runParam('bounce', false, 0.5, 1, 2).u, 1);
  close(runParam('bounce', false, 0.5, 2, 2).u, 0.5);
  close(runParam('bounce', false, 0.5, 3, 2).u, 0);
  close(runParam('loop', false, 0.5, 1.5, 2).u, 0.25);
  const o1 = runParam('once', false, 0.25, 1, 2);
  close(o1.u, 0.75); assert.equal(o1.done, false);
  assert.equal(runParam('once', false, 0.25, 1.5, 2).done, true);
  close(runParam('once', false, 1, 0.5, 2).u, 0.75); // đứng ở cuối → chạy ngược lại
  close(runParam('loop', true, 0.9, 1, 5).u, 0.1);
  const c1 = runParam('once', true, 0.5, 5, 5);
  close(c1.u, 0.5); assert.equal(c1.done, true);
  close(runParam('bounce', true, 0, 7.5, 5).u, 0.5);
});

test('bước locus: giải được, có chú thích khi phát lại, thành một bước hiển thị riêng', () => {
  const steps = [...MID, { op: 'locus', point: 'I', driver: 'M', samples: 60 }];
  const S = solveFigure(steps);
  assert.deepEqual(S.errors, []);
  assert.equal(S.draws.at(-1).op, 'locus');
  assert.equal(describeStep(steps.at(-1), steps), 'Vẽ quỹ tích của điểm I khi điểm M chạy trên đường tròn (O)');
  const free = { op: 'locus', point: 'I', driver: 'A', path: ['O', 'M'] };
  assert.equal(describeStep(free, steps), 'Vẽ quỹ tích của điểm I khi điểm A chạy trên đoạn thẳng OM');
  assert.equal(displaySteps(steps).at(-1).raw[0].op, 'locus');
  // Thiếu điểm → lỗi bước, không làm hỏng các bước khác.
  assert.equal(solveFigure([...MID, { op: 'locus', point: 'Z', driver: 'M' }]).errors.length, 1);
});

test('vết: bỏ điểm trùng, ngắt khi biến mất hoặc nhảy xa', () => {
  const tr = [];
  addTracePoint(tr, { x: 0, y: 0 }, 0.1);
  addTracePoint(tr, { x: 0.05, y: 0 }, 0.1); // quá gần → bỏ
  addTracePoint(tr, { x: 1, y: 0 }, 0.1);
  addTracePoint(tr, null);
  addTracePoint(tr, { x: 2, y: 0 }, 0.1);
  addTracePoint(tr, { x: 50, y: 0 }, 0.1, 10);
  assert.deepEqual(tr.map((l) => l.length), [2, 1, 1]);
});

// ---------------------------------------------------------------- Đợt sửa lỗi S1
import * as s1Locus from '../../boards/static/boards/js/locus.js';

test('S1-2: cho điểm chạy không đổi `steps` (vị trí tạm nằm ngoài dữ liệu)', () => {
  assert.equal(typeof s1Locus.solveDriven, 'function', 'locus.js phải có solveDriven');
  const steps = JSON.parse(JSON.stringify(MID));
  const before = JSON.stringify(steps);
  const drv = steps.find((s) => s.id === 'M');
  const solved = solveFigure(steps);
  const path = drivePath(solved, steps, { driver: 'M' }, null);
  for (const u of [0, 0.25, 0.5, 0.9]) {
    const q = pathPoint(path, u);
    const S = s1Locus.solveDriven(steps, 'M', [q.x, q.y]);
    const g = S.objs.get('M');
    assert.ok(Math.hypot(g.x - q.x, g.y - q.y) < 1e-9, 'điểm chạy phải ở vị trí tạm');
    assert.equal(g.step, drv, 'bước của điểm chạy vẫn là bước gốc (chọn, ẩn, phát lại theo tham chiếu)');
  }
  assert.equal(JSON.stringify(steps), before, 'dữ liệu hình bị đổi khi chạy');
  // không có vị trí tạm → giải như thường
  assert.equal(JSON.stringify(s1Locus.solveDriven(steps, 'M', null).objs.get('M').step), JSON.stringify(drv));
});

test('S4-1: khóa bộ nhớ đệm quỹ tích chỉ đổi khi các bước quỹ tích dùng thay đổi', () => {
  assert.equal(typeof s1Locus.locusKey, 'function', 'locus.js phải có locusKey');
  const spec = { op: 'locus', point: 'I', driver: 'M', samples: 60 };
  const steps = [...JSON.parse(JSON.stringify(MID)), { id: 'P', op: 'point', at: [-4, -3] }, spec];
  const k0 = s1Locus.locusKey(steps, spec);
  // kéo điểm P không liên quan → khóa giữ nguyên (không lấy mẫu lại ~180 lần giải)
  steps.find((s) => s.id === 'P').at = [-2, 1];
  assert.equal(s1Locus.locusKey(steps, spec), k0);
  // kéo A (I là trung điểm AM) → khóa đổi
  steps.find((s) => s.id === 'A').at = [6, 1];
  const k1 = s1Locus.locusKey(steps, spec);
  assert.notEqual(k1, k0);
  // đổi số mẫu của chính bước quỹ tích → khóa đổi
  spec.samples = 90;
  assert.notEqual(s1Locus.locusKey(steps, spec), k1);
  // đường đi riêng của điểm tự do (path) cũng tính vào
  const free = { op: 'locus', point: 'I', driver: 'A', path: ['O', 'P'] };
  const kf = s1Locus.locusKey(steps, free);
  steps.find((s) => s.id === 'P').at = [-3, 2];
  assert.notEqual(s1Locus.locusKey(steps, free), kf);
});
