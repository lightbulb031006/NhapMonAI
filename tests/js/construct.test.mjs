// Chạy: node --test tests/js
import assert from 'node:assert/strict';
import test from 'node:test';

import { checkFigure, clipLine, figureBounds, solveFigure } from '../../boards/static/boards/js/construct.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

// Bài 6: (O) tiếp xúc d tại H; M, N trên d, HM·HN = −k² (khác phía H); tiếp tuyến MA, NB (A, B khác H).
const BAI6 = [
  { id: 'H', op: 'point', at: [0, 0] },
  { id: 'X', op: 'point', at: [1, 0], hidden: true },
  { id: 'd', op: 'line', through: ['H', 'X'], label: 'd' },
  { id: 'O', op: 'point', at: [0, 2.5] },
  { id: 'c', op: 'circle', center: 'O', through: 'H' },
  { id: 'M', op: 'on', of: 'd', near: [-4, 0] },
  { id: 'N', op: 'on', of: 'd', near: [2.25, 0] },
  { id: 'A', op: 'tangent_point', from: 'M', circle: 'c', not: 'H' },
  { id: 'B', op: 'tangent_point', from: 'N', circle: 'c', not: 'H' },
  { id: 'w', op: 'circle', through: ['O', 'M', 'N'], dashed: true },
  { id: 's1', op: 'segment', of: ['M', 'A'] },
  { id: 's2', op: 'segment', of: ['N', 'B'] },
  { id: 's3', op: 'segment', of: ['A', 'B'] },
  { id: 'r', op: 'right_angle', of: ['O', 'H', 'M'] },
];

test('Bài 6: tiếp điểm nằm trên đường tròn, khác H, và MA ⟂ OA', () => {
  const { objs, errors, draws } = solveFigure(BAI6);
  assert.deepEqual(errors, []);
  const [O, H, M, A, B] = ['O', 'H', 'M', 'A', 'B'].map((k) => objs.get(k));
  assert.ok(near(d(O, A), 2.5) && near(d(O, B), 2.5));
  assert.ok(d(A, H) > 0.1 && d(B, H) > 0.1);
  assert.ok(near((A.x - O.x) * (M.x - A.x) + (A.y - O.y) * (M.y - A.y), 0));
  assert.ok(near(d(M, A), d(M, H))); // hai tiếp tuyến từ M bằng nhau
  assert.equal(draws.length, 4);
  const w = objs.get('w');
  for (const k of ['O', 'M', 'N']) assert.ok(near(d(w.c, objs.get(k)), w.r));
});

test('điểm "on" bám đúng lên đường thẳng / đường tròn', () => {
  const { objs } = solveFigure([
    { id: 'A', op: 'point', at: [0, 0] }, { id: 'B', op: 'point', at: [4, 4] },
    { id: 'M', op: 'on', of: 'AB', near: [4, 0] },
    { id: 'O', op: 'point', at: [10, 0] }, { id: 'c', op: 'circle', center: 'O', radius: 2 },
    { id: 'P', op: 'on', of: 'c', near: [10, 9] },
  ]);
  assert.ok(near(objs.get('M').x, 2) && near(objs.get('M').y, 2));
  assert.ok(near(objs.get('P').x, 10) && near(objs.get('P').y, 2));
});

test('tâm đường tròn ngoại tiếp, trực tâm, chân đường cao, giao điểm', () => {
  const { objs, errors } = solveFigure([
    { id: 'A', op: 'point', at: [0, 3] }, { id: 'B', op: 'point', at: [-2, 0] }, { id: 'C', op: 'point', at: [4, 0] },
    { id: 'O', op: 'circumcenter', of: ['A', 'B', 'C'] },
    { id: 'H', op: 'orthocenter', of: ['A', 'B', 'C'] },
    { id: 'D', op: 'foot', from: 'A', to: 'BC' },
    { id: 'E', op: 'foot', from: 'B', to: 'AC' },
    { id: 'K', op: 'intersect', of: ['AD', 'BE'] },
    { id: 'G', op: 'centroid', of: ['A', 'B', 'C'] },
    { id: 'I', op: 'incenter', of: ['A', 'B', 'C'] },
  ]);
  assert.deepEqual(errors, []);
  const g = (k) => objs.get(k);
  assert.ok(near(d(g('O'), g('A')), d(g('O'), g('B'))) && near(d(g('O'), g('A')), d(g('O'), g('C'))));
  assert.ok(near(g('D').x, 0) && near(g('D').y, 0));
  assert.ok(near(g('K').x, g('H').x) && near(g('K').y, g('H').y));
  assert.ok(near(g('G').x, 2 / 3) && near(g('G').y, 1));
});

