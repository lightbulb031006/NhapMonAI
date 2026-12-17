// Ẩn / hiện, nhóm (Prompt 18): visibility.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  edgeKey, expandGroups, figureHiddenCount, groupIds, groupState, hiddenCount, hideInFigure, makeGroup, primHidden,
  pruneGroups, showAll, showInFigure, ungroup,
} from '../../boards/static/boards/js/visibility.js';
import { solveFigure } from '../../boards/static/boards/js/construct.js';
import { displaySteps } from '../../boards/static/boards/js/replay.js';
import { tfSource } from '../../boards/static/boards/js/transform.js';

// Tam giác ABC có đường cao AH (H là chân đường vuông góc) và đường tròn ngoại tiếp tâm O.
const triangle = () => [
  { id: 'A', op: 'point', at: [0, 3] },
  { id: 'B', op: 'point', at: [-2, 0] },
  { id: 'C', op: 'point', at: [3, 0] },
  { id: 'H', op: 'foot', from: 'A', to: 'BC' },
  { id: 'O', op: 'circumcenter', of: ['A', 'B', 'C'] },
  { id: 'c1', op: 'circle', center: 'O', through: 'A' },
  { id: 'aux', op: 'midpoint', of: ['B', 'C'], hidden: true },
  { op: 'polygon', of: ['A', 'B', 'C'] },
  { op: 'segment', of: ['A', 'H'] },
  { op: 'right_angle', of: ['A', 'H', 'C'] },
];

test('ẩn điểm, đường tròn, đoạn: bước vẫn được giải, số phần tử ẩn đúng', () => {
  const steps = triangle();
  const before = solveFigure(steps);
  assert.deepEqual(before.errors, []);
  const n = hideInFigure(steps, [
    { kind: 'point', id: 'O' },
    { kind: 'curve', ref: { step: 'c1' } },
    { kind: 'curve', ref: { pair: ['H', 'A'] } }, // thứ tự ngược vẫn tìm được đoạn AH
  ]);
  assert.equal(n, 3);
  assert.equal(steps.find((s) => s.id === 'O').userHidden, true);
  assert.equal(steps.find((s) => s.id === 'c1').userHidden, true);
  assert.equal(steps.find((s) => s.op === 'segment').userHidden, true);
  assert.equal(figureHiddenCount(steps), 3);
  // Đối tượng ẩn vẫn tham gia dựng hình: lời giải không đổi, không lỗi.
  const after = solveFigure(steps);
  assert.deepEqual(after.errors, before.errors);
  const H1 = before.objs.get('H'), H2 = after.objs.get('H');
  assert.ok(Math.abs(H1.x - H2.x) < 1e-9 && Math.abs(H1.y - H2.y) < 1e-9);
  assert.ok(after.objs.get('c1'));
  // Ẩn lại lần nữa thì không đếm trùng.
  assert.equal(hideInFigure(steps, [{ kind: 'point', id: 'O' }]), 0);
});

test('ẩn một cạnh đa giác: chỉ cạnh đó; ẩn đủ các cạnh thành ẩn cả đa giác', () => {
  const steps = triangle();
  const poly = steps.find((s) => s.op === 'polygon');
  assert.equal(hideInFigure(steps, [{ kind: 'curve', ref: { pair: ['C', 'B'] } }]), 1);
  assert.deepEqual(poly.userHiddenEdges, ['B~C']);
  assert.equal(primHidden(poly, { pair: ['B', 'C'] }), true);
  assert.equal(primHidden(poly, { pair: ['A', 'B'] }), false);
  hideInFigure(steps, [{ kind: 'curve', ref: { pair: ['A', 'B'] } }, { kind: 'curve', ref: { pair: ['A', 'C'] } }]);
  assert.equal(poly.userHidden, true);
  assert.equal(poly.userHiddenEdges, undefined);
  assert.equal(primHidden(poly, { pair: ['A', 'B'] }), true);
});

test('hiện lại từng phần tử và Hiện tất cả; không đụng `hidden` của AI', () => {
  const steps = triangle();
  hideInFigure(steps, [{ kind: 'point', id: 'O' }, { kind: 'curve', ref: { pair: ['B', 'C'] } }]);
  const poly = steps.find((s) => s.op === 'polygon');
  assert.equal(showInFigure(poly, ['C', 'B']), true);
  assert.equal(poly.userHiddenEdges, undefined);
  assert.equal(showInFigure(poly, ['C', 'B']), false);
  const O = steps.find((s) => s.id === 'O');
  assert.equal(showInFigure(O), true);
  assert.equal(O.userHidden, undefined);

  const objs = [
    { id: 'f1', type: 'figure', steps },
    { id: 'k1', type: 'ink', userHidden: true },
    { id: 'k2', type: 'ink' },
  ];
  hideInFigure(steps, [{ kind: 'curve', ref: { step: 'c1' } }, { kind: 'curve', ref: { pair: ['A', 'B'] } }]);
  assert.equal(hiddenCount(objs), 3);
  assert.equal(showAll(objs), 3);
  assert.equal(hiddenCount(objs), 0);
  assert.equal(steps.find((s) => s.id === 'aux').hidden, true); // điểm phụ của AI vẫn ẩn
  assert.equal(objs[1].userHidden, undefined);
});

