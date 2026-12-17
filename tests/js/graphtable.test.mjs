import assert from 'node:assert/strict';
import test from 'node:test';

import { compile } from '../../boards/static/boards/js/mathparse.js';
import {
  DEFAULT_XS, animCaption, animPlan, animState, curveKind, fitAxes, fmtNum, parabolaRuler, parseXs, pointNames,
  quadCoeffs, rangeToShow, tableBox, tableLayout, tableSide, valueTable, vertexOf, visibleRange, xIntercepts, xsText, yIntercept,
} from '../../boards/static/boards/js/graphtable.js';

const F = (s) => compile(s);
const close = (a, b, e = 1e-9) => Math.abs(a - b) < e;

test('số đẹp: dấu phẩy, dấu trừ, làm tròn 2 chữ số', () => {
  assert.equal(fmtNum(0.5), '0,5');
  assert.equal(fmtNum(-2), '−2');
  assert.equal(fmtNum(4 / 3), '1,33');
  assert.equal(fmtNum(-1e-12), '0');
  assert.equal(fmtNum(8), '8');
  assert.equal(fmtNum(NaN), '');
});

test('đọc dãy x: dấu phẩy thập phân, dấu cách / chấm phẩy, bỏ trùng, xếp tăng', () => {
  assert.deepEqual(parseXs('−2; −1; 0; 1,5; 2').xs, [-2, -1, 0, 1.5, 2]);
  assert.deepEqual(parseXs('2 1 0 -1 -2 1').xs, [-2, -1, 0, 1, 2]);
  assert.deepEqual(parseXs('-2, -1, 0, 1, 2').xs, [-2, -1, 0, 1, 2]); // phẩy + cách = ngăn cách
  assert.ok(parseXs('1; a').error);
  assert.ok(parseXs('').error);
  const many = parseXs('1 2 3 4 5 6 7 8 9 10 11');
  assert.equal(many.xs.length, 9);
  assert.ok(many.error);
  assert.equal(xsText([-2, -0.5, 1]), '−2; −0,5; 1');
});

test('nhận dạng loại hàm: bậc nhất, bậc hai, hàm khác, có tham số', () => {
  assert.equal(curveKind(F('2x - 1')), 'lin');
  assert.equal(curveKind(F('3')), 'lin');
  assert.equal(curveKind(F('-0,5x^2')), 'quad');
  assert.equal(curveKind(F('(x+1)(x-3)')), 'quad');
  assert.equal(curveKind(F('x^3')), 'other');
  assert.equal(curveKind(F('1/x')), 'other');
  assert.equal(curveKind(F('sin(pi*x) + x')), 'other'); // trùng đường thẳng tại các số nguyên nhưng không phải bậc nhất
  assert.equal(curveKind(F('a x^2'), { a: 2 }), 'quad');
  assert.equal(curveKind(F('a x^2'), { a: 0 }), 'lin');
  const c = quadCoeffs(F('2x^2 - 4x + 1'));
  assert.ok(close(c.a, 2) && close(c.b, -4) && close(c.c, 1));
});

test('bảng giá trị mặc định x = −2…2 và tên điểm (gốc toạ độ là O)', () => {
  const rows = valueTable(F('2x^2'), DEFAULT_XS);
  assert.deepEqual(rows.map((r) => r.y), [8, 2, 0, 2, 8]);
  assert.deepEqual(pointNames(rows), ['A', 'B', 'O', 'C', 'D']);
  const lin = valueTable(F('2x + 1'), DEFAULT_XS);
  assert.deepEqual(pointNames(lin), ['A', 'B', 'C', 'D', 'E']);
  const hole = valueTable(F('1/x'), [-1, 0, 1]);
  assert.equal(hole[1].y, null);
  assert.deepEqual(pointNames(hole), ['A', '', 'B']);
  assert.deepEqual(valueTable(F('a x^2'), [1, 2], { a: -1 }).map((r) => r.y), [-1, -4]);
});

