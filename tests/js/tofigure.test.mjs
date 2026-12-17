// Chạy: node --test tests/js/tofigure.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { FIG_K, canConvert, endPoint, toFigure } from '../../boards/static/boards/js/tofigure.js';
import { analyzeQuad, analyzeTriangle, computeMarks, defaultAt, orderVertices, regularize } from '../../boards/static/boards/js/beautify.js';
import { solveFigure } from '../../boards/static/boards/js/construct.js';
import { DEG, angleAt, dist } from '../../boards/static/boards/js/geom.js';

// ---- tiện ích: tạo đối tượng polygon y như makePolygon trong main.js (toạ độ bảng, y hướng xuống)
let seq = 0;
function poly(rawPts, variant, at, labels) {
  const pts = orderVertices(rawPts);
  const kind = pts.length === 3 ? 'triangle' : pts.length === 4 ? 'quad' : 'polygon';
  const an = kind === 'triangle' ? analyzeTriangle(pts) : analyzeQuad(pts);
  const v = variant ?? an.suggest.variant;
  const a = variant ? (at ?? defaultAt(pts, v)) : an.suggest.at;
  return {
    id: `p${seq++}`, type: 'polygon', kind, color: '#000', raw: pts, variant: v, at: a,
    detected: an.detected, pts: regularize(pts, v, a), labels: labels || ['A', 'B', 'C', 'D'].slice(0, pts.length),
  };
}
// Hình đã chuyển: trả hàm tra điểm theo tên (toạ độ bảng) để so với hình gốc.
function boardPoints(res) {
  const { objs, errors } = solveFigure(res.steps);
  assert.deepEqual(errors, [], `bước dựng lỗi: ${errors.join('; ')}`);
  const { x0, y0, k } = res.view;
  const out = new Map();
  for (const [id, g] of objs) if (g.kind === 'point') out.set(id, { x: x0 + k * g.x, y: y0 - k * g.y });
  return out;
}
function samePlace(o, res) {
  const P = boardPoints(res);
  o.pts.forEach((p, i) => {
    const q = P.get(o.labels[i]);
    assert.ok(q, `thiếu điểm ${o.labels[i]}`);
    assert.ok(dist(p, q) < 0.5, `${o.labels[i]} lệch ${dist(p, q).toFixed(3)} px`);
  });
  return P;
}
const opsOf = (res) => res.steps.map((s) => s.op);
const stepOf = (res, id) => res.steps.find((s) => s.id === id);
// Dời một điểm kéo được rồi giải lại (giống dragFigurePoint trong main.js).
function dragTo(res, id, mathPt) {
  const steps = JSON.parse(JSON.stringify(res.steps));
  const s = steps.find((x) => x.id === id);
  assert.ok(s && (s.op === 'point' || s.op === 'on'), `${id} không kéo được`);
  if (s.op === 'point') s.at = mathPt; else s.near = mathPt;
  const { objs, errors } = solveFigure(steps);
  assert.deepEqual(errors, []);
  return objs;
}
const ang = (objs, a, b, c) => angleAt(objs.get(a), objs.get(b), objs.get(c)) / DEG;
const seg = (objs, a, b) => dist(objs.get(a), objs.get(b));

// ---------------------------------------------------------------- khung và vị trí
test('view dùng k = 40 px và hình mới trùng vị trí hình cũ', () => {
  const o = poly([{ x: 300, y: 120 }, { x: 180, y: 360 }, { x: 460, y: 352 }], 'scalene');
  const res = toFigure([o]);
  assert.equal(res.view.k, FIG_K);
  samePlace(o, res);
  assert.deepEqual(opsOf(res), ['point', 'point', 'point', 'polygon']);
});

test('không chuyển elip, nét mực, polyline, chữ viết', () => {
  for (const o of [{ type: 'circle', mode: 'ellipse' }, { type: 'ink' }, { type: 'polyline' }, { type: 'writing' }]) {
    assert.equal(canConvert(o), false);
  }
  assert.equal(toFigure([{ type: 'ink', pts: [] }]), null);
});

