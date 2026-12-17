// Chạy: node --test tests/js/replay.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { solveFigure } from '../../boards/static/boards/js/construct.js';
import { describeStep, displaySteps, groupCaption, num, refIds } from '../../boards/static/boards/js/replay.js';

// Tam giác ABC vuông tại A, đường cao AH (ví dụ trong ai/prompts.py).
const VUONG = [
  { id: 'A', op: 'point', at: [0, 0] },
  { id: 'B', op: 'point', at: [6, 0] },
  { id: 'C', op: 'point', at: [0, 4] },
  { op: 'polygon', of: ['A', 'B', 'C'] },
  { id: 'H', op: 'foot', from: 'A', to: 'BC' },
  { op: 'segment', of: ['A', 'H'] },
  { op: 'right_angle', of: ['B', 'A', 'C'] },
  { op: 'right_angle', of: ['A', 'H', 'B'] },
];

test('tách bước hiển thị: gộp điểm vào bước vẽ dùng tới chúng, kí hiệu gộp vào bước trước', () => {
  const g = displaySteps(VUONG);
  assert.equal(g.length, 2);
  // NV-4 (R2): kí hiệu góc vuông tại A ghi cuối danh sách nhưng A, B, C có từ bước 1 → hiện ngay ở bước 1.
  assert.deepEqual(g[0].raw.map((s) => s.op), ['point', 'point', 'point', 'polygon', 'right_angle']);
  assert.deepEqual(g[1].raw.map((s) => s.op), ['foot', 'segment', 'right_angle']);
  assert.equal(g[0].caption, 'Vẽ tam giác ABC, rồi kí hiệu góc vuông tại A');
  // Chú thích của foot đã nói việc vẽ đoạn AH → không lặp lại.
  assert.equal(g[1].caption, 'Kẻ AH vuông góc với BC tại H, rồi kí hiệu góc vuông tại H');
  assert.deepEqual(g.map((x) => x.index), [0, 1]);
});

test('bỏ bước hidden, giữ đúng thứ tự', () => {
  const steps = [
    { id: 'H', op: 'point', at: [0, 0] },
    { id: 'X', op: 'point', at: [1, 0], hidden: true },
    { id: 'd', op: 'line', through: ['H', 'X'], label: 'd' },
    { id: 'O', op: 'point', at: [0, 2.5] },
    { id: 'c', op: 'circle', center: 'O', through: 'H' },
    { id: 'M', op: 'on', of: 'd', near: [-4, 0], hidden: true },
  ];
  const g = displaySteps(steps);
  // H gộp vào bước vẽ d, O gộp vào bước vẽ đường tròn; điểm phụ ẩn X không hiện trong chú thích.
  assert.deepEqual(g.map((x) => x.caption), [
    'Kẻ đường thẳng d đi qua H',
    'Vẽ đường tròn tâm O đi qua H',
  ]);
  assert.deepEqual(g[0].raw.map((s) => s.id), ['H', 'd']);
  assert.ok(g.every((x) => x.raw.every((s) => !s.hidden)));
});

test('điểm không được bước vẽ nào dùng tới thì thành bước riêng', () => {
  const steps = [
    { id: 'A', op: 'point', at: [0, 0] },
    { id: 'B', op: 'point', at: [4, 0] },
    { id: 'C', op: 'point', at: [1, 3] },
    { op: 'segment', of: ['A', 'B'] },
  ];
  const g = displaySteps(steps);
  assert.deepEqual(g.map((x) => x.caption), ['Lấy điểm A', 'Lấy điểm B', 'Lấy điểm C', 'Vẽ đoạn thẳng AB']);
});

test('hình rỗng / toàn bước ẩn → không có bước hiển thị', () => {
  assert.deepEqual(displaySteps([]), []);
  assert.deepEqual(displaySteps([{ id: 'A', op: 'point', at: [0, 0], hidden: true }]), []);
  assert.deepEqual(displaySteps(undefined), []);
});

test('kí hiệu đứng đầu danh sách vẫn thành bước riêng', () => {
  const g = displaySteps([{ op: 'angle_mark', of: ['A', 'B', 'C'], text: '60°' }]);
  assert.equal(g.length, 1);
  assert.equal(g[0].caption, 'Kí hiệu góc ABC bằng 60°');
});

