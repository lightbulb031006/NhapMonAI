// Test phần tính toán của dụng cụ vẽ ảo (thước, compa, ê ke, thước đo góc) dùng khi phát lại.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toolOfOp, driverStep, rulerLen, rulerPose, ekePose, compassHead, protractorPlan,
  lineX, planStep, frameAt, nA, PROT_R, DRAW_END,
} from '../../boards/static/boards/js/tools2d.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const nearP = (p, q, eps = 1e-6) => { near(p.x, q.x, eps); near(p.y, q.y, eps); };
const P = (x, y) => ({ x, y });

// ---------------------------------------------------------------- ánh xạ op → dụng cụ
test('mỗi loại bước dùng đúng dụng cụ', () => {
  assert.equal(toolOfOp('segment'), 'ruler');
  assert.equal(toolOfOp('polygon'), 'ruler');
  assert.equal(toolOfOp('line'), 'ruler');
  assert.equal(toolOfOp('circle'), 'compass');
  assert.equal(toolOfOp('midpoint'), 'compass');
  assert.equal(toolOfOp('angle_bisector'), 'compass');
  assert.equal(toolOfOp('foot'), 'eke');
  assert.equal(toolOfOp('perpendicular'), 'eke');
  assert.equal(toolOfOp('parallel'), 'eke');
  assert.equal(toolOfOp('rotate'), 'prot');
  assert.equal(toolOfOp('right_angle'), null);
  assert.equal(toolOfOp('equal_marks'), null);
  assert.equal(toolOfOp('point'), null);
});

test('bước cầm lái: chân đường vuông góc được ưu tiên hơn đoạn thẳng vẽ kèm', () => {
  const raw = [{ op: 'segment', of: ['A', 'H'] }, { op: 'foot', id: 'H', from: 'A', to: 'BC' }];
  assert.equal(driverStep(raw).op, 'foot');
  assert.equal(driverStep([{ op: 'equal_marks' }]), null);
});

// ---------------------------------------------------------------- thước
test('chiều dài thước làm tròn lên theo cm, trong khoảng 200–1000 px', () => {
  assert.equal(rulerLen(100), 200);
  assert.equal(rulerLen(400), 440);
  assert.equal(rulerLen(5000), 1000);
});

test('thước đặt dọc đoạn, thân thước tránh phía có hình', () => {
  const a = P(100, 300), b = P(400, 300);
  // Các điểm của hình nằm phía dưới (y lớn hơn) → thân thước phải nằm phía trên.
  const r = rulerPose(a, b, [P(200, 330), P(300, 340)]);
  near(r.pose.a, 0); // luôn kẻ theo chiều a → b, vạch 0 ở a
  nearP(r.from, a);
  nearP(r.to, b);
  assert.equal(r.pose.flip, true, 'phải lật thân thước sang phía trên');
  const s = r.pose.flip ? -1 : 1;
  const n = { x: -Math.sin(r.pose.a) * s, y: Math.cos(r.pose.a) * s }; // phía thân thước nằm
  assert.ok(n.y < 0, 'thân thước phải ở phía trên, không che các điểm bên dưới');
  // Không có gì che thì để thước nằm ở phía mặc định.
  const r2 = rulerPose(a, b, []);
  near(r2.pose.a, 0);
  nearP(r2.from, a);
  assert.equal(r2.pose.flip, false);
});

// ---------------------------------------------------------------- ê ke
test('ê ke: đỉnh góc vuông ở điểm cho trước, hai cạnh đúng hai hướng', () => {
  const V = P(200, 200);
  for (const [dBase, dPerp] of [[0, Math.PI / 2], [0, -Math.PI / 2], [1.2, 1.2 + Math.PI / 2], [1.2, 1.2 - Math.PI / 2]]) {
    const e = ekePose(V, dBase, dPerp, 150, 120);
    nearP(P(e.x, e.y), V, 1e-9);
    const legs = [e.a, e.a + Math.PI / 2].map((t) => nA(t));
    for (const d of [dBase, dPerp]) assert.ok(legs.some((t) => Math.abs(nA(t - d)) < 1e-9), `thiếu cạnh theo hướng ${d}`);
  }
});

