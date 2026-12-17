// Đồ thị theo bảng giá trị (Prompt 13): phần tính toán thuần, không phụ thuộc DOM (có test node:test).
// Chuyển từ HinhHocTHCS (tác giả cho phép): tgType (nhận dạng bậc nhất / bậc hai bằng sai phân), bảng giá trị
// mặc định x = −2…2, tên điểm A, B, C… (gốc toạ độ giữ tên O), hoạt cảnh 3 bước (xác định điểm bằng đường gióng →
// đặt thước thẳng / thước cong parabol → bút vẽ đồ thị qua các điểm), chỉnh độ dài trục (axesjs).
// Hàm f nhận (x, params) như mathparse.compile.
import { normMinus, parseVN } from './vnum.js';

export const LETTERS = 'ABCDEFGHIKLMNPQRSTUVXY'.split(''); // bỏ J, O, W, Z như tên điểm của hình dựng
export const DEFAULT_XS = [-2, -1, 0, 1, 2];
export const MAX_XS = 9;

const EPS = 1e-9;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const val = (f, x, params) => {
  try { const y = f(x, params); return isNum(y) ? y : null; } catch { return null; }
};

/** Số đẹp kiểu SGK: tối đa `dec` chữ số thập phân, dấu phẩy thập phân, dấu trừ "−". */
export function fmtNum(v, dec = 2) {
  if (!isNum(v)) return '';
  const r = Math.round(v * 10 ** dec) / 10 ** dec;
  if (Math.abs(r) < EPS) return '0';
  return String(r).replace('.', ',').replace('-', '−');
}

/**
 * K-09: toạ độ của điểm đánh dấu (đỉnh, giao điểm) kiểu SGK: số đúng tối đa 2 chữ số thập phân ("1,5"), phân số
 * mẫu nhỏ ("1/3"), căn bậc hai ("√3", "−2√2"); còn lại ghi số gần đúng có dấu ≈ ("≈ 3,14").
 */
