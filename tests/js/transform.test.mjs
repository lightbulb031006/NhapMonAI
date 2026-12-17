// Chạy: node --test tests/js/transform.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { pinBranches, solveFigure } from '../../boards/static/boards/js/construct.js';
import { describeStep, displaySteps } from '../../boards/static/boards/js/replay.js';
import {
  buildTransform, dropSlider, parseTfNumber, primeName, renameSlider, resolveTf, sliderFrac, sliderName, sliderStep, sliderText,
  sliderUsers, sliderValue, tfPoint, tfSource, validSliderName,
} from '../../boards/static/boards/js/transform.js';

const near = (p, x, y, eps = 1e-9) => assert.ok(Math.abs(p.x - x) < eps && Math.abs(p.y - y) < eps, `(${p.x}, ${p.y}) ≠ (${x}, ${y})`);
const pt = (S, id) => S.objs.get(id);

const TRI = [
  { id: 'A', op: 'point', at: [0, 0] },
  { id: 'B', op: 'point', at: [4, 0] },
  { id: 'C', op: 'point', at: [1, 3] },
  { op: 'polygon', of: ['A', 'B', 'C'] },
  { id: 'O', op: 'point', at: [-2, -1] },
];

test('dilate: ảnh qua phép vị tự (k dương, âm, phân số)', () => {
  const S = solveFigure([...TRI,
    { id: 'P', op: 'dilate', of: 'B', center: 'O', k: 2 },
    { id: 'Q', op: 'dilate', of: 'B', center: 'O', k: -1 },
    { id: 'R', op: 'dilate', of: 'C', center: 'A', k: 0.5 }]);
  assert.deepEqual(S.errors, []);
  near(pt(S, 'P'), 10, 1);
  near(pt(S, 'Q'), -8, -2);
  near(pt(S, 'R'), 0.5, 1.5);
  assert.equal(describeStep({ id: 'P', op: 'dilate', of: 'B', center: 'O', k: 2 }, TRI),
    'Lấy P là ảnh của B qua phép vị tự tâm O tỉ số 2');
});

test('thanh trượt: giá trị dùng trong rotate, ratio, dilate, bán kính; kẹp trong [min, max]', () => {
  const steps = [...TRI,
    { op: 'param', id: 'α', min: 0, max: 360, step: 1, value: 90, unit: 'deg' },
    { op: 'param', id: 'k', min: -5, max: 5, value: 3 },
    { op: 'param', id: 't', min: 0, max: 1, value: 0.25 },
    { id: 'B1', op: 'rotate', of: 'B', around: 'A', angle: { param: 'α' } },
    { id: 'B2', op: 'dilate', of: 'B', center: 'A', k: { param: 'k' } },
    { id: 'M', op: 'ratio', of: ['A', 'B'], t: { param: 't' } },
    { id: '#c', op: 'circle', center: 'A', radius: { param: 'k' } },
    { id: 'X', op: 'on', of: '#c', near: [0, 10] },
  ];
  let S = solveFigure(steps);
  assert.deepEqual(S.errors, []);
  near(pt(S, 'B1'), 0, 4);
  near(pt(S, 'B2'), 12, 0);
  near(pt(S, 'M'), 1, 0);
  near(pt(S, 'X'), 0, 3);
  assert.equal(S.params.get('α'), 90);
  // Kéo thanh trượt = đổi `value`; ngoài khoảng thì kẹp lại.
  steps[5] = { ...steps[5], value: 180 };
  steps[6] = { ...steps[6], value: 99 };
  S = solveFigure(steps);
  near(pt(S, 'B1'), -4, 0);
  near(pt(S, 'B2'), 20, 0);
  // Tên thanh trượt chưa có → lỗi bước, không làm hỏng bước khác.
  const bad = solveFigure([...TRI, { id: 'Z', op: 'rotate', of: 'B', around: 'A', angle: { param: 'β' } }]);
  assert.equal(bad.errors.length, 1);
  assert.ok(bad.objs.has('C'));
  // Thanh trượt không phải bước phát lại; chú thích ghi đúng tên thanh trượt.
  assert.ok(displaySteps(steps).every((g) => g.raw.every((s) => s.op !== 'param')));
  assert.equal(describeStep(steps[8], steps), 'Lấy B1 là ảnh của B khi quay quanh A một góc α°');
});

