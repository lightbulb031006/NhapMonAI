// Chạy: node --test tests/js/lessons.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  GRADES, LESSONS, LESSON_NOTE, buildStages, lessonById, lessonSteps, lessonsOf,
} from '../../boards/static/boards/js/lessons.js';
import { figureBounds, solveFigure } from '../../boards/static/boards/js/construct.js';
import { displaySteps } from '../../boards/static/boards/js/replay.js';
import { driverStep, toolOfOp } from '../../boards/static/boards/js/tools2d.js';

const P = (s, n) => s.objs.get(n);
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, v, b) => {
  const u = { x: a.x - v.x, y: a.y - v.y }, w = { x: b.x - v.x, y: b.y - v.y };
  return Math.acos((u.x * w.x + u.y * w.y) / (Math.hypot(u.x, u.y) * Math.hypot(w.x, w.y))) * 180 / Math.PI;
};
const near = (a, b, tol = 1e-6) => Math.abs(a - b) < tol;
const byTitle = (lop, ten) => LESSONS.find((b) => b.lop === lop && b.ten === ten);

test('mọi bài giải được (solveFigure không lỗi) và có ít nhất một bước', () => {
  assert.ok(LESSONS.length >= 50, `chỉ có ${LESSONS.length} bài`);
  for (const b of LESSONS) {
    assert.ok(b.steps.length > 0, b.id);
    const s = solveFigure(b.steps);
    assert.deepEqual(s.errors, [], `${b.id}: ${s.errors.join('; ')}`);
    assert.ok(figureBounds(s), `${b.id}: không có gì để vẽ`);
  }
});

test('đủ bốn lớp, có tên chương, id không trùng; tứ giác lớp 8 đủ định nghĩa + dấu hiệu', () => {
  assert.deepEqual(GRADES, [6, 7, 8, 9]);
  for (const g of GRADES) {
    const chs = lessonsOf(g);
    assert.ok(chs.length >= 2, `lớp ${g}`);
    for (const c of chs) { assert.ok(c.chuong); assert.ok(c.items.length); }
  }
  assert.equal(new Set(LESSONS.map((b) => b.id)).size, LESSONS.length);
  const quad = LESSONS.filter((b) => b.lop === 8 && /^Hình (thang|bình hành|chữ nhật|thoi|vuông)/.test(b.ten));
  assert.ok(quad.length >= 14, `chỉ ${quad.length} bài tứ giác`);
  for (const k of ['thang', 'bình hành', 'chữ nhật', 'thoi', 'vuông']) {
    assert.ok(quad.some((b) => b.ten.includes(k) && b.ten.includes('định nghĩa')), `thiếu định nghĩa ${k}`);
  }
  assert.ok(quad.filter((b) => b.ten.includes('dấu hiệu')).length >= 8);
  assert.match(LESSON_NOTE, /kiểm tra lại số liệu/);
});

test('mỗi bước hiển thị khi phát lại = một giai đoạn, có chú thích viết sẵn', () => {
  for (const b of LESSONS) {
    const stages = new Set(b.steps.map((s) => s.stage));
    const groups = displaySteps(b.steps);
    assert.equal(groups.length, stages.size, b.id);
    for (const g of groups) assert.ok(g.caption && g.caption.length > 4, `${b.id}: thiếu chú thích`);
    // bước ẩn không mang chú thích (phát lại bỏ bước ẩn)
    for (const s of b.steps) if (s.hidden) assert.equal(s.caption, undefined, b.id);
  }
});