test('đỉnh parabol, giao điểm với Ox, Oy', () => {
  assert.deepEqual(vertexOf(F('x^2 - 2x - 3')), { x: 1, y: -4 });
  assert.equal(vertexOf(F('2x + 1')), null);
  assert.deepEqual(xIntercepts(F('x^2 - 2x - 3')).map((p) => p.x), [-1, 3]);
  assert.deepEqual(xIntercepts(F('x^2 - 2x + 1')).map((p) => p.x), [1]); // nghiệm kép: tiếp xúc Ox
  assert.deepEqual(xIntercepts(F('x^2 + 1')), []);
  assert.deepEqual(xIntercepts(F('2x - 3')).map((p) => p.x), [1.5]);
  assert.deepEqual(xIntercepts(F('5')), []);
  assert.deepEqual(yIntercept(F('2x - 3')), { x: 0, y: -3 });
  assert.equal(yIntercept(F('1/x')), null);
  // hàm khác: dò đổi dấu, bỏ chỗ nhảy qua tiệm cận
  const cubic = xIntercepts(F('x^3 - x'), undefined, -5, 5).map((p) => p.x);
  assert.equal(cubic.length, 3);
  assert.ok(close(cubic[0], -1, 1e-6) && close(cubic[1], 0, 1e-6) && close(cubic[2], 1, 1e-6));
  assert.deepEqual(xIntercepts(F('1/x'), undefined, -5, 5), []);
  // chỉ lấy nghiệm trong khoảng đang xét
  assert.deepEqual(xIntercepts(F('x^2 - 2x - 3'), undefined, 0, 10).map((p) => p.x), [3]);
});

test('độ dài trục: hai trục cùng đơn vị, chứa gốc O, khung vừa khoảng đã nhập', () => {
  const r = fitAxes({ x0: -4, x1: 4, y0: -1, y1: 9 });
  assert.equal(r.view.ppu * (8 + 1.2) <= 900 + 1e-6, true);
  assert.ok(close(r.view.cx, 0) && close(r.view.cy, 4));
  const plot = { w: r.w, h: r.h, view: r.view };
  const v = visibleRange(plot);
  assert.ok(v.x0 <= -4 && v.x1 >= 4 && v.y0 <= -1 && v.y1 >= 9);
  // khoảng không chứa 0 → tự kéo về gốc
  assert.deepEqual(fitAxes({ x0: 2, x1: 5, y0: 1, y1: 3 }).range, { x0: 0, x1: 5, y0: 0, y1: 3 });
  assert.ok(fitAxes({ x0: 0, x1: 0.2, y0: -1, y1: 1 }).error);
  assert.ok(fitAxes({ x0: NaN, x1: 2, y0: -1, y1: 1 }).error);
  assert.ok(fitAxes({ x0: -500, x1: 2, y0: -1, y1: 1 }).error);
});

test('mở rộng khung khi điểm của bảng nằm ngoài phần đang thấy', () => {
  const plot = { w: 400, h: 300, view: { cx: 0, cy: 0, ppu: 40 } }; // x ∈ [−5; 5], y ∈ [−3,75; 3,75]
  assert.equal(rangeToShow(plot, [{ x: 1, y: 2 }]), null);
  const r = rangeToShow(plot, [{ x: -2, y: 8 }, { x: 2, y: 8 }]);
  assert.ok(r.y1 >= 9 && r.x0 <= -5);
});

test('bố cục bảng giá trị và chỗ đặt cạnh đồ thị', () => {
  const rows = valueTable(F('2x^2'), DEFAULT_XS);
  const lay = tableLayout(rows, pointNames(rows), 'y = 2x²');
  assert.equal(lay.cols.length, 5);
  assert.equal(lay.h, lay.titleH + 3 * lay.rowH);
  assert.ok(lay.cols.every((c, i) => i === 0 || close(c.x, lay.cols[i - 1].x + lay.cols[i - 1].w)));
  const plot = { x: 100, y: 80, w: 460, h: 330 };
  assert.equal(tableSide(plot, lay.w, 1400), 'right');
  assert.equal(tableSide(plot, lay.w, 700), 'below');
  assert.deepEqual(tableBox(plot, 'below', lay), { x: 100, y: 426, w: lay.w, h: lay.h });
  assert.equal(tableBox(plot, 'right', lay).x, 578);
});

