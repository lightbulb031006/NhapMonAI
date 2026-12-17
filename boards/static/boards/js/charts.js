// Biểu đồ thống kê (Prompt 14): tính toán + bố cục thuần (không phụ thuộc DOM, có test node:test); hàm vẽ nhận ctx.
// Chuyển từ HinhHocTHCS (tác giả cho phép), khối "chart": đọc số kiểu Việt Nam, dãy dữ liệu → bảng tần số, ghép nhóm
// tự động (độ rộng nhóm "đẹp"), tần số tương đối, các loại biểu đồ cột / cột kép / đoạn thẳng / quạt tròn / ghép nhóm /
// bảng tần số và cách ghi nhãn. Họ vẽ SVG; ở đây bố cục trả về danh sách nét vẽ (prims) rồi vẽ lên canvas.
import { parseVN } from './vnum.js';

export const PAL = ['#4e8fd8', '#f39a3d', '#5bb06a', '#e25c5c', '#9b6fd1', '#e8c43d', '#3fb4b0', '#f08bb0', '#8d6e5a', '#7f8c9d'];
export const INK = '#1f2a44';
export const KINDS = [
  { k: 'bar', name: 'Cột' },
  { k: 'bar2', name: 'Cột kép' },
  { k: 'line', name: 'Đoạn thẳng' },
  { k: 'pie', name: 'Quạt tròn' },
  { k: 'ftab', name: 'Bảng tần số' },
  { k: 'hist', name: 'Ghép nhóm' },
];
export const MAX_ROWS = 40, MAX_SERIES = 4;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const rnd = (v, d) => { const p = 10 ** d; return Math.round(v * p) / p; };

/** Đọc số kiểu Việt Nam (quy tắc chung vnum.js, nhận "%" ở cuối): "12,5", "1.234,5", "−3", "45%" → số; ô trống / chữ → null. */
export function parseNum(t) {
  return parseVN(t, { percent: true });
}
/** Ghi số: tối đa `dec` chữ số thập phân, dấu phẩy. */
export function fmt(v, dec = 3) {
  if (!isNum(v)) return '';
  const r = rnd(v, dec);
  return String(Object.is(r, -0) ? 0 : r).replace('.', ',');
}

/**
 * Tách dãy dữ liệu thô: cách nhau bởi dấu ";", xuống dòng, tab, ", " hoặc dấu cách. Một mục gồm nhiều SỐ cách nhau bằng
 * dấu cách ("5 6 7" trên một dòng) thì tách tiếp từng số (lỗi S2-3: trước đây ghép thành 567); chữ nhiều từ giữ nguyên.
 */
export function parseRaw(text) {
  const t = String(text || '').replace(/\r/g, '').trim();
  if (!t) return [];
  let parts;
  if (/[;\n\t]|,\s/.test(t)) parts = t.split(/\s*[;\n\t]+\s*|,\s+/);
  else if (/\s/.test(t)) parts = t.split(/\s+/);
  else if (parseNum(t) !== null) parts = [t]; // K-34: "2,5" là MỘT số (dấu phẩy thập phân, như parseVN), không tách 2 và 5
  else parts = t.split(/,/);
  const clean = (x) => x.trim().replace(/[.;,]+$/, '');
  parts = parts.flatMap((x) => {
    const w = clean(x).split(/\s+/);
    return w.length > 1 && w.every((y) => parseNum(clean(y)) !== null) ? w : [x];
  });
  return parts.map(clean).filter(Boolean).slice(0, 2000);
}

/**
 * Bảng tần số từ dãy dữ liệu: số thì xếp tăng, chữ giữ thứ tự xuất hiện (mã kiểu M1, M2 thì xếp theo số).
 * Lấy tối đa `max` giá trị khác nhau (mặc định MAX_ROWS; resolveChart gọi với Infinity để biết có bị cắt không).
 */
export function freqRows(items, max = MAX_ROWS) {
  const allNum = items.length > 0 && items.every((x) => parseNum(x) !== null);
  const m = new Map();
  for (const x of items) {
    const key = allNum ? String(parseNum(x)) : x;
    m.set(key, (m.get(key) || 0) + 1);
  }
  let keys = [...m.keys()];
  if (allNum) keys.sort((a, b) => Number(a) - Number(b));
  else if (keys.every((k) => /^[A-Za-zĐđ]{1,3}\s*\d+$/.test(k))) keys.sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  return keys.slice(0, max).map((k) => ({ lab: allNum ? fmt(Number(k)) : k, v: [m.get(k)] }));
}

