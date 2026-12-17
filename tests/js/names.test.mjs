// Chạy: node --test tests/js/names.test.mjs
// Cấp tên điểm mới trên bảng (names.js — phần thuần của usedLabels / allocLabels trong main.js). Đợt sửa lỗi S1.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LETTERS, allocNames, usedNames } from '../../boards/static/boards/js/names.js';

// Hình Thầy Bút dựng: D là điểm phụ ẩn (AI đặt), E là điểm giáo viên bấm Ẩn.
const FIG = {
  id: 'f1', type: 'figure', steps: [
    { op: 'point', id: 'A', at: [0, 0] }, { op: 'point', id: 'B', at: [4, 0] }, { op: 'point', id: 'C', at: [0, 3] },
    { op: 'midpoint', id: 'D', of: ['B', 'C'], hidden: true },
    { op: 'point', id: 'E', at: [1, 1], userHidden: true },
    { op: 'line', id: '#d1', through: ['A', 'D'], hidden: true },
    { op: 'polygon', of: ['A', 'B', 'C'] },
  ],
};

test('usedNames: tên trên bảng (đa giác, đường tròn, điểm hiện của hình dựng)', () => {
  const objs = [{ type: 'polygon', labels: ['M', 'N', null] }, { type: 'circle', label: 'O' }, FIG];
  const s = usedNames(objs);
  for (const n of ['M', 'N', 'O', 'A', 'B', 'C', 'E']) assert.ok(s.has(n), n);
  assert.ok(!s.has('D'), 'điểm phụ ẩn của hình khác không chặn tên hình vẽ tay mới (như trước)');
});

test('S1-3: thêm vào một figure → tính MỌI id của figure đó, kể cả điểm ẩn', () => {
  const s = usedNames([FIG], FIG);
  for (const n of ['A', 'B', 'C', 'D', 'E', '#d1']) assert.ok(s.has(n), n);
  const [first] = allocNames(usedNames([FIG], FIG), 1);
  assert.equal(first, 'F', 'không được cấp D (trùng điểm ẩn) hay E');
  assert.deepEqual(allocNames(usedNames([FIG], FIG), 1, ['D', 'H']), ['H']);
});

test('allocNames: không sửa `used`, tên khác nhau, hết chữ thì thêm dấu phẩy (không lặp vô hạn)', () => {
  const used = new Set(['A']);
  const out = allocNames(used, 3, ['A', 'M']);
  assert.deepEqual(out, ['M', 'B', 'C']);
  assert.deepEqual([...used], ['A']);
  const all = new Set([...LETTERS, ...LETTERS.map((L) => `${L}'`)]);
  const more = allocNames(all, 2);
  assert.deepEqual(more, ["A''", "B''"]);
});