// Mỗi nét/điểm hiện trên hình phải thuộc đúng MỘT bước hiển thị, nếu không sẽ có thứ không bao giờ hiện ra
// (main.js đối chiếu nét với bước theo tham chiếu bước dựng).
test('các bước hiển thị phủ đủ mọi nét và điểm của hình đã giải', () => {
  for (const steps of [VUONG, [
    { id: 'A', op: 'point', at: [0, 0] },
    { id: 'B', op: 'point', at: [6, 0] },
    { id: 'C', op: 'point', at: [1, 4] },
    { op: 'polygon', of: ['A', 'B', 'C'] },
    { id: 'O', op: 'circumcenter', of: ['A', 'B', 'C'] },
    { id: 'w', op: 'circle', through: ['A', 'B', 'C'] },
    { id: 'M', op: 'midpoint', of: ['B', 'C'] },
    { op: 'segment', of: ['A', 'M'] },
    { op: 'equal_marks', of: [['B', 'M'], ['M', 'C']] },
  ]]) {
    const solved = solveFigure(steps);
    assert.deepEqual(solved.errors, []);
    const groups = displaySteps(steps);
    const owners = groups.flatMap((g) => g.raw);
    assert.equal(new Set(owners).size, owners.length, 'một bước không được nằm trong hai bước hiển thị');
    for (const g of solved.objs.values()) {
      if (g.step.hidden) continue;
      assert.ok(owners.includes(g.step), `thiếu bước ${g.step.id}`);
    }
    for (const s of solved.draws) assert.ok(owners.includes(s), `thiếu bước vẽ ${s.op}`);
  }
});

// ---------------------------------------------------------------- describeStep cho TỪNG op
const CTX = [
  { id: 'A', op: 'point', at: [0, 0] },
  { id: 'B', op: 'point', at: [6, 0] },
  { id: 'C', op: 'point', at: [0, 4] },
  { id: 'M', op: 'point', at: [2, 2] },
  { id: 'O', op: 'point', at: [1, 1] },
  { id: 'd', op: 'line', through: ['A', 'B'], label: 'd' },
  { id: 'e', op: 'line', through: ['A', 'C'], show: 'segment' },
  { id: 'c', op: 'circle', center: 'O', through: 'A' },
  { id: 'w', op: 'circle', through: ['A', 'B', 'C'] },
];
const say = (s) => describeStep(s, CTX);

test('describeStep: các op sinh điểm', () => {
  assert.equal(say({ id: 'A', op: 'point', at: [0, 0] }), 'Lấy điểm A');
  assert.equal(say({ id: 'P', op: 'on', of: 'd', near: [1, 0] }), 'Lấy điểm P trên đường thẳng d');
  assert.equal(say({ id: 'P', op: 'on', of: 'c' }), 'Lấy điểm P trên đường tròn (O)');
  assert.equal(say({ id: 'P', op: 'on', of: 'e' }), 'Lấy điểm P trên đoạn thẳng e');
  assert.equal(say({ id: 'M', op: 'midpoint', of: ['B', 'C'] }), 'Lấy M là trung điểm của BC');
  assert.equal(say({ id: 'P', op: 'ratio', of: ['A', 'B'], t: 0.5 }), 'Lấy điểm P sao cho AP = 0,5·AB');
  assert.equal(say({ id: 'H', op: 'foot', from: 'A', to: 'BC' }), 'Kẻ AH vuông góc với BC tại H');
  assert.equal(say({ id: 'I', op: 'intersect', of: ['d', 'c'] }), 'Gọi I là giao điểm của d và (O)');
  assert.equal(say({ id: 'T', op: 'tangent_point', from: 'M', circle: 'c' }),
    'Gọi T là tiếp điểm của tiếp tuyến kẻ từ M tới đường tròn (O)');
  assert.equal(say({ id: 'G', op: 'centroid', of: ['A', 'B', 'C'] }), 'Lấy G là trọng tâm tam giác ABC');
  assert.equal(say({ id: 'O', op: 'circumcenter', of: ['A', 'B', 'C'] }), 'Lấy O là tâm đường tròn ngoại tiếp tam giác ABC');
  assert.equal(say({ id: 'I', op: 'incenter', of: ['A', 'B', 'C'] }), 'Lấy I là tâm đường tròn nội tiếp tam giác ABC');
  assert.equal(say({ id: 'H', op: 'orthocenter', of: ['A', 'B', 'C'] }), 'Lấy H là trực tâm tam giác ABC');
  assert.equal(say({ id: "A'", op: 'reflect', of: 'A', over: 'O' }), "Lấy A' là điểm đối xứng của A qua điểm O");
  assert.equal(say({ id: "A'", op: 'reflect', of: 'A', over: 'd' }), "Lấy A' là điểm đối xứng của A qua đường thẳng d");
  assert.equal(say({ id: "A'", op: 'rotate', of: 'A', around: 'O', angle: 90 }),
    "Lấy A' là ảnh của A khi quay quanh O một góc 90°");
  assert.equal(say({ id: 'D', op: 'translate', of: 'A', by: ['B', 'C'] }),
    'Lấy D là ảnh của A qua phép tịnh tiến theo vectơ BC');
});