// ---------------------------------------------------------------- tam giác
test('tam giác vuông tại A: C là điểm on đường vuông góc, kéo C vẫn vuông', () => {
  const o = poly([{ x: 200, y: 140 }, { x: 200, y: 380 }, { x: 440, y: 380 }], 'right', 0, ['A', 'B', 'C']);
  const res = toFigure([o]);
  samePlace(o, res);
  assert.equal(stepOf(res, 'C').op, 'on');
  assert.ok(res.steps.some((s) => s.op === 'perpendicular' && s.hidden));
  const moved = dragTo(res, 'C', [7, 9]); // kéo C đi xa: vẫn phải vuông tại A
  assert.ok(Math.abs(ang(moved, 'B', 'A', 'C') - 90) < 1e-6);
});

test('tam giác cân tại A: A on trung trực BC, kéo A vẫn cân', () => {
  const o = poly([{ x: 300, y: 120 }, { x: 190, y: 360 }, { x: 410, y: 360 }], 'isosceles', 0, ['A', 'B', 'C']);
  const res = toFigure([o]);
  samePlace(o, res);
  assert.equal(stepOf(res, 'A').op, 'on');
  assert.ok(res.steps.some((s) => s.op === 'perp_bisector'));
  const moved = dragTo(res, 'A', [2, 11]);
  assert.ok(Math.abs(seg(moved, 'A', 'B') - seg(moved, 'A', 'C')) < 1e-9);
});

test('tam giác đều: C = quay B quanh A 60°, kéo B vẫn đều', () => {
  const o = poly([{ x: 300, y: 130 }, { x: 200, y: 300 }, { x: 400, y: 300 }], 'equilateral', undefined, ['A', 'B', 'C']);
  const res = toFigure([o]);
  samePlace(o, res);
  const r = stepOf(res, 'C');
  assert.equal(r.op, 'rotate');
  assert.equal(Math.abs(r.angle), 60);
  const moved = dragTo(res, 'B', [6, 1]);
  const a = seg(moved, 'A', 'B'), b = seg(moved, 'B', 'C'), c = seg(moved, 'C', 'A');
  assert.ok(Math.max(a, b, c) - Math.min(a, b, c) < 1e-9);
});

test('tam giác vuông cân tại A: C = quay B quanh A 90°', () => {
  const o = poly([{ x: 200, y: 150 }, { x: 200, y: 370 }, { x: 420, y: 370 }], 'right_isosceles', 0, ['A', 'B', 'C']);
  const res = toFigure([o]);
  samePlace(o, res);
  assert.equal(Math.abs(stepOf(res, 'C').angle), 90);
  const moved = dragTo(res, 'B', [3, 7]);
  assert.ok(Math.abs(ang(moved, 'B', 'A', 'C') - 90) < 1e-6);
  assert.ok(Math.abs(seg(moved, 'A', 'B') - seg(moved, 'A', 'C')) < 1e-9);
});

test('tam giác thường: ba đỉnh tự do, kéo được cả ba', () => {
  const o = poly([{ x: 300, y: 120 }, { x: 180, y: 360 }, { x: 460, y: 352 }], 'scalene');
  const res = toFigure([o]);
  for (const l of o.labels) assert.equal(stepOf(res, l).op, 'point');
});

// ---------------------------------------------------------------- tứ giác
const QUADS = [
  ['square', [{ x: 200, y: 160 }, { x: 400, y: 160 }, { x: 400, y: 360 }, { x: 200, y: 360 }]],
  ['rectangle', [{ x: 180, y: 160 }, { x: 460, y: 160 }, { x: 460, y: 340 }, { x: 180, y: 340 }]],
  ['rhombus', [{ x: 300, y: 140 }, { x: 440, y: 260 }, { x: 300, y: 380 }, { x: 160, y: 260 }]],
  ['parallelogram', [{ x: 240, y: 160 }, { x: 460, y: 160 }, { x: 400, y: 340 }, { x: 180, y: 340 }]],
  ['trapezoid', [{ x: 260, y: 160 }, { x: 420, y: 160 }, { x: 470, y: 340 }, { x: 180, y: 340 }]],
  ['generic', [{ x: 250, y: 150 }, { x: 440, y: 180 }, { x: 410, y: 350 }, { x: 170, y: 320 }]],
];
for (const [variant, pts] of QUADS) {
  test(`tứ giác ${variant}: chuyển đúng vị trí`, () => {
    const o = poly(pts, variant);
    samePlace(o, toFigure([o]));
  });
}