test('giao điểm động: chọn nghiệm gần vị trí trước, biến mất thì ẩn tạm (missing), hiện lại đúng nhánh', () => {
  // Đường thẳng y = h cắt đường tròn (O; 5). P chọn nghiệm bên phải lúc đầu.
  const mk = (h) => [
    { id: 'O', op: 'point', at: [0, 0] },
    { id: '#c', op: 'circle', center: 'O', radius: 5 },
    { id: 'U', op: 'point', at: [-9, h] },
    { id: 'V', op: 'point', at: [9, h] },
    { id: '#d', op: 'line', through: ['U', 'V'] },
    { id: 'P', op: 'intersect', of: ['#d', '#c'], near: [4, 3] },
    { id: 'M', op: 'midpoint', of: ['O', 'P'] },
  ];
  // Kéo liên tục (h: 0 → 4,9): luôn bám nhánh bên phải nhờ prev, kể cả khi `near` cũ gần nhánh trái hơn.
  let prev = null, S = null;
  const steps = mk(0);
  steps[5].near = [-4, 0.5]; // `near` (lưu trong bước) gợi ý nhánh trái...
  prev = new Map([['P', { x: 5, y: 0 }]]); // ...nhưng đang thấy nhánh phải
  for (let h = 0; h <= 4.9; h += 0.1) {
    const st = mk(h);
    st[5].near = [-4, 0.5];
    S = solveFigure(st, { prev });
    assert.ok(pt(S, 'P').x > 0, `nhảy nhánh ở h = ${h}`);
    prev = new Map([...S.objs].filter(([, g]) => g.kind === 'point').map(([id, g]) => [id, { x: g.x, y: g.y }]));
  }
  // Đường thẳng ra ngoài đường tròn: P và M tạm biến mất (đánh dấu missing), các điểm khác vẫn còn.
  const out = solveFigure(mk(6), { prev });
  assert.ok(!out.objs.has('P') && !out.objs.has('M'));
  assert.deepEqual([...out.missing].sort(), ['M', 'P']);
  assert.ok(out.objs.has('O') && out.objs.has('U'));
  // Quay lại: vẫn nhánh phải (prev giữ vị trí cuối cùng còn thấy).
  const back = solveFigure(mk(4.5), { prev });
  assert.ok(pt(back, 'P').x > 0);
  // Lỗi thật (tham chiếu sai) không phải "tạm biến mất".
  assert.equal(solveFigure([{ id: 'X', op: 'midpoint', of: ['A', 'B'] }]).missing.size, 0);
});

test('pinBranches ghi nhánh đang thấy vào near → giải lại từ đầu vẫn ra đúng hình', () => {
  const steps = [
    { id: 'A', op: 'point', at: [0, 0] },
    { id: 'B', op: 'point', at: [6, 0] },
    { id: '#a', op: 'circle', center: 'A', radius: 5 },
    { id: '#b', op: 'circle', center: 'B', radius: 5 },
    { id: 'C', op: 'intersect', of: ['#a', '#b'], near: [3, 4] },
    { id: 'H', op: 'foot', from: 'C', to: 'AB' },
  ];
  const live = solveFigure(steps, { prev: new Map([['C', { x: 3, y: -4 }]]) }); // đang thấy nhánh dưới
  near(pt(live, 'C'), 3, -4);
  near(pt(solveFigure(steps), 'C'), 3, 4); // giải lại từ đầu thì về nhánh trên
  assert.equal(pinBranches(steps, live), 1);
  near(pt(solveFigure(steps), 'C'), 3, -4);
  assert.equal(pinBranches(steps, live), 0);
});

