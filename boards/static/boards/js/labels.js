// Trình bày hình kiểu SGK: đặt tên điểm, tên đường, số đo góc, độ dài đoạn sao cho không đè lên nét vẽ
// và không đè lên nhau. Thuần tính toán (không phụ thuộc DOM) để test được bằng Node.
// Chuyển từ HinhHocTHCS (tác giả cho phép): khối labauto (tên điểm tự tránh, thử 16 hướng rồi tính điểm va chạm)
// và cách đặt số đo góc trong khối kí hiệu góc (bán kính đủ lớn để chữ nằm gọn trong góc).
import { angleOf, dist, distToSegment } from './geom.js';

export const LABEL_SIZE = 20; // cỡ chữ tên điểm trên bảng (px), khớp drawLabel trong main.js
export const MEASURE_SIZE = 16; // cỡ chữ số đo góc / độ dài

// Bề rộng chữ ước lượng (font nghiêng, serif): đủ chính xác để tránh va chạm, không cần đo bằng canvas.
export function labelSize(text, size = LABEL_SIZE) {
  const k = size / 20;
  const w = [...String(text ?? '')].reduce((t, c) => t + (
    /['’′]/.test(c) ? 5
      : /[0-9]/.test(c) ? 10
        : /[.,°]/.test(c) ? 6
          : /[A-ZĐ]/.test(c) ? 14
            : c === ' ' ? 5 : 11), 0) * k;
  return { w: Math.max(9 * k, w), h: 15 * k };
}

// Ô chữ quanh chỗ đặt (spot = TÂM chữ, khớp drawLabel dùng textAlign center / textBaseline middle).
export function labelBox(text, spot, size = LABEL_SIZE) {
  const { w, h } = labelSize(text, size);
  return { x0: spot.x - w / 2 - 1.5, x1: spot.x + w / 2 + 1.5, y0: spot.y - h / 2 - 1.5, y1: spot.y + h / 2 + 1.5, w, h };
}

export const boxesOverlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
export const pointInBox = (p, b, r = 0) => p.x + r > b.x0 && p.x - r < b.x1 && p.y + r > b.y0 && p.y - r < b.y1;

// Đoạn thẳng có cắt ô chữ không (Liang–Barsky).
export function segHitsBox(a, b, box) {
  if (Math.max(a.x, b.x) < box.x0 || Math.min(a.x, b.x) > box.x1) return false;
  if (Math.max(a.y, b.y) < box.y0 || Math.min(a.y, b.y) > box.y1) return false;
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  const p = [-dx, dx, -dy, dy], q = [a.x - box.x0, box.x1 - a.x, a.y - box.y0, box.y1 - a.y];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; continue; }
    const r = q[i] / p[i];
    if (p[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return true;
}

// Đường tròn (chỉ đường viền) có cắt ô chữ không.
export function circleHitsBox(c, r, box) {
  const dx = Math.max(box.x0 - c.x, 0, c.x - box.x1), dy = Math.max(box.y0 - c.y, 0, c.y - box.y1);
  const near = Math.hypot(dx, dy);
  if (near > r) return false;
  let far = 0;
  for (const x of [box.x0, box.x1]) for (const y of [box.y0, box.y1]) far = Math.max(far, Math.hypot(x - c.x, y - c.y));
  return far >= r;
}

const ROOM = 26; // chữ còn cách nét vẽ xa hơn mức này thì coi như thoáng hẳn

// Điểm trừ của một chỗ đặt: càng nhỏ càng đẹp. Nét vẽ 10, điểm 8, ô chữ có sẵn 6, nhãn đã đặt 12 (như labauto),
// cộng thêm điểm trừ mềm khi chữ nằm sát nét vẽ (chưa đè nhưng chen vào trong hình) để tên ra phía ngoài như SGK.
export function spotScore(box, obs = {}, placed = [], self = null) {
  let s = 0;
  const c0 = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  let room = Infinity;
  for (const g of obs.segs || []) {
    if (segHitsBox(g[0], g[1], box)) s += 10;
    room = Math.min(room, distToSegment(c0, g[0], g[1]));
  }
  for (const c of obs.circles || []) {
    if (circleHitsBox(c.c, c.r, box)) s += 10;
    room = Math.min(room, Math.abs(dist(c0, c.c) - c.r));
  }
  for (const p of obs.points || []) {
    if (self && dist(p, self) < 0.5) continue;
    if (pointInBox(p, box, 4)) s += 8;
    room = Math.min(room, dist(c0, p) - 3);
  }
  if (self && pointInBox(self, box, 3)) s += 8;
  for (const b of obs.boxes || []) if (boxesOverlap(b, box)) s += 6;
  for (const b of placed) if (boxesOverlap(b, box)) s += 12;
  if (room < ROOM) s += 2.5 * (1 - Math.max(0, room) / ROOM);
  return s;
}

// Các chỗ có thể đặt tên một điểm: mặc định trên–phải kiểu SGK, rồi 16 hướng quanh điểm ở hai khoảng cách.
export function labelSpots(at, text, size = LABEL_SIZE) {
  const { w, h } = labelSize(text, size);
  const out = [{ x: at.x + 13, y: at.y - 13 }];
  for (const extra of [0, 9]) {
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI / 4 + (i * Math.PI) / 8, ux = Math.cos(a), uy = Math.sin(a);
      const gap = 8 + extra;
      out.push({ x: at.x + ux * (gap + (Math.abs(ux) * w) / 2), y: at.y + uy * (gap + (Math.abs(uy) * h) / 2) });
    }
  }
  return out;
}

// Chọn chỗ đặt ít va chạm nhất trong danh sách (ưu tiên chỗ đứng trước khi điểm trừ bằng nhau).
// pad (px, tuỳ chọn): khi chấm điểm, nới ô chữ thêm chừng này để chữ không nằm SÁT nhãn / điểm khác (vẫn trả ô thật).
export function bestSpot(spots, text, obs, placed = [], size = LABEL_SIZE, self = null, pad = 0) {
  let best = null;
  for (let i = 0; i < spots.length; i++) {
    const box = labelBox(text, spots[i], size);
    const probe = pad > 0 ? { ...box, x0: box.x0 - pad, x1: box.x1 + pad, y0: box.y0 - pad, y1: box.y1 + pad } : box;
    const sc = spotScore(probe, obs, placed, self) + i * 0.02;
    if (!best || sc < best.score) best = { spot: spots[i], box, score: sc };
    if (sc < 0.02) break; // chỗ đầu tiên không va chạm gì: khỏi thử tiếp
  }
  return best;
}

/**
 * Đặt một loạt nhãn. items theo thứ tự ưu tiên: [{ key, text, at?, spots?, size? }]
 * (at → tự sinh 33 chỗ quanh điểm; spots → danh sách chỗ cho sẵn, dùng cho số đo góc / độ dài).
 * obs = { segs: [[a, b]…], circles: [{ c, r }…], points: [{x, y}…], boxes: [{x0,x1,y0,y1}…] }.
 * Trả Map key → { x, y } (tâm chữ) và danh sách ô đã dùng.
 */
export function placeLabels(items, obs = {}) {
  const placed = []; // chỉ các nhãn do hàm này đặt (ô chữ có sẵn đã tính trong spotScore qua obs.boxes)
  const out = new Map();
  for (const it of items) {
    if (!it || it.text === '' || it.text == null) continue;
    const size = it.size || LABEL_SIZE;
    const spots = it.spots || labelSpots(it.at, it.text, size);
    if (!spots.length) continue;
    const b = bestSpot(spots, it.text, obs, placed, size, it.at || null, it.pad || 0);
    out.set(it.key, b.spot);
    placed.push(b.box);
  }
  return { spots: out, boxes: placed };
}

// ---------------------------------------------------------------- số đo góc, độ dài đoạn
const vn = (x) => String(x).replace('.', ',');
// K-32: làm tròn nửa lên có bù sai số dấu phẩy động (toFixed: 1,005 → "1,00", 179,95 → "179,9"); không trả −0.
export const roundTo = (x, digits) => {
  const p = 10 ** digits, a = Math.abs(Number(x));
  if (!Number.isFinite(a)) return Number(x);
  const r = Math.round(a * p * (1 + 1e-12)) / p;
  return r === 0 ? 0 : Math.sign(Number(x)) * r;
};
// 1 chữ số thập phân, dấu phẩy thập phân kiểu Việt Nam ("36,9°"); số nguyên thì không ghi ",0".
export const fmtDeg = (d) => `${vn(roundTo(d, 1))}°`;
// digits: số chữ số thập phân (mặc định 1; độ dài đề cho như 3,25 cm thì ghi đủ 2 chữ số).
export const fmtLen = (cm, unit = ' cm', digits = 1) => `${vn(roundTo(cm, Math.max(0, Math.min(3, digits ?? 1))))}${unit}`;

// Số đo góc PVQ (độ, 0–180).
export function angleDeg(P, V, Q) {
  const u = { x: P.x - V.x, y: P.y - V.y }, v = { x: Q.x - V.x, y: Q.y - V.y };
  const lu = Math.hypot(u.x, u.y), lv = Math.hypot(v.x, v.y);
  if (lu < 1e-9 || lv < 1e-9) return 0;
  const c = (u.x * v.x + u.y * v.y) / (lu * lv);
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

// Bán kính cung kí hiệu góc trong drawFigure (1–3 cung đồng tâm).
export const arcRadius = (arcs = 1) => 22 + (Math.min(3, Math.max(1, arcs)) - 1) * 5.5;

/**
 * Chỗ ghi số đo góc: trên tia phân giác của góc, ra ngoài cung kí hiệu, đủ xa để chữ nằm gọn trong góc
 * (góc nhọn thì phải lùi xa hơn). Trả vài chỗ (xa dần) để bên gọi chọn chỗ ít va chạm nhất.
 */
export function angleTextSpots(V, P, Q, { arcs = 1, text = '', size = MEASURE_SIZE, right = false } = {}) {
  const a1 = angleOf({ x: P.x - V.x, y: P.y - V.y });
  let sw = angleOf({ x: Q.x - V.x, y: Q.y - V.y }) - a1;
  while (sw <= -Math.PI) sw += 2 * Math.PI;
  while (sw > Math.PI) sw -= 2 * Math.PI;
  const am = a1 + sw / 2, half = Math.abs(sw) / 2;
  const { w, h } = labelSize(text, size);
  const c = Math.abs(Math.cos(am)), s = Math.abs(Math.sin(am));
  const along = (c * w) / 2 + (s * h) / 2; // nửa cỡ chữ theo hướng phân giác
  const perp = (s * w) / 2 + (c * h) / 2; // nửa cỡ chữ theo hướng vuông góc với phân giác
  const r0 = (right ? 20 : arcRadius(arcs)) + 7 + along;
  const r1 = (perp + 3) / Math.max(0.15, Math.sin(Math.min(half, Math.PI / 2))); // chữ không tràn ra ngoài hai cạnh
  const R = Math.min(Math.max(r0, r1, 18 + along), 140);
  return [0, 13, 26].map((e) => ({ x: V.x + Math.cos(am) * (R + e), y: V.y + Math.sin(am) * (R + e) }));
}

// Chỗ ghi độ dài một đoạn: giữa đoạn, lệch sang một bên (thử cả hai bên, xa dần).
// away (tuỳ chọn, vd. tâm hình): thử phía XA điểm này trước — số đo nằm phía ngoài hình như SGK.
export function lengthTextSpots(A, B, { text = '', size = MEASURE_SIZE, away = null } = {}) {
  const m = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  const L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
  let n = { x: -(B.y - A.y) / L, y: (B.x - A.x) / L };
  if (away && (away.x - m.x) * n.x + (away.y - m.y) * n.y > 0) n = { x: -n.x, y: -n.y };
  const { w, h } = labelSize(text, size);
  const d0 = 6 + (Math.abs(n.x) * w) / 2 + (Math.abs(n.y) * h) / 2;
  const out = [];
  for (const e of [0, 12, 24]) for (const sg of [1, -1]) out.push({ x: m.x + n.x * sg * (d0 + e), y: m.y + n.y * sg * (d0 + e) });
  return out;
}