export function fmtCoord(v) {
  if (!isNum(v)) return '';
  const tol = 1e-9 * (1 + Math.abs(v));
  if (Math.abs(v - Math.round(v * 100) / 100) < tol) return fmtNum(v);
  const sgn = v < 0 ? '−' : '';
  const a = Math.abs(v);
  for (let q = 3; q <= 12; q++) {
    const p = Math.round(a * q);
    if (p && Math.abs(a - p / q) < tol && gcd(p, q) === 1) return `${sgn}${p}/${q}`;
  }
  // a = k√n (n không chính phương, k nguyên nhỏ): a² = k²·n
  const a2 = a * a;
  if (Math.abs(a2 - Math.round(a2)) < 1e-7 * (1 + a2)) {
    const N = Math.round(a2);
    for (let k = 9; k >= 1; k--) {
      if (N % (k * k)) continue;
      const n = N / (k * k);
      if (n > 1 && Math.round(Math.sqrt(n)) ** 2 !== n) return `${sgn}${k > 1 ? k : ''}√${n}`;
    }
  }
  return `≈ ${fmtNum(v)}`;
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/**
 * Đọc dãy giá trị x giáo viên gõ: "−2; −1; 0; 1,5; 2" hoặc "-2 -1 0 1 2". Dấu phẩy là dấu thập phân
 * (dấu phẩy có dấu cách theo sau thì coi là dấu ngăn cách). Bỏ trùng, xếp tăng, tối đa 9 giá trị.
 * Từng số đọc theo quy tắc chung vnum.js.
 */
export function parseXs(text) {
  const s = normMinus(text).replace(/,\s+/g, ';').trim();
  if (!s) return { xs: [], error: 'Hãy nhập các giá trị của x, ví dụ: −2; −1; 0; 1; 2' };
  const parts = s.split(/[;\s]+/).filter(Boolean);
  const xs = [];
  for (const p of parts) {
    const v = parseVN(p);
    if (v === null) return { xs: [], error: `"${p}" không phải là số` };
    if (Math.abs(v) > 1e6) return { xs: [], error: 'Giá trị x quá lớn' };
    if (!xs.some((u) => Math.abs(u - v) < EPS)) xs.push(v);
  }
  xs.sort((a, b) => a - b);
  if (xs.length > MAX_XS) return { xs: xs.slice(0, MAX_XS), error: `Chỉ lấy tối đa ${MAX_XS} giá trị của x` };
  return { xs, error: '' };
}
export const xsText = (xs) => xs.map((v) => fmtNum(v, 4)).join('; ');

/** Loại hàm: 'lin' (bậc nhất / hằng), 'quad' (bậc hai), 'other' — kiểm bằng sai phân như tgType, thêm điểm lẻ cho chắc. */
export function curveKind(f, params) {
  const xs = [-2, -1, 0, 1, 2, 3];
  const v = xs.map((x) => val(f, x, params));
  if (v.some((y) => y === null)) return 'other';
  const tol = 1e-7 * (1 + Math.max(...v.map(Math.abs)));
  const d1 = v.slice(1).map((y, i) => y - v[i]);
  const d2 = d1.slice(1).map((y, i) => y - d1[i]);
  const d3 = d2.slice(1).map((y, i) => y - d2[i]);
  const zero = (a) => Math.abs(a) < tol;
  let kind = d2.every(zero) ? 'lin' : d3.every(zero) ? 'quad' : 'other';
  if (kind !== 'other') {
    const { a, b, c } = quadCoeffs(f, params);
    for (const x of [-0.7, 0.35, 1.9, 4.6]) {
      const y = val(f, x, params);
      const want = (kind === 'lin' ? 0 : a) * x * x + b * x + c;
      if (y === null || Math.abs(y - want) > tol * (1 + x * x)) { kind = 'other'; break; }
    }
  }
  return kind;
}

/** Hệ số a, b, c của y = ax² + bx + c (đúng cho hàm bậc nhất / bậc hai). */
export function quadCoeffs(f, params) {
  const f0 = val(f, 0, params), f1 = val(f, 1, params), fm = val(f, -1, params);
  if (f0 === null || f1 === null || fm === null) return { a: NaN, b: NaN, c: NaN };
  return { a: (f1 + fm) / 2 - f0, b: (f1 - fm) / 2, c: f0 };
}

/** Bảng giá trị: [{x, y}] (y = null khi hàm không xác định tại x). */
export function valueTable(f, xs, params) {
  return xs.map((x) => {
    const y = val(f, x, params);
    return { x, y: y === null || Math.abs(y) > 1e9 ? null : +y.toFixed(9) };
  });
}

/** Tên điểm: gốc toạ độ là O, còn lại A, B, C… theo thứ tự cột (cột không có giá trị y thì không có điểm). */
export function pointNames(rows) {
  let k = 0;
  return rows.map((r) => {
    if (r.y === null) return '';
    if (Math.abs(r.x) < EPS && Math.abs(r.y) < EPS) return 'O';
    const n = k < LETTERS.length ? LETTERS[k] : `${LETTERS[k % LETTERS.length]}${Math.floor(k / LETTERS.length)}`;
    k++;
    return n;
  });
}

/** Đỉnh parabol (chỉ hàm bậc hai). */
export function vertexOf(f, params) {
  if (curveKind(f, params) !== 'quad') return null;
  const { a, b } = quadCoeffs(f, params);
  if (Math.abs(a) < EPS) return null;
  const x = -b / (2 * a);
  const y = val(f, x, params);
  return y === null ? null : { x: clean(x), y: clean(y) };
}
const clean = (v) => (Math.abs(v) < 1e-12 ? 0 : +v.toFixed(12));

/** Giao điểm với Oy: (0; f(0)). */
export function yIntercept(f, params) {
  const y = val(f, 0, params);
  return y === null ? null : { x: 0, y: clean(y) };
}

/**
 * Giao điểm với Ox trong [x0; x1]: bậc nhất / bậc hai giải đúng công thức; hàm khác dò đổi dấu rồi chia đôi
 * (bỏ chỗ nhảy vô cực như 1/x). Tối đa 8 nghiệm, xếp tăng.
 */
export function xIntercepts(f, params, x0 = -10, x1 = 10) {
  const kind = curveKind(f, params);
  const inR = (x) => x >= x0 - EPS && x <= x1 + EPS;
  let xs = [];
  if (kind === 'lin' || kind === 'quad') {
    const { a, b, c } = quadCoeffs(f, params);
    const A = kind === 'lin' ? 0 : a;
    if (Math.abs(A) < 1e-12) {
      if (Math.abs(b) > 1e-12) xs = [-c / b];
    } else {
      const d = b * b - 4 * A * c, tol = 1e-12 * (1 + b * b);
      if (Math.abs(d) <= tol) xs = [-b / (2 * A)];
      else if (d > 0) xs = [(-b - Math.sqrt(d)) / (2 * A), (-b + Math.sqrt(d)) / (2 * A)];
    }
    xs = xs.filter(inR);
  } else {
    const N = 600, span = x1 - x0;
    let px = x0, py = val(f, x0, params);
    for (let i = 1; i <= N; i++) {
      const x = x0 + (span * i) / N, y = val(f, x, params);
      // K-24: nghiệm bội chẵn (đồ thị tiếp xúc Ox) không đổi dấu → dò cực tiểu cục bộ của |f| gần 0.
      if (i < N && py !== null && y !== null && py * y > 0 && Math.abs(y) <= Math.abs(py)) {
        const nx = x0 + (span * (i + 1)) / N, ny = val(f, nx, params);
        if (ny !== null && y * ny > 0 && Math.abs(y) <= Math.abs(ny)) {
          const r = touchRoot(f, params, px, nx, Math.max(Math.abs(py), Math.abs(ny)));
          if (r !== null) xs.push(r);
        }
      }
      if (y !== null && Math.abs(y) < 1e-12) xs.push(x);
      else if (py !== null && y !== null && py * y < 0) {
        let lo = px, hi = x, flo = py;
        for (let k = 0; k < 60; k++) {
          const m = (lo + hi) / 2, fm = val(f, m, params);
          if (fm === null) break;
          if (flo * fm <= 0) hi = m; else { lo = m; flo = fm; }
        }
        const r = (lo + hi) / 2, fr = val(f, r, params);
        // Đổi dấu do nhảy qua tiệm cận (1/x): giá trị tại "nghiệm" không gần 0 → bỏ.
        if (fr !== null && Math.abs(fr) < 1e-6 * (1 + Math.abs(py) + Math.abs(y))) xs.push(r);
      }
      px = x; py = y;
    }
  }
  // Gộp nghiệm trùng (dò cực tiểu |f| với nghiệm bội 4 chỉ chính xác cỡ 1e-4).
  const out = [];
  for (const x of xs.sort((a, b) => a - b)) if (!out.some((u) => Math.abs(u - x) < 1e-3 * (spanOf(x0, x1) / 20))) out.push(clean(x));
  return out.slice(0, 8).map((x) => ({ x, y: 0 }));
}
const spanOf = (a, b) => Math.max(1e-9, b - a);

/**
 * Cực tiểu của |f| trên [a; b] (dò tỉ lệ vàng). Trả hoành độ nếu |f| tại đó ≈ 0 (so với độ lớn `scale` của f ở hai
 * đầu khoảng), không thì null. Làm tròn 6 chữ số nếu |f| không tăng (0,25 thay 0,2500131).
 */
function touchRoot(f, params, a, b, scale) {
  const g = (x) => { const y = val(f, x, params); return y === null ? Infinity : Math.abs(y); };
  const R = (Math.sqrt(5) - 1) / 2;
  let c = b - R * (b - a), d = a + R * (b - a), gc = g(c), gd = g(d);
  for (let k = 0; k < 90 && b - a > 1e-13 * (1 + Math.abs(a)); k++) {
    if (gc <= gd) { b = d; d = c; gd = gc; c = b - R * (b - a); gc = g(c); }
    else { a = c; c = d; gc = gd; d = a + R * (b - a); gd = g(d); }
  }
  let x = gc <= gd ? c : d;
  const gx = Math.min(gc, gd);
  const xr = Math.round(x * 1e6) / 1e6;
  if (g(xr) <= gx) x = xr;
  return Math.min(gx, g(x)) <= 1e-9 * (1 + scale) ? x : null;
}

// ---------------------------------------------------------------- hệ trục: khoảng đang hiện, độ dài trục
/** Khoảng toạ độ đang hiện trong khung đồ thị (làm tròn 0,1). */
export function visibleRange(plot) {
  const { cx, cy, ppu } = plot.view;
  const r = (v) => Math.round(v * 10) / 10;
  return { x0: r(cx - plot.w / 2 / ppu), x1: r(cx + plot.w / 2 / ppu), y0: r(cy - plot.h / 2 / ppu), y1: r(cy + plot.h / 2 / ppu) };
}

/**
 * Đặt "độ dài trục": hai trục cùng đơn vị (như SGK), Ox từ x0 đến x1, Oy từ y0 đến y1 (luôn chứa gốc O), chừa
 * nửa đơn vị mỗi bên cho mũi tên và chữ số. Khung đồ thị đổi cỡ cho vừa (không vượt maxW × maxH).
 */
export function fitAxes(range, { maxW = 900, maxH = 620, minW = 220, minH = 180, pad = 0.6 } = {}) {
  let { x0, x1, y0, y1 } = range;
  if (![x0, x1, y0, y1].every(isNum)) return { error: 'Hãy nhập đủ 4 số cho hai trục' };
  x0 = Math.min(0, x0); x1 = Math.max(0, x1); y0 = Math.min(0, y0); y1 = Math.max(0, y1);
  if (x1 - x0 < 0.5 || y1 - y0 < 0.5) return { error: 'Mỗi trục phải dài ít nhất 1 đơn vị' };
  if (x1 - x0 > 400 || y1 - y0 > 400) return { error: 'Trục quá dài (tối đa 400 đơn vị)' };
  const sx = x1 - x0 + 2 * pad, sy = y1 - y0 + 2 * pad;
  // K-30: không có sàn cứng cho ppu (trước đây ≥ 4 → trục 400 đơn vị thành khung 1605 px, vượt maxW).
  const ppu = Math.min(80, maxW / sx, maxH / sy);
  const w = Math.min(Math.max(minW, maxW), Math.max(minW, Math.round(sx * ppu)));
  const h = Math.min(Math.max(minH, maxH), Math.max(minH, Math.round(sy * ppu)));
  return { w, h, view: { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, ppu: +ppu.toFixed(4) }, range: { x0, x1, y0, y1 } };
}

/** Khung đang hiện có chứa đủ các điểm không (chừa `margin` đơn vị)? Nếu không, trả khoảng mới bao cả hai. */
export function rangeToShow(plot, pts, margin = 1) {
  const cur = visibleRange(plot);
  const ok = pts.every((p) => p.x >= cur.x0 + margin * 0.5 && p.x <= cur.x1 - margin * 0.5
    && p.y >= cur.y0 + margin * 0.5 && p.y <= cur.y1 - margin * 0.5);
  if (ok || !pts.length) return null;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return {
    x0: Math.floor(Math.min(cur.x0, ...xs.map((x) => x - margin))), x1: Math.ceil(Math.max(cur.x1, ...xs.map((x) => x + margin))),
    y0: Math.floor(Math.min(cur.y0, ...ys.map((y) => y - margin))), y1: Math.ceil(Math.max(cur.y1, ...ys.map((y) => y + margin))),
  };
}

// ---------------------------------------------------------------- bảng giá trị đặt cạnh đồ thị
export const TABLE_FONT = 17;
/** Ước lượng bề rộng chữ (dùng khi không có canvas, vd. trong test). */
export const estimateWidth = (text, size = TABLE_FONT) => [...String(text)].length * size * 0.56;

/**
 * Bố cục bảng giá trị: dòng tiêu đề + 3 dòng (x | y = … | Điểm). `measure(text, size)` đo bề rộng chữ.
 * Trả { w, h, titleH, rowH, headW, cols: [{x, w}] } (toạ độ tính từ góc trên trái của bảng).
 */
export function tableLayout(rows, names, yLabel, measure = estimateWidth, title = '') {
  const fs = TABLE_FONT, rowH = 34, titleH = 30, pad = 12;
  const headW = Math.max(54, ...['x', yLabel, 'Điểm'].map((t) => measure(t, fs) + 2 * pad));
  const cols = [];
  let x = headW;
  rows.forEach((r, i) => {
    const w = Math.max(46, measure(fmtNum(r.x), fs) + 2 * pad, measure(r.y === null ? '—' : fmtNum(r.y), fs) + 2 * pad,
      measure(names[i] || '', fs) + 2 * pad);
    cols.push({ x, w });
    x += w;
  });
  const tw = title ? measure(title, 16) + 4 : 0;
  return { w: Math.max(x, tw), gridW: x, h: titleH + 3 * rowH, titleH, rowH, headW, cols };
}

/** Bảng đặt bên phải đồ thị nếu còn chỗ trong bề rộng bảng `boardW`, không thì đặt bên dưới. */
export const tableSide = (plot, tableW, boardW) => (plot.x + plot.w + 18 + tableW <= boardW - 8 ? 'right' : 'below');
export function tableBox(plot, side, lay) {
  return side === 'below'
    ? { x: plot.x, y: plot.y + plot.h + 16, w: lay.w, h: lay.h }
    : { x: plot.x + plot.w + 18, y: plot.y, w: lay.w, h: lay.h };
}

// ---------------------------------------------------------------- hoạt cảnh "Vẽ từng bước"
// Mốc thời gian (giây). Bước 1: mỗi điểm — gióng từ Ox lên (0,45 s), gióng từ Oy sang (0,45 s), chấm điểm + tên (0,35 s).
// Bước 2: thước trượt vào (0,9 s) rồi đứng yên (0,4 s). Bước 3: bút vẽ (2,2 s), giữ (0,5 s), thước rời đi (0,5 s).
export const ANIM = { gline: 0.45, dot: 0.35, pause: 0.25, intro: 0.6, ruler: 0.9, settle: 0.4, draw: 2.2, hold: 0.5, leave: 0.5 };

/** Lập lịch hoạt cảnh cho bảng giá trị. Trả { events: [{type, i?, t0, t1}], total }. */
export function animPlan(rows, kind) {
  const ev = [];
  let t = ANIM.intro;
  ev.push({ type: 'intro', t0: 0, t1: t });
  rows.forEach((r, i) => {
    if (r.y === null) return;
    if (Math.abs(r.y) > EPS) { ev.push({ type: 'vline', i, t0: t, t1: t + ANIM.gline }); t += ANIM.gline; }
    if (Math.abs(r.x) > EPS) { ev.push({ type: 'hline', i, t0: t, t1: t + ANIM.gline }); t += ANIM.gline; }
    ev.push({ type: 'dot', i, t0: t, t1: t + ANIM.dot }); t += ANIM.dot + ANIM.pause;
  });
  const npts = rows.filter((r) => r.y !== null).length;
  const ruler = (kind === 'lin' && npts >= 2) || kind === 'quad';
  if (ruler) { ev.push({ type: 'ruler', t0: t, t1: t + ANIM.ruler + ANIM.settle }); t += ANIM.ruler + ANIM.settle; }
  else { ev.push({ type: 'noruler', t0: t, t1: t + 1.2 }); t += 1.2; }
  ev.push({ type: 'draw', t0: t, t1: t + ANIM.draw }); t += ANIM.draw;
  ev.push({ type: 'hold', t0: t, t1: t + ANIM.hold }); t += ANIM.hold;
  if (ruler) { ev.push({ type: 'leave', t0: t, t1: t + ANIM.leave }); t += ANIM.leave; }
  return { events: ev, total: t, ruler, kind };
}

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * Trạng thái hoạt cảnh tại thời điểm t (giây): điểm nào đã chấm, đường gióng nào đang kéo tới đâu, thước ở đâu,
 * bút vẽ được bao nhiêu phần đồ thị. Hàm thuần — phần vẽ chỉ việc đọc trạng thái này.
 */
export function animState(plan, t) {
  const st = { step: 1, done: t >= plan.total, dots: new Set(), vline: new Map(), hline: new Map(), ruler: 0, rulerAlpha: 0, draw: 0, cur: null, intro: t < ANIM.intro };
  for (const e of plan.events) {
    const p = clamp01((t - e.t0) / (e.t1 - e.t0));
    if (t < e.t0) continue;
    if (e.type === 'vline') st.vline.set(e.i, smooth(p));
    else if (e.type === 'hline') st.hline.set(e.i, smooth(p));
    else if (e.type === 'dot' && p > 0.15) st.dots.add(e.i);
    else if (e.type === 'ruler') {
      st.step = 2;
      st.ruler = smooth(clamp01((t - e.t0) / ANIM.ruler));
      st.rulerAlpha = st.ruler;
    } else if (e.type === 'noruler') st.step = 2;
    else if (e.type === 'draw') { st.step = 3; st.draw = p; if (plan.ruler) { st.ruler = 1; st.rulerAlpha = 1; } }
    else if (e.type === 'hold') { st.step = 3; st.draw = 1; }
    else if (e.type === 'leave') { st.step = 3; st.draw = 1; st.rulerAlpha = 1 - smooth(p); st.ruler = 1; }
    if (e.i !== undefined) st.cur = e.i; // điểm bắt đầu gần nhất (giữ chú thích cả lúc nghỉ giữa hai điểm)
  }
  if (st.done) { st.draw = 1; st.rulerAlpha = 0; }
  return st;
}

/** Chú thích từng bước (tiếng Việt). */
export function animCaption(plan, st, rows, names, fname) {
  if (st.done) {
    const ns = names.filter(Boolean);
    return `Xong: đồ thị ${fname} đi qua các điểm ${ns.join(', ')}.`;
  }
  if (st.step === 1) {
    if (st.cur === null) return 'Bước 1: xác định các điểm của bảng giá trị trên mặt phẳng toạ độ.';
    const r = rows[st.cur], n = names[st.cur];
    if (n === 'O') return 'Bước 1: điểm O(0; 0) là gốc toạ độ.';
    return `Bước 1: điểm ${n}(${fmtNum(r.x)}; ${fmtNum(r.y)}) — lấy x = ${fmtNum(r.x)} trên trục Ox, y = ${fmtNum(r.y)} trên trục Oy, kẻ hai đường gióng.`;
  }
  if (st.step === 2) {
    if (plan.kind === 'lin') return 'Bước 2: đặt thước thẳng sao cho mép thước đi qua các điểm vừa xác định.';
    if (plan.kind === 'quad') return 'Bước 2: đặt thước cong parabol sao cho đỉnh và mép cong đi qua các điểm.';
    return 'Bước 2: các điểm không thẳng hàng, không nằm trên một parabol: nối chúng bằng nét cong trơn.';
  }
  if (plan.kind === 'lin') return 'Bước 3: dùng bút kẻ đường thẳng dọc mép thước, đi qua các điểm.';
  if (plan.kind === 'quad') return 'Bước 3: dùng bút vẽ parabol dọc mép cong của thước, đi qua các điểm.';
  return 'Bước 3: dùng bút vẽ đường cong trơn đi qua các điểm.';
}

// ---------------------------------------------------------------- thước cong parabol
/**
 * Mép thước cong cho parabol có đỉnh V (toạ độ trên bảng) và độ cong k (Y − V.y = k·(X − V.x)², toạ độ bảng):
 * nửa bề rộng `lim` sao cho thước không cao quá `maxH` px. Thân thước nằm phía ngoài (lồi) của đường cong,
 * dày `thick` px. Trả { edge: [{x,y}], body: [{x,y}], hole: {x, y, r} }.
 */
export function parabolaRuler(V, k, { maxH = 240, maxHalf = 260, thick = 46 } = {}) {
  const ak = Math.abs(k) || 1e-9;
  const lim = Math.max(40, Math.min(maxHalf, Math.sqrt(maxH / ak)));
  const edge = [];
  for (let i = 0; i <= 48; i++) {
    const u = -lim + (2 * lim * i) / 48;
    edge.push({ x: V.x + u, y: V.y + k * u * u });
  }
  // Phía ngoài đường cong: ngược hướng bề lõm. Pháp tuyến của (u, k u²) là (−2ku, 1)/|…|, quay về phía ngoài.
  const s = k > 0 ? 1 : -1; // k > 0 (toạ độ bảng): parabol "úp" trên màn hình, phía ngoài là phía trên
  const outer = edge.map((p) => {
    const u = p.x - V.x, nx = 2 * k * u, ny = -1, l = Math.hypot(nx, ny);
    return { x: p.x + (s * nx / l) * thick, y: p.y + (s * ny / l) * thick };
  });
  const body = edge.concat(outer.reverse());
  const hole = { x: V.x, y: V.y - s * thick * 0.55, r: 9 };
  return { edge, body, hole, lim };
}