test('hoạt cảnh: thứ tự gióng → chấm điểm → thước → bút vẽ, bỏ gióng độ dài 0', () => {
  const rows = valueTable(F('2x^2'), DEFAULT_XS);
  const plan = animPlan(rows, 'quad');
  const types = plan.events.map((e) => `${e.type}${e.i ?? ''}`);
  // điểm O (cột 2): không có gióng nào, chỉ chấm
  assert.ok(!types.includes('vline2') && !types.includes('hline2') && types.includes('dot2'));
  assert.ok(types.indexOf('vline0') < types.indexOf('hline0') && types.indexOf('hline0') < types.indexOf('dot0'));
  assert.ok(types.indexOf('dot4') < types.indexOf('ruler') && types.indexOf('ruler') < types.indexOf('draw'));
  assert.equal(plan.ruler, true);
  // trạng thái theo thời gian
  const s0 = animState(plan, 0.1);
  assert.equal(s0.step, 1);
  assert.equal(s0.dots.size, 0);
  const dot0 = plan.events.find((e) => e.type === 'dot' && e.i === 0);
  const s1 = animState(plan, dot0.t1 + 0.01);
  assert.ok(s1.dots.has(0) && !s1.dots.has(1));
  assert.equal(s1.vline.get(0), 1);
  const draw = plan.events.find((e) => e.type === 'draw');
  const s2 = animState(plan, (draw.t0 + draw.t1) / 2);
  assert.equal(s2.step, 3);
  assert.ok(s2.draw > 0.4 && s2.draw < 0.6);
  assert.equal(s2.rulerAlpha, 1);
  const end = animState(plan, plan.total + 0.1);
  assert.ok(end.done && end.draw === 1 && end.rulerAlpha === 0);
  // hàm khác: không có thước
  const other = animPlan(valueTable(F('x^3'), DEFAULT_XS), 'other');
  assert.equal(other.ruler, false);
  assert.ok(other.events.some((e) => e.type === 'noruler'));
  // chú thích
  const names = pointNames(rows);
  assert.match(animCaption(plan, s1, rows, names, 'y = 2x²'), /^Bước 1: điểm A\(−2; 8\)/);
  assert.match(animCaption(plan, s2, rows, names, 'y = 2x²'), /parabol/);
  assert.match(animCaption(plan, end, rows, names, 'y = 2x²'), /đi qua các điểm A, B, O, C, D/);
});

test('thước cong parabol: mép thước nằm đúng trên parabol, thân ở phía ngoài', () => {
  const V = { x: 300, y: 200 }, k = 0.02; // Y − 200 = 0,02 (X − 300)²: parabol mở xuống dưới trên màn hình
  const r = parabolaRuler(V, k);
  for (const p of r.edge) assert.ok(close(p.y, V.y + k * (p.x - V.x) ** 2, 1e-6));
  assert.ok(k * r.lim * r.lim <= 240 + 1e-6);
  // phía ngoài của ∩ là phía trên: điểm thân ứng với đỉnh nằm trên đỉnh
  const top = r.body[r.body.length - 1 - 24];
  assert.ok(top.y < V.y);
  const up = parabolaRuler(V, -0.02);
  assert.ok(up.body[up.body.length - 1 - 24].y > V.y);
});

// ---- Đợt sửa lỗi S2 ----
test('S2-8: parseXs theo quy tắc chung vnum.js', () => {
  assert.deepEqual(parseXs('−1,5; 0; 2.5').xs, [-1.5, 0, 2.5]);
  assert.deepEqual(parseXs('–2 –1 0').xs, [-2, -1, 0]);
  assert.ok(parseXs('1e3').error);
  assert.ok(parseXs('0x10').error);
  assert.match(parseXs('1; 2,5,1').error, /2,5,1/);
});

test('S2-7: ô "Độ dài trục" điền sẵn bằng fmtNum ("−5") đọc lại được và dựng được trục', async () => {
  const { parseNumber } = await import('../../boards/static/boards/js/adjust.js');
  const txt = [-5, 5, -3, 4].map((v) => fmtNum(v, 0));
  assert.equal(txt[0], '−5');
  const v = txt.map(parseNumber);
  assert.deepEqual(v, [-5, 5, -3, 4]);
  const fit = fitAxes({ x0: v[0], x1: v[1], y0: v[2], y1: v[3] });
  assert.ok(!fit.error, fit.error);
});
