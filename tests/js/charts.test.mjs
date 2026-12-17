import assert from 'node:assert/strict';
import test from 'node:test';

import {
  SAMPLES, autoGroups, axisTicks, blankChart, chartFromTable, chartLayout, chartSummary, drawPrims, fmt, freqRows,
  groupRows, normChart, parseIv, parseNum, parseRaw, pieData, resolveChart, tableData,
} from '../../boards/static/boards/js/charts.js';

test('đọc số kiểu Việt Nam', () => {
  assert.equal(parseNum('12,5'), 12.5);
  assert.equal(parseNum('1.234,5'), 1234.5);
  assert.equal(parseNum('−3'), -3);
  assert.equal(parseNum('45%'), 45);
  assert.equal(parseNum(' 7 '), 7);
  assert.equal(parseNum(''), null);
  assert.equal(parseNum('abc'), null);
  assert.equal(parseNum('2,5,1'), null);
  assert.equal(fmt(216.7), '216,7');
  assert.equal(fmt(1 / 3, 2), '0,33');
  assert.equal(fmt(-0.0001, 2), '0');
});

test('dãy dữ liệu → bảng tần số (số xếp tăng, chữ giữ thứ tự / mã xếp theo số)', () => {
  assert.deepEqual(parseRaw('40, 36, 37 , 36'), ['40', '36', '37', '36']);
  assert.deepEqual(parseRaw('1 2 3'), ['1', '2', '3']);
  assert.deepEqual(parseRaw('a;b\nc'), ['a', 'b', 'c']);
  const r = freqRows(parseRaw('40, 36, 37, 36, 40, 38, 39, 38, 37, 36'));
  assert.deepEqual(r.map((x) => x.lab), ['36', '37', '38', '39', '40']);
  assert.deepEqual(r.map((x) => x.v[0]), [3, 2, 2, 1, 2]);
  const codes = freqRows(parseRaw('M2, M1, M10, M2'));
  assert.deepEqual(codes.map((x) => x.lab), ['M1', 'M2', 'M10']);
  const words = freqRows(parseRaw('Đỏ, Xanh, Đỏ, Vàng'));
  assert.deepEqual(words.map((x) => [x.lab, x.v[0]]), [['Đỏ', 2], ['Xanh', 1], ['Vàng', 1]]);
});

test('ghép nhóm: tự động và theo số giáo viên nhập; mọi giá trị nằm trong đúng một nhóm', () => {
  const xs = [156, 157, 164, 166, 166, 165, 157, 154, 155, 158, 160, 163, 163, 161, 162, 159, 159, 160, 160, 160];
  const g = autoGroups(xs);
  assert.ok(g.a <= Math.min(...xs) && g.a + g.k * g.h > Math.max(...xs));
  const r = groupRows(xs);
  assert.equal(r.rows.reduce((t, x) => t + x.v[0], 0), xs.length);
  assert.equal(r.out, 0);
  const m = groupRows(xs, { a: '154', h: '3', k: '' });
  assert.equal(m.rows[0].lab, '[154; 157)');
  assert.equal(m.rows.reduce((t, x) => t + x.v[0], 0), xs.length);
  const few = groupRows(xs, { a: '155', h: '5', k: '2' }); // [155;160) [160;165): 154, 165, 166, 166 ở ngoài
  assert.equal(few.out, 4);
  assert.deepEqual(parseIv('[5; 10)'), [5, 10]);
  assert.deepEqual(parseIv('[1,5; 2)'), [1.5, 2]);
  assert.equal(parseIv('Tivi'), null);
});

test('dữ liệu dùng để vẽ: tần số tương đối, quạt tròn, đoạn thẳng dùng giá trị đại diện', () => {
  const c = { ...blankChart('bar'), src: 'raw', raw: '1 1 2 2 2 3 3 3 3 3', rel: true };
  const E = resolveChart(c);
  assert.equal(E.pct, true);
  assert.deepEqual(E.rows.map((r) => r.v[0]), [20, 30, 50]);
  assert.equal(E.yName, 'Tần số tương đối (%)');
  const pie = pieData([{ v: [60] }, { v: [90] }, { v: [45] }, { v: [30] }]);
  assert.ok(Math.abs(pie.pct.reduce((a, b) => a + b, 0) - 100) < 1e-9);
  assert.ok(Math.abs(pie.pct[1] - 40) < 1e-9);
  const line = resolveChart({ ...blankChart('line'), rows: [{ lab: '[1; 1,5)', v: [15] }, { lab: '[1,5; 2)', v: [20] }] });
  assert.deepEqual(line.rows.map((r) => r.lab), ['1,25', '1,75']);
  // dòng trống bị bỏ, cột kép giữ 2 dãy
  const b2 = resolveChart({ ...blankChart('bar2'), rows: [{ lab: 'A', v: [1, 2] }, { lab: '', v: [null, null] }] });
  assert.equal(b2.rows.length, 1);
  assert.equal(b2.series.length, 2);
  // ghép nhóm cần dữ liệu số
  assert.ok(resolveChart({ ...blankChart('hist'), src: 'grp', raw: 'a b c' }).err);
});