test('giao đường thẳng – đường tròn chọn đúng nghiệm theo "not" và "near"', () => {
  const base = [
    { id: 'O', op: 'point', at: [0, 0] }, { id: 'c', op: 'circle', center: 'O', radius: 5 },
    { id: 'A', op: 'point', at: [-5, 0] }, { id: 'B', op: 'point', at: [3, 4] },
  ];
  const r1 = solveFigure([...base, { id: 'P', op: 'intersect', of: ['AB', 'c'], not: 'A' }]);
  assert.ok(near(r1.objs.get('P').x, 3) && near(r1.objs.get('P').y, 4));
  const r2 = solveFigure([...base, { id: 'P', op: 'intersect', of: ['AB', 'c'], near: [-6, 1] }]);
  assert.ok(near(r2.objs.get('P').x, -5));
});

test('bước lỗi được báo, các bước khác vẫn dựng', () => {
  const { objs, errors } = solveFigure([
    { id: 'A', op: 'point', at: [0, 0] },
    { id: 'M', op: 'midpoint', of: ['A', 'Z'] },
    { id: 'O', op: 'point', at: [0, 0] }, { id: 'c', op: 'circle', center: 'O', radius: 3 },
    { id: 'T', op: 'tangent_point', from: 'A', circle: 'c' },
    { id: 'B', op: 'point', at: [1, 1] },
  ]);
  assert.equal(errors.length, 2);
  assert.ok(objs.has('B') && !objs.has('M') && !objs.has('T'));
});

test('đối xứng, quay, tịnh tiến (hình bình hành), song song, vuông góc', () => {
  const { objs, errors } = solveFigure([
    { id: 'A', op: 'point', at: [0, 0] }, { id: 'B', op: 'point', at: [4, 0] }, { id: 'C', op: 'point', at: [5, 3] },
    { id: 'D', op: 'translate', of: 'A', by: ['B', 'C'] },
    { id: 'E', op: 'reflect', of: 'C', over: 'AB' },
    { id: 'F', op: 'rotate', of: 'B', around: 'A', angle: 90 },
    { id: 'p', op: 'parallel', through: 'C', to: 'AB' },
    { id: 'q', op: 'perpendicular', through: 'C', to: 'AB' },
    { id: 'G', op: 'intersect', of: ['q', 'AB'] },
  ]);
  assert.deepEqual(errors, []);
  assert.ok(near(objs.get('D').x, 1) && near(objs.get('D').y, 3));
  assert.ok(near(objs.get('E').y, -3));
  assert.ok(near(objs.get('F').x, 0) && near(objs.get('F').y, 4));
  assert.ok(near(objs.get('G').x, 5) && near(objs.get('G').y, 0));
});

test('khung bao và cắt đường thẳng theo khung', () => {
  const solved = solveFigure(BAI6);
  const b = figureBounds(solved);
  assert.ok(b.minX < -4 && b.maxX > 2.25 && b.maxY > 5);
  const seg = clipLine(solved.objs.get('d'), b);
  assert.ok(near(seg[0].y, 0) && near(seg[1].y, 0) && near(seg[0].x, b.minX) && near(seg[1].x, b.maxX));
});

// ---- Đường tròn nội tiếp / bàng tiếp / tiếp xúc đường thẳng, và kiểm tra quan hệ đề cho
const TRI = [
  { id: 'A', op: 'point', at: [0, 0] },
  { id: 'B', op: 'point', at: [7, 0] },
  { id: 'C', op: 'point', at: [2, 5] },
  { id: 't', op: 'polygon', of: ['A', 'B', 'C'] },
];
const lineDist = (p, a, b) => Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / d(a, b);

