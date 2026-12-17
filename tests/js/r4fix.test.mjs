// Chạy: node --test tests/js/r4fix.test.mjs
// Test tái hiện các lỗi đợt R4 (Bao_cao_kiem_tra_toan_bo.md): K-03, K-33 (calc.js), K-34 (charts.js, statNumbers),
// K-32 (labels.fmtLen/fmtDeg), G-12 (solidmath kích thước không hợp lệ), G-11 (snapPoint không O(n²)).
import assert from 'node:assert/strict';
import test from 'node:test';

import { CFG, evalToks, fmt, rootsTex, statNumbers, textToks } from '../../boards/static/boards/js/calc.js';
import { parseRaw } from '../../boards/static/boards/js/charts.js';
import { fmtDeg, fmtLen } from '../../boards/static/boards/js/labels.js';
import { measures, solidFormulas } from '../../boards/static/boards/js/solidmath.js';
import { intersectionsNear, pairIntersect, snapPoint } from '../../boards/static/boards/js/snap.js';
import { dist } from '../../boards/static/boards/js/geom.js';
import { instantiate, instantiateAll, packItem, validItem } from '../../boards/static/boards/js/mylib.js';
import { groupIds, hiddenCount, makeGroup, showAll } from '../../boards/static/boards/js/visibility.js';

const reset = () => Object.assign(CFG, { ang: 'D', out: 'math', fix: null, sci: 0, eng: 0, mixed: false });
const calc = (s) => evalToks(textToks(s, { x: 'X', y: 'Y', z: 'Z' }));

test('K-03: chế độ Math không biến số rất nhỏ thành 0 hay −0π', () => {
  reset();
  for (const [v, mant, exp] of [[1.6e-19, '1.6', -19], [9.1e-31, '9.1', -31], [1e-12, '1', -12], [3e-12, '3', -12], [-3e-11, '-3', -11]]) {
    const t = fmt(v);
    assert.equal(t, `${mant}\\times10^{${exp}}`, `${v} → ${t}`);
  }
  assert.equal(fmt(calc('1.6*10^-19')), '1.6\\times10^{-19}');
  assert.equal(fmt(calc('1/10^12')), '1\\times10^{-12}');
  // số bình thường vẫn ra dạng đúng
  assert.equal(fmt(0.5), '\\frac{1}{2}');
  assert.equal(fmt(Math.PI / 2), '\\frac{\\pi}{2}');
  assert.equal(fmt(Math.SQRT2), '\\sqrt{2}');
  assert.equal(fmt(0), '0');
  // sai số dấu phẩy động khi trừ hai số gần bằng nhau vẫn ra 0 (như máy Casio)
  assert.equal(fmt(calc('0.1+0.2-0.3')), '0');
});

test('K-33: nghiệm gần nhau không gộp thành nghiệm kép; 0^0 Math ERROR; lỗi có .message', () => {
  reset();
  const r1 = rootsTex([1, 1e-8, 0]).roots;
  assert.equal(r1.length, 2, JSON.stringify(r1));
  assert.ok(r1.every((r) => !r.dbl));
  assert.ok(r1.some((r) => Math.abs(r.re) < 1e-20) && r1.some((r) => Math.abs(r.re + 1e-8) < 1e-15));
  const r2 = rootsTex([1, -2.000001, 1.000001]).roots; // (x − 1)(x − 1,000001)
  assert.equal(r2.length, 2, JSON.stringify(r2));
  assert.ok(r2.every((r) => !r.dbl));
  const r3 = rootsTex([1, -5.000001, 7.000004, -3.000003]).roots.filter((r) => r.im === 0); // (x−1)(x−1,000001)(x−3)
  assert.equal(r3.length, 3, JSON.stringify(r3));
  // nghiệm kép thật vẫn là nghiệm kép
  assert.equal(rootsTex([1, -2, 1]).roots.length, 1);
  const s2 = Math.SQRT2, d2 = rootsTex([1, -2 * s2, 2]).roots; // (x − √2)²
  assert.equal(d2.length, 1);
  assert.ok(d2[0].dbl);
  // 0^0
  assert.throws(() => calc('0^0'), (e) => e instanceof Error && e.message === 'Math ERROR' && e.e === 'Math ERROR');
  assert.throws(() => calc('0^(1-1)'), /Math ERROR/);
  assert.equal(calc('0^2'), 0);
  assert.throws(() => evalToks(['2', '+']), (e) => e instanceof Error && e.message === 'Syntax ERROR');
  assert.throws(() => calc('1/0'), (e) => typeof e.message === 'string' && e.message.length > 0);
});

