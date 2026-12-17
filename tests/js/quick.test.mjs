// Chạy: node --test tests/js/quick.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildQuick, concyclic, curveInfo, hasSegment, isTriangle, pitot, polyOrder, quickActions, tangentPoints,
} from '../../boards/static/boards/js/quick.js';
import { solveFigure } from '../../boards/static/boards/js/construct.js';
import { dist } from '../../boards/static/boards/js/geom.js';

// Tam giác ABC: A(0,4) B(0,0) C(6,0) — vuông tại B, đã nối ba cạnh bằng một bước polygon.
const triSteps = () => ([
  { op: 'point', id: 'A', at: [0, 4] },
  { op: 'point', id: 'B', at: [0, 0] },
  { op: 'point', id: 'C', at: [6, 0] },
  { op: 'polygon', of: ['A', 'B', 'C'] },
]);

// env giả: cấp tên theo thứ tự chữ cái còn trống, id phụ tăng dần, tên đường lấy sẵn (test không chèn bước `line`).
function makeEnv(steps, refName = 'BC') {
  const used = new Set(steps.map((s) => s.id).filter(Boolean));
  let n = 0;
  return {
    refs: [],
    alloc(k, prefer = []) {
      const out = [];
      for (const p of prefer) if (p && !used.has(p) && out.length < k) { out.push(p); used.add(p); }
      for (const L of 'ABCDEFGHIKLMNPQRSTUVXY') {
        if (out.length >= k) break;
        if (!used.has(L)) { out.push(L); used.add(L); }
      }
      return out;
    },
    aux: (pre) => `#${pre}${++n}`,
    ref(cv) { this.refs.push(cv); return refName; },
  };
}
const keys = (acts) => acts.map((a) => a.key);
const pt = (id) => ({ kind: 'point', id });
const pair = (a, b) => ({ kind: 'curve', ref: { pair: [a, b] } });
const stepCv = (id) => ({ kind: 'curve', ref: { step: id } });

// Thêm các bước mới rồi giải lại: dùng để kiểm tra kết quả hình học.
function apply(steps, res) {
  const all = steps.concat(res.steps);
  const solved = solveFigure(all);
  assert.deepEqual(solved.errors, [], `bước mới phải giải được: ${solved.errors.join('; ')}`);
  return solved;
}

test('đọc hình: hasSegment, isTriangle, curveInfo', () => {
  const steps = triSteps();
  const solved = solveFigure(steps);
  assert.equal(hasSegment(solved, 'A', 'B'), true);
  assert.equal(hasSegment(solved, 'C', 'A'), true); // cạnh đa giác tính cả cặp cuối–đầu
  assert.equal(hasSegment(solved, 'A', 'Z'), false);
  assert.equal(isTriangle([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }], 2), false);
  const info = curveInfo(solved, pair('B', 'C'));
  assert.equal(info.kind, 'line');
  assert.deepEqual(info.pts, ['B', 'C']);
  assert.equal(curveInfo(solved, pt('A')), null);
});

test('2 điểm: đoạn, tia, đường thẳng, trung điểm, đường tròn đường kính', () => {
  const steps = triSteps();
  const solved = solveFigure(steps);
  assert.deepEqual(keys(quickActions([pt('B'), pt('C')], solved)),
    ['segment', 'ray', 'line', 'midpoint', 'circle_diameter']);
  const env = makeEnv(steps);
  const mid = buildQuick('midpoint', [pt('B'), pt('C')], solved, env);
  assert.equal(mid.steps[0].op, 'midpoint');
  assert.equal(mid.steps[0].id, 'M'); // tên theo quy ước, không trùng tên có sẵn
  assert.equal(mid.steps[1].op, 'equal_marks'); // hai nửa bằng nhau (cạnh BC đã có)
  const s2 = apply(steps, mid);
  assert.ok(dist(s2.objs.get('M'), { x: 3, y: 0 }) < 1e-9);
  const ray = buildQuick('ray', [pt('B'), pt('C')], solved, makeEnv(steps));
  assert.equal(ray.steps[0].show, 'ray');
  assert.deepEqual(ray.steps[0].through, ['B', 'C']); // gốc là điểm chọn trước
  const dia = apply(steps, buildQuick('circle_diameter', [pt('B'), pt('C')], solved, makeEnv(steps)));
  const circ = [...dia.objs.values()].find((o) => o.kind === 'circle');
  assert.ok(dist(circ.c, { x: 3, y: 0 }) < 1e-9);
  assert.ok(Math.abs(circ.r - 3) < 1e-9);
});