test('vạch chia trục đẹp, chừa chỗ ghi số trên cột cao nhất', () => {
  const t = axisTicks([216.7, 219.5, 84.3, 25.2]);
  assert.equal(t.ymin, 0);
  assert.ok(t.ymax >= 219.5 * 1.04);
  assert.ok(t.ticks.every((v, i) => i === 0 || Math.abs(v - t.ticks[i - 1] - t.st) < 1e-9));
  const neg = axisTicks([-5, 3]);
  assert.ok(neg.ymin <= -5 && neg.ymax >= 3);
});

test('bảng tần số – tần số tương đối, có cột Cộng', () => {
  const c = normChart({ kind: 'ftab', src: 'raw', raw: '10, 8, 9, 9, 10, 9, 7, 10', xName: 'Điểm', opt: { trows: 'fr', tsum: true } });
  const T = tableData(resolveChart(c));
  assert.deepEqual(T[0], ['Điểm', '7', '8', '9', '10', 'Cộng']);
  assert.deepEqual(T[1], ['Tần số', '1', '1', '3', '3', '8']);
  assert.deepEqual(T[2], ['Tần số tương đối', '12,5%', '12,5%', '37,5%', '37,5%', '100%']);
});

test('bố cục: đủ cột, quạt đủ 360°, mọi mẫu dựng được, kèm bảng thì cao thêm', () => {
  for (const s of SAMPLES) {
    const lay = chartLayout(s.c);
    assert.ok(lay.w > 100 && lay.h > 60, s.n);
    assert.ok(lay.prims.length > 5, s.n);
    for (const p of lay.prims) if (p.t === 'text') assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), s.n);
  }
  const bar = chartLayout(SAMPLES[0].c);
  assert.equal(bar.prims.filter((p) => p.bar).length, 4);
  const b2 = chartLayout(SAMPLES[1].c);
  assert.equal(b2.prims.filter((p) => p.bar).length, 8);
  const pie = chartLayout(SAMPLES[3].c);
  const wedges = pie.prims.filter((p) => p.t === 'wedge');
  assert.equal(wedges.length, 4);
  assert.ok(Math.abs(wedges.reduce((t, w) => t + (w.a1 - w.a0), 0) - 2 * Math.PI) < 1e-9);
  const withTab = chartLayout({ ...SAMPLES[0].c, opt: { withTab: true } });
  assert.ok(withTab.h > bar.h + 50);
  // cột nằm trong khung
  for (const p of bar.prims.filter((q) => q.bar)) assert.ok(p.x >= 0 && p.x + p.w <= bar.w && p.y >= 0 && p.y + p.h <= bar.h);
  // ghép nhóm: các cột liền nhau
  const hist = chartLayout(SAMPLES[5].c).prims.filter((p) => p.bar);
  for (let i = 1; i < hist.length; i++) assert.ok(Math.abs(hist[i].x - (hist[i - 1].x + hist[i - 1].w)) < 1e-6);
});

test('vẽ lên canvas (ctx giả) không lỗi', () => {
  const calls = [];
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => calls.push(k)), set: (t, k, v) => { t[k] = v; return true; } });
  for (const s of SAMPLES) drawPrims(ctx, chartLayout(s.c).prims);
  assert.ok(calls.includes('fillText') && calls.includes('arc'));
});

test('bảng đọc từ ảnh → bảng số liệu của biểu đồ', () => {
  const r = chartFromTable({ title: 'Điểm kiểm tra', headers: ['Loại', 'Lớp 7A', 'Lớp 7B', 'Ghi chú'],
    rows: [['Giỏi', '12', '10', 'x'], ['Khá', '18', '20,5', ''], ['Đạt', '8', '', '']] });
  assert.equal(r.chart.kind, 'bar2');
  assert.deepEqual(r.chart.series, ['Lớp 7A', 'Lớp 7B']); // cột "Ghi chú" không có số → bỏ
  assert.deepEqual(r.chart.rows.map((x) => x.v), [[12, 10], [18, 20.5], [8, null]]);
  assert.equal(r.chart.xName, 'Loại');
  const one = chartFromTable({ headers: ['Tháng', 'Nhiệt độ'], rows: [['1', '22'], ['2', '23']] }, 'line');
  assert.equal(one.chart.kind, 'line');
  assert.ok(chartFromTable({ headers: ['A'], rows: [] }).error);
  assert.ok(chartFromTable({ headers: ['A', 'B'], rows: [['x', 'y']] }).error);
  assert.match(chartSummary(r.chart), /Cột kép.*Giỏi: 12\/10/);
});

test('dữ liệu lưu thiếu trường vẫn mở được', () => {
  const c = normChart({ kind: 'pie', rows: [{ lab: 'A', v: [3] }, { lab: 'B' }] });
  assert.deepEqual(c.rows[1].v, [null]);
  assert.equal(c.opt.val, true);
  assert.equal(normChart(null).kind, 'bar');
  assert.equal(normChart({ kind: 'lạ' }).kind, 'bar');
});