test('K-34: parseRaw đọc "2,5" là một số; statNumbers dấu phẩy thập phân', () => {
  assert.deepEqual(parseRaw('2,5'), ['2,5']);
  assert.deepEqual(parseRaw('-3,25'), ['-3,25']);
  assert.deepEqual(parseRaw('1,2,3'), ['1', '2', '3']);
  assert.deepEqual(parseRaw('1, 2, 3'), ['1', '2', '3']);
  assert.deepEqual(statNumbers('1,5, 2,5, 3'), [1.5, 2.5, 3]);
  assert.deepEqual(statNumbers('1,5 2,5 3,5'), [1.5, 2.5, 3.5]);
  assert.deepEqual(statNumbers('1, 2, 3'), [1, 2, 3]);
});

test('K-32: fmtLen/fmtDeg làm tròn đúng', () => {
  assert.equal(fmtLen(1.005, ' cm', 2), '1,01 cm');
  assert.equal(fmtLen(2.675, ' cm', 2), '2,68 cm');
  assert.equal(fmtLen(1.25), '1,3 cm');
  assert.equal(fmtLen(-1.25), '-1,3 cm');
  assert.equal(fmtLen(3), '3 cm');
  assert.equal(fmtDeg(179.95), '180°');
  assert.equal(fmtDeg(36.87), '36,9°');
  assert.equal(fmtDeg(-0.01), '0°');
  assert.equal(fmtDeg(90), '90°');
});