test('Đường tròn nội tiếp tiếp xúc cả ba cạnh, tâm trùng incenter', () => {
  const { objs, errors } = solveFigure([...TRI, { id: 'I', op: 'incenter', of: ['A', 'B', 'C'] }, { id: 'w', op: 'circle', incircle: ['A', 'B', 'C'] }]);
  assert.deepEqual(errors, []);
  const [A, B, C, I, w] = ['A', 'B', 'C', 'I', 'w'].map((k) => objs.get(k));
  assert.ok(near(d(I, w.c), 0));
  for (const [p, q] of [[A, B], [B, C], [C, A]]) assert.ok(near(lineDist(w.c, p, q), w.r));
});

test('Đường tròn bàng tiếp góc A tiếp xúc BC và nằm ngoài tam giác', () => {
  const { objs, errors } = solveFigure([...TRI, { id: 'w', op: 'circle', excircle: ['A', 'B', 'C'] }]);
  assert.deepEqual(errors, []);
  const [A, B, C, w] = ['A', 'B', 'C', 'w'].map((k) => objs.get(k));
  for (const [p, q] of [[A, B], [B, C], [C, A]]) assert.ok(near(lineDist(w.c, p, q), w.r));
  assert.ok(d(w.c, A) > d(B, C)); // khác phía A so với BC
});

test('Đường tròn tâm cho trước tiếp xúc một đường thẳng', () => {
  const { objs, errors } = solveFigure([...TRI, { id: 'w', op: 'circle', center: 'C', tangent_to: 'AB' }]);
  assert.deepEqual(errors, []);
  assert.ok(near(objs.get('w').r, 5));
});

test('checkFigure: hình đúng không có lỗi, hình sai chỉ ra đúng quan hệ', () => {
  const good = solveFigure([...TRI,
    { id: 'H', op: 'foot', from: 'C', to: 'AB' }, { id: 'M', op: 'midpoint', of: ['A', 'B'] },
    { id: 'o', op: 'circle', through: ['A', 'B', 'C'] }, { id: 'w', op: 'circle', incircle: ['A', 'B', 'C'] }]);
  const checks = [
    { type: 'perp', of: ['CH', 'AB'] }, { type: 'on', of: ['H', 'AB'] }, { type: 'midpoint', of: ['M', 'A', 'B'] },
    { type: 'on', of: ['A', 'o'] }, { type: 'tangent', of: ['BC', 'w'] }, { type: 'equal', of: ['MA', 'MB'] },
    { type: 'collinear', of: ['A', 'H', 'B'] },
  ];
  assert.deepEqual(checkFigure(good, checks), []);
  // Lỗi giáo viên dùng thử gặp: đường tròn "nội tiếp" bán kính đoán bừa → không tiếp xúc cạnh.
  const bad = solveFigure([...TRI, { id: 'I', op: 'incenter', of: ['A', 'B', 'C'] }, { id: 'w', op: 'circle', center: 'I', radius: 0.5 },
    { id: 'H', op: 'point', at: [3, 0] }]);
  const problems = checkFigure(bad, [{ type: 'tangent', of: ['BC', 'w'] }, { type: 'perp', of: ['CH', 'AB'] }, { type: 'angle', of: ['B', 'A', 'C'], deg: 90 }]);
  assert.equal(problems.length, 3);
  assert.match(problems[0], /tiếp xúc/);
  assert.match(problems[1], /vuông góc/);
});

test('checkFigure: báo bước dựng lỗi, tên chưa có và hai điểm trùng nhau', () => {
  const s = solveFigure([...TRI, { id: 'H', op: 'foot', from: 'C', to: 'AB' }, { id: 'K', op: 'midpoint', of: ['H', 'H'] },
    { id: 'X', op: 'intersect', of: ['AB', 'zz'] }]);
  const problems = checkFigure(s, [{ type: 'on', of: ['Q', 'AB'] }]);
  assert.ok(problems.some((p) => /bước dựng lỗi/.test(p)));
  assert.ok(problems.some((p) => /không kiểm tra được/.test(p)));
  assert.ok(problems.some((p) => /H và K trùng nhau/.test(p)));
});

