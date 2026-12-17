import test from 'node:test';
import assert from 'node:assert/strict';
import { groupBySubject } from '../../boards/static/boards/js/simlibui.js';

test('groupBySubject: nhóm theo môn + lớp, giữ thứ tự, bỏ mục hỏng', () => {
  const g = groupBySubject([
    { id: 'a', title: 'A', subject: 'KHTN', grade: '9' },
    { id: 'b', title: 'B', subject: 'Vật lí', grade: '10' },
    { id: 'c', title: 'C', subject: 'KHTN', grade: '9' },
    { title: 'thiếu id' }, null,
    { id: 'd', title: 'D' },
  ]);
  assert.deepEqual(g.map((x) => [x.name, x.items.map((i) => i.id)]), [['KHTN 9', ['a', 'c']], ['Vật lí 10', ['b']], ['Khác', ['d']]]);
});

test('groupBySubject: rỗng / không có dữ liệu', () => {
  assert.deepEqual(groupBySubject(null), []);
  assert.deepEqual(groupBySubject([]), []);
});