test('G-12: solidmath báo lỗi khi kích thước không hợp lệ (không lặng lẽ dùng mặc định)', () => {
  const m = measures('cube', { a: 0 });
  assert.ok(m && m.error, JSON.stringify(m));
  assert.equal(m.v, undefined);
  assert.ok(measures('cone', { r: -1, h: 2 }).error);
  const L = solidFormulas('cube', { a: 'abc' });
  assert.equal(L.length, 1);
  assert.ok(L[0].error);
  assert.match(L[0].tex, /\\text\{/);
  // không có kích thước (bảng cũ) thì vẫn dùng mặc định như trước
  assert.deepEqual(measures('cube', { a: 4 }), { sxq: 64, stp: 96, v: 64 });
  assert.ok(measures('cube').v > 0);
  assert.ok(solidFormulas('sphere').length === 2);
});

// ---------------------------------------------------------------- NV-3: khối 3D / thí nghiệm trong Hình của tôi, ẩn, nhóm
test('NV-3: Hình của tôi lưu và đặt lại được khối 3D, thí nghiệm (cùng nhóm với hình phẳng)', () => {
  const ink = { id: 'o1', type: 'ink', pts: [[100, 100], [140, 120]], group: 'g1' };
  const solid = { id: 's3a', x: 200, y: 50, w: 300, h: 280, state: { kind: 'cube', labels: null }, group: 'g1', userHidden: true };
  const sim = { id: 'simA', x: 600, y: 60, w: 520, h: 420, title: 'Con lắc' };
  const box = { minX: 90, minY: 40, w: 1100, h: 500 };
  const packed = packItem([ink], box, { cards: [solid, sim], htmlOf: (c) => (c.id === 'simA' ? '<html>x</html>' : '') });
  assert.equal(packed.cards.length, 2);
  assert.equal(packed.cards[0].x, 110);
  assert.equal(packed.cards[0].userHidden, undefined);
  assert.equal(packed.cards[1].html, '<html>x</html>');
  assert.equal(packed.objects[0].group, 'g1'); // nhóm gồm nét mực + khối: vẫn đủ 2 thành viên
  const it = validItem({ id: 'm1', name: 'A', w: packed.w, h: packed.h, ...packed });
  assert.equal(it.cards.length, 2);
  let k = 0;
  const { objects, cards } = instantiateAll(it, 1000, 0, (p) => `${p}-${k++}`);
  assert.equal(objects.length, 1);
  assert.equal(cards.length, 2);
  assert.ok(cards[0].id.startsWith('s3') && cards[1].id.startsWith('sim'));
  assert.equal(cards[0].x, 1110);
  assert.equal(cards[0].group, objects[0].group); // cùng nhóm mới
  assert.notEqual(cards[0].group, 'g1');
  // chỉ có thẻ, không có hình phẳng: vẫn hợp lệ; hình cũ không có `cards` vẫn đọc như trước
  assert.ok(validItem({ id: 'm2', name: 'B', w: 10, h: 10, objects: [], cards: [packed.cards[0]] }));
  assert.equal(validItem({ id: 'm3', name: 'C', w: 10, h: 10, objects: [ink] }).cards, undefined);
  assert.equal(instantiate(it, 0, 0, (p) => `${p}-${k++}`).length, 1);
});

test('NV-3: đếm ẩn / hiện tất cả / nhóm dùng chung cho hình phẳng và thẻ', () => {
  const items = [
    { id: 'o1', type: 'ink', pts: [] },
    { id: 's1', x: 0, y: 0, w: 10, h: 10, state: { kind: 'cube' }, userHidden: true },
    { id: 'm1', x: 0, y: 0, w: 10, h: 10, title: 't' },
  ];
  assert.equal(hiddenCount(items), 1);
  makeGroup(items, ['o1', 's1', 'm1'], 'g');
  assert.deepEqual(groupIds(items, items[2]), ['o1', 'm1']); // thẻ đang ẩn không vào nhóm đang chọn
  assert.equal(showAll(items), 1);
  assert.deepEqual(groupIds(items, items[0]), ['o1', 's1', 'm1']);
});

// ---------------------------------------------------------------- G-11
function rnd(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }
function bigScene(n, seed = 7) {
  const R = rnd(seed), curves = [], points = [];
  for (let i = 0; i < n; i++) {
    if (i % 7 === 6) curves.push({ key: `c${i}`, figId: 'f', kind: 'circle', c: { x: R() * 1600, y: R() * 900 }, r: 30 + R() * 200 });
    else curves.push({ key: `s${i}`, figId: 'f', kind: 'seg', a: { x: R() * 1600, y: R() * 900 }, b: { x: R() * 1600, y: R() * 900 } });
  }
  return { grid: 0, points, curves };
}
function bruteNear(p, scene, r) { // cách cũ: duyệt mọi cặp
  const out = [];
  const L = scene.curves;
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    for (const q of pairIntersect(L[i], L[j])) if (dist(q, p) <= r && !out.some((o) => dist(o, q) < 2.5)) out.push(q);
  }
  return out;
}

test('G-11: intersectionsNear cho cùng kết quả với cách duyệt mọi cặp', () => {
  const sc = bigScene(120, 3), R = rnd(11);
  for (let k = 0; k < 60; k++) {
    const p = { x: R() * 1600, y: R() * 900 };
    for (const r of [18, 90]) {
      const a = intersectionsNear(p, sc, r).map((x) => x.at), b = bruteNear(p, sc, r);
      assert.equal(a.length, b.length, `p=${JSON.stringify(p)} r=${r}`);
    }
  }
});

test('G-11: snapPoint với 400 đường đủ nhanh (không tăng theo bình phương)', () => {
  const sc = bigScene(400, 5), R = rnd(9);
  const t0 = performance.now();
  const N = 60;
  for (let k = 0; k < N; k++) snapPoint({ x: R() * 1600, y: R() * 900 }, sc);
  const ms = (performance.now() - t0) / N;
  assert.ok(ms < 3, `trung bình ${ms.toFixed(2)} ms/lần`); // trước khi sửa ≈ 13 ms/lần
});