test('hình học phép biến hình và hoạt cảnh (t từ 0 tới 1)', () => {
  const S = solveFigure([...TRI, { id: 'D', op: 'point', at: [0, 5] }, { id: '#ax', op: 'line', through: ['A', 'D'] }]);
  const tr = resolveTf({ kind: 'translate', from: 'A', to: 'B' }, S);
  near(tfPoint(tr, { x: 1, y: 1 }), 5, 1);
  near(tfPoint(tr, { x: 1, y: 1 }, 0.5), 3, 1);
  const rot = resolveTf({ kind: 'rotate', center: 'A', angle: 90 }, S);
  near(tfPoint(rot, { x: 4, y: 0 }), 0, 4); // góc dương: ngược chiều kim đồng hồ
  near(tfPoint(resolveTf({ kind: 'central', center: 'A' }, S), { x: 1, y: 3 }), -1, -3);
  const refl = resolveTf({ kind: 'reflect', axis: '#ax' }, S); // trục Oy
  near(tfPoint(refl, { x: 4, y: 1 }), -4, 1);
  near(tfPoint(refl, { x: 4, y: 1 }, 0.5), 0, 1); // giữa hoạt cảnh: gập vào trục
  near(tfPoint(resolveTf({ kind: 'reflect', axis: { pair: ['A', 'B'] } }, S), { x: 1, y: 3 }), 1, -3);
  const dil = resolveTf({ kind: 'dilate', center: 'O', k: -0.5 }, S);
  near(tfPoint(dil, { x: 2, y: 3 }), -4, -3);
  near(tfPoint(dil, { x: 2, y: 3 }, 0), 2, 3);
  assert.equal(resolveTf({ kind: 'dilate', center: 'O', k: 0 }, S), null);
  assert.equal(resolveTf({ kind: 'rotate', center: 'Z', angle: 30 }, S), null);
});

test('dựng ảnh tam giác qua phép quay: bước construct, tên A\', đường phụ, kéo gốc thì ảnh theo', () => {
  let n = 0;
  const env = { aux: (p) => `#${p}${++n}`, axisRef: (a) => a };
  const S = solveFigure(TRI);
  const sel = [{ kind: 'point', id: 'A' }, { kind: 'point', id: 'B' }, { kind: 'point', id: 'C' }];
  const res = buildTransform(TRI, S, sel, { kind: 'rotate', center: 'O', angle: 90, aux: true }, env);
  assert.equal(res.count, 3);
  const ids = res.steps.filter((s) => s.op === 'rotate').map((s) => s.id);
  assert.deepEqual(ids, ["A'", "B'", "C'"]);
  assert.ok(res.steps.some((s) => s.op === 'polygon' && s.of.join() === "A',B',C'"));
  assert.ok(res.steps.some((s) => s.op === 'segment' && s.dashed && s.of.join() === "O,A"));
  assert.ok(res.steps.some((s) => s.op === 'angle_mark' && s.text === 'auto'));
  const all = [...TRI, ...res.steps];
  let S2 = solveFigure(all);
  assert.deepEqual(S2.errors, []);
  near(pt(S2, "B'"), -3, 5); // B(4,0) quay 90° quanh O(−2,−1)
  // Kéo B → B' đi theo.
  all[1] = { ...all[1], at: [5, 0] };
  S2 = solveFigure(all);
  near(pt(S2, "B'"), -3, 6);
  // Hoạt cảnh: điểm gốc và ảnh.
  assert.deepEqual(res.ghost.points.map(([a, b]) => `${a}>${b}`), ["A>A'", "B>B'", "C>C'"]);
  assert.equal(res.ghost.segs.length, 3);
});