test('hình vuông: kéo B vẫn là hình vuông', () => {
  const o = poly(QUADS[0][1], 'square');
  const res = toFigure([o]);
  const moved = dragTo(res, o.labels[1], [6, 2]);
  const [A, B, C, D] = o.labels;
  const s = [seg(moved, A, B), seg(moved, B, C), seg(moved, C, D), seg(moved, D, A)];
  assert.ok(Math.max(...s) - Math.min(...s) < 1e-9, `cạnh lệch: ${s}`);
  assert.ok(Math.abs(ang(moved, A, B, C) - 90) < 1e-6);
});

test('hình chữ nhật: kéo C vẫn có bốn góc vuông', () => {
  const o = poly(QUADS[1][1], 'rectangle');
  const res = toFigure([o]);
  const [A, B, C, D] = o.labels;
  assert.equal(stepOf(res, C).op, 'on');
  const moved = dragTo(res, C, [9, 3]);
  for (const [p, q, r] of [[A, B, C], [B, C, D], [C, D, A], [D, A, B]]) {
    assert.ok(Math.abs(ang(moved, p, q, r) - 90) < 1e-6);
  }
});

test('hình thoi: kéo D vẫn bốn cạnh bằng nhau', () => {
  const o = poly(QUADS[2][1], 'rhombus');
  const res = toFigure([o]);
  const [A, B, C, D] = o.labels;
  assert.equal(stepOf(res, D).op, 'on');
  const moved = dragTo(res, D, [1, 5]);
  const s = [seg(moved, A, B), seg(moved, B, C), seg(moved, C, D), seg(moved, D, A)];
  assert.ok(Math.max(...s) - Math.min(...s) < 1e-9, `cạnh lệch: ${s}`);
});

test('hình bình hành: kéo đỉnh tự do vẫn là bình hành', () => {
  const o = poly(QUADS[3][1], 'parallelogram');
  const res = toFigure([o]);
  const [A, B, C, D] = o.labels;
  const moved = dragTo(res, B, [8, 1.5]);
  const u = { x: moved.get(B).x - moved.get(A).x, y: moved.get(B).y - moved.get(A).y };
  const v = { x: moved.get(C).x - moved.get(D).x, y: moved.get(C).y - moved.get(D).y };
  assert.ok(Math.hypot(u.x - v.x, u.y - v.y) < 1e-9);
});

test('hình thang: kéo đỉnh vẫn giữ hai cạnh song song', () => {
  const o = poly(QUADS[4][1], 'trapezoid');
  const res = toFigure([o]);
  const [A, B, C, D] = o.labels;
  assert.ok(res.steps.some((s) => s.op === 'parallel'));
  const free = res.steps.filter((s) => s.op === 'point').map((s) => s.id);
  const moved = dragTo(res, free[1], [7, 6]);
  const pairs = o.at === 'AD' ? [[A, D], [B, C]] : [[A, B], [D, C]];
  const [u, v] = pairs.map(([p, q]) => ({ x: moved.get(q).x - moved.get(p).x, y: moved.get(q).y - moved.get(p).y }));
  assert.ok(Math.abs(u.x * v.y - u.y * v.x) < 1e-9, 'hai cạnh không còn song song');
});

// ---------------------------------------------------------------- kí hiệu
test('kí hiệu góc vuông và gạch bằng nhau theo variant', () => {
  const o = poly([{ x: 200, y: 150 }, { x: 200, y: 370 }, { x: 420, y: 370 }], 'right_isosceles', 0, ['A', 'B', 'C']);
  const res = toFigure([o]);
  const marks = computeMarks(o.pts);
  assert.equal(res.steps.filter((s) => s.op === 'right_angle').length, marks.right.length);
  assert.ok(res.steps.some((s) => s.op === 'equal_marks' && s.of.length >= 2));
});

test('hình chữ nhật không ghi gạch bằng nhau (như main.js)', () => {
  const o = poly(QUADS[1][1], 'rectangle');
  const res = toFigure([o]);
  assert.equal(res.steps.filter((s) => s.op === 'equal_marks').length, 0);
  assert.equal(res.steps.filter((s) => s.op === 'right_angle').length, 4);
});

test('tam giác thường không tự thêm kí hiệu', () => {
  const o = poly([{ x: 300, y: 120 }, { x: 180, y: 360 }, { x: 460, y: 352 }], 'scalene');
  const res = toFigure([o]);
  assert.ok(!res.steps.some((s) => s.op === 'right_angle' || s.op === 'equal_marks'));
});

