// Chạy: node --test tests/js/triangle.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  TRI_CASES, fieldLabel, parseTriNames, triangleCoords, triangleSteps,
} from '../../boards/static/boards/js/triangle.js';
import { solveFigure } from '../../boards/static/boards/js/construct.js';
import { displaySteps } from '../../boards/static/boards/js/replay.js';
import { driverStep, toolOfOp } from '../../boards/static/boards/js/tools2d.js';

const D = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const ang = (p, v, q) => {
  const a = Math.atan2(p.y - v.y, p.x - v.x), b = Math.atan2(q.y - v.y, q.x - v.x);
  let d = Math.abs(a - b) * 180 / Math.PI;
  if (d > 180) d = 360 - d;
  return d;
};
const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

// Đo lại đúng các số đã cho trên hình đã giải.
function checkGiven(k, vals, objs, N) {
  const G = TRI_CASES.find((c) => c.k === k);
  const p = (r) => objs.get(N[r]);
  G.fields.forEach((f, i) => {
    if (f.t === 's') near(D(p(f.a), p(f.b)), vals[i]);
    else {
      const [x, y] = ['A', 'B', 'C'].filter((r) => r !== f.v);
      near(ang(p(x), p(f.v), p(y)), vals[i]);
    }
  });
  if (k[0] === 'v') near(ang(p('B'), p('A'), p('C')), 90);
}

const CASES = [
  ['ccc', [4, 6, 5]], ['cgc', [5, 50, 4]], ['gcg', [6, 60, 45]], ['v2l', [3, 4]], ['vhl', [5, 3]], ['vha', [5, 35]],
  ['ccc', [3.25, 4.5, 6.1]], ['cgc', [4, 120, 3]], ['gcg', [7, 30, 110]],
];

test('toạ độ đúng số đo cho mọi trường hợp; đáy nằm ngang, đỉnh thứ ba ở trên', () => {
  for (const [k, vals] of CASES) {
    const { P, error } = triangleCoords(k, vals);
    assert.ok(!error, `${k}: ${error}`);
    const objs = new Map(Object.entries(P));
    checkGiven(k, vals, objs, { A: 'A', B: 'B', C: 'C' });
    const pts = Object.values(P);
    const base = pts.filter((q) => Math.abs(q.y) < 1e-9);
    assert.equal(base.length, 2, `${k}: đáy phải nằm trên trục ngang`);
    assert.ok(pts.some((q) => q.y > 0.1), `${k}: đỉnh thứ ba phải ở trên`);
  }
});

test('Vẽ ngay và Dựng từng bước: giải được, đúng số đo (sai số < 0,01), giữ tên đã đặt', () => {
  const N = { A: 'M', B: 'N', C: 'P' };
  for (const [k, vals] of CASES) {
    for (const construct of [false, true]) {
      const res = triangleSteps(k, vals, N, { construct });
      assert.ok(!res.error, `${k}: ${res.error}`);
      const S = solveFigure(res.steps);
      assert.deepEqual(S.errors, [], `${k} construct=${construct}: ${S.errors.join('; ')}`);
      checkGiven(k, vals, S.objs, N);
      // vẽ ngay: tam giác; dựng: các đoạn nối — đủ ba cạnh
      const drawn = new Set();
      for (const d of S.draws) {
        if (d.op === 'polygon') d.of.forEach((x, i) => drawn.add([x, d.of[(i + 1) % 3]].sort().join('')));
        if (d.op === 'segment') drawn.add([...d.of].sort().join(''));
      }
      for (const e of ['MN', 'NP', 'MP']) assert.ok(drawn.has(e), `${k} construct=${construct}: thiếu cạnh ${e}`);
    }
  }
});

test('Dựng từng bước: 4 bước hiển thị có chú thích SGK và đúng dụng cụ', () => {
  const tools = {
    ccc: ['ruler', 'compass', 'compass', 'ruler'],
    cgc: ['ruler', 'prot', 'compass', 'ruler'],
    gcg: ['ruler', 'prot', 'prot', 'ruler'],
    v2l: ['ruler', 'eke', 'compass', 'ruler'],
    vhl: ['ruler', 'eke', 'compass', 'ruler'],
    vha: ['ruler', 'prot', 'prot', 'ruler'],
  };
  for (const [k, vals] of CASES.slice(0, 6)) {
    const { steps } = triangleSteps(k, vals, { A: 'A', B: 'B', C: 'C' }, { construct: true });
    const groups = displaySteps(steps);
    assert.equal(groups.length, 4, k);
    groups.forEach((g) => assert.ok(g.caption && !g.caption.startsWith('Vẽ thêm'), `${k}: thiếu chú thích`));
    assert.deepEqual(groups.map((g) => toolOfOp(driverStep(g.raw)?.op)), tools[k], k);
  }
  const { steps } = triangleSteps('ccc', [4, 6, 5], { A: 'A', B: 'B', C: 'C' }, { construct: true });
  assert.match(displaySteps(steps)[0].caption, /BC = 6 cm/);
  assert.match(displaySteps(steps)[2].caption, /cắt cung trước tại A/);
});