test('describeStep: các op sinh đường', () => {
  assert.equal(say({ id: 'f', op: 'line', through: ['A', 'B'] }), 'Kẻ đường thẳng AB');
  assert.equal(say({ id: 'f', op: 'line', through: ['A', 'B'], label: 'd' }), 'Kẻ đường thẳng d đi qua A, B');
  assert.equal(say({ id: 'f', op: 'line', through: ['A', 'B'], show: 'segment' }), 'Vẽ đoạn thẳng AB');
  assert.equal(say({ id: 'f', op: 'line', through: ['A', 'B'], show: 'ray' }), 'Vẽ tia AB');
  assert.equal(say({ id: 'f', op: 'parallel', through: 'M', to: 'BC' }), 'Kẻ đường thẳng qua M song song với BC');
  assert.equal(say({ id: 'f', op: 'perpendicular', through: 'M', to: 'BC', label: 'n' }),
    'Kẻ đường thẳng n qua M vuông góc với BC');
  assert.equal(say({ id: 'f', op: 'perp_bisector', of: ['B', 'C'] }), 'Kẻ đường trung trực của đoạn thẳng BC');
  assert.equal(say({ id: 'f', op: 'angle_bisector', of: ['A', 'B', 'C'] }), 'Kẻ tia phân giác của góc ABC');
  assert.equal(say({ id: 'f', op: 'tangent', at: 'A', circle: 'c' }), 'Kẻ tiếp tuyến của đường tròn (O) tại A');
});

test('describeStep: đường tròn các kiểu', () => {
  assert.equal(say({ id: 'k', op: 'circle', through: ['A', 'B', 'C'] }), 'Vẽ đường tròn đi qua A, B, C');
  assert.equal(say({ id: 'k', op: 'circle', center: 'O', through: 'A' }), 'Vẽ đường tròn tâm O đi qua A');
  assert.equal(say({ id: 'k', op: 'circle', center: 'O', radius: 2.5 }), 'Vẽ đường tròn tâm O bán kính 2,5');
  assert.equal(say({ id: 'k', op: 'circle', center: 'O', tangent_to: 'BC' }), 'Vẽ đường tròn tâm O tiếp xúc với BC');
  assert.equal(say({ id: 'k', op: 'circle', diameter: ['A', 'B'] }), 'Vẽ đường tròn đường kính AB');
  assert.equal(say({ id: 'k', op: 'circle', incircle: ['A', 'B', 'C'] }), 'Vẽ đường tròn nội tiếp tam giác ABC');
  assert.equal(say({ id: 'k', op: 'circle', excircle: ['A', 'B', 'C'] }),
    'Vẽ đường tròn bàng tiếp trong góc A của tam giác ABC');
});

test('describeStep: bước chỉ để vẽ và kí hiệu', () => {
  assert.equal(say({ op: 'segment', of: ['A', 'B'] }), 'Vẽ đoạn thẳng AB');
  assert.equal(say({ op: 'segment', of: ['A', 'B'], dashed: true }), 'Kẻ đoạn thẳng AB (nét đứt)');
  assert.equal(say({ op: 'polygon', of: ['A', 'B', 'C'] }), 'Vẽ tam giác ABC');
  assert.equal(say({ op: 'polygon', of: ['A', 'B', 'C', 'M'] }), 'Vẽ tứ giác ABCM');
  assert.equal(say({ op: 'right_angle', of: ['B', 'A', 'C'] }), 'Kí hiệu góc vuông tại A');
  assert.equal(say({ op: 'equal_marks', of: [['A', 'B'], ['A', 'C']], count: 2 }), 'Kí hiệu các đoạn AB, AC bằng nhau');
  assert.equal(say({ op: 'angle_mark', of: ['A', 'B', 'C'] }), 'Kí hiệu góc ABC');
  assert.equal(say({ op: 'angle_mark', of: ['A', 'B', 'C'], text: '60°' }), 'Kí hiệu góc ABC bằng 60°');
  assert.equal(say({ op: 'angle_mark', of: ['A', 'B', 'C'], text: 'auto' }), 'Kí hiệu góc ABC');
  assert.equal(say({ op: 'parallel_marks', of: [['A', 'B'], ['M', 'C']] }), 'Kí hiệu các đoạn AB, MC song song');
  assert.equal(say({ op: 'length_mark', of: [['A', 'B']] }), 'Ghi độ dài đoạn AB');
  assert.equal(say({ op: 'khong_biet' }), 'Vẽ thêm');
  assert.equal(say(null), 'Vẽ thêm');
});