// ---------------------------------------------------------------- compa
test('khớp nối compa cách đều kim và ngòi chì, nằm phía trên', () => {
  const pose = { kind: 'compass', x: 300, y: 300, r: 160, phi: 0 };
  const { pen, head } = compassHead(pose);
  nearP(pen, P(460, 300), 1e-9);
  near(Math.hypot(head.x - pose.x, head.y - pose.y), Math.hypot(head.x - pen.x, head.y - pen.y), 1e-6);
  assert.ok(head.y < pose.y, 'đỉnh compa hướng lên');
});

// ---------------------------------------------------------------- thước đo góc
test('thước đo góc: góc dương đọc hàng ngoài, góc âm lật thước đọc hàng trong', () => {
  const V = P(200, 200);
  const up = protractorPlan(V, 0, 60 * Math.PI / 180); // quay 60° (toán học) → trên bảng là -60°
  near(up.pose.a, 0);
  near(up.read, 60, 1e-9);
  assert.equal(up.inner, false);
  near(up.markAngle, -60 * Math.PI / 180, 1e-9);
  assert.equal(up.pose.R, PROT_R);

  const dn = protractorPlan(V, 0, -50 * Math.PI / 180);
  near(dn.pose.a, Math.PI);
  near(dn.read, 130, 1e-9);
  assert.equal(dn.inner, true);
  near(dn.markAngle, 50 * Math.PI / 180, 1e-9);
  // Vạch đọc phải nằm đúng hướng cần đánh dấu: hướng thế giới của số đọc d là a − d.
  near(nA(dn.pose.a - dn.read * Math.PI / 180 - dn.markAngle), 0, 1e-9);
});

test('giao hai đường thẳng', () => {
  nearP(lineX(P(0, 0), P(10, 0), P(4, -5), P(4, 5)), P(4, 0), 1e-9);
  assert.equal(lineX(P(0, 0), P(10, 0), P(0, 3), P(10, 3)), null);
});

// ---------------------------------------------------------------- lập kế hoạch
// Hình giả: tam giác ABC với BC nằm ngang, đường cao AH, đường tròn tâm O.
const PTS = {
  A: P(200, 100), B: P(100, 300), C: P(400, 300), H: P(200, 300), O: P(250, 200), M: P(250, 300),
  "B'": P(50, 170),
};
const STEP = {
  seg: { op: 'segment', of: ['B', 'C'] },
  foot: { op: 'foot', id: 'H', from: 'A', to: 'BC' },
  circle: { op: 'circle', id: 'c1', center: 'O', radius: 2 },
  mid: { op: 'midpoint', id: 'M', of: ['B', 'C'] },
  perp: { op: 'perpendicular', id: 'd', through: 'A', to: 'BC' },
  rot: { op: 'rotate', id: "B'", of: 'B', around: 'A', angle: 60 },
  tri: { op: 'polygon', of: ['A', 'B', 'C'] },
};
const PRIMS = new Map([
  [STEP.seg, [{ seg: [PTS.B, PTS.C] }]],
  ['BC', [{ seg: [PTS.B, PTS.C] }]],
  [STEP.foot, []],
  [STEP.circle, [{ circle: { c: PTS.O, r: 80 } }]],
  [STEP.mid, []],
  [STEP.perp, [{ seg: [P(200, 60), P(200, 340)] }]],
  [STEP.rot, []],
  [STEP.tri, [{ seg: [PTS.A, PTS.B] }, { seg: [PTS.B, PTS.C] }, { seg: [PTS.C, PTS.A] }]],
]);
const G = {
  point: (id) => PTS[id] || null,
  prims: (ref) => PRIMS.get(ref) || [],
  avoid: Object.values(PTS),
};
const group = (...raw) => ({ raw, points: [], curves: [], marks: [] });

test('vẽ đoạn thẳng → một chặng dùng thước, bút chạy đúng hai đầu', () => {
  const plan = planStep(group(STEP.seg), G);
  assert.equal(plan.tool, 'ruler');
  assert.equal(plan.phases.length, 1);
  const { from, to } = plan.phases[0].pen;
  const ends = [PTS.B, PTS.C];
  assert.ok(ends.some((e) => e.x === from.x && e.y === from.y));
  assert.ok(ends.some((e) => e.x === to.x && e.y === to.y));
  assert.notEqual(from.x === to.x && from.y === to.y, true);
});