test('length_mark: bước chỉ để vẽ, kiểm tra các điểm có thật', () => {
  const ok = solveFigure([...TRI, { op: 'length_mark', of: [['A', 'B']] }]);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.draws.filter((s) => s.op === 'length_mark').length, 1);
  const bad = solveFigure([...TRI, { op: 'length_mark', of: [['A', 'Z']] }]);
  assert.equal(bad.draws.filter((s) => s.op === 'length_mark').length, 0);
  assert.match(bad.errors[0], /chưa có Z/);
});

test('bước tô màu `fill`: đa giác / hình tròn / phần chừa ra; thiếu điểm thì báo lỗi', () => {
  const base = [
    { op: 'point', id: 'A', at: [0, 0] }, { op: 'point', id: 'B', at: [4, 0] }, { op: 'point', id: 'C', at: [0, 3] },
    { op: 'point', id: 'O', at: [1, 1] }, { op: 'circle', id: 'c', center: 'O', radius: 1 },
  ];
  const ok = solveFigure([...base, { op: 'fill', of: ['A', 'B', 'C'], minus: [{ circle: 'c' }], color: '#ffd43b', alpha: 0.35 }]);
  assert.equal(ok.errors.length, 0);
  assert.equal(ok.draws.filter((d) => d.op === 'fill').length, 1);
  assert.equal(solveFigure([...base, { op: 'fill', circle: 'c' }]).errors.length, 0);
  assert.equal(solveFigure([...base, { op: 'fill', of: ['A', 'B', 'Z'] }]).errors.length, 1);
  assert.equal(solveFigure([...base, { op: 'fill', of: ['A', 'B'] }]).errors.length, 1);
});

test('op dựng theo số đo: cung compa `arc`, tia theo góc `angle_ray`, điểm theo góc `angle_point`', () => {
  const S = solveFigure([
    { op: 'point', id: 'B', at: [0, 0] }, { op: 'point', id: 'C', at: [6, 0] },
    { op: 'arc', id: 'a1', center: 'B', radius: 4, near: [1, 4] },
    { op: 'arc', id: 'a2', center: 'C', radius: 5, near: [1, 4] },
    { op: 'intersect', id: 'A', of: ['a1', 'a2'], near: [1, 4] },
    { op: 'angle_ray', id: 't', vertex: 'B', from: 'C', angle: 60, dir: 1, show: 'ray' },
    { op: 'angle_ray', id: 'u', vertex: 'C', from: 'B', angle: 60, dir: -1, show: 'ray' },
    { op: 'intersect', id: 'E', of: ['t', 'u'] },
    { op: 'angle_point', id: 'F', vertex: 'B', from: 'C', angle: 90, length: 2 },
    { op: 'angle_point', id: 'G', vertex: 'B', from: 'C', angle: 90, dir: -1 },
  ]);
  assert.deepEqual(S.errors, []);
  const g = (id) => S.objs.get(id);
  assert.equal(g('a1').kind, 'circle');
  assert.ok(near(d(g('A'), g('B')), 4) && near(d(g('A'), g('C')), 5) && g('A').y > 0);
  assert.ok(near(g('E').x, 3) && near(g('E').y, 3 * Math.sqrt(3))); // tam giác đều cạnh 6
  assert.ok(near(g('F').x, 0) && near(g('F').y, 2));
  assert.ok(near(g('G').x, 0) && near(g('G').y, -6));
  // cung chỉ chiếm ±25° quanh hướng `near` → khung hình không tính cả đường tròn
  const b = figureBounds(solveFigure([
    { op: 'point', id: 'B', at: [0, 0] }, { op: 'point', id: 'C', at: [6, 0] },
    { op: 'arc', id: 'a1', center: 'B', radius: 4, near: [1, 4] },
  ]));
  assert.ok(b.minY > -2 && b.minX > -2, 'khung hình không được lấy cả đường tròn của cung (cả đường tròn: tới -4)');
});

