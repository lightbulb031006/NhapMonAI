// Chạy: node --test tests/js/marks.test.mjs
// Nhận kí hiệu vẽ tay (marks.js): nét mẫu nằm trong tests/js/fixtures/marks_strokes.json
// (sinh lại bằng: node tests/js/fixtures/make_marks_strokes.mjs).
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MARK_MAX, detectMark, figureGeom, markKey } from '../../boards/static/boards/js/marks.js';
import { solveFigure } from '../../boards/static/boards/js/construct.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FX = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures/marks_strokes.json'), 'utf8'));

// Hình đã giải + phép đặt lên bảng (y hướng xuống) → dữ liệu vào cho detectMark.
function geomOf(name, extra = []) {
  const f = FX.figures[name];
  assert.ok(f, `thiếu hình ${name}`);
  const { x0, y0, k } = f.view;
  const solved = solveFigure([...f.steps, ...extra]);
  assert.deepEqual(solved.errors, [], `bước dựng lỗi: ${solved.errors.join('; ')}`);
  return figureGeom(solved, (p) => ({ x: x0 + k * p.x, y: y0 - k * p.y }));
}
const segNames = (geom) => geom.segments.map((s) => [...s.ids].sort().join('')).sort();

test('figureGeom: cạnh của tam giác là các đoạn giữa hai điểm có tên', () => {
  assert.deepEqual(segNames(geomOf('ABC')), ['AB', 'AC', 'BC']);
});

test('figureGeom: chân đường cao H chia BC thành BH và HC', () => {
  const geom = geomOf('AHC');
  assert.deepEqual(segNames(geom), ['AB', 'AC', 'AH', 'BH', 'CH']);
  assert.ok(!segNames(geom).includes('BC'), 'không giữ cả BC: kí hiệu phải gắn vào đúng nửa cạnh');
  assert.equal(geom.points.length, 4);
});

test('figureGeom: đọc lại các kí hiệu đã có để biết số cung / số gạch', () => {
  const geom = geomOf('ABC', [
    { op: 'angle_mark', of: ['B', 'C', 'A'], arcs: 2 },
    { op: 'equal_marks', of: [['A', 'B'], ['B', 'C']], count: 1 },
    { op: 'parallel_marks', of: [['A', 'C']], count: 2 },
  ]);
  assert.equal(geom.marks.get(markKey('angle', { vertex: 'C', from: 'A', to: 'B' })).count, 2);
  assert.equal(geom.marks.get(markKey('ticks', { a: 'B', b: 'A' })).count, 1);
  assert.equal(geom.marks.get(markKey('parallel', { a: 'C', b: 'A' })).count, 2);
  assert.equal(geom.marks.get(markKey('ticks', { a: 'A', b: 'C' })), undefined);
});

test('markKey không phụ thuộc thứ tự hai cạnh / hai đầu đoạn', () => {
  assert.equal(markKey('angle', { vertex: 'B', from: 'A', to: 'C' }), markKey('angle', { vertex: 'B', from: 'C', to: 'A' }));
  assert.equal(markKey('ticks', { a: 'A', b: 'B' }), markKey('ticks', { a: 'B', b: 'A' }));
  assert.notEqual(markKey('ticks', { a: 'A', b: 'B' }), markKey('parallel', { a: 'A', b: 'B' }));
});

// ---- từng nét mẫu
for (const s of FX.strokes) {
  test(`nét "${s.name}"`, () => {
    const got = detectMark(s.pts, geomOf(s.figure, s.steps || []));
    if (!s.expect) { assert.equal(got, null, `không được đổi nét này thành kí hiệu (đang ra ${JSON.stringify(got)})`); return; }
    assert.ok(got, 'phải nhận ra kí hiệu');
    assert.equal(got.kind, s.expect.kind);
    if (s.expect.vertex) assert.equal(got.target.vertex, s.expect.vertex);
    else assert.deepEqual([got.target.a, got.target.b].sort(), [s.expect.a, s.expect.b].sort());
    if (s.expect.count) assert.equal(got.count, s.expect.count);
    // Vẽ thêm cung/gạch: phải trỏ tới ĐÚNG bước kí hiệu đã có để sửa tại chỗ, không thêm bước trùng.
    if (s.expect.count > 1) assert.ok(got.step && got.step.op, 'phải trả về bước kí hiệu đã có');
    else if (!s.steps) assert.equal(got.step, null);
  });
}