test('đa giác → mỗi cạnh một chặng thước', () => {
  const plan = planStep(group(STEP.tri), G);
  assert.equal(plan.tool, 'ruler');
  assert.equal(plan.phases.length, 3);
  near(plan.phases.reduce((t, f) => t + f.w, 0), 1, 1e-9);
});

test('đường tròn → compa quay đúng một vòng từ -90°', () => {
  const plan = planStep(group(STEP.circle), G);
  assert.equal(plan.tool, 'compass');
  assert.equal(plan.phases.length, 1);
  const pen = plan.phases[0].pen;
  assert.equal(pen.kind, 'arc');
  near(pen.a0, -Math.PI / 2);
  near(pen.a1 - pen.a0, 2 * Math.PI);
  near(pen.r, 80);
  nearP(plan.phases[0].pose, PTS.O);
});

test('trung điểm → hai cung compa rồi thước', () => {
  const plan = planStep(group(STEP.mid), G);
  assert.equal(plan.tool, 'compass');
  assert.equal(plan.phases.length, 3);
  assert.equal(plan.phases[0].pen.kind, 'arc');
  assert.equal(plan.phases[1].pen.kind, 'arc');
  near(plan.phases[0].pen.r, plan.phases[1].pen.r, 1e-9); // giữ nguyên độ mở compa
  assert.ok(plan.phases[0].pen.r > 150 / 2, 'bán kính phải lớn hơn nửa đoạn');
  assert.equal(plan.phases[2].pose.kind, 'ruler');
});

test('chân đường vuông góc → ê ke trượt dọc đường gốc rồi kẻ', () => {
  const plan = planStep(group(STEP.foot, { op: 'segment', of: ['A', 'H'] }), G);
  assert.equal(plan.tool, 'eke');
  assert.equal(plan.phases.length, 2);
  assert.equal(plan.phases[0].pen, null);
  nearP(P(plan.phases[1].pose.x, plan.phases[1].pose.y), PTS.H, 1e-9);
  // Một cạnh góc vuông nằm trên BC (nằm ngang), cạnh kia đi qua A.
  const e = plan.phases[1].pose;
  const legs = [e.a, e.a + Math.PI / 2].map(nA);
  assert.ok(legs.some((t) => Math.abs(nA(t)) < 1e-9 || Math.abs(nA(t - Math.PI)) < 1e-9), 'thiếu cạnh nằm trên BC');
  nearP(plan.phases[1].pen.from, PTS.H, 1e-9);
  nearP(plan.phases[1].pen.to, PTS.A, 1e-9);
});

test('đường vuông góc qua một điểm → ê ke đặt tại giao điểm với đường gốc', () => {
  const plan = planStep(group(STEP.perp), G);
  assert.equal(plan.tool, 'eke');
  nearP(P(plan.phases[1].pose.x, plan.phases[1].pose.y), P(200, 300), 1e-9);
});

test('phép quay → thước đo góc có vạch cần đánh dấu rồi thước kẻ', () => {
  const plan = planStep(group(STEP.rot), G);
  assert.equal(plan.tool, 'prot');
  assert.equal(plan.phases[0].pose.kind, 'prot');
  assert.ok(plan.phases[0].mark && plan.phases[0].mark.read > 0);
  assert.equal(plan.phases[1].pose.kind, 'ruler');
});

test('bước chỉ có kí hiệu hoặc điểm tự do thì không dùng dụng cụ', () => {
  assert.equal(planStep(group({ op: 'right_angle', of: ['A', 'H', 'B'] }), G), null);
  assert.equal(planStep(group({ op: 'point', id: 'A' }), G), null);
  assert.equal(planStep(null, G), null);
});