test('hình ẩn cả hình được đếm là 1 (không cộng các bước bên trong)', () => {
  const steps = triangle();
  hideInFigure(steps, [{ kind: 'point', id: 'O' }]);
  assert.equal(hiddenCount([{ id: 'f', type: 'figure', steps, userHidden: true }]), 1);
  assert.equal(hiddenCount([{ id: 'f', type: 'figure', steps }]), 1);
  assert.equal(hiddenCount([]), 0);
  assert.equal(hiddenCount(undefined), 0);
});

test('bảng cũ (không có trường mới) không có gì ẩn, không nhóm', () => {
  const objs = [{ id: 'a', type: 'ink' }, { id: 'b', type: 'figure', steps: triangle() }];
  assert.equal(hiddenCount(objs), 0);
  assert.deepEqual(groupIds(objs, objs[0]), ['a']);
  assert.equal(groupState(objs, ['a', 'b']), 'none');
  assert.equal(edgeKey('B', 'A'), 'A~B');
});

test('nhóm: chạm một thành phần = cả nhóm; mở rộng khi khoanh chọn; bỏ nhóm', () => {
  const objs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  assert.equal(makeGroup(objs, ['a'], 'g1'), null); // cần ít nhất 2
  assert.equal(makeGroup(objs, ['a', 'c'], 'g1'), 'g1');
  assert.deepEqual(groupIds(objs, objs[2]), ['a', 'c']);
  assert.deepEqual(expandGroups(objs, ['c', 'd']), ['a', 'c', 'd']);
  assert.equal(groupState(objs, ['a', 'c']), 'one');
  assert.equal(groupState(objs, ['a']), 'mixed'); // chỉ một phần của nhóm
  assert.equal(groupState(objs, ['a', 'c', 'd']), 'mixed');
  makeGroup(objs, ['b', 'd'], 'g2');
  assert.equal(ungroup(objs, ['a', 'b']), 2);
  assert.ok(objs.every((o) => !o.group));
});

test('thành viên đang ẩn không bị chọn/kéo theo nhóm nhưng vẫn bị bỏ nhóm', () => {
  const objs = [{ id: 'a', group: 'g' }, { id: 'b', group: 'g', userHidden: true }, { id: 'c', group: 'g' }];
  assert.deepEqual(groupIds(objs, objs[0]), ['a', 'c']);
  assert.deepEqual(expandGroups(objs, ['a']), ['a', 'c']);
  ungroup(objs, ['a']);
  assert.equal(objs[1].group, undefined);
});

test('phát lại từng bước bỏ qua bước người dùng ẩn', () => {
  const steps = triangle();
  const before = displaySteps(steps).flatMap((g) => g.raw);
  hideInFigure(steps, [{ kind: 'curve', ref: { step: 'c1' } }, { kind: 'point', id: 'O' }]);
  const after = displaySteps(steps).flatMap((g) => g.raw);
  assert.ok(before.some((s) => s.id === 'c1'));
  assert.ok(!after.some((s) => s.id === 'c1' || s.id === 'O'));
  assert.equal(after.length, before.length - 2);
});

test('phép biến hình cả hình không dựng ảnh cho phần đang ẩn', () => {
  const steps = triangle();
  hideInFigure(steps, [{ kind: 'point', id: 'O' }, { kind: 'curve', ref: { step: 'c1' } }]);
  const src = tfSource(steps, solveFigure(steps), []);
  assert.ok(!src.points.includes('O'));
  assert.ok(!src.curves.includes('c1'));
  assert.ok(src.points.includes('A') && src.points.includes('H'));
});

test('nhóm chỉ còn một thành viên thì tự gỡ', () => {
  const objs = [{ id: 'a', group: 'g' }, { id: 'b', group: 'h' }, { id: 'c', group: 'h' }];
  assert.equal(pruneGroups(objs), 1);
  assert.equal(objs[0].group, undefined);
  assert.equal(objs[1].group, 'h');
});