test('3 điểm: tam giác, đường tròn ngoại/nội tiếp, trọng tâm, trực tâm, kí hiệu góc', () => {
  const steps = triSteps();
  const solved = solveFigure(steps);
  assert.deepEqual(keys(quickActions([pt('A'), pt('B'), pt('C')], solved)),
    ['triangle', 'circumcircle', 'incircle', 'centroid', 'orthocenter', 'angle_mark']);
  const sel = [pt('A'), pt('B'), pt('C')];
  const out = apply(steps, buildQuick('circumcircle', sel, solved, makeEnv(steps)));
  assert.ok(dist(out.objs.get('O'), { x: 3, y: 2 }) < 1e-9); // tâm ngoại tiếp tam giác vuông = trung điểm cạnh huyền
  const inc = apply(steps, buildQuick('incircle', sel, solved, makeEnv(steps)));
  // Tam giác vuông tại B, hai cạnh góc vuông 4 và 6 → r = (4 + 6 − √52)/2, tâm cách mỗi cạnh góc vuông đúng r
  const rIn = (4 + 6 - Math.hypot(4, 6)) / 2;
  assert.ok(dist(inc.objs.get('I'), { x: rIn, y: rIn }) < 1e-9);
  const cIn = [...inc.objs.values()].find((o) => o.kind === 'circle');
  assert.ok(Math.abs(cIn.r - rIn) < 1e-9);
  const g = apply(steps, buildQuick('centroid', sel, solved, makeEnv(steps)));
  assert.ok(dist(g.objs.get('G'), { x: 2, y: 4 / 3 }) < 1e-9);
  const h = apply(steps, buildQuick('orthocenter', sel, solved, makeEnv(steps)));
  assert.ok(dist(h.objs.get('H'), { x: 0, y: 0 }) < 1e-6); // tam giác vuông tại B → trực tâm là B
  const am = buildQuick('angle_mark', sel, solved, makeEnv(steps));
  assert.deepEqual(am.steps[0].of, ['A', 'B', 'C']); // đỉnh là điểm chọn thứ hai
});

test('3 điểm thẳng hàng: không có nút nào', () => {
  const steps = [
    { op: 'point', id: 'A', at: [0, 0] },
    { op: 'point', id: 'B', at: [2, 0] },
    { op: 'point', id: 'C', at: [5, 0] },
  ];
  assert.deepEqual(quickActions([pt('A'), pt('B'), pt('C')], solveFigure(steps)), []);
});

test('4 điểm: tứ giác xếp thứ tự, đường tròn qua 4 điểm, đường tròn nội tiếp tứ giác', () => {
  // Hình vuông đơn vị, chọn lệch thứ tự: A(0,0) C(2,2) B(2,0) D(0,2)
  const sq = [
    { op: 'point', id: 'A', at: [0, 0] },
    { op: 'point', id: 'B', at: [2, 0] },
    { op: 'point', id: 'C', at: [2, 2] },
    { op: 'point', id: 'D', at: [0, 2] },
  ];
  const solved = solveFigure(sq);
  const sel = [pt('A'), pt('C'), pt('B'), pt('D')];
  assert.deepEqual(polyOrder(['A', 'C', 'B', 'D'], solved), ['A', 'B', 'C', 'D']);
  assert.deepEqual(keys(quickActions(sel, solved)), ['quad', 'circle4', 'incircle_quad']);
  const q = buildQuick('quad', sel, solved, makeEnv(sq));
  assert.deepEqual(q.steps[0].of, ['A', 'B', 'C', 'D']); // cạnh không cắt nhau
  const c4 = apply(sq, buildQuick('circle4', sel, solved, makeEnv(sq)));
  assert.ok(dist(c4.objs.get('O'), { x: 1, y: 1 }) < 1e-9);
  const iq = apply(sq, buildQuick('incircle_quad', sel, solved, makeEnv(sq)));
  assert.ok(dist(iq.objs.get('I'), { x: 1, y: 1 }) < 1e-6);
  const circ = [...iq.objs.values()].find((o) => o.kind === 'circle');
  assert.ok(Math.abs(circ.r - 1) < 1e-6);
});