test('đối xứng trục, đối xứng tâm (tâm là điểm của hình), vị tự với thanh trượt, ảnh của đường tròn và đường thẳng', () => {
  let n = 0;
  const env = { aux: (p) => `#${p}${++n}`, axisRef: (a) => (a.pair ? a.pair.join('') : a.step || a) };
  const base = [...TRI,
    { id: '#w', op: 'circle', center: 'C', radius: 1 },
    { id: '#p', op: 'perpendicular', through: 'C', to: 'AB' },
    { op: 'param', id: 'k', min: -3, max: 3, value: 2 }];
  const S = solveFigure(base);
  // Đối xứng trục qua cạnh AB (chọn cạnh = cặp điểm): ảnh của C là C' (1, −3).
  const r1 = buildTransform(base, S, [{ kind: 'point', id: 'C' }], { kind: 'reflect', axis: { pair: ['A', 'B'] } }, env);
  near(pt(solveFigure([...base, ...r1.steps]), "C'"), 1, -3);
  // Cả tam giác qua trục AB: A, B nằm trên trục → không tạo A', B'; tam giác ảnh là ABC'.
  const r1b = buildTransform(base, S, [{ kind: 'point', id: 'A' }, { kind: 'point', id: 'B' }, { kind: 'point', id: 'C' }],
    { kind: 'reflect', axis: { pair: ['A', 'B'] } }, env);
  assert.deepEqual(r1b.steps.filter((s) => s.op === 'reflect').map((s) => s.id), ["C'"]);
  assert.ok(r1b.steps.some((s) => s.op === 'polygon' && s.of.join() === "A,B,C'"));
  // Đối xứng tâm A cả tam giác: A giữ nguyên (không tạo A'), B', C' đối xứng.
  const r2 = buildTransform(base, S, [], { kind: 'central', center: 'A' }, env);
  const S2 = solveFigure([...base, ...r2.steps]);
  assert.ok(!S2.objs.has("A'"));
  near(pt(S2, "B'"), -4, 0);
  assert.ok(r2.steps.some((s) => s.op === 'polygon' && s.of.join() === "A,B',C'"));
  // Cả hình gồm đường tròn (C; 1) và đường vuông góc: ảnh đường tròn tâm C' bán kính 1, ảnh đường thẳng x = −1.
  const circ = [...S2.objs.values()].filter((g) => g.kind === 'circle' && g.step.color);
  assert.equal(circ.length, 1);
  near(circ[0].c, -1, -3);
  assert.ok(Math.abs(circ[0].r - 1) < 1e-9);
  const ln = [...S2.objs.values()].find((g) => g.kind === 'line' && g.step.color);
  assert.ok(Math.abs(ln.p.x + 1) < 1e-9 && Math.abs(ln.d.x) < 1e-9);
  // Vị tự tâm O tỉ số thanh trượt k: kéo thanh trượt → ảnh và bán kính ảnh đổi theo.
  const r3 = buildTransform(base, S, [{ kind: 'curve', ref: { step: '#w' } }], { kind: 'dilate', center: 'O', k: { param: 'k' } }, env);
  const all = [...base, ...r3.steps];
  let S3 = solveFigure(all);
  const img = () => [...S3.objs.values()].find((g) => g.kind === 'circle' && g.step.color);
  near(img().c, 4, 7); // O + 2(C − O) = (−2,−1) + 2(3, 4)
  assert.ok(Math.abs(img().r - 2) < 1e-9);
  all[all.findIndex((s) => s.op === 'param')] = { op: 'param', id: 'k', min: -3, max: 3, value: -1 };
  S3 = solveFigure(all);
  near(img().c, -5, -5);
  assert.ok(Math.abs(img().r - 1) < 1e-9);
  assert.ok(r3.say.includes('tỉ số k'));
});

test('ảnh của tia / đường vuông góc / đường tròn qua 3 điểm vẫn đúng sau khi kéo hình gốc', () => {
  let n = 0;
  const env = { aux: (p) => `#${p}${++n}`, axisRef: (a) => a };
  const base = [
    { id: 'O', op: 'point', at: [0, 0] },
    { id: 'V', op: 'point', at: [2, 1] },
    { id: 'F', op: 'point', at: [5, 1] },
    { id: '#r', op: 'angle_ray', vertex: 'V', from: 'F', angle: 40, show: 'ray' },
    { id: '#p', op: 'perpendicular', through: 'F', to: '#r' },
    { id: 'Q', op: 'point', at: [1, 4], label: '' }, // điểm không ghi tên
    { id: '#w', op: 'circle', through: ['O', 'V', 'Q'] },
  ];
  const S = solveFigure(base);
  const res = buildTransform(base, S, [], { kind: 'rotate', center: 'O', angle: 90, aux: false }, env);
  assert.equal(res.steps.find((s) => s.id === "Q'").label, '');
  const all = [...base, ...res.steps];
  for (const at of [[2, 1], [5, 3], [-1, 4]]) {
    all[1] = { ...all[1], at };
    const S2 = solveFigure(all);
    assert.deepEqual(S2.errors, []);
    const V2 = pt(S2, "V'"), F2 = pt(S2, "F'");
    near(V2, -at[1], at[0]);
    const imgs = [...S2.objs.values()].filter((g) => g.step.color && g.kind !== 'point');
    const ray = imgs.find((g) => g.kind === 'line' && g.step.show === 'ray');
    near(ray.a, V2.x, V2.y, 1e-7); // tia ảnh bắt đầu đúng ở V'
    // Hướng tia ảnh = hướng tia gốc quay 90°.
    const r0 = S2.objs.get('#r');
    assert.ok(Math.abs(ray.d.x + r0.d.y) < 1e-7 && Math.abs(ray.d.y - r0.d.x) < 1e-7);
    const per = imgs.find((g) => g.kind === 'line' && g.step.show !== 'ray');
    assert.ok(Math.abs((F2.x - per.p.x) * per.d.y - (F2.y - per.p.y) * per.d.x) < 1e-7); // qua F'
    const circ = imgs.find((g) => g.kind === 'circle');
    const w = S2.objs.get('#w');
    near(circ.c, -w.c.y, w.c.x, 1e-7);
  }
});

