// Đồ thị hàm số vẽ thẳng lên mặt bảng (phong cách phấn), không nằm trong cửa sổ riêng.
import { compile, pretty } from './mathparse.js';
import {
  TABLE_FONT, curveKind, estimateWidth, fmtCoord, fmtNum, parabolaRuler, pointNames, quadCoeffs, tableBox, tableLayout, valueTable,
  vertexOf, xIntercepts, yIntercept,
} from './graphtable.js';
import { labelSpot } from './plotlabel.js';
import { drawTools, rulerPose } from './tools2d.js';

export const CURVE_COLORS = ['#e03131', '#1971c2', '#2f9e44', '#f08c00', '#9c36b5', '#0c8599'];

const cache = new Map();
export function compiled(src) {
  if (!cache.has(src)) {
    try { cache.set(src, { f: compile(src) }); } catch (err) { cache.set(src, { error: err.message }); }
  }
  return cache.get(src);
}

export function plotParams(plot) {
  const names = new Set();
  for (const c of plot.curves) (compiled(c.src).f?.params || []).forEach((n) => names.add(n));
  return [...names].sort();
}

function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}
const fmt = (v) => (Math.abs(v) < 1e-9 ? '0' : String(+v.toFixed(6)).replace('.', ','));

// ---------------------------------------------------------------- bảng giá trị (Prompt 13)
const TFONT = (size, bold = false) => `${bold ? '700 ' : ''}${size}px Georgia, "Times New Roman", serif`;
let measureCtx = null;
// Đo chữ bằng canvas ẩn (trình duyệt); chạy trong Node (test) thì ước lượng.
function measure(text, size) {
  if (measureCtx === null) {
    try { measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : false; } catch { measureCtx = false; }
  }
  if (!measureCtx) return estimateWidth(text, size);
  measureCtx.font = TFONT(size, size !== TABLE_FONT);
  return measureCtx.measureText(String(text)).width;
}

/** Hàm số đang lập bảng giá trị: o.table = { curve, xs, show, side } (đều tùy chọn). Trả null nếu không hiện bảng. */
export function tableInfo(plot) {
  const t = plot.table;
  if (!t || !t.show || !plot.curves.length) return null;
  const ci = Math.max(0, Math.min(plot.curves.length - 1, t.curve | 0));
  const c = plot.curves[ci];
  const f = compiled(c.src).f;
  if (!f) return null;
  const xs = Array.isArray(t.xs) && t.xs.length ? t.xs.filter((v) => Number.isFinite(v)).slice(0, 9) : [-2, -1, 0, 1, 2];
  const rows = valueTable(f, xs, plot.params);
  const names = pointNames(rows);
  const yLabel = `y = ${pretty(c.src)}`;
  const title = `Bảng giá trị của hàm số ${yLabel}`;
  const lay = tableLayout(rows, names, yLabel, measure, title);
  const box = tableBox(plot, t.side === 'below' ? 'below' : 'right', lay);
  return { ci, c, f, rows, names, yLabel, title, lay, box, kind: curveKind(f, plot.params) };
}
export const tableSize = (plot) => {
  const t = plot.table;
  if (!t || !plot.curves.length) return null;
  const info = tableInfo({ ...plot, table: { ...t, show: true } });
  return info && info.lay;
};
/** Khung bao cả đồ thị lẫn bảng giá trị (để chọn, dời chỗ, tìm chỗ trống). */
export function plotBounds(plot) {
  const b = { minX: plot.x, minY: plot.y, maxX: plot.x + plot.w, maxY: plot.y + plot.h };
  const ti = tableInfo(plot);
  if (ti) {
    b.minX = Math.min(b.minX, ti.box.x); b.minY = Math.min(b.minY, ti.box.y);
    b.maxX = Math.max(b.maxX, ti.box.x + ti.box.w); b.maxY = Math.max(b.maxY, ti.box.y + ti.box.h);
  }
  return { ...b, w: b.maxX - b.minX, h: b.maxY - b.minY };
}
export const inTable = (plot, p) => {
  const ti = tableInfo(plot);
  return !!ti && p.x >= ti.box.x && p.x <= ti.box.x + ti.box.w && p.y >= ti.box.y && p.y <= ti.box.y + ti.box.h;
};