test('dụng cụ đúng loại cho các bước tiêu biểu', () => {
  const tool = (b, i) => toolOfOp(driverStep(displaySteps(b.steps)[i].raw)?.op);
  const tg = byTitle(6, 'Tam giác đều');
  assert.equal(tool(tg, 0), 'ruler');
  assert.equal(tool(tg, 1), 'compass');
  const sq = byTitle(6, 'Hình vuông');
  assert.equal(tool(sq, 1), 'eke'); // vuông góc bằng ê ke (vòng tròn phụ ẩn không giành dụng cụ)
  const goc = byTitle(6, 'Vẽ góc xOy = 50°');
  assert.equal(tool(goc, 1), 'prot');
  const bh = byTitle(8, 'Hình bình hành (định nghĩa: các cạnh đối song song)');
  assert.equal(tool(bh, 2), 'eke'); // song song: ê ke trượt dọc thước
  const cao = byTitle(7, 'Ba đường cao của tam giác');
  assert.equal(tool(cao, 1), 'eke');
  const tt = byTitle(7, 'Ba đường trung trực của tam giác');
  assert.equal(tool(tt, 1), 'compass');
});

test('hình dựng đúng tính chất (đo lại trên hình đã giải)', () => {
  const sv = (lop, ten) => solveFigure(byTitle(lop, ten).steps);
  let s = sv(6, 'Tam giác đều');
  assert.ok(near(D(P(s, 'A'), P(s, 'C')), 5) && near(D(P(s, 'B'), P(s, 'C')), 5));
  s = sv(6, 'Hình vuông');
  assert.ok(near(D(P(s, 'C'), P(s, 'D')), 4) && near(D(P(s, 'B'), P(s, 'C')), 4) && near(angle(P(s, 'B'), P(s, 'C'), P(s, 'D')), 90));
  s = sv(6, 'Lục giác đều');
  const hex = ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => P(s, n));
  hex.forEach((p, i) => assert.ok(near(D(p, hex[(i + 1) % 6]), 3), `cạnh ${i}`));
  s = sv(7, 'Tia phân giác của một góc');
  assert.ok(near(angle(P(s, 'x'), P(s, 'O'), P(s, 'I')), 35, 1e-6));
  s = sv(7, 'Ba đường trung trực của tam giác');
  assert.ok(near(D(P(s, 'O'), P(s, 'A')), D(P(s, 'O'), P(s, 'B'))) && near(D(P(s, 'O'), P(s, 'A')), D(P(s, 'O'), P(s, 'C'))));
  s = sv(8, 'Hình thang cân (định nghĩa: hai góc kề một đáy bằng nhau)');
  assert.ok(near(P(s, 'A').y, P(s, 'B').y) && near(D(P(s, 'A'), P(s, 'D')), D(P(s, 'B'), P(s, 'C'))));
  s = sv(8, 'Hình bình hành (dấu hiệu 3: các góc đối bằng nhau)');
  assert.ok(near(D(P(s, 'A'), P(s, 'B')), D(P(s, 'D'), P(s, 'C'))) && near(D(P(s, 'A'), P(s, 'D')), D(P(s, 'B'), P(s, 'C'))));
  s = sv(8, 'Hình thoi (dấu hiệu: hai đường chéo vuông góc, cắt nhau tại trung điểm mỗi đường)');
  const r = ['A', 'B', 'C', 'D'].map((n) => P(s, n));
  r.forEach((p, i) => assert.ok(near(D(p, r[(i + 1) % 4]), D(r[0], r[1]))));
  s = sv(8, 'Định lí Pythagore');
  assert.ok(near(D(P(s, 'B'), P(s, 'C')), 5));
  s = sv(9, 'Tam giác đều nội tiếp đường tròn');
  assert.ok(near(D(P(s, 'A'), P(s, 'B')), D(P(s, 'B'), P(s, 'C'))) && near(D(P(s, 'A'), P(s, 'C')), 3 * Math.sqrt(3)));
  s = sv(9, 'Hai đường tròn tiếp xúc ngoài');
  assert.ok(near(D(P(s, 'O'), P(s, 'T')), 2) && near(D(P(s, 'P'), P(s, 'T')), 3));
});