test('describeStep dùng label thay cho id', () => {
  const ctx = [{ id: 'p1', op: 'point', at: [0, 0], label: 'A' }, { id: 'p2', op: 'point', at: [1, 0], label: 'B' }];
  assert.equal(describeStep({ op: 'segment', of: ['p1', 'p2'] }, ctx), 'Vẽ đoạn thẳng AB');
  assert.equal(describeStep({ id: 'm', op: 'midpoint', of: ['p1', 'p2'], label: 'M' }, ctx),
    'Lấy M là trung điểm của AB');
});

test('groupCaption nối hai việc bằng ", rồi"', () => {
  const raw = [{ id: 'M', op: 'midpoint', of: ['B', 'C'] }, { op: 'segment', of: ['A', 'M'] }];
  assert.equal(groupCaption(raw, [...CTX, ...raw]), 'Lấy M là trung điểm của BC, rồi vẽ đoạn thẳng AM');
});

test('num: dấu phẩy thập phân, bỏ số 0 vô nghĩa', () => {
  assert.equal(num(3), '3');
  assert.equal(num(0.5), '0,5');
  assert.equal(num(2.25), '2,25');
  assert.equal(num(-1.5), '-1,5');
});

test('refIds lấy đủ tên được tham chiếu (để biết bước vẽ dùng điểm nào)', () => {
  assert.deepEqual(refIds({ op: 'polygon', of: ['A', 'B', 'C'] }), ['A', 'B', 'C']);
  assert.deepEqual(refIds({ op: 'equal_marks', of: [['A', 'B'], ['A', 'C']] }), ['A', 'B', 'A', 'C']);
  assert.deepEqual(refIds({ op: 'circle', center: 'O', through: 'A' }), ['A', 'O']);
  assert.deepEqual(refIds({ op: 'tangent', at: 'A', circle: 'c' }), ['c', 'A']);
  assert.deepEqual(refIds({ op: 'point', at: [1, 2] }), []);
});

test('chú thích viết sẵn (caption) và gộp bước theo `stage`; chú thích các op mới', async () => {
  const { describeStep: ds, displaySteps: dsp } = await import('../../boards/static/boards/js/replay.js');
  const steps = [
    { op: 'point', id: 'B', at: [0, 0], stage: 1, caption: 'Vẽ đoạn BC = 6 cm.' },
    { op: 'point', id: 'C', at: [6, 0], stage: 1 },
    { op: 'segment', of: ['B', 'C'], stage: 1 },
    { op: 'arc', id: '#a1', center: 'B', radius: 4, near: [1, 4], stage: 2 },
    { op: 'arc', id: '#a2', center: 'C', radius: 5, near: [1, 4], stage: 3 },
    { op: 'intersect', id: 'A', of: ['#a1', '#a2'], stage: 3 },
    { op: 'fill', of: ['A', 'B', 'C'] },
  ];
  const g = dsp(steps);
  assert.equal(g.length, 3);
  assert.equal(g[0].caption, 'Vẽ đoạn BC = 6 cm.');
  assert.equal(g[1].caption, 'Vẽ cung tròn tâm B bán kính 4 cm');
  assert.match(g[2].caption, /cung tròn tâm C bán kính 5 cm, rồi gọi A là giao điểm của \(B\) và \(C\)/);
  assert.equal(g[2].marks.length, 1); // tô màu gộp vào bước trước, hiện ở cuối
  assert.equal(ds({ op: 'fill', of: ['A', 'B', 'C'] }), 'Tô màu miền ABC');
  assert.equal(ds({ op: 'angle_ray', vertex: 'B', from: 'C', angle: 60, label: 'x' }), 'Vẽ tia Bx tạo với BC góc 60°');
  assert.equal(ds({ op: 'angle_point', id: 'A', vertex: 'B', from: 'C', angle: 30, length: 2.5 }), 'Lấy điểm A sao cho góc CBA = 30°, BA = 2,5 cm');
});

// ---------------------------------------------------------------- Đợt sửa lỗi S1
import * as s1Replay from '../../boards/static/boards/js/replay.js';
import { triangleSteps as s1TriSteps } from '../../boards/static/boards/js/triangle.js';

test('S1-15: "Từng bước" chỉ có khi phát lại được nhiều hơn một bước', () => {
  assert.equal(typeof s1Replay.canReplay, 'function');
  const now = s1TriSteps('ccc', [4, 6, 5], { A: 'A', B: 'B', C: 'C' }, { construct: false, numbers: true });
  assert.equal(s1Replay.canReplay(now.steps), false, 'tam giác "Vẽ ngay" chỉ có 1 bước');
  const sgk = s1TriSteps('ccc', [4, 6, 5], { A: 'A', B: 'B', C: 'C' }, { construct: true, numbers: true });
  assert.equal(s1Replay.canReplay(sgk.steps), true);
  assert.equal(s1Replay.canReplay(VUONG), true);
  assert.equal(s1Replay.canReplay([]), false);
});