/** K-09: toạ độ các điểm đánh dấu (đỉnh, giao Ox trong [−10; 10], giao Oy) — để nới khung cho thấy đủ chấm và nhãn. */
export function markPoints(plot, marks = plot.marks || {}) {
  const out = [];
  for (const c of plot.curves) {
    const { f } = compiled(c.src);
    if (!f) continue;
    if (marks.vertex) { const v = vertexOf(f, plot.params); if (v) out.push(v); }
    if (marks.ox) out.push(...xIntercepts(f, plot.params, -10, 10));
    if (marks.oy) { const p = yIntercept(f, plot.params); if (p) out.push(p); }
  }
  return out.filter((p) => Math.abs(p.x) <= 60 && Math.abs(p.y) <= 60);
}

/** Hàm chuyển toạ độ toán ↔ bảng của khung đồ thị. */
export function plotMap(plot) {
  const { x, y, w, h } = plot;
  const { cx, cy, ppu } = plot.view;
  return { sx: (v) => x + w / 2 + (v - cx) * ppu, sy: (v) => y + h / 2 - (v - cy) * ppu, ppu };
}

const near = (list, v, e = 1e-9) => list.some((u) => Math.abs(u - v) < e);

/**
 * Vẽ đồ thị. `anim` (tùy chọn) = trạng thái hoạt cảnh "Vẽ từng bước" (graphtable.animState): chỉ hiện các điểm,
 * đường gióng đã tới lượt, đồ thị của bảng vẽ dần từ trái sang phải. Trả { tip } = đầu bút (khi đang vẽ đồ thị).
 */