test('angleMarks thành bước angle_mark', () => {
  const o = poly([{ x: 300, y: 120 }, { x: 180, y: 360 }, { x: 460, y: 352 }], 'scalene', undefined, ['A', 'B', 'C']);
  o.angleMarks = ['60°', null, '?'];
  const res = toFigure([o]);
  const am = res.steps.filter((s) => s.op === 'angle_mark');
  assert.equal(am.length, 2);
  assert.deepEqual(am[0].of, ['C', 'A', 'B']);
  assert.equal(am[0].text, '60°');
});

// ---------------------------------------------------------------- đoạn thẳng gắn vào đa giác
const mkSeg = (a, bEnd, labels = [null, null]) => ({ id: `s${seq++}`, type: 'segment', color: '#000', a, b: bEnd, labels });

test('đoạn đỉnh → chân đường vuông góc trên cạnh: thành foot, giữ quan hệ khi kéo', () => {
  const o = poly([{ x: 300, y: 130 }, { x: 180, y: 370 }, { x: 460, y: 370 }], 'scalene', undefined, ['A', 'B', 'C']);
  const s = mkSeg({ ref: 'vertex', obj: o.id, idx: 0 }, { ref: 'edge', obj: o.id, edge: 1, t: 0.5, mode: 'perp' }, [null, 'H']);
  s.edgeEnd = 'b';
  const res = toFigure([o, s]);
  const P = samePlace(o, res);
  assert.equal(stepOf(res, 'H').op, 'foot');
  assert.ok(res.steps.some((st) => st.op === 'right_angle'));
  const foot = endPoint(s, 'b', (id) => [o, s].find((x) => x.id === id));
  assert.ok(dist(foot, P.get('H')) < 0.5);
  const moved = dragTo(res, 'A', [4, 7]);
  assert.ok(Math.abs(ang(moved, 'A', 'H', 'B') - 90) < 1e-6);
});

test('đầu mút ở trung điểm cạnh: thành midpoint + gạch bằng nhau', () => {
  const o = poly([{ x: 300, y: 130 }, { x: 180, y: 370 }, { x: 460, y: 370 }], 'scalene', undefined, ['A', 'B', 'C']);
  const s = mkSeg({ ref: 'vertex', obj: o.id, idx: 0 }, { ref: 'edge', obj: o.id, edge: 1, t: 0.5, mode: 'mid' }, [null, 'M']);
  const res = toFigure([o, s]);
  assert.equal(stepOf(res, 'M').op, 'midpoint');
  assert.deepEqual(stepOf(res, 'M').of, ['B', 'C']);
  const em = res.steps.find((st) => st.op === 'equal_marks');
  assert.deepEqual(em.of, [['B', 'M'], ['M', 'C']]);
  const moved = dragTo(res, 'B', [1, 0.5]);
  assert.ok(Math.abs(seg(moved, 'B', 'M') - seg(moved, 'M', 'C')) < 1e-9);
});

test('đầu mút tùy ý trên cạnh: thành on đường chứa cạnh (bị giữ trong đoạn)', () => {
  const o = poly([{ x: 300, y: 130 }, { x: 180, y: 370 }, { x: 460, y: 370 }], 'scalene', undefined, ['A', 'B', 'C']);
  const s = mkSeg({ ref: 'vertex', obj: o.id, idx: 0 }, { ref: 'edge', obj: o.id, edge: 1, t: 0.3, mode: 'free' }, [null, 'N']);
  const res = toFigure([o, s]);
  const st = stepOf(res, 'N');
  assert.equal(st.op, 'on');
  const l = res.steps.find((x) => x.id === st.of);
  assert.equal(l.show, 'segment');
  assert.ok(l.hidden);
  const P = boardPoints(res);
  const want = endPoint(s, 'b', (id) => [o, s].find((x) => x.id === id));
  assert.ok(dist(want, P.get('N')) < 0.5);
});

test('đoạn rời (hai đầu mút tự do) thành hai point + segment', () => {
  const s = mkSeg({ ref: 'free', x: 120, y: 200 }, { ref: 'free', x: 360, y: 300 }, ['P', 'Q']);
  const res = toFigure([s]);
  assert.deepEqual(opsOf(res), ['point', 'point', 'segment']);
  const P = boardPoints(res);
  assert.ok(dist(P.get('P'), { x: 120, y: 200 }) < 0.5);
  assert.ok(dist(P.get('Q'), { x: 360, y: 300 }) < 0.5);
});

