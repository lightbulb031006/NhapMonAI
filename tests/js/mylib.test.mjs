// Hình của tôi (Prompt 19): mylib.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_NAME, cleanName, exportText, instantiate, isQuotaError, mergeImport, nextName, packItem, parseStore, shiftObject, validCard, validItem,
} from '../../boards/static/boards/js/mylib.js';

const poly = () => ({
  id: 'p1', type: 'polygon', color: '#000', variant: 'scalene', labels: ['A', 'B', 'C'], source: ['k9'],
  pts: [{ x: 100, y: 300 }, { x: 300, y: 300 }, { x: 200, y: 120 }], raw: [{ x: 101, y: 299 }],
});
// Đường cao từ C xuống cạnh AB (đầu a gắn đỉnh C, đầu b vuông góc cạnh 0 của p1).
const alt = () => ({
  id: 's1', type: 'segment', color: '#000', labels: ['C', 'H'],
  a: { ref: 'vertex', obj: 'p1', idx: 2 }, b: { ref: 'edge', obj: 'p1', edge: 0, mode: 'perp' },
});
const box = { minX: 90, minY: 110, w: 220, h: 200 };
let n = 0;
const uid = (p = 'o') => `${p}${++n}`;

test('dời đối tượng đúng mọi loại', () => {
  const objs = [
    poly(), { type: 'polyline', pts: [{ x: 1, y: 1 }] }, { type: 'circle', cx: 5, cy: 5, r: 3 },
    { type: 'segment', a: { ref: 'free', x: 0, y: 0 }, b: { ref: 'vertex', obj: 'p1', idx: 0 } },
    { type: 'text', x: 1, y: 2 }, { type: 'figure', view: { x0: 10, y0: 20, k: 40 } },
    { type: 'writing', strokes: [[[1, 2], [3, 4]]] }, { type: 'ink', pts: [[1, 2, 0.5]] },
  ];
  for (const o of objs) shiftObject(o, 10, -5);
  assert.deepEqual(objs[0].pts[0], { x: 110, y: 295 });
  assert.deepEqual(objs[0].raw[0], { x: 111, y: 294 });
  assert.deepEqual(objs[1].pts[0], { x: 11, y: -4 });
  assert.equal(objs[2].cx, 15);
  assert.deepEqual(objs[3].a, { ref: 'free', x: 10, y: -5 });
  assert.equal(objs[3].b.x, undefined); // đầu gắn đỉnh: đi theo đa giác, không dời riêng
  assert.deepEqual([objs[4].x, objs[4].y], [11, -3]);
  assert.deepEqual(objs[5].view, { x0: 20, y0: 15, k: 40 });
  assert.deepEqual(objs[6].strokes[0][1], [13, -1]);
  assert.deepEqual(objs[7].pts[0], [11, -3, 0.5]);
});

test('đóng gói: dời về gốc, bản sao (không đụng bản gốc), bỏ source / userHidden', () => {
  const p = poly();
  const it = packItem([{ ...p, userHidden: true }, alt()], box);
  assert.equal(it.w, 220);
  assert.equal(it.h, 200);
  assert.deepEqual(it.objects[0].pts[0], { x: 10, y: 190 });
  assert.equal(it.objects[0].source, undefined);
  assert.equal(it.objects[0].userHidden, undefined);
  assert.deepEqual(p.pts[0], { x: 100, y: 300 }); // bản gốc giữ nguyên
  assert.deepEqual(it.objects[1].a, { ref: 'vertex', obj: 'p1', idx: 2 }); // liên kết bên trong vùng chọn giữ nguyên
});

test('đóng gói: liên kết ra ngoài vùng chọn thành đầu mút tự do tại chỗ cũ, giữ tên', () => {
  const s = alt();
  const it = packItem([s], box, { freeEnd: (seg, w) => (w === 'a' ? { x: 200, y: 120, label: 'C' } : { x: 200, y: 300, label: 'H' }) });
  const o = it.objects[0];
  assert.deepEqual(o.a, { ref: 'free', x: 110, y: 10 });
  assert.deepEqual(o.b, { ref: 'free', x: 110, y: 190 });
  assert.deepEqual(o.labels, ['C', 'H']);
  assert.equal(s.a.ref, 'vertex');
});