function niceW(span, k) {
  const raw = span / k || 1, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
/** Chia nhóm tự động: số nhóm ≈ √n (4…8), độ rộng nhóm "đẹp", đầu nhóm là bội của độ rộng. */
export function autoGroups(xs) {
  const mn = Math.min(...xs), mx = Math.max(...xs);
  if (mx === mn) return { a: Math.floor(mn), h: 1, k: 1 };
  const k0 = Math.max(4, Math.min(8, Math.round(Math.sqrt(xs.length))));
  const h = niceW(mx - mn, k0), a = Math.floor(mn / h + 1e-9) * h;
  let k = Math.ceil((mx - a) / h - 1e-9);
  if (a + k * h <= mx + 1e-9) k++;
  return { a: +a.toFixed(6), h, k };
}
export const ivLabel = (a, b) => `[${fmt(a)}; ${fmt(b)})`;
const IV_RE = /^\s*[[(]?\s*(-?\d+(?:[.,]\d+)?)\s*[;–-]\s*(-?\d+(?:[.,]\d+)?)\s*[\])]?\s*$/;
/** Đọc nhãn nhóm "[a; b)" → [a, b] (null nếu không phải nhóm). */
export const parseIv = (lab) => { const m = IV_RE.exec(String(lab || '')); return m ? [parseNum(m[1]), parseNum(m[2])] : null; };

/** Ghép nhóm dãy số [a; a+h), [a+h; a+2h)… (ô trống = tự động). Trả { rows, used: {a,h,k}, out (số giá trị ngoài các nhóm) }. */
export function groupRows(xs, g = {}) {
  const auto = autoGroups(xs);
  const ga = parseNum(g.a), gh = parseNum(g.h), gk = parseNum(g.k);
  const a = ga !== null ? ga : auto.a, h = gh > 0 ? gh : auto.h;
  let k;
  if (gk > 0) k = Math.round(gk);
  else if (ga !== null || gh > 0) { const mx = Math.max(...xs); k = Math.max(1, Math.floor((mx - a) / h + 1e-9) + 1); }
  else k = auto.k;
  k = Math.min(k, MAX_ROWS);
  const rows = [];
  for (let i = 0; i < k; i++) {
    const lo = +(a + i * h).toFixed(9), hi = +(a + (i + 1) * h).toFixed(9);
    rows.push({ lab: ivLabel(lo, hi), v: [xs.filter((x) => x >= lo - 1e-12 && x < hi - 1e-12).length] });
  }
  const out = xs.filter((x) => x < a - 1e-12 || x >= a + k * h - 1e-12).length;
  return { rows, used: { a, h, k }, out, auto };
}

/** Biểu đồ mặc định (bảng trống 4 dòng). */
export function blankChart(kind = 'bar') {
  return {
    kind, src: 'tab', raw: '', grp: { a: '', h: '', k: '' }, rel: false, title: '', xName: '', yName: '',
    series: kind === 'bar2' ? ['', ''] : [''],
    rows: [0, 1, 2, 3].map(() => ({ lab: '', v: kind === 'bar2' ? [null, null] : [null] })),
    opt: { val: true, grid: true, plab: 'pct', dec: 1, trows: 'f', tsum: true, withTab: false },
  };
}
/** Chuẩn hóa dữ liệu lưu (bảng cũ / dữ liệu thiếu trường vẫn mở được). */
export function normChart(c) {
  const b = blankChart(KINDS.some((x) => x.k === c?.kind) ? c.kind : 'bar');
  if (!c || typeof c !== 'object') return b;
  const out = { ...b, ...c, kind: b.kind, opt: { ...b.opt, ...(c.opt || {}) }, grp: { ...b.grp, ...(c.grp || {}) } };
  for (const k of ['title', 'xName', 'yName', 'raw']) out[k] = typeof out[k] === 'string' ? out[k] : '';
  if (!['tab', 'raw', 'grp'].includes(out.src)) out.src = 'tab';
  out.series = Array.isArray(c.series) && c.series.length ? c.series.slice(0, MAX_SERIES).map(String) : b.series;
  const ns = out.series.length;
  out.rows = (Array.isArray(c.rows) ? c.rows : b.rows).slice(0, MAX_ROWS).map((r) => ({
    lab: String(r?.lab ?? ''),
    v: Array.from({ length: ns }, (_, j) => (isNum(r?.v?.[j]) ? r.v[j] : null)),
  }));
  return out;
}

const rowsOf = (rows) => rows.filter((r) => String(r.lab || '').trim() || r.v.some((v) => v !== null));
const PCT_NAME = /%|t[ỉỷ] lệ|tương đối|phần trăm/i;

/**
 * Dữ liệu thật để vẽ (như eff() của HinhHocTHCS): dãy thô → bảng tần số / ghép nhóm; quạt, bảng tần số, ghép nhóm chỉ
 * một dãy; "tần số tương đối" đổi sang %, đoạn thẳng với dữ liệu ghép nhóm dùng giá trị đại diện (trung điểm).
 */
export function resolveChart(c0) {
  const c = normChart(c0);
  let rows = c.rows, series = c.series, n = null, note = '', err = '';
  if (c.src === 'raw' || c.src === 'grp') {
    const items = parseRaw(c.raw);
    n = items.length;
    if (c.src === 'grp' || c.kind === 'hist') {
      const xs = items.map(parseNum);
      if (items.length && xs.some((x) => x === null)) { err = 'Ghép nhóm cần dữ liệu là số.'; rows = []; }
      else if (xs.length) {
        const g = groupRows(xs, c.grp);
        rows = g.rows;
        if (g.out) note = `${g.out} giá trị nằm ngoài các nhóm.`;
      } else rows = [];
    } else {
      rows = freqRows(items, Infinity);
      if (rows.length > MAX_ROWS) { // lỗi S2-6: không cắt lặng lẽ
        note = `Có ${rows.length} giá trị khác nhau, chỉ vẽ ${MAX_ROWS} giá trị nhỏ nhất/đầu tiên. Nên chọn "Ghép nhóm" để gộp thành các nhóm.`;
        rows = rows.slice(0, MAX_ROWS);
      }
    }
    series = [c.series[0] || 'Tần số'];
  }
  const single = ['pie', 'ftab', 'hist'].includes(c.kind) || ((c.src === 'raw' || c.src === 'grp') && c.kind !== 'bar2');
  if (single) { series = [series[0] || '']; rows = rows.map((r) => ({ lab: r.lab, v: [r.v[0] ?? null] })); }
  rows = rowsOf(rows);
  const sum = rows.reduce((t, r) => t + (r.v[0] || 0), 0);
  // Lỗi S2-4: tổng ≈ 100 chưa đủ để coi là phần trăm (khảo sát 100 học sinh). Chỉ coi là % khi được ghi rõ: tùy chọn
  // opt.pctIn (bảng đọc từ ảnh có ô "20%") hoặc tên dãy số liệu / tên trục đứng có "%", "tỉ lệ", "tương đối", "phần trăm".
  const pctMarked = c.opt.pctIn === true || PCT_NAME.test(`${series[0] || ''} ${c.yName || ''}`);
  const isPct = Math.abs(sum - 100) < 0.6 && c.src === 'tab' && pctMarked;
  let pct = false;
  if (c.rel && ['bar', 'line', 'hist'].includes(c.kind) && series.length === 1 && sum > 0 && !isPct) {
    rows = rows.map((r) => ({ lab: r.lab, v: [r.v[0] === null ? null : rnd((r.v[0] / sum) * 100, c.opt.dec ?? 1)] }));
    pct = true;
  } else if (c.rel && isPct) pct = true;
  if (c.kind === 'line' && rows.length && rows.every((r) => parseIv(r.lab))) {
    rows = rows.map((r) => { const iv = parseIv(r.lab); return { lab: fmt((iv[0] + iv[1]) / 2), v: r.v }; });
  }
  let yName = c.yName;
  if (!yName && (c.src !== 'tab' || c.rel || c.kind === 'hist')) yName = pct ? 'Tần số tương đối (%)' : 'Tần số';
  return { ...c, rows, series, n, sum, isPct, pct, yName, note, err };
}

/** Phần trăm của từng phần trong biểu đồ quạt (dữ liệu là % thì giữ; số lượng thì tự tính %). */
export function pieData(rows) {
  const v = rows.map((r) => (isNum(r.v[0]) && r.v[0] > 0 ? r.v[0] : 0));
  const sum = v.reduce((a, b) => a + b, 0);
  return { val: v, pct: v.map((x) => (sum ? (x / sum) * 100 : 0)), sum };
}

/** Bước chia trục "đẹp" và các vạch chia từ min đến max. */
export function niceStep(span, n = 6) {
  const raw = span / n || 1, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
export function axisTicks(values, { val = true } = {}) {
  const vs = values.filter(isNum);
  if (!vs.length) vs.push(0, 10);
  let lo = Math.min(0, ...vs), hi = Math.max(0, ...vs);
  if (hi === lo) hi = lo + 1;
  const st = niceStep(hi - lo, val ? 5 : 6);
  const ymin = Math.floor(lo / st + 1e-9) * st;
  let ymax = Math.ceil(hi / st - 1e-9) * st;
  if (val && Math.max(...vs) > ymax - 0.04 * (ymax - ymin)) ymax += st; // chừa chỗ ghi số trên cột cao nhất
  const ticks = [];
  for (let v = ymin; v <= ymax + st * 1e-6; v += st) ticks.push(+(Math.round(v / st) * st).toFixed(10));
  return { ymin, ymax, st, ticks };
}

/** Bảng số liệu (mảng chuỗi) dùng cho "Bảng tần số" và tùy chọn "Kèm bảng số liệu". */
export function tableData(E) {
  const R = E.rows, d = E.opt.dec ?? 1;
  const grouped = R.length > 0 && R.every((r) => parseIv(r.lab));
  if (E.kind !== 'ftab' && E.series.length > 1) {
    return [[E.xName || 'Nhãn', ...R.map((r) => r.lab)], ...E.series.map((s, j) => [s || `Dãy ${j + 1}`, ...R.map((r) => fmt(r.v[j]))])];
  }
  const head = E.xName || (grouped ? 'Nhóm' : 'Giá trị');
  const fr = E.series[0] || (E.src !== 'tab' ? 'Tần số' : E.isPct ? 'Tần số tương đối' : 'Số liệu');
  const rows = [[head, ...R.map((r) => r.lab)]];
  const t = E.kind === 'ftab' ? E.opt.trows || 'f' : 'f';
  const suf = E.pct || E.isPct ? '%' : '';
  const total = []; // ô "Cộng" của từng dòng: tần số → n, tần số tương đối → 100% (lỗi S2-5)
  if (t !== 'r' || E.isPct) {
    rows.push([E.isPct && t !== 'f' ? 'Tần số tương đối' : fr, ...R.map((r) => (r.v[0] === null ? '' : fmt(r.v[0]) + suf))]);
    total.push(fmt(E.sum));
  }
  if ((t === 'r' || t === 'fr') && !E.isPct && E.sum > 0) {
    rows.push(['Tần số tương đối', ...R.map((r) => (r.v[0] === null ? '' : `${fmt(rnd((r.v[0] / E.sum) * 100, d))}%`))]);
    total.push('100%');
  }
  if (E.kind === 'ftab' && E.opt.tsum && !E.isPct && !E.pct) {
    rows[0].push('Cộng');
    total.forEach((s, i) => rows[i + 1].push(s));
  }
  return rows;
}

// ---------------------------------------------------------------- bố cục → danh sách nét vẽ
export const estimate = (text, size = 13, bold = false) => [...String(text)].length * size * (bold ? 0.6 : 0.55);
const T = (prims, x, y, s, o = {}) => prims.push({ t: 'text', x, y, s: String(s), size: o.size || 13, bold: !!o.bold, italic: !!o.italic, align: o.align || 'center', base: o.base || 'middle', fill: o.fill || INK });
const L = (prims, x1, y1, x2, y2, o = {}) => prims.push({ t: 'line', x1, y1, x2, y2, stroke: o.stroke || INK, lw: o.lw || 1, dash: o.dash || null });

function tableBlock(prims, rows, x0, y0, measure, { fs = 15, rh = 32, head = '#eef0d2' } = {}) {
  const nc = rows[0].length, pad = 10;
  const cw = [];
  for (let j = 0; j < nc; j++) cw.push(Math.max(46, ...rows.map((r) => measure(r[j] || '', fs, j === 0) + 2 * pad)));
  let y = y0;
  rows.forEach((r) => {
    let x = x0;
    r.forEach((c, j) => {
      prims.push({ t: 'rect', x, y, w: cw[j], h: rh, fill: j === 0 ? head : '#ffffff', stroke: '#7d8597', lw: 1 });
      T(prims, j === 0 ? x + pad : x + cw[j] / 2, y + rh / 2, c, { size: fs, bold: j === 0, align: j === 0 ? 'left' : 'center' });
      x += cw[j];
    });
    y += rh;
  });
  return { w: cw.reduce((a, b) => a + b, 0), h: rows.length * rh };
}

function wrapWords(text, maxW, size, measure) {
  const words = String(text).split(/\s+/), lines = [];
  let cur = '';
  for (const w of words) {
    const c = cur ? `${cur} ${w}` : w;
    if (cur && measure(c, size, true) > maxW) { lines.push(cur); cur = w; } else cur = c;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

/**
 * Bố cục biểu đồ: trả { w, h, prims, E } — prims là danh sách nét (rect, line, poly, text, wedge, arrow, dot)
 * theo toạ độ trong khung w×h. `measure(text, size, bold)` đo chữ (mặc định ước lượng).
 */
export function chartLayout(c0, measure = estimate) {
  const E = resolveChart(c0);
  const prims = [];
  if (E.kind === 'ftab') {
    const rows = tableData(E);
    let top = 6;
    const tLines = E.title ? wrapWords(E.title, 560, 17, measure) : [];
    tLines.forEach((ln, i) => T(prims, 0, top + 11 + i * 22, ln, { size: 17, bold: true, align: 'left' }));
    top += tLines.length * 22 + (tLines.length ? 6 : 0);
    if (!E.rows.length) { T(prims, 200, top + 30, 'Chưa có số liệu', { fill: '#868e96' }); return { w: 400, h: top + 60, prims, E }; }
    const tb = tableBlock(prims, rows, 0, top, measure);
    const w = Math.max(tb.w, ...tLines.map((l) => measure(l, 17, true))) + 2;
    prims.forEach((p) => { if (p.t === 'text' && p.size === 17) { p.x = w / 2; p.align = 'center'; } });
    return { w, h: top + tb.h + 4, prims, E };
  }
  const W = 600, H = 380;
  prims.push({ t: 'rect', x: 0, y: 0, w: W, h: H, fill: '#ffffff', stroke: null });
  let top = 8;
  if (E.title) {
    const tl = wrapWords(E.title, W - 40, 17, measure);
    tl.forEach((ln, i) => T(prims, W / 2, top + 13 + i * 22, ln, { size: 17, bold: true }));
    top += tl.length * 22 + 6;
  }
  if (!E.rows.length) {
    T(prims, W / 2, H / 2, E.err || 'Chưa có số liệu — nhập vào bảng bên trái', { fill: E.err ? '#c92a2a' : '#868e96', size: 15 });
  } else if (E.kind === 'pie') pieLayout(E, prims, W, H, top, measure);
  else if (E.kind === 'hist') histLayout(E, prims, W, H, top, measure);
  else axisLayout(E, prims, W, H, top, measure);
  let h = H, w = W;
  if (E.opt.withTab && E.rows.length) {
    // "Kèm bảng số liệu": bảng đặt dưới biểu đồ, căn giữa
    const from = prims.length;
    const tb = tableBlock(prims, tableData(E), 0, H + 12, measure, { fs: 14, rh: 28 });
    const dx = Math.max(0, (W - tb.w) / 2);
    for (let i = from; i < prims.length; i++) prims[i].x += dx;
    h = H + 12 + tb.h + 4;
    w = Math.max(W, tb.w);
  }
  return { w, h, prims, E };
}

function legendRow(E, prims, W, top, measure, line) {
  const items = E.series.map((s, k) => s || `Dãy ${k + 1}`);
  const ws = items.map((t) => 14 + 8 + measure(t, 13) + 18);
  const total = ws.reduce((a, b) => a + b, 0);
  let x = Math.max(20, (W - total) / 2);
  const y = top + 10;
  items.forEach((t, k) => {
    const col = PAL[k % PAL.length];
    if (line) { L(prims, x, y, x + 20, y, { stroke: col, lw: 2.4 }); prims.push({ t: 'dot', x: x + 10, y, r: 3.6, fill: col }); }
    else prims.push({ t: 'rect', x, y: y - 6, w: 14, h: 12, fill: col, stroke: '#555', lw: 0.7 });
    T(prims, x + (line ? 26 : 20), y, t, { align: 'left' });
    x += ws[k];
  });
  return 24;
}

function axisFrame(E, prims, W, H, top, measure, tk, suf) {
  const yN = E.yName || '', xN = E.xName || '';
  const lw = Math.max(...tk.ticks.map((v) => measure(fmt(v) + suf, 13)));
  const Lm = Math.max(lw + 16, Math.min(measure(yN, 14, true) / 2 + 8, 140));
  const Tm = top + (yN ? 26 : 10) + 8, Rm = Math.max(30, measure(xN, 14, true) * 1.12 + 34), Bm = 36;
  const pw = W - Lm - Rm, ph = H - Tm - Bm;
  const Y = (v) => Tm + ((tk.ymax - v) / (tk.ymax - tk.ymin)) * ph;
  tk.ticks.forEach((v) => {
    const y = Y(v);
    if (E.opt.grid && Math.abs(v - tk.ymin) > 1e-9) L(prims, Lm, y, Lm + pw, y, { stroke: '#c9d1e3', lw: 0.9 });
    L(prims, Lm - 4, y, Lm, y);
    T(prims, Lm - 7, y, fmt(v) + suf, { align: 'right' });
  });
  const ax = Y(tk.ymin <= 0 && tk.ymax >= 0 ? 0 : tk.ymin);
  return { Lm, Tm, pw, ph, Y, ax, yN, xN };
}
function axisArrows(prims, f) {
  prims.push({ t: 'arrow', x1: f.Lm, y1: f.Tm + f.ph, x2: f.Lm, y2: f.Tm - 16 });
  prims.push({ t: 'arrow', x1: f.Lm, y1: f.ax, x2: f.Lm + f.pw + 18, y2: f.ax });
  if (f.yN) T(prims, Math.max(f.Lm, 8), f.Tm - 26, f.yN, { size: 14, bold: true, align: 'left' });
  if (f.xN) T(prims, f.Lm + f.pw + 24, f.ax, f.xN, { size: 14, bold: true, align: 'left' });
}

function axisLayout(E, prims, W, H, top, measure) {
  const R = E.rows, n = Math.max(1, R.length), ns = E.series.length, line = E.kind === 'line';
  const suf = E.pct || (E.isPct && E.src === 'tab' && E.rel) ? '%' : '';
  if (ns > 1) top += legendRow(E, prims, W, top, measure, line);
  const vals = [];
  R.forEach((r) => r.v.slice(0, ns).forEach((v) => { if (isNum(v)) vals.push(v); }));
  const tk = axisTicks(vals, { val: E.opt.val });
  const f = axisFrame(E, prims, W, H, top, measure, tk, suf);
  const band = f.pw / n, cxOf = (i) => f.Lm + band * (i + 0.5);
  if (!line) {
    const gw = band * (ns > 1 ? 0.72 : 0.5), bw = gw / ns;
    R.forEach((r, i) => {
      for (let k = 0; k < ns; k++) {
        const v = r.v[k];
        if (!isNum(v)) continue;
        const x = cxOf(i) - gw / 2 + k * bw, yv = f.Y(v);
        prims.push({ t: 'rect', x, y: Math.min(yv, f.ax), w: bw, h: Math.abs(yv - f.ax), fill: PAL[k % PAL.length], stroke: '#00000030', lw: 0.8, bar: { i, k } });
        if (E.opt.val) T(prims, x + bw / 2, v >= 0 ? yv - 5 : yv + 5, fmt(v) + suf, { size: ns > 2 ? 11.5 : 13, base: v >= 0 ? 'bottom' : 'top' });
      }
    });
  } else {
    for (let k = 0; k < ns; k++) {
      const col = ns === 1 ? '#c0392b' : PAL[k % PAL.length];
      const P = R.map((r, i) => (isNum(r.v[k]) ? { x: cxOf(i), y: f.Y(r.v[k]), v: r.v[k] } : null));
      // nối các điểm liền nhau (ô trống thì ngắt)
      let run = [];
      const flush = () => { if (run.length > 1) prims.push({ t: 'poly', pts: run, stroke: col, lw: 2.2 }); run = []; };
      P.forEach((p) => { if (p) run.push({ x: p.x, y: p.y }); else flush(); });
      flush();
      P.forEach((p, i) => {
        if (!p) return;
        prims.push({ t: 'dot', x: p.x, y: p.y, r: 3.8, fill: col });
        if (!E.opt.val) return;
        const ya = (P[i - 1] || p).y, yb = (P[i + 1] || p).y;
        const below = ya < p.y - 0.5 && yb < p.y - 0.5; // đỉnh lõm → ghi số bên dưới
        T(prims, p.x, below ? p.y + 8 : p.y - 8, fmt(p.v) + suf, { size: 12.5, base: below ? 'top' : 'bottom', fill: ns > 1 ? col : INK });
      });
    }
  }
  axisArrows(prims, f);
  const fs = Math.max(9.5, Math.min(13, band / Math.max(1, ...R.map((r) => String(r.lab || '').length)) / 0.55));
  R.forEach((r, i) => {
    L(prims, cxOf(i), f.ax, cxOf(i), f.ax + 4);
    T(prims, cxOf(i), f.Tm + f.ph + 18, r.lab, { size: fs });
  });
}

function histLayout(E, prims, W, H, top, measure) {
  const R = E.rows, n = Math.max(1, R.length);
  const suf = E.pct ? '%' : '';
  const ivs = R.map((r) => parseIv(r.lab));
  const cont = ivs.length > 0 && ivs.every(Boolean) && ivs.every((v, i) => i === 0 || Math.abs(v[0] - ivs[i - 1][1]) < 1e-9);
  const vals = R.map((r) => (isNum(r.v[0]) ? r.v[0] : 0));
  const tk = axisTicks(vals, { val: E.opt.val });
  const f = axisFrame(E, prims, W - 14, H, top, measure, tk, suf);
  const X0 = f.Lm + 8;
  const x0v = cont ? ivs[0][0] : 0, x1v = cont ? ivs[n - 1][1] : n;
  const X = (v) => X0 + ((v - x0v) / (x1v - x0v)) * (f.pw - 8);
  R.forEach((r, i) => {
    const v = r.v[0];
    if (!isNum(v)) return;
    const a = cont ? X(ivs[i][0]) : X(i), b = cont ? X(ivs[i][1]) : X(i + 1);
    prims.push({ t: 'rect', x: a, y: f.Y(v), w: b - a, h: f.ax - f.Y(v), fill: PAL[0], stroke: '#f2c14e', lw: 1.4, bar: { i, k: 0 } });
    if (E.opt.val) T(prims, (a + b) / 2, f.Y(v) - 5, fmt(v) + suf, { base: 'bottom' });
  });
  axisArrows(prims, f);
  if (cont) {
    const bs = [ivs[0][0], ...ivs.map((v) => v[1])];
    const fs = Math.max(10, Math.min(13, f.pw / bs.length / (Math.max(...bs.map((b) => fmt(b).length)) * 0.6)));
    bs.forEach((b) => { L(prims, X(b), f.ax, X(b), f.ax + 4); T(prims, X(b), f.ax + 18, fmt(b), { size: fs }); });
  } else R.forEach((r, i) => T(prims, (X(i) + X(i + 1)) / 2, f.ax + 18, r.lab, { size: 12 }));
}

function pieLayout(E, prims, W, H, top, measure) {
  const R = E.rows, { pct, val } = pieData(R), dec = E.opt.dec ?? 1;
  const names = R.map((r, i) => String(r.lab || '').trim() || `Phần ${i + 1}`);
  const lfs = 13.5, legW = Math.min(W * 0.42, Math.max(...names.map((t) => measure(t, lfs))) + 40);
  const outside = E.opt.plab === 'out';
  const r = Math.max(40, Math.min((H - top - 20) / 2 - (outside ? 24 : 4), (W - legW - 40) / 2 - (outside ? 60 : 6)));
  const cx = (W - legW) / 2 + 6, cy = top + (H - top) / 2;
  let a = -90;
  const tot = pct.reduce((x, y) => x + y, 0) || 1;
  const lab = (i) => {
    const p = `${fmt(rnd(pct[i], dec), dec)}%`;
    return E.opt.plab === 'name' ? `${names[i]} ${p}` : E.opt.plab === 'val' ? fmt(val[i]) : p;
  };
  R.forEach((rw, i) => {
    const sw = (pct[i] / tot) * 360;
    if (sw <= 0) return;
    const a1 = a, a2 = a + sw;
    a = a2;
    const rad = (t) => (t * Math.PI) / 180;
    prims.push({ t: 'wedge', cx, cy, r, a0: rad(a1), a1: rad(a2), fill: PAL[i % PAL.length], stroke: '#ffffff', lw: 1.6, bar: { i, k: 0 } });
    const m = rad((a1 + a2) / 2), t = lab(i), wt = measure(t, 14, true);
    const inside = !outside && sw > Math.max(16, (wt / r) * 70);
    if (inside) {
      const rr = R.length === 1 ? 0 : r * 0.62;
      T(prims, cx + rr * Math.cos(m), cy + rr * Math.sin(m), t, { size: 14, bold: true, fill: '#ffffff' });
    } else {
      const ax1 = cx + r * 0.92 * Math.cos(m), ay1 = cy + r * 0.92 * Math.sin(m);
      const bx = cx + (r + 16) * Math.cos(m), by = cy + (r + 16) * Math.sin(m), right = Math.cos(m) >= 0, ex = bx + (right ? 10 : -10);
      prims.push({ t: 'poly', pts: [{ x: ax1, y: ay1 }, { x: bx, y: by }, { x: ex, y: by }], stroke: '#56607a', lw: 1 });
      T(prims, ex + (right ? 3 : -3), by, t, { size: 14, bold: true, align: right ? 'left' : 'right' });
    }
  });
  // chú thích bên phải
  const gap = 26, y0 = cy - (names.length * gap) / 2 + gap / 2, x = W - legW + 4;
  names.forEach((t, i) => {
    prims.push({ t: 'rect', x, y: y0 + i * gap - 7, w: 18, h: 14, fill: PAL[i % PAL.length], stroke: '#555', lw: 0.7 });
    T(prims, x + 26, y0 + i * gap, t, { size: lfs, align: 'left' });
  });
}

/** Vẽ danh sách nét lên canvas (ctx đã dịch/thu phóng về góc trên trái của biểu đồ). */
export function drawPrims(ctx, prims, font = 'Georgia, "Times New Roman", serif') {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const p of prims) {
    if (p.t === 'rect') {
      if (p.fill) { ctx.fillStyle = p.fill; ctx.fillRect(p.x, p.y, p.w, p.h); }
      if (p.stroke) { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.lw || 1; ctx.strokeRect(p.x, p.y, p.w, p.h); }
    } else if (p.t === 'line' || p.t === 'poly' || p.t === 'arrow') {
      ctx.strokeStyle = p.stroke || INK;
      ctx.lineWidth = p.lw || (p.t === 'arrow' ? 1.5 : 1);
      ctx.setLineDash(p.dash || []);
      ctx.beginPath();
      const pts = p.t === 'poly' ? p.pts : [{ x: p.x1, y: p.y1 }, { x: p.x2, y: p.y2 }];
      pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.stroke();
      ctx.setLineDash([]);
      if (p.t === 'arrow') {
        const ang = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.moveTo(p.x2, p.y2);
        ctx.lineTo(p.x2 - 9 * Math.cos(ang) + 4.5 * Math.sin(ang), p.y2 - 9 * Math.sin(ang) - 4.5 * Math.cos(ang));
        ctx.lineTo(p.x2 - 9 * Math.cos(ang) - 4.5 * Math.sin(ang), p.y2 - 9 * Math.sin(ang) + 4.5 * Math.cos(ang));
        ctx.closePath();
        ctx.fill();
      }
    } else if (p.t === 'wedge') {
      ctx.beginPath();
      if (p.a1 - p.a0 >= Math.PI * 2 - 1e-6) ctx.arc(p.cx, p.cy, p.r, 0, Math.PI * 2);
      else { ctx.moveTo(p.cx, p.cy); ctx.arc(p.cx, p.cy, p.r, p.a0, p.a1); ctx.closePath(); }
      ctx.fillStyle = p.fill; ctx.fill();
      ctx.strokeStyle = p.stroke; ctx.lineWidth = p.lw || 1; ctx.stroke();
    } else if (p.t === 'dot') {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.fill; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke();
    } else if (p.t === 'text') {
      ctx.font = `${p.italic ? 'italic ' : ''}${p.bold ? '700 ' : ''}${p.size}px ${font}`;
      ctx.fillStyle = p.fill;
      ctx.textAlign = p.align;
      ctx.textBaseline = p.base;
      ctx.fillText(p.s, p.x, p.y);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- bảng đọc từ ảnh (AI) → biểu đồ
/**
 * Kết quả /api/ai/ocr mode "table" ({title, headers, rows}) → bảng số liệu của biểu đồ: cột đầu là nhãn, các cột sau là
 * dãy số liệu (tối đa 4). Cột không có số nào bị bỏ. Trả { chart } hoặc { error }.
 */
export function chartFromTable(t, kind = 'bar') {
  const headers = Array.isArray(t?.headers) ? t.headers.map((h) => String(h ?? '').trim()) : [];
  const rows = Array.isArray(t?.rows) ? t.rows.filter(Array.isArray) : [];
  if (!rows.length) return { error: 'Không thấy bảng số liệu trong ảnh' };
  const nc = Math.max(headers.length, ...rows.map((r) => r.length));
  const cols = [];
  for (let j = 1; j < nc; j++) if (rows.some((r) => parseNum(r[j]) !== null)) cols.push(j);
  if (!cols.length) return { error: 'Bảng đọc được không có cột số liệu' };
  const use = cols.slice(0, MAX_SERIES);
  const c = blankChart(use.length > 1 && kind === 'bar' ? 'bar2' : kind);
  c.title = String(t.title || '').trim().slice(0, 200);
  c.xName = headers[0] || '';
  c.series = use.map((j) => headers[j] || '');
  c.rows = rows.slice(0, MAX_ROWS).map((r) => ({ lab: String(r[0] ?? '').trim(), v: use.map((j) => parseNum(r[j])) }));
  if (rows.some((r) => /%\s*$/.test(String(r[use[0]] ?? '')))) c.opt.pctIn = true; // ô ghi "20%": dữ liệu là phần trăm
  if (use.length > 1 && !['bar2', 'line'].includes(c.kind)) c.kind = 'bar2';
  return { chart: c, dropped: cols.length - use.length };
}

/** Mô tả ngắn để gửi AI (Thầy Bút biết trên bảng có biểu đồ gì). */
export function chartSummary(c0) {
  const E = resolveChart(c0);
  const kind = KINDS.find((x) => x.k === E.kind)?.name || E.kind;
  const data = E.rows.map((r) => `${r.lab}: ${r.v.map((v) => fmt(v)).join('/')}`).join('; ');
  return `Biểu đồ thống kê (${kind})${E.title ? ` "${E.title}"` : ''}${E.series.length > 1 ? ` [${E.series.join(', ')}]` : ''}: ${data}`;
}

/** Mẫu có sẵn (theo SGK Toán 7, Toán 9 — chuyển từ HinhHocTHCS). */
const R2 = (labs, vals, v2) => labs.map((l, i) => ({ lab: l, v: v2 ? [vals[i], v2[i]] : [vals[i]] }));
export const SAMPLES = [
  { n: 'Cột – Doanh thu Đầm Sen', c: { kind: 'bar', title: 'Doanh thu bán hàng và dịch vụ công viên nước Đầm Sen', xName: 'Năm', yName: 'Tỷ đồng', rows: R2(['2018', '2019', '2020', '2021'], [216.7, 219.5, 84.3, 25.2]), series: ['Doanh thu'] } },
  { n: 'Cột kép – Điểm hai lớp', c: { kind: 'bar2', title: 'Số học sinh đạt điểm giỏi, khá của hai lớp', xName: 'Loại', yName: 'Số học sinh', rows: R2(['Giỏi', 'Khá', 'Đạt', 'Chưa đạt'], [12, 18, 8, 2], [10, 20, 7, 3]), series: ['Lớp 7A', 'Lớp 7B'] } },
  { n: 'Đoạn thẳng – Nhiệt độ Đà Nẵng', c: { kind: 'line', title: 'Nhiệt độ trung bình tháng ở Đà Nẵng', xName: 'Tháng', yName: 'Nhiệt độ (°C)', rows: R2(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], [22, 23, 25, 28, 30, 32, 33, 33, 31, 28, 26, 23]), series: ['Nhiệt độ'] } },
  { n: 'Quạt tròn – Doanh số cửa hàng', c: { kind: 'pie', title: 'Doanh số các loại sản phẩm (triệu đồng)', rows: R2(['Tivi', 'Laptop', 'Máy giặt', 'Tủ lạnh'], [60, 90, 45, 30]), series: ['Doanh số'] } },
  { n: 'Toán 9 – Cỡ giày (dãy dữ liệu → bảng tần số)', c: { kind: 'ftab', src: 'raw', raw: '40, 36, 37, 36, 40, 38, 39, 38, 37, 36, 40, 39, 36, 38, 37, 38, 38, 37, 38, 38, 38, 36', title: 'Cỡ giày của các bạn nam trong lớp', xName: 'Cỡ giày', opt: { trows: 'fr' } } },
  { n: 'Toán 9 – Chiều cao (ghép nhóm)', c: { kind: 'hist', src: 'grp', raw: '156 157 164 166 166 165 157 154 155 158 160 163 163 161 162 159 159 160 160 160 159 158 160 160 158 163 162 162 162 161 162 161 163 161 163 161 164 166 165 160', title: 'Chiều cao của học sinh lớp 9C', xName: 'Chiều cao (cm)' } },
];