test('nét ở xa hình thì không thành kí hiệu', () => {
  const far = FX.strokes.find((s) => s.name.includes('gạch ngang giữa BC')).pts.map(([x, y]) => [x + 500, y]);
  assert.equal(detectMark(far, geomOf('ABC')), null);
});

test('không có hình nào (bảng trống) → null', () => {
  const st = FX.strokes.find((s) => s.name.includes('gạch ngang giữa BC')).pts;
  assert.equal(detectMark(st, { segments: [], marks: new Map() }), null);
  assert.equal(detectMark(st, {}), null);
});

test('nét quá ngắn (chạm nhẹ) → null', () => {
  assert.equal(detectMark([[220, 300], [221, 301], [222, 301], [222, 302]], geomOf('ABC')), null);
  assert.equal(detectMark([[220, 300]], geomOf('ABC')), null);
  assert.equal(detectMark([], geomOf('ABC')), null);
});

test('nhận cả nét dạng {x, y} và [x, y]', () => {
  const st = FX.strokes.find((s) => s.name.includes('gạch ngang giữa BC')).pts;
  const geom = geomOf('ABC');
  assert.deepEqual(detectMark(st.map(([x, y]) => ({ x, y })), geom), detectMark(st, geom));
});

test('số kí hiệu tối đa: 3 cung, 3 gạch, 2 mũi tên, 1 ô vuông góc vuông', () => {
  assert.deepEqual(MARK_MAX, { angle: 3, right: 1, ticks: 3, parallel: 2 });
});

test('góc ABH và góc ABC là một góc: vẽ thêm cung sửa đúng bước cũ', () => {
  // Kí hiệu cũ ghi theo đỉnh gần (H trên tia CB) — nét mới gọi tên theo đỉnh xa (B) nhưng phải nhận ra cùng một góc.
  const old = { op: 'angle_mark', of: ['H', 'C', 'A'], arcs: 1 };
  const geom = geomOf('AHC', [old]);
  const f = FX.figures.AHC.view;
  // cung nhỏ ở góc C của hình AHC: C(340,300), B/H về bên trái, A(140,180)
  const { x0, y0, k } = f;
  assert.equal(x0 + k * 6, 340);
  assert.equal(y0, 300);
  const C = { x: 340, y: 300 }, A = { x: 140, y: 180 };
  const a0 = Math.PI, raw = Math.atan2(A.y - C.y, A.x - C.x);
  const a1 = a0 + Math.atan2(Math.sin(raw - a0), Math.cos(raw - a0)); // đi đường ngắn
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const a = a0 + ((a1 - a0) * i) / 12;
    pts.push([C.x + 44 * Math.cos(a), C.y + 44 * Math.sin(a)]);
  }
  const got = detectMark(pts, geom);
  assert.ok(got, 'phải nhận ra cung góc');
  assert.equal(got.count, 2);
  assert.equal(got.step, old);
});

test('góc vuông đã có kí hiệu thì vẽ lại không thêm nữa', () => {
  const s = FX.strokes.find((x) => x.name === 'chữ L ở góc vuông B');
  const geom = geomOf('ABC', [{ op: 'right_angle', of: ['A', 'B', 'C'] }]);
  assert.equal(detectMark(s.pts, geom), null);
});

// ---------------------------------------------------------------- Đợt sửa lỗi S1
test('S1-10: figureGeom bỏ qua điểm, đoạn, cạnh người dùng đã ẩn (userHidden / userHiddenEdges)', () => {
  const steps = [
    { op: 'point', id: 'A', at: [0, 4] }, { op: 'point', id: 'B', at: [0, 0] }, { op: 'point', id: 'C', at: [6, 0] },
    { op: 'point', id: 'D', at: [3, 6], userHidden: true },
    { op: 'polygon', of: ['A', 'B', 'C'], userHiddenEdges: ['A~C'] },
    { op: 'segment', of: ['A', 'D'] },
    { op: 'line', id: 'd', through: ['B', 'D'], userHidden: true },
  ];
  const solved = solveFigure(steps);
  assert.deepEqual(solved.errors, []);
  const geom = figureGeom(solved, (p) => ({ x: 100 + 40 * p.x, y: 400 - 40 * p.y }));
  assert.ok(!geom.points.some((p) => p.id === 'D'), 'điểm ẩn D không được dùng');
  assert.deepEqual(segNames(geom), ['AB', 'BC']);
});