test('đóng gói: đồ thị – chữ viết tay, ảnh kèm dữ liệu, nhóm một thành viên bị bỏ', () => {
  const plot = { id: 'g1', type: 'plot', x: 100, y: 120, w: 100, h: 80, curves: [{ src: 'x^2', writing: 'w1' }, { src: 'x', writing: 'w9' }] };
  const wr = { id: 'w1', type: 'writing', strokes: [[[100, 120]]], curve: { plot: 'g1' }, group: 'gA' };
  const wr2 = { id: 'w2', type: 'writing', strokes: [[[100, 120]]], curve: { plot: 'gX' }, group: 'gB' };
  const img = { id: 'i1', type: 'image', asset: 'a1', x: 100, y: 120, w: 10, h: 10, group: 'gA' };
  const it = packItem([plot, wr, wr2, img, { id: 'z', type: 'solid?' }], box, { assets: { a1: 'data:image/png;base64,AAA', a2: 'data:x' } });
  assert.equal(it.objects.length, 4); // loại lạ bị bỏ
  assert.equal(it.objects[0].curves[0].writing, 'w1');
  assert.equal(it.objects[0].curves[1].writing, undefined);
  assert.deepEqual(it.objects[1].curve, { plot: 'g1' });
  assert.equal(it.objects[2].curve, undefined);
  assert.equal(it.objects[1].group, 'gA');
  assert.equal(it.objects[2].group, undefined); // nhóm chỉ còn mình nó
  assert.deepEqual(it.assets, { a1: 'data:image/png;base64,AAA' });
});

test('đặt lên bảng: id mới, liên kết trỏ id mới, nhóm mới, đúng chỗ; đặt hai lần không trùng', () => {
  const it = { id: 'm1', name: 'Tam giác', at: 1, ...packItem([poly(), { ...alt(), group: 'G' }, { id: 'k1', type: 'ink', pts: [[100, 110]], group: 'G' }], box) };
  const a = instantiate(it, 500, 400, uid);
  const b = instantiate(it, 0, 0, uid);
  assert.notEqual(a[0].id, 'p1');
  assert.notEqual(a[0].id, b[0].id);
  assert.equal(a[1].a.obj, a[0].id);
  assert.equal(a[1].b.obj, a[0].id);
  assert.equal(a[1].group, a[2].group);
  assert.notEqual(a[1].group, 'G');
  assert.notEqual(a[1].group, b[1].group);
  assert.deepEqual(a[0].pts[0], { x: 510, y: 590 });
  assert.deepEqual(b[0].pts[0], { x: 10, y: 190 });
  assert.deepEqual(it.objects[0].pts[0], { x: 10, y: 190 }); // hình trong thư viện không bị sửa
});

test('đặt lên bảng: liên kết hỏng (trỏ ra ngoài) thành đầu mút tự do', () => {
  const it = { w: 10, h: 10, objects: [{ id: 's', type: 'segment', a: { ref: 'vertex', obj: 'nope', idx: 0 }, b: { ref: 'free', x: 1, y: 1 } }] };
  const [s] = instantiate(it, 5, 5, uid);
  assert.equal(s.a.ref, 'free');
  assert.deepEqual(s.b, { ref: 'free', x: 6, y: 6 });
});

test('tên: gợi ý không trùng, làm sạch, giới hạn độ dài', () => {
  assert.equal(nextName([]), 'Hình 1');
  assert.equal(nextName([{ name: 'Hình 2' }]), 'Hình 3');
  assert.equal(nextName([{ name: 'Hình 2' }, { name: 'Hình 3' }]), 'Hình 4');
  assert.equal(nextName([{ name: 'Hình 3' }, { name: 'x' }]), 'Hình 4');
  assert.equal(cleanName('  Tam   giác  '), 'Tam giác');
  assert.equal(cleanName('   ', 'Mặc định'), 'Mặc định');
  assert.equal(cleanName('a'.repeat(200)).length, MAX_NAME);
});

test('đọc kho: hỏng → rỗng; bỏ hình sai kiểu, đối tượng lạ, ảnh không phải data URL', () => {
  assert.deepEqual(parseStore('{hỏng'), []);
  assert.deepEqual(parseStore('{}'), []);
  assert.deepEqual(parseStore(null), []);
  const good = { id: 'm1', name: 'A', at: 1, w: 10, h: 10, objects: [{ id: 'k', type: 'ink', pts: [] }, { id: 'x', type: 'virus' }],
    assets: { a: 'data:image/png;base64,AA', b: 'javascript:alert(1)' } };
  const list = parseStore(JSON.stringify([good, { id: 'm2', w: 1, h: 1, objects: [] }, { name: 'thiếu id' }]));
  assert.equal(list.length, 1);
  assert.equal(list[0].objects.length, 1);
  assert.deepEqual(Object.keys(list[0].assets), ['a']);
  assert.equal(validItem({ id: 'm', w: NaN, h: 1, objects: [{ id: 'k', type: 'ink' }] }), null);
});