// ---------------------------------------------------------------- Đợt sửa lỗi S1: một hàm dò tham chiếu chung
import * as s1C from '../../boards/static/boards/js/construct.js';
import * as s1Snap from '../../boards/static/boards/js/snap.js';
import * as s1Replay from '../../boards/static/boards/js/replay.js';
import * as s1Locus from '../../boards/static/boards/js/locus.js';
import { triangleSteps as s1TriSteps } from '../../boards/static/boards/js/triangle.js';

// Mỗi op một bước mẫu + các tên nó tham chiếu (kể cả "AB" = đường qua A, B và thanh trượt {param}).
const S1_REFS = [
  [{ op: 'param', id: 'k', min: 0, max: 5, value: 1 }, []],
  [{ op: 'point', id: 'A', at: [0, 0] }, []],
  [{ op: 'on', id: 'M', of: 'd', near: [1, 2] }, ['d']],
  [{ op: 'on', id: 'M', of: 'AB', near: [1, 2] }, ['AB', 'A', 'B']],
  [{ op: 'midpoint', id: 'M', of: ['A', 'B'] }, ['A', 'B']],
  [{ op: 'ratio', id: 'M', of: ['A', 'B'], t: { param: 'k' } }, ['A', 'B', 'k']],
  [{ op: 'foot', id: 'H', from: 'A', to: 'd' }, ['A', 'd']],
  [{ op: 'intersect', id: 'X', of: ['d', 'e'], near: [0, 1], not: 'H', left_of: ['B', 'C'] }, ['d', 'e', 'H', 'B', 'C']],
  [{ op: 'tangent_point', id: 'T', from: 'M', circle: 'c', not: 'S' }, ['M', 'c', 'S']],
  [{ op: 'centroid', id: 'G', of: ['A', 'B', 'C'] }, ['A', 'B', 'C']],
  [{ op: 'circumcenter', id: 'O', of: ['A', 'B', 'C'] }, ['A', 'B', 'C']],
  [{ op: 'incenter', id: 'I', of: ['A', 'B', 'C'] }, ['A', 'B', 'C']],
  [{ op: 'orthocenter', id: 'H', of: ['A', 'B', 'C'] }, ['A', 'B', 'C']],
  [{ op: 'reflect', id: 'D', of: 'A', over: 'd' }, ['A', 'd']],
  [{ op: 'rotate', id: 'D', of: 'A', around: 'O', angle: { param: 'a' } }, ['A', 'O', 'a']],
  [{ op: 'dilate', id: 'D', of: 'A', center: 'O', k: 2 }, ['A', 'O']],
  [{ op: 'translate', id: 'D', of: 'A', by: ['B', 'C'] }, ['A', 'B', 'C']],
  [{ op: 'angle_point', id: 'D', vertex: 'A', from: 'B', angle: 30, length: { param: 'l' } }, ['A', 'B', 'l']],
  [{ op: 'line', id: 'd', through: ['A', 'B'], show: 'ray' }, ['A', 'B']],
  [{ op: 'parallel', id: 'd', through: 'A', to: 'e' }, ['A', 'e']],
  [{ op: 'perpendicular', id: 'd', through: 'A', to: 'BC' }, ['A', 'BC', 'B', 'C']],
  [{ op: 'perp_bisector', id: 'd', of: ['A', 'B'] }, ['A', 'B']],
  [{ op: 'angle_bisector', id: 'd', of: ['A', 'B', 'C'] }, ['A', 'B', 'C']],
  [{ op: 'tangent', id: 'd', at: 'T', circle: 'c' }, ['T', 'c']],
  [{ op: 'angle_ray', id: 'x', vertex: 'B', from: 'C', angle: 60, dir: -1 }, ['B', 'C']],
  [{ op: 'arc', id: 'a1', center: 'B', radius: 4, near: 'A', aim: 'A', span: 20 }, ['B', 'A']],
  [{ op: 'arc', id: 'a2', center: 'B', through: 'C', near: [1, 1] }, ['B', 'C']],
  [{ op: 'circle', id: 'c', center: 'O', through: 'A' }, ['O', 'A']],
  [{ op: 'circle', id: 'c', center: 'O', tangent_to: 'd' }, ['O', 'd']],
  [{ op: 'circle', id: 'c', center: 'O', radius: { param: 'r' } }, ['O', 'r']],
  [{ op: 'circle', id: 'c', through: ['A', 'B', 'C'] }, ['A', 'B', 'C']],
  [{ op: 'circle', id: 'c', incircle: ['A', 'B', 'C'] }, ['A', 'B', 'C']],
  [{ op: 'circle', id: 'c', excircle: ['A', 'B', 'C'] }, ['A', 'B', 'C']],
  [{ op: 'circle', id: 'c', diameter: ['A', 'B'] }, ['A', 'B']],
  [{ op: 'segment', of: ['A', 'B'], dashed: true, arrow: true, color: '#e03131' }, ['A', 'B']],
  [{ op: 'polygon', of: ['A', 'B', 'C'], userHiddenEdges: ['A~B'] }, ['A', 'B', 'C']],
  [{ op: 'right_angle', of: ['A', 'B', 'C'] }, ['A', 'B', 'C']],
  [{ op: 'equal_marks', of: [['A', 'B'], ['C', 'D']], count: 2 }, ['A', 'B', 'C', 'D']],
  [{ op: 'parallel_marks', of: [['A', 'B'], ['C', 'D']] }, ['A', 'B', 'C', 'D']],
  [{ op: 'angle_mark', of: ['A', 'B', 'C'], text: '60°', arcs: 2 }, ['A', 'B', 'C']],
  [{ op: 'length_mark', of: [['A', 'B']] }, ['A', 'B']],
  [{ op: 'fill', of: ['A', 'B', 'C'], minus: [{ circle: 'c' }, { of: ['D', 'E', 'F'] }], color: '#ff0', alpha: 0.3 },
    ['A', 'B', 'C', 'c', 'D', 'E', 'F']],
  [{ op: 'locus', point: 'I', driver: 'M', path: ['A', 'B'], samples: 160 }, ['I', 'M', 'A', 'B']],
  [{ op: 'locus', point: 'I', driver: 'M', path: 'c' }, ['I', 'M', 'c']],
];