// ---------------------------------------------------------------- đường tròn và tên trùng
test('đường tròn: tâm + bước circle bán kính theo cm', () => {
  const o = { id: 'c1', type: 'circle', color: '#000', mode: 'circle', cx: 300, cy: 240, r: 80, label: 'O' };
  const res = toFigure([o]);
  const c = res.steps.find((s) => s.op === 'circle');
  assert.equal(c.center, 'O');
  assert.equal(c.radius, 2); // 80 px = 2 cm
  const P = boardPoints(res);
  assert.ok(dist(P.get('O'), { x: 300, y: 240 }) < 0.5);
});

test('tên trùng giữa hai hình: hình sau được cấp tên mới', () => {
  const o1 = poly([{ x: 200, y: 150 }, { x: 180, y: 320 }, { x: 360, y: 320 }], 'scalene', undefined, ['A', 'B', 'C']);
  const o2 = poly([{ x: 520, y: 150 }, { x: 500, y: 320 }, { x: 680, y: 320 }], 'scalene', undefined, ['A', 'B', 'C']);
  const res = toFigure([o1, o2]);
  const ids = res.steps.filter((s) => s.op === 'point').map((s) => s.id);
  assert.equal(new Set(ids).size, 6, `tên bị trùng: ${ids}`);
  samePlace(o1, res);
  const P = boardPoints(res);
  const polys = res.steps.filter((s) => s.op === 'polygon');
  o2.pts.forEach((p, i) => assert.ok(dist(p, P.get(polys[1].of[i])) < 0.5));
});

test('alloc bên ngoài (allocLabels của bảng) được dùng khi trùng tên', () => {
  const o1 = poly([{ x: 200, y: 150 }, { x: 180, y: 320 }, { x: 360, y: 320 }], 'scalene', undefined, ['A', 'B', 'C']);
  const o2 = poly([{ x: 520, y: 150 }, { x: 500, y: 320 }, { x: 680, y: 320 }], 'scalene', undefined, ['A', 'B', 'C']);
  const pool = ['X', 'Y', 'Z'];
  const res = toFigure([o1, o2], { alloc: (n) => pool.splice(0, n) });
  const ids = res.steps.filter((s) => s.op === 'point').map((s) => s.id);
  assert.deepEqual(ids.slice(3).sort(), ['X', 'Y', 'Z']);
});

// ---------------------------------------------------------------- Đợt sửa lỗi S1
import * as s1Names from '../../boards/static/boards/js/names.js';
import * as s1C from '../../boards/static/boards/js/construct.js';

// Tam giác dựng tay (không qua orderVertices) để biết chắc đỉnh nào là đỉnh nào.
const rawTri = (pts, labels = ['A', 'B', 'C'], extra = {}) => ({
  id: `p${seq++}`, type: 'polygon', kind: 'triangle', color: '#000', variant: 'scalene', pts, labels, ...extra,
});

test('S1-1: alloc kiểu bảng (không biết tên vừa cấp) — hai mũi tên không nhãn không trùng id', () => {
  const tri = rawTri([{ x: 300, y: 130 }, { x: 180, y: 370 }, { x: 460, y: 370 }]);
  const a1 = mkSeg({ ref: 'free', x: 100, y: 500 }, { ref: 'free', x: 300, y: 500 });
  const a2 = mkSeg({ ref: 'free', x: 100, y: 600 }, { ref: 'free', x: 300, y: 640 });
  a1.arrow = true; a2.arrow = true;
  const board = [tri, a1, a2];
  // y như allocLabels của main.js: chỉ nhìn tên đang có trên bảng, không biết tên toFigure vừa cấp
  const alloc = (n, prefer = []) => s1Names.allocNames(s1Names.usedNames(board), n, prefer);
  const res = toFigure([a1, a2], { alloc });
  const ids = res.steps.filter((s) => s.id).map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, `id trùng: ${ids}`);
  for (const n of ['A', 'B', 'C']) assert.ok(!ids.includes(n), `trùng tên ${n} đang có trên bảng`);
  assert.deepEqual(solveFigure(res.steps).errors, []);
});