test('xuất / nhập tệp: gộp, bỏ trùng id, báo tệp hỏng / sai loại', () => {
  const mine = [{ id: 'm1', name: 'A', at: 1, w: 10, h: 10, objects: [{ id: 'k', type: 'ink', pts: [] }], assets: {} }];
  const other = [mine[0], { ...mine[0], id: 'm2', name: 'B' }, { id: 'bad' }];
  const text = exportText(other, new Date('2026-12-06T00:00:00Z'));
  assert.equal(JSON.parse(text).kind, 'mylib');
  const r = mergeImport(mine, text);
  assert.equal(r.error, null);
  assert.equal(r.added, 1);
  assert.equal(r.skipped, 2);
  assert.deepEqual(r.items.map((x) => x.id), ['m1', 'm2']);
  assert.equal(mine.length, 1); // không sửa danh sách cũ
  assert.equal(mergeImport(mine, 'không phải json').error, 'json');
  assert.equal(mergeImport(mine, '{"kind":"khac","items":[]}').error, 'kind');
  assert.equal(mergeImport(mine, JSON.stringify([other[1]])).added, 1); // mảng trần cũng nhận
});

test('dòng chữ đã nắn (fit.x tuyệt đối) dời theo hình', () => {
  const w = { id: 'w', type: 'writing', strokes: [[[480, 200]]], fit: { x: 480, size: 30 } };
  const it = packItem([w], { minX: 470, minY: 190, w: 50, h: 30 });
  assert.equal(it.objects[0].fit.x, 10);
  const [placed] = instantiate(it, 100, 0, uid);
  assert.equal(placed.fit.x, 110);
  assert.equal(placed.strokes[0][0][0], 110);
});

test('tệp nhập hỏng: đối tượng thiếu trường cần để vẽ hoặc trùng id bị bỏ', () => {
  const base = { id: 'm', name: 'x', w: 10, h: 10 };
  assert.equal(validItem({ ...base, objects: [{ id: 'f', type: 'figure', steps: [] }] }), null); // thiếu view
  assert.equal(validItem({ ...base, objects: [{ id: 's', type: 'segment', a: { ref: 'free' }, b: { ref: 'free', x: 1, y: 1 } }] }), null);
  assert.equal(validItem({ ...base, objects: [{ id: 'p', type: 'polygon', pts: [{ x: 1, y: 1 }] }] }), null);
  const ok = validItem({ ...base, objects: [
    { id: 'k', type: 'ink', pts: [[1, 2]] }, { id: 'k', type: 'ink', pts: [[3, 4]] },
    { id: 'f', type: 'figure', steps: [], view: { x0: 0, y0: 0, k: 40 } },
  ] });
  assert.deepEqual(ok.objects.map((o) => o.id), ['k', 'f']);
  assert.deepEqual(ok.objects[0].pts, [[1, 2]]);
});

test('nhận ra lỗi bộ nhớ đầy', () => {
  assert.equal(isQuotaError({ name: 'QuotaExceededError' }), true);
  assert.equal(isQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' }), true);
  assert.equal(isQuotaError({ code: 22 }), true);
  assert.equal(isQuotaError(new Error('khác')), false);
  assert.equal(isQuotaError(null), false);
});

test('S5: thẻ khối 3D / thí nghiệm hợp lệ (dùng khi nhập ảnh PNG)', () => {
  const pos = { x: 10, y: 20, w: 300, h: 260 };
  assert.equal(validCard({ id: 's', ...pos, state: { kind: 'cube' } }), true);
  assert.equal(validCard({ id: 's', ...pos, state: { kind: 'cube', labels: ['A'] } }), true); // nhãn sai số lượng: SolidView tự dùng mặc định
  assert.equal(validCard({ id: 's', ...pos, state: { kind: 'cube', labels: 'ABCD' } }), false);
  assert.equal(validCard({ id: 's', ...pos, state: { kind: 'toString' } }), false);
  assert.equal(validCard({ id: 's', ...pos, state: null, title: 'x' }), true); // không có state → thí nghiệm
  assert.equal(validCard({ id: 'm', ...pos, title: 'Con lắc' }), true);
  assert.equal(validCard({ id: 'm', ...pos, title: 5 }), false);
  assert.equal(validCard({ id: 'm', x: 1, y: 2, title: 'thiếu cỡ' }), false);
  assert.equal(validCard({ id: '', ...pos, title: 'x' }), false);
  assert.equal(validCard(null), false);
});
