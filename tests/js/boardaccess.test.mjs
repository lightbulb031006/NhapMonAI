import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MY_BOARDS_KEY, MY_BOARDS_MAX, boardMenuItems, editCodeComplete, forgetBoard, formatEditCode, loadBoards,
  normalizeEditCode, parseBoards, rememberBoard, saveBoards,
} from '../../boards/static/boards/js/boardaccess.js';

const A = '/b/abcdefghjkmn/';
const B = '/b/23456789pqrs/';

test('parseBoards: bỏ dữ liệu hỏng, href lạ, trùng; mới nhất trước', () => {
  assert.deepEqual(parseBoards('{nope'), []);
  assert.deepEqual(parseBoards('{"a":1}'), []);
  const list = parseBoards([
    { url: A, title: 'Cũ', at: 1 },
    { url: 'javascript:alert(1)', title: 'x', at: 9 },
    { url: '/boards/3/', title: 'số', at: 9 },
    { url: B, title: '  Mới  ', at: 5 },
    { url: A, title: 'trùng', at: 0 },
    null,
  ]);
  assert.deepEqual(list.map((b) => b.url), [B, A]);
  assert.equal(list[0].title, 'Mới');
});

test('rememberBoard: đưa lên đầu, đổi tên, giới hạn số lượng, không nhớ đường dẫn số', () => {
  let l = rememberBoard([], { url: A, title: 'Một' }, 1);
  l = rememberBoard(l, { url: B, title: 'Hai' }, 2);
  l = rememberBoard(l, { url: A, title: 'Một (sửa)' }, 3);
  assert.deepEqual(l.map((b) => [b.url, b.title]), [[A, 'Một (sửa)'], [B, 'Hai']]);
  assert.equal(rememberBoard(l, { url: '/boards/7/', title: 'cũ' }, 4).length, 2);
  let big = [];
  for (let i = 0; i < MY_BOARDS_MAX + 10; i++) big = rememberBoard(big, { url: `/b/${String(i).padStart(8, 'a').replace(/[01]/g, 'z')}abcd/`, title: `B${i}` }, i);
  assert.equal(big.length, MY_BOARDS_MAX);
  assert.equal(forgetBoard(l, A).length, 1);
});

test('boardMenuItems đánh dấu bảng đang mở', () => {
  const l = rememberBoard(rememberBoard([], { url: A, title: 'Một' }, 1), { url: B, title: 'Hai' }, 2);
  assert.deepEqual(boardMenuItems(l, A), [{ name: 'Hai', href: B }, { name: '● Một', href: A }]);
});

test('loadBoards / saveBoards chịu được localStorage bị chặn', () => {
  const mem = new Map();
  const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.ok(saveBoards(st, [{ url: A, title: 'x', at: 1 }]));
  assert.equal(loadBoards(st)[0].url, A);
  assert.ok(mem.has(MY_BOARDS_KEY));
  const bad = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.deepEqual(loadBoards(bad), []);
  assert.equal(saveBoards(bad, []), false);
});

test('mã sửa: không phân biệt hoa thường, bỏ gạch / dấu cách', () => {
  assert.equal(normalizeEditCode(' abcd-efgh '), 'ABCDEFGH');
  assert.equal(formatEditCode('abcdefg'), 'ABCD-EFG');
  assert.equal(formatEditCode('ab'), 'AB');
  assert.equal(formatEditCode('abcd efgh xyz'), 'ABCD-EFGH');
  assert.ok(editCodeComplete('abcd efgh'));
  assert.ok(!editCodeComplete('abcd-efg'));
});