test('4 điểm: hình thang không nội tiếp, không ngoại tiếp', () => {
  const tr = [
    { op: 'point', id: 'A', at: [0, 0] },
    { op: 'point', id: 'B', at: [6, 0] },
    { op: 'point', id: 'C', at: [4, 2] },
    { op: 'point', id: 'D', at: [1, 2] },
  ];
  const solved = solveFigure(tr);
  const ps = ['A', 'B', 'C', 'D'].map((n) => ({ x: solved.objs.get(n).x, y: solved.objs.get(n).y }));
  assert.equal(concyclic(ps, 6), null);
  assert.equal(pitot(ps), null);
  assert.deepEqual(keys(quickActions([pt('A'), pt('B'), pt('C'), pt('D')], solved)), ['quad']);
});

test('1 điểm + 1 đường bất kì: vuông góc (có chân H) và song song', () => {
  const steps = [
    { op: 'point', id: 'A', at: [1, 3] },
    { op: 'point', id: 'B', at: [0, 0] },
    { op: 'point', id: 'C', at: [6, 0] },
    { op: 'segment', of: ['B', 'C'] },
  ];
  const solved = solveFigure(steps);
  const sel = [pt('A'), pair('B', 'C')];
  assert.deepEqual(keys(quickActions(sel, solved)), ['perp', 'parallel']);
  const env = makeEnv(steps, 'BC');
  const res = buildQuick('perp', sel, solved, env);
  assert.equal(env.refs.length, 1); // có hỏi tên đường
  const out = apply(steps, res);
  assert.ok(dist(out.objs.get('H'), { x: 1, y: 0 }) < 1e-9);
  assert.ok(res.steps.some((s) => s.op === 'right_angle')); // kí hiệu góc vuông
  assert.ok(res.steps.some((s) => s.op === 'segment' && s.of.includes('H')));
  const par = apply(steps, buildQuick('parallel', sel, solved, makeEnv(steps, 'BC')));
  const L = [...par.objs.values()].find((o) => o.kind === 'line' && o.step.op === 'parallel');
  assert.ok(Math.abs(L.d.y) < 1e-9); // song song với BC (nằm ngang)
});

test('điểm nằm trên đường: chỉ kẻ đường vuông góc tại đó, không có chân H', () => {
  const steps = [
    { op: 'point', id: 'B', at: [0, 0] },
    { op: 'point', id: 'C', at: [6, 0] },
    { op: 'line', id: 'd', through: ['B', 'C'], show: 'segment' },
    { op: 'on', id: 'M', of: 'd', near: [2, 0] },
  ];
  const solved = solveFigure(steps);
  const sel = [pt('M'), stepCv('d')];
  assert.deepEqual(keys(quickActions(sel, solved)), ['perp']); // không có "song song" khi điểm nằm trên đường
  const res = buildQuick('perp', sel, solved, makeEnv(steps, 'd'));
  assert.equal(res.steps.length, 1);
  assert.equal(res.steps[0].op, 'perpendicular');
  apply(steps, res);
});

test('1 đỉnh + cạnh đối diện: đường cao, trung tuyến, phân giác, trung trực', () => {
  const steps = triSteps();
  const solved = solveFigure(steps);
  const sel = [pt('A'), pair('B', 'C')];
  assert.deepEqual(keys(quickActions(sel, solved)),
    ['altitude', 'median', 'bisector', 'perp_bisector', 'parallel']);
  // Đường cao từ A xuống BC (A(0,4), BC trên trục hoành) → H trùng B về toạ độ, vẫn giải được.
  const alt = buildQuick('altitude', sel, solved, makeEnv(steps, 'BC'));
  assert.ok(alt.steps.some((s) => s.op === 'foot' && s.id === 'H'));
  const med = apply(steps, buildQuick('median', sel, solved, makeEnv(steps, 'BC')));
  assert.ok(dist(med.objs.get('M'), { x: 3, y: 0 }) < 1e-9);
  const bis = buildQuick('bisector', sel, solved, makeEnv(steps, 'BC'));
  const bOut = apply(steps, bis);
  // Phân giác từ A chia BC theo tỉ số AB : AC (AB = 4, AC = √52) → BD = 6·AB/(AB + AC)
  const bd = (6 * 4) / (4 + Math.hypot(6, 4));
  assert.ok(dist(bOut.objs.get('D'), { x: bd, y: 0 }) < 1e-6);
  assert.equal(bis.steps.filter((s) => s.op === 'angle_mark').length, 2); // hai góc bằng nhau
  const pb = buildQuick('perp_bisector', sel, solved, makeEnv(steps, 'BC'));
  const pOut = apply(steps, pb);
  assert.ok(dist(pOut.objs.get('M'), { x: 3, y: 0 }) < 1e-9);
  const t = [...pOut.objs.values()].find((o) => o.kind === 'line' && o.step.op === 'perp_bisector');
  assert.ok(Math.abs(t.d.x) < 1e-9); // trung trực của BC thì thẳng đứng
  assert.ok(pb.steps.some((s) => s.op === 'right_angle'));
  assert.ok(pb.steps.some((s) => s.op === 'equal_marks'));
});