// ---- Đợt sửa lỗi S2 ----
test('S2-3: dãy số liệu cách bằng dấu cách (nhiều dòng) không bị ghép số', () => {
  assert.deepEqual(parseRaw('5 6 7\n8 9 10'), ['5', '6', '7', '8', '9', '10']);
  assert.deepEqual(parseRaw('150 152 160\n161 170 158'), ['150', '152', '160', '161', '170', '158']);
  assert.deepEqual(parseRaw('1,5 2 3,5; 4 5'), ['1,5', '2', '3,5', '4', '5']);
  // chữ nhiều từ vẫn giữ nguyên một mục
  assert.deepEqual(parseRaw('Bóng đá; Cầu lông\nBóng đá'), ['Bóng đá', 'Cầu lông', 'Bóng đá']);
  assert.equal(parseNum('5 6 7'), null);
  const E = resolveChart({ ...blankChart('hist'), src: 'grp', raw: '150 152 160\n161 170 158' });
  assert.equal(E.err, '');
  assert.equal(E.n, 6);
  assert.ok(E.rows.every((r) => { const iv = parseIv(r.lab); return iv && iv[0] >= 100 && iv[1] <= 200; }), JSON.stringify(E.rows));
  const F = resolveChart({ ...blankChart('ftab'), src: 'raw', raw: '5 6 7\n8 9 10' });
  assert.deepEqual(F.rows.map((r) => r.lab), ['5', '6', '7', '8', '9', '10']);
});

test('S2-4: bảng nhập tay tổng bằng 100 không tự coi là phần trăm', () => {
  const rows = [{ lab: 'Giỏi', v: [20] }, { lab: 'Khá', v: [30] }, { lab: 'Đạt', v: [40] }, { lab: 'Chưa đạt', v: [10] }];
  const E = resolveChart({ ...blankChart('ftab'), xName: 'Xếp loại', series: ['Số học sinh'], rows });
  assert.equal(E.isPct, false);
  const T = tableData(E);
  assert.deepEqual(T[1], ['Số học sinh', '20', '30', '40', '10', '100']); // không có "%", có cột Cộng
  assert.equal(T[0].at(-1), 'Cộng');
  // có ghi rõ là phần trăm (tên cột có "%", "Tỉ lệ"…) hoặc tùy chọn riêng thì vẫn là %
  assert.equal(resolveChart({ ...blankChart('ftab'), series: ['Tỉ lệ (%)'], rows }).isPct, true);
  assert.equal(resolveChart({ ...blankChart('ftab'), series: ['Số liệu'], rows, opt: { pctIn: true } }).isPct, true);
  assert.equal(resolveChart({ ...blankChart('bar'), series: ['Số học sinh'], rows, yName: 'Phần trăm' }).isPct, true);
  // bảng đọc từ ảnh: ô có dấu % → đánh dấu dữ liệu là %
  const ocr = chartFromTable({ headers: ['Loại', 'Tỉ số'], rows: [['A', '20%'], ['B', '80%']] }).chart;
  assert.equal(ocr.opt.pctIn, true);
  assert.equal(resolveChart(ocr).isPct, true);
  assert.equal(chartFromTable({ headers: ['Loại', 'Số HS'], rows: [['A', '20'], ['B', '80']] }).chart.opt.pctIn, undefined);
});

test('S2-5: cột Cộng của dòng "Tần số tương đối" ghi 100%', () => {
  const only = tableData(resolveChart(normChart({ kind: 'ftab', src: 'raw', raw: '10, 8, 9, 9', opt: { trows: 'r', tsum: true } })));
  assert.equal(only.length, 2);
  assert.equal(only[1][0], 'Tần số tương đối');
  assert.equal(only[1].at(-1), '100%');
  const both = tableData(resolveChart(normChart({ kind: 'ftab', src: 'raw', raw: '10, 8, 9, 9', opt: { trows: 'fr', tsum: true } })));
  assert.deepEqual([both[1].at(-1), both[2].at(-1)], ['4', '100%']);
  const f = tableData(resolveChart(normChart({ kind: 'ftab', src: 'raw', raw: '10, 8, 9, 9', opt: { trows: 'f', tsum: true } })));
  assert.equal(f.length, 2);
  assert.equal(f[1].at(-1), '4');
});

test('S2-6: hơn 40 giá trị khác nhau thì báo rõ, gợi ý ghép nhóm', () => {
  const raw = Array.from({ length: 55 }, (_, i) => String(100 + i)).join('; ');
  const E = resolveChart({ ...blankChart('bar'), src: 'raw', raw });
  assert.equal(E.rows.length, 40);
  assert.match(E.note, /55 giá trị khác nhau/);
  assert.match(E.note, /ghép nhóm/i);
  assert.equal(resolveChart({ ...blankChart('bar'), src: 'raw', raw: '1 2 3' }).note, '');
});

test('S2-8: parseNum theo quy tắc chung vnum.js', () => {
  assert.equal(parseNum('1.250'), 1.25); // một dấu chấm: thập phân (như khối 3D, ô chỉnh số đo)
  assert.equal(parseNum('1.234.567'), 1234567);
  assert.equal(parseNum('1 250'), null);
  assert.equal(parseNum('12,5%'), 12.5);
});