test('chọn phần hình, tên ảnh, số nhập', () => {
  const S = solveFigure(TRI);
  assert.deepEqual(tfSource(TRI, S, []).points, ['A', 'B', 'C', 'O']);
  const src = tfSource(TRI, S, [{ kind: 'curve', ref: { pair: ['A', 'B'] } }]);
  assert.deepEqual(src.points, ['A', 'B']);
  assert.deepEqual(src.pairs, [['A', 'B']]);
  assert.equal(primeName('A', new Set(["A'", "A''"])), "A'''");
  assert.equal(parseTfNumber('1/2'), 0.5);
  assert.equal(parseTfNumber('-1'), -1);
  assert.equal(parseTfNumber('0,75'), 0.75);
  assert.equal(parseTfNumber('−2'), -2);
  assert.equal(parseTfNumber('abc'), null);
  // Không chọn gì để biến đổi → báo lỗi.
  const env = { aux: () => '#x', axisRef: (a) => a };
  assert.ok(buildTransform(TRI, S, [{ kind: 'point', id: 'Z' }], { kind: 'central', center: 'A' }, env).error);
});

test('thanh trượt: tên mới, giá trị theo núm, chữ hiển thị, xóa thì bước dùng nó giữ giá trị', () => {
  const steps = [...TRI, { op: 'param', id: 'α', min: 0, max: 360, step: 1, value: 30, unit: 'deg' }];
  assert.equal(sliderName(steps, true), 'β');
  assert.equal(sliderName(steps, false), 'a');
  const st = sliderStep(steps, { angle: false, value: 2, at: { x: 1, y: 2 } });
  assert.deepEqual([st.id, st.min, st.max, st.value, st.at.join()], ['a', -5, 5, 2, '1,2']);
  assert.equal(sliderValue(st, 0.5), 0);
  assert.equal(sliderValue(st, 0.73), 2.3);
  assert.equal(sliderFrac({ ...st, value: 2.5 }), 0.75);
  assert.equal(sliderText(steps[5]), 'α = 30°');
  assert.equal(sliderText({ ...st, value: 0.5 }), 'a = 0,5');
  const used = [...steps, { id: 'B1', op: 'rotate', of: 'B', around: 'A', angle: { param: 'α' } }];
  assert.equal(sliderUsers(used, 'α').length, 1);
  const renamed = renameSlider(used, 'α', 'φ');
  assert.equal(renamed.find((s) => s.op === 'param').id, 'φ');
  assert.deepEqual(renamed.at(-1).angle, { param: 'φ' });
  assert.deepEqual(used.at(-1).angle, { param: 'α' }); // không sửa mảng gốc
  near(solveFigure(renamed).objs.get('B1'), 4 * Math.cos(Math.PI / 6), 2);
  assert.ok(validSliderName('k') && validSliderName('α') && validSliderName('a1'));
  assert.ok(!validSliderName('A') && !validSliderName('') && !validSliderName('ab cd'));
  const dropped = dropSlider(used, 'α');
  assert.ok(!dropped.some((s) => s.op === 'param'));
  assert.equal(dropped.at(-1).angle, 30);
  assert.deepEqual(solveFigure(dropped).errors, []);
});

// ---- Đợt sửa lỗi S2 ----
test('S2-8: parseTfNumber theo quy tắc chung vnum.js', () => {
  assert.equal(parseTfNumber('–1/2'), -0.5);
  assert.equal(parseTfNumber('1,5/3'), 0.5);
  assert.equal(parseTfNumber('0x10'), null);
  assert.equal(parseTfNumber('1e2'), null);
  assert.equal(parseTfNumber('1/0'), null);
  assert.equal(parseTfNumber('2 5'), null);
});