test('ghi số đo đã cho: độ dài tự cập nhật (giữ 2 chữ số khi đề cho 3,25), góc "auto", góc vuông', () => {
  const { steps } = triangleSteps('ccc', [3.25, 4.5, 6.1], undefined, {});
  const lens = steps.filter((s) => s.op === 'length_mark');
  assert.equal(lens.length, 3);
  assert.equal(lens[0].digits, 2);
  const cg = triangleSteps('gcg', [6, 60, 45]).steps.filter((s) => s.op === 'angle_mark');
  assert.deepEqual(cg.map((s) => [s.text, s.arcs || 1]), [['auto', 1], ['auto', 2]]);
  const v = triangleSteps('vha', [5, 35]).steps;
  assert.ok(v.some((s) => s.op === 'right_angle' && s.of[1] === 'A'));
  // tắt ghi số đo: chỉ còn kí hiệu góc vuông
  const off = triangleSteps('v2l', [3, 4], undefined, { numbers: false }).steps;
  assert.deepEqual(off.filter((s) => ['length_mark', 'angle_mark', 'right_angle'].includes(s.op)).map((s) => s.op), ['right_angle']);
});

test('báo lỗi dễ hiểu khi không dựng được', () => {
  assert.match(triangleCoords('ccc', [1, 2, 5]).error, /bất đẳng thức tam giác/);
  assert.match(triangleCoords('ccc', [2, 4, 2]).error, /không lớn hơn/); // suy biến (thẳng hàng)
  assert.match(triangleCoords('gcg', [5, 100, 80]).error, /nhỏ hơn 180°/);
  assert.match(triangleCoords('cgc', [5, 180, 4]).error, /nhỏ hơn 180°/);
  assert.match(triangleCoords('vhl', [3, 5]).error, /Cạnh huyền/);
  assert.match(triangleCoords('vhl', [4, 4]).error, /Cạnh huyền/);
  assert.match(triangleCoords('vha', [5, 95]).error, /nhỏ hơn 90°/);
  assert.match(triangleCoords('v2l', [3, -1]).error, /Hãy nhập đủ/);
  assert.match(triangleCoords('v2l', [3, NaN]).error, /Hãy nhập đủ/);
  assert.match(triangleCoords('ccc', [60, 50, 40]).error, /dài quá/);
  assert.ok(triangleSteps('ccc', [1, 2, 5]).error);
});

test('tên ba đỉnh và nhãn ô nhập', () => {
  assert.deepEqual(parseTriNames('MNP'), { A: 'M', B: 'N', C: 'P' });
  assert.deepEqual(parseTriNames("A'B'C'"), { A: "A'", B: "B'", C: "C'" });
  assert.deepEqual(parseTriNames('a b c'), { A: 'A', B: 'B', C: 'C' });
  assert.equal(parseTriNames('AAB'), null);
  assert.equal(parseTriNames('AB'), null);
  const N = { A: 'D', B: 'E', C: 'F' };
  assert.equal(fieldLabel({ t: 's', a: 'B', b: 'C', hyp: true }, N), 'EF (cạnh huyền)');
  assert.equal(fieldLabel({ t: 'a', v: 'B' }, N), 'Góc E');
});

test('Dựng từng bước rồi kéo đỉnh đáy: đỉnh thứ ba giữ đúng nhánh, cung compa vẫn đi qua giao điểm', () => {
  for (const [k, vals] of CASES.slice(0, 6)) {
    const { steps } = triangleSteps(k, vals, { A: 'A', B: 'B', C: 'C' }, { construct: true });
    // kéo đỉnh đáy thứ hai (C hoặc B) sang trái và lên trên khá xa
    const moving = steps.find((s) => s.op === 'point' && s.stage === 1 && steps.indexOf(s) === 1);
    moving.at = [moving.at[0] * 0.5, moving.at[0] * 0.4];
    const S = solveFigure(steps);
    assert.deepEqual(S.errors, [], `${k}: ${S.errors.join('; ')}`);
    const meet = steps.find((s) => s.op === 'intersect');
    const [u, v] = meet.left_of.map((id) => S.objs.get(id));
    const q = S.objs.get(meet.id);
    assert.ok((v.x - u.x) * (q.y - u.y) - (v.y - u.y) * (q.x - u.x) > 0, `${k}: đỉnh phải nằm bên trái (phía trên) cạnh đáy`);
    for (const a of steps.filter((s) => s.op === 'arc')) {
      const o = S.objs.get(a.id), p = S.objs.get(a.aim);
      const th = Math.atan2(p.y - o.c.y, p.x - o.c.x);
      assert.ok(Math.abs((o.arc.t0 + o.arc.t1) / 2 - th) < 1e-9, `${k}: cung ${a.id} phải quay về phía ${a.aim}`);
    }
  }
});