// ---------------------------------------------------------------- tư thế theo tiến độ
test('frameAt: dụng cụ trượt vào, bút chạy hết đoạn, rồi mờ dần và tắt', () => {
  const plan = planStep(group(STEP.seg), G);
  const target = plan.phases[0].pose;

  const a = frameAt(plan, 0.02, null);
  assert.ok(a.alpha < 1 && a.alpha > 0, 'mới hiện thì còn mờ');
  assert.equal(a.pen, null, 'đang trượt tới thì chưa có bút chì');
  assert.ok(Math.hypot(a.pose.x - target.x, a.pose.y - target.y) > 30, 'tư thế còn xa chỗ cần đặt');

  const b = frameAt(plan, 0.5, null);
  near(b.pose.x, target.x, 1e-9);
  near(b.pose.y, target.y, 1e-9);
  assert.ok(b.pen, 'đang kẻ thì phải thấy bút chì');
  const { from, to } = plan.phases[0].pen;
  const t = (b.pen.x - from.x) / (to.x - from.x);
  assert.ok(t > 0.2 && t < 0.95, `bút chì phải ở giữa đoạn (t=${t})`);

  const c = frameAt(plan, 0.9, null);
  assert.ok(c.alpha < 1, 'sau khi vẽ xong thì dụng cụ mờ dần');
  assert.equal(frameAt(plan, 1, null), null, 'xong bước thì không còn dụng cụ');
  assert.equal(frameAt(null, 0.5, null), null);
});

test('frameAt: bút chì tới đúng cuối đoạn ở mốc vẽ xong', () => {
  const plan = planStep(group(STEP.seg), G);
  const fr = frameAt(plan, DRAW_END, null);
  nearP(fr.pen, plan.phases[0].pen.to, 1e-6);
});

test('frameAt: nhiều chặng thì cung đã vẽ ở chặng trước được giữ lại', () => {
  const plan = planStep(group(STEP.mid), G);
  const first = frameAt(plan, 0.2, null);
  assert.equal(first.phase, 0);
  assert.equal(first.traces.length, 1);
  const second = frameAt(plan, 0.5, null);
  assert.equal(second.phase, 1);
  assert.equal(second.traces.length, 2, 'cung thứ nhất vẫn còn trên bảng');
  near(second.traces[0].t, 1);
  const last = frameAt(plan, 0.8, null);
  assert.equal(last.phase, 2);
  assert.equal(last.tool, 'compass'); // dụng cụ của bước, tư thế đổi sang thước
  assert.equal(last.pose.kind, 'ruler');
});

test('frameAt: tư thế trượt từ tư thế khung trước (không nhảy)', () => {
  const plan = planStep(group(STEP.seg), G);
  const prev = { ...plan.phases[0].pose, x: plan.phases[0].pose.x - 500, y: plan.phases[0].pose.y };
  const fr = frameAt(plan, 0.04, prev);
  assert.ok(fr.pose.x < plan.phases[0].pose.x - 100, 'phải còn ở gần tư thế cũ');
});

test('cung compa `arc`, tia theo góc `angle_ray`, nhiều đoạn trong một bước', () => {
  const B = { x: 100, y: 300 }, C = { x: 340, y: 300 }, far = { x: 220, y: 92 };
  const arcStep = { op: 'arc', id: '#a1', center: 'B', radius: 4, near: [1, 4] };
  const rayStep = { op: 'angle_ray', id: '#t1', vertex: 'B', from: 'C', angle: 60, dir: 1, show: 'ray' };
  const s1 = { op: 'segment', of: ['A', 'B'] }, s2 = { op: 'segment', of: ['A', 'C'] };
  const A = { x: 160, y: 140 };
  const pts = { A, B, C };
  const g = {
    point: (r) => pts[r] || null,
    prims: (ref) => {
      if (ref === arcStep) return [{ circle: { c: B, r: 160 }, arc: [-1.9, -1.2] }];
      if (ref === rayStep) return [{ seg: [B, far] }];
      if (ref === s1) return [{ seg: [A, B] }];
      if (ref === s2) return [{ seg: [A, C] }];
      return [];
    },
    avoid: [],
  };
  const pa = planStep({ raw: [arcStep] }, g);
  assert.equal(pa.tool, 'compass');
  assert.equal(pa.phases.length, 1);
  assert.deepEqual([pa.phases[0].pen.a0, pa.phases[0].pen.a1], [-1.9, -1.2]);
  const pr = planStep({ raw: [rayStep] }, g);
  assert.equal(pr.tool, 'prot');
  assert.ok(pr.phases[0].mark && Math.abs(pr.phases[0].mark.read - 60) < 1e-9);
  assert.equal(pr.phases[1].pen.kind, 'line');
  const ps = planStep({ raw: [s1, s2] }, g);
  assert.equal(ps.tool, 'ruler');
  assert.equal(ps.phases.length, 2); // "Nối AB, AC": kẻ lần lượt hai đoạn
});