export function drawPlot(ctx, plot, selected, dark = false, anim = null) {
  const ink = dark ? '241,243,245' : '27,36,54';
  const blue = dark ? '#74c0fc' : '#1971c2';
  const { x, y, w, h } = plot;
  const { cx, cy, ppu } = plot.view;
  const sx = (v) => x + w / 2 + (v - cx) * ppu;
  const sy = (v) => y + h / 2 - (v - cy) * ppu;
  const ti = tableInfo(plot);
  const out = { tip: null, ti };
  // Điểm của bảng đang hiện (hoạt cảnh: chỉ các điểm đã chấm).
  const shown = ti ? ti.rows.map((r, i) => r.y !== null && (!anim || anim.dots.has(i))) : [];
  const tabX = ti ? ti.rows.filter((r, i) => shown[i] && Math.abs(r.x) > 1e-9).map((r) => r.x) : [];
  const tabY = ti ? ti.rows.filter((r, i) => shown[i] && Math.abs(r.y) > 1e-9).map((r) => r.y) : [];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.04)' : 'rgba(20,30,50,0.025)';
  ctx.fill();
  if (selected) { ctx.strokeStyle = 'rgba(43,127,255,.7)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); }
  ctx.clip();

  const x0 = cx - w / 2 / ppu, x1 = cx + w / 2 / ppu, y0 = cy - h / 2 / ppu, y1 = cy + h / 2 / ppu;
  const step = niceStep(60 / ppu);
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(${ink},0.12)`;
  ctx.beginPath();
  for (let v = Math.ceil(x0 / step) * step; v <= x1; v += step) { ctx.moveTo(sx(v), y); ctx.lineTo(sx(v), y + h); }
  for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) { ctx.moveTo(x, sy(v)); ctx.lineTo(x + w, sy(v)); }
  ctx.stroke();

  const ax = Math.min(Math.max(sy(0), y), y + h), ay = Math.min(Math.max(sx(0), x), x + w);

  // Đường gióng nét đứt từ điểm của bảng xuống hai trục (dưới trục và đồ thị).
  if (ti) {
    ctx.save();
    ctx.strokeStyle = `rgba(${ink},0.55)`;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ti.rows.forEach((r, i) => {
      if (r.y === null) return;
      const pv = anim ? (anim.vline.get(i) ?? 0) : 1, ph = anim ? (anim.hline.get(i) ?? 0) : 1;
      if (Math.abs(r.y) > 1e-9 && pv > 0) { ctx.moveTo(sx(r.x), sy(0)); ctx.lineTo(sx(r.x), sy(r.y * pv)); }
      if (Math.abs(r.x) > 1e-9 && ph > 0) { ctx.moveTo(sx(0), sy(r.y)); ctx.lineTo(sx(r.x * ph), sy(r.y)); }
    });
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = `rgba(${ink},0.82)`;
  ctx.fillStyle = `rgba(${ink},0.82)`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, ax); ctx.lineTo(x + w, ax);
  ctx.moveTo(ay, y + h); ctx.lineTo(ay, y);
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + w, ax); ctx.lineTo(x + w - 10, ax - 4.5); ctx.lineTo(x + w - 10, ax + 4.5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(ay, y); ctx.lineTo(ay - 4.5, y + 10); ctx.lineTo(ay + 4.5, y + 10); ctx.fill();

  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = `rgba(${ink},0.58)`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  // Số trên trục trùng (hoặc sát) chỗ ghi số của bảng giá trị thì nhường chỗ cho số xanh.
  const gapX = 22 / ppu, gapY = 14 / ppu;
  for (let v = Math.ceil(x0 / step) * step; v <= x1; v += step) {
    if (Math.abs(v) > step / 2 && !near(tabX, v, gapX)) ctx.fillText(fmt(v), sx(v), Math.min(ax + 4, y + h - 15));
  }
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) {
    if (Math.abs(v) > step / 2 && !near(tabY, v, gapY)) ctx.fillText(fmt(v), Math.max(ay - 6, x + 24), sy(v));
  }
  // Số của bảng giá trị ghi tại chân đường gióng (màu xanh, kèm vạch).
  if (ti) {
    ctx.save();
    ctx.fillStyle = blue; ctx.strokeStyle = blue; ctx.lineWidth = 1.6;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const doneX = [], doneY = [];
    ti.rows.forEach((r, i) => {
      if (!shown[i]) return;
      if (Math.abs(r.x) > 1e-9 && !near(doneX, r.x)) {
        doneX.push(r.x);
        ctx.beginPath(); ctx.moveTo(sx(r.x), ax - 4); ctx.lineTo(sx(r.x), ax + 4); ctx.stroke();
        // điểm nằm dưới Ox → ghi số phía trên trục cho khỏi đè đường gióng
        const below = r.y < 0;
        ctx.textBaseline = below ? 'bottom' : 'top';
        ctx.fillText(fmtNum(r.x), sx(r.x), below ? Math.max(ax - 5, y + 15) : Math.min(ax + 5, y + h - 15));
      }
      if (Math.abs(r.y) > 1e-9 && !near(doneY, r.y)) {
        doneY.push(r.y);
        ctx.beginPath(); ctx.moveTo(ay - 4, sy(r.y)); ctx.lineTo(ay + 4, sy(r.y)); ctx.stroke();
        const left = r.x < 0;
        ctx.textAlign = left ? 'left' : 'right'; ctx.textBaseline = 'middle';
        ctx.fillText(fmtNum(r.y), left ? Math.min(ay + 7, x + w - 30) : Math.max(ay - 7, x + 26), sy(r.y));
        ctx.textAlign = 'center';
      }
    });
    ctx.restore();
  }
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillStyle = `rgba(${ink},0.9)`;
  ctx.textAlign = 'right'; ctx.textBaseline = 'top';
  ctx.fillText('O', ay - 5, ax + 3);
  ctx.fillText('x', x + w - 6, ax + 7);
  ctx.textAlign = 'left';
  ctx.fillText('y', ay + 8, y + 4);

  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const mk = plot.marks || {};
  const wantMarks = (mk.vertex || mk.ox || mk.oy) && !anim;
  const samples = []; // K-09: điểm mẫu của các đường cong (vật cản khi ghi nhãn đỉnh / giao điểm)
  plot.curves.forEach((c, ci) => {
    const { f } = compiled(c.src);
    if (!f) return;
    // Hoạt cảnh: đồ thị của bảng chỉ hiện phần bút đã vẽ (từ trái sang phải).
    const lim = anim && ti && ci === ti.ci ? anim.draw * w : w;
    if (lim <= 0) return;
    ctx.strokeStyle = c.color;
    ctx.beginPath();
    let pen = false, prev = null;
    for (let px = 0; px <= lim; px += 0.75) {
      const vx = cx + (px - w / 2) / ppu;
      const vy = f(vx, plot.params);
      const py = sy(vy);
      if (!Number.isFinite(vy) || Math.abs(py - y) > h * 20 || (prev !== null && Math.abs(py - prev) > h * 1.5)) {
        pen = false; prev = Number.isFinite(vy) ? py : null;
        continue;
      }
      if (pen) ctx.lineTo(x + px, py); else ctx.moveTo(x + px, py);
      // đoạn dốc: lấy mẫu dày theo chiều dọc để nhãn không đè lên nhánh gần thẳng đứng
      if (wantMarks && py >= y && py <= y + h) {
        if (prev !== null && pen && Math.abs(py - prev) > 3) {
          const n = Math.min(40, Math.ceil(Math.abs(py - prev) / 3));
          for (let k = 1; k < n; k++) samples.push({ x: x + px - 0.75 * (1 - k / n), y: prev + (py - prev) * (k / n) });
        }
        if (px % 3 < 0.75) samples.push({ x: x + px, y: py });
      }
      pen = true; prev = py;
      if (lim < w) out.tip = { x: x + px, y: py };
    }
    // K-09: quầng sáng quanh đường = một nét rộng mờ (trước đây shadowBlur: Chromium xóa trắng nền, lưới, trục phần khung
    // nằm dưới đáy đường cong — đo được trên Chromium; ảnh C-01 "đường tràn khung"). Nét chính vẽ đè lên.
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3;
    ctx.stroke();
  });
  ctx.shadowBlur = 0;

  // Điểm của bảng giá trị: chấm + tên (A, B, C…; gốc toạ độ là O).
  if (ti) {
    ctx.font = 'italic 600 16px Georgia, serif';
    ti.rows.forEach((r, i) => {
      if (!shown[i]) return;
      const px = sx(r.x), py = sy(r.y);
      ctx.fillStyle = dark ? '#f1f3f5' : '#1b2436';
      ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
      const n = ti.names[i];
      if (!n || n === 'O') return;
      // tên đặt phía ngoài (xa trục Oy), hơi lệch lên — không đè đường gióng
      ctx.textAlign = r.x < 0 ? 'right' : 'left';
      ctx.textBaseline = r.y >= 0 ? 'bottom' : 'top';
      ctx.fillText(n, px + (r.x < 0 ? -7 : 7), py + (r.y >= 0 ? -4 : 4));
    });
  }

  // Đỉnh parabol, giao điểm với Ox, Oy (bật/tắt trong "Bảng giá trị & trục").
  if (wantMarks) {
    // vật cản: chữ O ở gốc toạ độ, chú thích màu ở góc dưới phải, tên các điểm của bảng giá trị
    const placed = [{ x: ay - 18, y: ax + 2, w: 14, h: 17 }];
    ctx.font = 'italic 15px Georgia, serif';
    plot.curves.forEach((c, i) => {
      const lw = ctx.measureText(compiled(c.src).error ? `⚠ ${c.src}` : `y = ${pretty(c.src)}`).width;
      const by = y + h - 8 - 20 * (plot.curves.length - 1 - i);
      placed.push({ x: x + w - 10 - lw, y: by - 18, w: lw, h: 18 });
    });
    ctx.font = '600 13px system-ui, sans-serif';
    if (ti) {
      ti.rows.forEach((r, i) => {
        if (!shown[i] || !ti.names[i] || ti.names[i] === 'O') return;
        const px = sx(r.x), py = sy(r.y);
        placed.push({ x: r.x < 0 ? px - 25 : px + 5, y: r.y >= 0 ? py - 24 : py + 2, w: 20, h: 21 });
      });
      // số xanh ghi trên hai trục tại chân đường gióng (cùng chỗ như khi vẽ ở trên)
      ti.rows.forEach((r, i) => {
        if (!shown[i]) return;
        if (Math.abs(r.x) > 1e-9) {
          const tw = fmtNum(r.x).length * 8 + 4;
          placed.push({ x: sx(r.x) - tw / 2, y: r.y < 0 ? ax - 20 : ax + 5, w: tw, h: 15 });
        }
        if (Math.abs(r.y) > 1e-9) {
          const tw = fmtNum(r.y).length * 8 + 4;
          placed.push({ x: r.x < 0 ? ay + 7 : ay - 7 - tw, y: sy(r.y) - 8, w: tw, h: 16 });
        }
      });
    }
    // Gom mọi điểm cần đánh dấu trước (chấm của chúng cũng là vật cản cho nhãn), rồi mới ghi nhãn.
    const marks = [];
    plot.curves.forEach((c) => {
      const { f } = compiled(c.src);
      if (!f) return;
      const pts = [];
      if (mk.vertex) { const v = vertexOf(f, plot.params); if (v) pts.push({ ...v, tag: 'Đỉnh ', up: quadCoeffs(f, plot.params).a > 0 }); }
      if (mk.ox) for (const p of xIntercepts(f, plot.params, x0, x1)) pts.push(p);
      if (mk.oy) { const p = yIntercept(f, plot.params); if (p) pts.push(p); }
      for (const p of pts) {
        if (marks.some((q) => q.c === c && Math.abs(q.x - p.x) < 1e-7 && Math.abs(q.y - p.y) < 1e-7)) continue;
        const px = sx(p.x), py = sy(p.y);
        if (px < x - 2 || px > x + w + 2 || py < y - 2 || py > y + h + 2) continue;
        marks.push({ ...p, c, px, py });
        placed.push({ x: px - 6, y: py - 9, w: 12, h: 18 }); // cao hơn chấm: nhãn sát bên trên/dưới cũng tính là đè
      }
    });
    for (const m of marks) {
      ctx.fillStyle = m.c.color;
      ctx.strokeStyle = dark ? '#1f2a37' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(m.px, m.py, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    for (const m of marks) {
      const { px, py } = m;
      // K-09: nghiệm vô tỉ ghi đúng (±√3, 1/3) hoặc có dấu ≈; nhãn tránh nhãn/chấm khác, đường cong, hai trục, mép khung.
      const label = `${m.tag || ''}(${fmtCoord(m.x)}; ${fmtCoord(m.y)})`;
      const tw = ctx.measureText(label).width, th = 15;
      const bb = labelSpot({ px, py, tw, th, up: !!m.up }, { placed, curves: samples, axes: { x: ay, y: ax }, frame: { x, y, w, h } });
      placed.push(bb);
      ctx.fillStyle = m.c.color;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.lineWidth = 3; ctx.strokeStyle = dark ? 'rgba(31,42,55,.85)' : 'rgba(255,255,255,.9)';
      ctx.strokeText(label, bb.x, bb.y + 1);
      ctx.fillText(label, bb.x, bb.y + 1);
    }
  }

  // Chú thích màu ở góc dưới phải
  ctx.font = 'italic 15px Georgia, serif';
  ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
  let ly = y + h - 8;
  for (let i = plot.curves.length - 1; i >= 0; i--) {
    const c = plot.curves[i];
    const err = compiled(c.src).error;
    ctx.fillStyle = err ? '#e03131' : c.color;
    ctx.fillText(err ? `⚠ ${c.src}` : `y = ${pretty(c.src)}`, x + w - 10, ly);
    ly -= 20;
  }
  ctx.restore();
  if (ti) drawValueTable(ctx, ti, dark, selected);
  return out;
}

// Bảng giá trị đặt cạnh đồ thị: tiêu đề + 3 dòng x | y | Điểm (kẻ ô như SGK).
function drawValueTable(ctx, ti, dark, selected) {
  const { lay, box, rows, names } = ti;
  const inkC = dark ? '#eef2f6' : '#1b2436', line = dark ? 'rgba(241,243,245,.7)' : 'rgba(27,36,54,.75)';
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.92)';
  ctx.fillRect(0, lay.titleH, lay.gridW, 3 * lay.rowH);
  ctx.fillStyle = dark ? 'rgba(116,192,252,.14)' : 'rgba(25,113,194,.08)';
  ctx.fillRect(0, lay.titleH, lay.headW, 3 * lay.rowH);
  ctx.strokeStyle = line; ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let k = 0; k <= 3; k++) { ctx.moveTo(0, lay.titleH + k * lay.rowH); ctx.lineTo(lay.gridW, lay.titleH + k * lay.rowH); }
  ctx.moveTo(0, lay.titleH); ctx.lineTo(0, lay.titleH + 3 * lay.rowH);
  ctx.moveTo(lay.headW, lay.titleH); ctx.lineTo(lay.headW, lay.titleH + 3 * lay.rowH);
  for (const c of lay.cols) { ctx.moveTo(c.x + c.w, lay.titleH); ctx.lineTo(c.x + c.w, lay.titleH + 3 * lay.rowH); }
  ctx.stroke();
  ctx.fillStyle = inkC;
  ctx.font = TFONT(16, true);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(ti.title, 0, lay.titleH / 2);
  ctx.font = TFONT(TABLE_FONT);
  ctx.textAlign = 'center';
  const mid = (k) => lay.titleH + (k + 0.5) * lay.rowH;
  ctx.font = `italic ${TFONT(TABLE_FONT)}`;
  ctx.fillText('x', lay.headW / 2, mid(0));
  ctx.fillText(ti.yLabel, lay.headW / 2, mid(1));
  ctx.font = TFONT(TABLE_FONT);
  ctx.fillText('Điểm', lay.headW / 2, mid(2));
  rows.forEach((r, i) => {
    const c = lay.cols[i], cxm = c.x + c.w / 2;
    ctx.fillText(fmtNum(r.x), cxm, mid(0));
    ctx.fillText(r.y === null ? '—' : fmtNum(r.y), cxm, mid(1));
    ctx.font = `italic ${TFONT(TABLE_FONT)}`;
    ctx.fillText(names[i] || '', cxm, mid(2));
    ctx.font = TFONT(TABLE_FONT);
  });
  if (selected) {
    ctx.strokeStyle = 'rgba(43,127,255,.7)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5;
    ctx.strokeRect(-6, -4, lay.w + 12, lay.h + 10);
  }
  ctx.restore();
}

/**
 * Dụng cụ của hoạt cảnh "Vẽ từng bước": thước thẳng (bậc nhất) hoặc thước cong parabol (bậc hai) trượt vào,
 * bút chì ở đầu nét đang vẽ. Chỉ là lớp phủ (không lưu).
 */
export function drawPlotTools(ctx, plot, ti, plan, st, tip) {
  if (!ti || !plan) return;
  const { sx, sy, ppu } = plotMap(plot);
  const slide = (1 - st.ruler) * 150; // trượt từ dưới lên
  if (plan.ruler && st.rulerAlpha > 0) {
    if (ti.kind === 'lin') {
      // hai đầu đường thẳng trong khung đồ thị
      const { b, c } = quadCoeffs(ti.f, plot.params); // bậc nhất: y = bx + c
      const xa = plot.view.cx - plot.w / 2 / ppu, xb = plot.view.cx + plot.w / 2 / ppu;
      const ya = plot.view.cy - plot.h / 2 / ppu, yb = plot.view.cy + plot.h / 2 / ppu;
      const ends = [];
      const add = (px, py) => { if (px >= xa - 1e-9 && px <= xb + 1e-9 && py >= ya - 1e-9 && py <= yb + 1e-9) ends.push({ x: px, y: py }); };
      add(xa, b * xa + c); add(xb, b * xb + c);
      if (Math.abs(b) > 1e-12) { add((ya - c) / b, ya); add((yb - c) / b, yb); }
      ends.sort((p, q) => p.x - q.x);
      if (ends.length >= 2) {
        const P = { x: sx(ends[0].x), y: sy(ends[0].y) + slide }, Q = { x: sx(ends[ends.length - 1].x), y: sy(ends[ends.length - 1].y) + slide };
        const pose = rulerPose(P, Q, ti.rows.filter((r) => r.y !== null).map((r) => ({ x: sx(r.x), y: sy(r.y) })));
        drawTools(ctx, { alpha: st.rulerAlpha, tool: 'ruler', pose: pose.pose, pen: st.step === 3 && st.draw < 1 && tip ? tip : null });
        return;
      }
    } else if (ti.kind === 'quad') {
      const v = vertexOf(ti.f, plot.params);
      if (v) {
        const { a } = quadCoeffs(ti.f, plot.params);
        const k = -a / ppu; // Y − V.y = k (X − V.x)² trên bảng
        const V = { x: sx(v.x), y: sy(v.y) + slide };
        drawParabolaRuler(ctx, V, k, st.rulerAlpha, Math.min(260, plot.w / 2));
      }
    }
  }
  if (st.step === 3 && st.draw < 1 && tip) drawTools(ctx, { alpha: 1, pen: tip });
}

function drawParabolaRuler(ctx, V, k, alpha, maxHalf) {
  const r = parabolaRuler(V, k, { maxHalf });
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha)) * 0.85;
  ctx.beginPath();
  r.body.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.moveTo(r.hole.x + r.hole.r, r.hole.y);
  ctx.arc(r.hole.x, r.hole.y, r.hole.r, 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(127,240,174,.75)';
  ctx.fill('evenodd');
  ctx.strokeStyle = '#2f9e64';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // vạch đánh dấu trục đối xứng và đỉnh
  ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(V.x, V.y); ctx.lineTo(r.hole.x, r.hole.y + (r.hole.y > V.y ? -r.hole.r : r.hole.r)); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#1f7a4a';
  ctx.beginPath(); ctx.arc(V.x, V.y, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function zoomPlot(plot, factor, at) {
  const { cx, cy, ppu } = plot.view;
  const wx = at ? cx + (at.x - plot.x - plot.w / 2) / ppu : cx;
  const wy = at ? cy - (at.y - plot.y - plot.h / 2) / ppu : cy;
  // trục dài (fitAxes, K-30) có thể cho ppu < 4: thu nhỏ không được nhảy ngược thành phóng to
  const np = Math.min(400, Math.max(Math.min(4, ppu), ppu * factor));
  plot.view = { ppu: np, cx: wx - (wx - cx) * (ppu / np), cy: wy - (wy - cy) * (ppu / np) };
}