test('1 đường tròn + 1 điểm ngoài: hai tiếp tuyến; điểm trong thì không có nút', () => {
  const steps = [
    { op: 'point', id: 'O', at: [0, 0] },
    { op: 'point', id: 'A', at: [5, 0] },
    { op: 'circle', id: 'c', center: 'O', radius: 3 },
  ];
  const solved = solveFigure(steps);
  const info = curveInfo(solved, stepCv('c'));
  const tp = tangentPoints({ x: 5, y: 0 }, info);
  assert.equal(tp.length, 2);
  assert.ok(Math.abs(dist(tp[0], info.c) - 3) < 1e-9);
  const sel = [pt('A'), stepCv('c')];
  assert.deepEqual(keys(quickActions(sel, solved)), ['tangent']);
  const res = buildQuick('tangent', sel, solved, makeEnv(steps, 'c'));
  const out = apply(steps, res);
  const [t1, t2] = res.steps.filter((s) => s.op === 'tangent_point').map((s) => s.id);
  assert.notEqual(t1, t2);
  for (const n of [t1, t2]) {
    const q = out.objs.get(n);
    assert.ok(Math.abs(dist(q, { x: 0, y: 0 }) - 3) < 1e-6); // tiếp điểm nằm trên đường tròn
    assert.ok(Math.abs((q.x - 5) * q.x + q.y * q.y) < 1e-6); // bán kính ⟂ tiếp tuyến
  }
  // Điểm nằm trong đường tròn: không kẻ được tiếp tuyến
  const inside = solveFigure(steps.concat([{ op: 'point', id: 'K', at: [1, 0] }]));
  assert.deepEqual(quickActions([pt('K'), stepCv('c')], inside), []);
});

test('lựa chọn không hợp: quá nhiều điểm, hoặc điểm + 2 đường', () => {
  const steps = triSteps();
  const solved = solveFigure(steps);
  assert.deepEqual(quickActions([pt('A'), pt('B'), pt('C'), pt('A'), pt('B')], solved), []);
  assert.deepEqual(quickActions([pt('A'), pair('B', 'C'), pair('A', 'B')], solved), []);
  assert.deepEqual(quickActions([], solved), []);
  assert.equal(buildQuick('median', [pt('A')], solved, makeEnv(steps)), null);
});

// ---------------------------------------------------------------- Đợt sửa lỗi S1
test('S1-12: trung tuyến / trung trực dùng lại trung điểm đã có của cạnh', () => {
  const steps = triSteps().concat([
    { op: 'midpoint', id: 'M', of: ['C', 'B'] },
    { op: 'equal_marks', of: [['B', 'M'], ['M', 'C']], count: 1 },
  ]);
  const solved = solveFigure(steps);
  const sel = [pt('A'), pair('B', 'C')];
  const med = buildQuick('median', sel, solved, makeEnv(steps, 'BC'));
  assert.ok(!med.steps.some((s) => s.op === 'midpoint'), 'không được tạo trung điểm thứ hai');
  assert.ok(med.steps.some((s) => s.op === 'segment' && s.of[0] === 'A' && s.of[1] === 'M'));
  assert.ok(!med.steps.some((s) => s.op === 'equal_marks'), 'đã có gạch bằng nhau');
  apply(steps, med);
  const pb = buildQuick('perp_bisector', sel, solved, makeEnv(steps, 'BC'));
  assert.ok(!pb.steps.some((s) => s.op === 'midpoint'));
  assert.ok(pb.steps.some((s) => s.op === 'right_angle' && s.of.includes('M')));
  apply(steps, pb);
  // trung điểm đang ẩn (điểm phụ): vẫn tạo trung điểm mới như cũ
  const hid = triSteps().concat([{ op: 'midpoint', id: 'M', of: ['B', 'C'], hidden: true }]);
  const m2 = buildQuick('median', sel, solveFigure(hid), makeEnv(hid, 'BC'));
  assert.ok(m2.steps.some((s) => s.op === 'midpoint'));
});