test('S1-1: assertUniqueIds báo bước trùng id', () => {
  assert.equal(typeof s1C.assertUniqueIds, 'function');
  assert.throws(() => s1C.assertUniqueIds([{ op: 'point', id: 'D', at: [0, 0] }, { op: 'point', id: 'D', at: [1, 0] }]), /D/);
  assert.doesNotThrow(() => s1C.assertUniqueIds([{ op: 'point', id: 'D', at: [0, 0] }, { op: 'segment', of: ['D', 'D'] }]));
});

test('S1-7: giữ mũi tên và màu riêng của từng hình khi chuyển', () => {
  const tri = rawTri([{ x: 300, y: 130 }, { x: 180, y: 370 }, { x: 460, y: 370 }]);
  const v = mkSeg({ ref: 'free', x: 520, y: 200 }, { ref: 'free', x: 700, y: 260 }, ['P', 'Q']);
  v.arrow = true;
  v.color = '#e03131';
  const res = toFigure([tri, v]);
  const sg = res.steps.find((s) => s.op === 'segment');
  assert.equal(sg.arrow, true, 'mất mũi tên');
  assert.equal(sg.color, '#e03131', 'mất màu riêng của mũi tên');
  assert.equal(stepOf(res, 'P').color, '#e03131');
  // hình đầu nhóm mang màu của cả figure (ensureFigure) → không ghi màu riêng
  assert.equal(res.steps.find((s) => s.op === 'polygon').color, undefined);
  assert.equal(stepOf(res, 'A').color, undefined);
});

test('S1-7: chân đường cao ngoài cạnh (tam giác tù) → đoạn nét đứt từ H tới đỉnh gần nhất', () => {
  const o = rawTri([{ x: 150, y: 130 }, { x: 220, y: 370 }, { x: 460, y: 370 }]); // tù tại B
  const s = mkSeg({ ref: 'vertex', obj: o.id, idx: 0 }, { ref: 'edge', obj: o.id, edge: 1, t: 0.5, mode: 'perp' }, [null, 'H']);
  const res = toFigure([o, s]);
  const ext = res.steps.find((x) => x.op === 'segment' && x.dashed && x.of.includes('H'));
  assert.ok(ext, 'thiếu đoạn nét đứt kéo dài cạnh');
  assert.deepEqual([...ext.of].sort(), ['B', 'H']);
  // chân đường cao trong cạnh: không thêm
  const o2 = rawTri([{ x: 300, y: 130 }, { x: 180, y: 370 }, { x: 460, y: 370 }]);
  const s2 = mkSeg({ ref: 'vertex', obj: o2.id, idx: 0 }, { ref: 'edge', obj: o2.id, edge: 1, t: 0.5, mode: 'perp' }, [null, 'H']);
  assert.ok(!toFigure([o2, s2]).steps.some((x) => x.op === 'segment' && x.dashed));
});

test('S1-4: tháo C khỏi đường vuông góc của tam giác vuông làm sai kí hiệu góc vuông → biết trước', () => {
  const o = poly([{ x: 200, y: 150 }, { x: 200, y: 350 }, { x: 420, y: 350 }], 'right', undefined, ['A', 'B', 'C']);
  const res = toFigure([o]);
  const on = res.steps.find((s) => s.op === 'on');
  assert.ok(on, 'tam giác vuông phải có một đỉnh on');
  assert.equal(typeof s1C.detachBreaks, 'function');
  const P = boardPoints(res);
  const far = P.get(on.id);
  const at = [(far.x + 80 - res.view.x0) / res.view.k, (res.view.y0 - far.y - 60) / res.view.k];
  const broken = s1C.detachBreaks(res.steps, on.id, at);
  assert.ok(broken.some((s) => s.op === 'right_angle'), 'phải báo kí hiệu góc vuông sẽ sai');
  // điểm tùy ý trên cạnh (không kí hiệu nào dựa vào): tháo được
  const t = rawTri([{ x: 300, y: 130 }, { x: 180, y: 370 }, { x: 460, y: 370 }]);
  const sg = mkSeg({ ref: 'vertex', obj: t.id, idx: 0 }, { ref: 'edge', obj: t.id, edge: 1, t: 0.3, mode: 'free' }, [null, 'N']);
  const r2 = toFigure([t, sg]);
  assert.deepEqual(s1C.detachBreaks(r2.steps, 'N', [1, 1]), []);
});