test('S1-5: stepRefs (construct.js) dò đủ tham chiếu của mọi op', () => {
  assert.equal(typeof s1C.stepRefs, 'function', 'construct.js phải có stepRefs');
  for (const [step, want] of S1_REFS) {
    assert.deepEqual([...new Set(s1C.stepRefs(step))].sort(), [...new Set(want)].sort(), `${step.op} ${JSON.stringify(step)}`);
  }
});

test('S1-5: snap, replay, locus dùng chung stepRefs', () => {
  for (const [step] of S1_REFS) {
    const want = [...new Set(s1C.stepRefs(step))].sort();
    assert.deepEqual([...new Set(s1Snap.stepRefs(step))].sort(), want, `snap ${step.op}`);
    assert.deepEqual([...new Set(s1Replay.refIds(step))].sort(), want, `replay ${step.op}`);
    assert.deepEqual([...new Set(s1Locus.stepNames(step))].sort(), want, `locus ${step.op}`);
  }
});

test('S1-5: tam giác g.c.g dựng từng bước — tia của B phụ thuộc B (kéo B không tự hút vào tia của chính nó)', () => {
  const { steps } = s1TriSteps('gcg', [6, 60, 45], { A: 'A', B: 'B', C: 'C' }, { construct: true, numbers: true });
  const rays = steps.filter((s) => s.op === 'angle_ray');
  assert.ok(rays.length >= 2);
  const deps = s1Snap.dependents(steps, 'B');
  for (const r of rays) assert.ok(deps.has(r.id), `thiếu tia ${r.id} (vertex ${r.vertex}, from ${r.from})`);
  assert.ok(deps.has('A'));
});