test('kéo điểm tự do: hình vẫn giữ quan hệ dựng', () => {
  const move = (steps, id, at) => steps.map((s) => (s.id === id ? { ...s, at } : s));
  let steps = move(lessonSteps(byTitle(6, 'Hình vuông').id), 'B', [3, 2]);
  let s = solveFigure(steps);
  assert.deepEqual(s.errors, []);
  const q = ['A', 'B', 'C', 'D'].map((n) => P(s, n));
  q.forEach((p, i) => assert.ok(near(D(p, q[(i + 1) % 4]), Math.hypot(3, 2), 1e-6)));
  assert.ok(near(angle(q[1], q[0], q[3]), 90));
  steps = move(lessonSteps(byTitle(7, 'Tam giác đều (ba góc 60°)').id), 'C', [6, 1]);
  s = solveFigure(steps);
  assert.ok(near(angle(P(s, 'A'), P(s, 'B'), P(s, 'C')), 60) && near(D(P(s, 'A'), P(s, 'B')), D(P(s, 'B'), P(s, 'C'))));
});

test('lessonSteps trả bản sao; buildStages báo lỗi khi giai đoạn không có gì để vẽ', () => {
  const b = LESSONS[0];
  const a = lessonSteps(b.id);
  a[0].at = [99, 99];
  assert.notDeepEqual(lessonById(b.id).steps[0].at, [99, 99]);
  assert.equal(lessonSteps('khong-co'), null);
  assert.throws(() => buildStages([['Trống', { op: 'point', id: 'X', at: [0, 0], hidden: true }]]));
  const st = buildStages([['Một', { op: 'point', id: '#h', at: [0, 0], hidden: true }, { op: 'point', id: 'A', at: [1, 0] }]]);
  assert.equal(st[0].caption, undefined);
  assert.equal(st[1].caption, 'Một');
  assert.equal(st[1].stage, 1);
});

// Nét dựng phụ (cung compa, tia thước đo góc) ẩn khi vẽ xong: hình chỉ còn đỉnh, cạnh, kí hiệu.
test('aidSteps: nét phụ của các giai đoạn trước giai đoạn cuối', async () => {
  const { aidSteps } = await import('../../boards/static/boards/js/replay.js');
  const ids = (name) => [...aidSteps(lessonSteps(LESSONS.find((b) => b.ten === name).id))].map((s) => s.id).sort();
  assert.deepEqual(ids('Tam giác đều (ba góc 60°)'), ['#t1', '#t2']);
  assert.deepEqual(ids('Hình thoi'), ['#a1', '#a2', '#t1']);
  // Đường chứa cạnh CD thêm ở giai đoạn cuối là phần kết luận → giữ.
  assert.deepEqual(ids('Tứ giác không lồi'), []);
  // Đường vuông góc b là đối tượng chính (thin: false) → không ẩn.
  for (const b of LESSONS) {
    for (const s of aidSteps(lessonSteps(b.id))) assert.ok(s.op === 'arc' || s.thin, `${b.ten}: ${s.id}`);
  }
  // R2: hình không chia giai đoạn (AI dựng, dữ liệu cũ) suy theo thao tác: cung compa, nét mảnh là nét dựng;
  // cờ `construction` ghi rõ thì theo cờ.
  assert.equal(aidSteps([{ op: 'arc', id: '#a', center: 'A', radius: 2 }, { op: 'line', id: 'd', through: ['A', 'B'], thin: true }]).size, 2);
  assert.equal(aidSteps([{ op: 'line', id: 'd', through: ['A', 'B'] }, { op: 'point', id: 'P', at: [0, 0] }]).size, 0);
  assert.equal(aidSteps([{ op: 'arc', id: '#a', center: 'A', radius: 2, construction: false }]).size, 0);
  assert.equal(aidSteps([{ op: 'circle', id: 'c', center: 'A', radius: 2, construction: true }]).size, 1);
  assert.equal(aidSteps(null).size, 0);
});
