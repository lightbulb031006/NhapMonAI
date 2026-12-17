// "Hình của tôi" (Prompt 19) — thư viện hình riêng của giáo viên, phần thuần (không phụ thuộc DOM).
// Chuyển từ HinhHocTHCS (tác giả cho phép): ý tưởng "Thư viện của tôi" (myPack / placeMy / myExport / myMerge, dòng 4404–4471):
// đóng gói các đối tượng đang chọn, bỏ liên kết ra ngoài vùng chọn, lưu localStorage, đặt lại ở chỗ chạm, xuất/nhập tệp.
// Ở đây đối tượng là dữ liệu `app.objects` của smart-board (ink, writing, text, image, plot, chart, polygon, segment,
// circle, polyline, figure): đóng gói = bản sao sâu, dời về gốc (0, 0) — "vị trí đã chuẩn hóa".

import { isSolidKind } from './solidinfo.js';

export const STORE_KEY = 'bangve.mylib';
export const FILE_KIND = 'mylib';
export const MAX_NAME = 80;
export const MAX_ITEMS = 300;
export const MAX_OBJECTS = 400; // mỗi hình
export const OBJ_TYPES = new Set(['ink', 'writing', 'text', 'image', 'plot', 'chart', 'polygon', 'segment', 'circle', 'polyline', 'figure']);

const clone = (v) => JSON.parse(JSON.stringify(v));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Dời một đối tượng (giống `translate` của main.js). Sửa tại chỗ. */
export function shiftObject(o, dx, dy) {
  const mv = (p) => { p.x += dx; p.y += dy; };
  if (o.type === 'polygon') { (o.pts || []).forEach(mv); (o.raw || []).forEach(mv); }
  else if (o.type === 'polyline') (o.pts || []).forEach(mv);
  else if (o.type === 'circle') { o.cx += dx; o.cy += dy; }
  else if (o.type === 'segment') { for (const w of ['a', 'b']) if (o[w]?.ref === 'free') mv(o[w]); }
  else if (o.type === 'plot' || o.type === 'image' || o.type === 'text' || o.type === 'chart') { o.x += dx; o.y += dy; }
  else if (o.type === 'figure') { o.view.x0 += dx; o.view.y0 += dy; }
  else if (o.type === 'writing') {
    (o.strokes || []).forEach((s) => s.forEach((p) => { p[0] += dx; p[1] += dy; }));
    if (o.fit && typeof o.fit.x === 'number') o.fit.x += dx; // dòng đã nắn: lề trái chữ in là toạ độ tuyệt đối
  }
  else if (o.type === 'ink') (o.pts || []).forEach((p) => { p[0] += dx; p[1] += dy; });
  return o;
}

/**
 * Đóng gói các đối tượng thành một hình của thư viện.
 * objs: các đối tượng đã chọn (bản gốc trên bảng); box: khung bao {minX, minY, w, h} (main.js đo bằng objBox);
 * opts.freeEnd(seg, which) → {x, y, label} : vị trí đầu mút đoạn đang gắn vào đa giác KHÔNG được chọn (bỏ liên kết);
 * opts.assets: {asset id → data URL} của các ảnh. Trả { w, h, objects, assets } (chưa có id / tên).
 */
export function packItem(objs, box, opts = {}) {
  const ids = new Set(objs.map((o) => o.id));
  const out = [];
  for (const src of objs) {
    if (!OBJ_TYPES.has(src.type)) continue;
    const o = clone(src);
    delete o.source; // nét thu gốc (app.strokes) không đi theo hình
    delete o.userHidden;
    if (o.type === 'segment') {
      for (const w of ['a', 'b']) {
        if (!o[w] || o[w].ref === 'free' || ids.has(o[w].obj)) continue;
        // Gắn vào đa giác ngoài vùng chọn: thành đầu mút tự do tại chỗ cũ, giữ tên (như removeObject).
        const f = opts.freeEnd ? opts.freeEnd(src, w) : null;
        o[w] = { ref: 'free', x: f ? f.x : 0, y: f ? f.y : 0 };
        if (Array.isArray(o.labels) && f?.label) o.labels[w === 'a' ? 0 : 1] = f.label;
        if (o.edgeEnd === w) delete o.edgeEnd;
      }
    }
    if (o.type === 'writing' && o.curve && !ids.has(o.curve.plot)) delete o.curve;
    if (o.type === 'plot' && Array.isArray(o.curves)) for (const c of o.curves) if (c.writing && !ids.has(c.writing)) delete c.writing;
    shiftObject(o, -box.minX, -box.minY);
    out.push(o);
  }
  // NV-3 (R4): thẻ khối 3D / thí nghiệm (opts.cards) đi kèm — vị trí cũng dời về gốc; thí nghiệm kèm mã HTML (opts.htmlOf).
  const cards = [];
  for (const src of opts.cards || []) {
    const c = clone(src);
    delete c.userHidden;
    c.x -= box.minX; c.y -= box.minY;
    if (!c.state) {
      const html = opts.htmlOf ? opts.htmlOf(src) : null;
      if (typeof html === 'string' && html && html.length <= MAX_CARD_HTML) c.html = html;
    }
    cards.push(c);
  }
  // Nhóm chỉ có một thành viên trong hình → bỏ.
  const n = new Map();
  for (const o of [...out, ...cards]) if (o.group) n.set(o.group, (n.get(o.group) || 0) + 1);
  for (const o of [...out, ...cards]) if (o.group && n.get(o.group) < 2) delete o.group;
  const assets = {};
  for (const o of out) if (o.type === 'image' && opts.assets?.[o.asset]) assets[o.asset] = opts.assets[o.asset];
  const res = { w: Math.max(1, Math.round(box.w)), h: Math.max(1, Math.round(box.h)), objects: out, assets };
  if (cards.length) res.cards = cards;
  return res;
}
export const MAX_CARD_HTML = 120000; // mã thí nghiệm lớn hơn thì không kèm (như ảnh PNG, png.js SIM_HTML_MAX)
export const isSolidCard = (c) => !!c && typeof c.state === 'object' && c.state !== null && !Array.isArray(c.state);

/**
 * Như instantiate() nhưng trả cả thẻ khối 3D / thí nghiệm: { objects, cards }. Nhóm dùng chung một bảng đổi id
 * (hình phẳng và khối 3D cùng nhóm vẫn cùng nhóm). Thẻ thí nghiệm giữ `html` (nơi gọi lấy ra rồi xóa).
 */
export function instantiateAll(item, x, y, uid) {
  const gMap = new Map();
  const objects = instantiate(item, x, y, uid, gMap);
  const cards = clone(item.cards || []).map((c) => {
    c.id = uid(isSolidCard(c) ? 's3' : 'sim');
    if (c.group) { if (!gMap.has(c.group)) gMap.set(c.group, uid('g')); c.group = gMap.get(c.group); }
    c.x += x; c.y += y;
    return c;
  });
  return { objects, cards };
}

/**
 * Tạo bản đặt lên bảng của một hình: id mới (uid), nhóm mới, liên kết bên trong hình trỏ đúng id mới, dời tới (x, y) = góc trên trái.
 * Trả mảng đối tượng mới.
 */
export function instantiate(item, x, y, uid, gMap = new Map()) {
  const objs = clone(item.objects || []);
  const idMap = new Map(objs.map((o) => [o.id, uid(o.type === 'figure' ? 'f' : 'o')]));
  for (const o of objs) {
    o.id = idMap.get(o.id);
    if (o.group) { if (!gMap.has(o.group)) gMap.set(o.group, uid('g')); o.group = gMap.get(o.group); }
    if (o.type === 'segment') {
      for (const w of ['a', 'b']) {
        const r = o[w];
        if (r && r.ref !== 'free') {
          if (idMap.has(r.obj)) r.obj = idMap.get(r.obj);
          else o[w] = { ref: 'free', x: r.x ?? 0, y: r.y ?? 0 }; // hỏng liên kết: không để trỏ ra ngoài
        }
      }
    }
    if (o.type === 'writing' && o.curve) { if (idMap.has(o.curve.plot)) o.curve.plot = idMap.get(o.curve.plot); else delete o.curve; }
    if (o.type === 'plot' && Array.isArray(o.curves)) {
      for (const c of o.curves) if (c.writing) { if (idMap.has(c.writing)) c.writing = idMap.get(c.writing); else delete c.writing; }
    }
    shiftObject(o, x, y);
  }
  return objs;
}

/** Tên gợi ý chưa trùng: "Hình 1", "Hình 2"… */
export function nextName(items, base = 'Hình') {
  const used = new Set((items || []).map((it) => it.name));
  let k = (items || []).length + 1;
  while (used.has(`${base} ${k}`)) k++;
  return `${base} ${k}`;
}

export const cleanName = (s, fallback = 'Hình') => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  return t || fallback;
};

// Đối tượng đủ các trường mà hàm vẽ cần (tệp nhập có thể hỏng / bị sửa tay): thiếu thì bỏ, không để bảng lỗi khi vẽ.
const nums = (o, ...ks) => ks.every((k) => isNum(o[k]));
const pt = (p) => p && isNum(p.x) && isNum(p.y);
const end = (e) => e && typeof e === 'object' && typeof e.ref === 'string' && (e.ref !== 'free' || pt(e));
export function validObject(o) {
  if (!o || typeof o !== 'object' || !OBJ_TYPES.has(o.type) || typeof o.id !== 'string' || !o.id) return false;
  switch (o.type) {
    case 'ink': return Array.isArray(o.pts) && o.pts.every((p) => Array.isArray(p) && isNum(p[0]) && isNum(p[1]));
    case 'writing': return Array.isArray(o.strokes) && o.strokes.every((s) => Array.isArray(s));
    case 'text': return nums(o, 'x', 'y') && Array.isArray(o.lines);
    case 'image': return nums(o, 'x', 'y', 'w', 'h') && typeof o.asset === 'string';
    case 'plot': return nums(o, 'x', 'y', 'w', 'h') && !!o.view && nums(o.view, 'cx', 'cy', 'ppu') && Array.isArray(o.curves);
    case 'chart': return nums(o, 'x', 'y', 'w', 'h') && !!o.chart && typeof o.chart === 'object';
    case 'polygon': return Array.isArray(o.pts) && o.pts.length >= 3 && o.pts.every(pt);
    case 'polyline': return Array.isArray(o.pts) && o.pts.every(pt);
    case 'segment': return end(o.a) && end(o.b);
    case 'circle': return nums(o, 'cx', 'cy');
    case 'figure': return Array.isArray(o.steps) && !!o.view && nums(o.view, 'x0', 'y0', 'k');
    default: return false;
  }
}

// Thẻ trên bảng (ảnh PNG mở lại, S5): khối 3D (có state, đúng loại khối) hoặc thí nghiệm; cần vị trí, cỡ để đặt thẻ.
export function validCard(c) {
  if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !c.id || !nums(c, 'x', 'y', 'w', 'h')) return false;
  const st = c.state;
  if (st && typeof st === 'object' && !Array.isArray(st)) {
    return isSolidKind(st.kind) && (st.labels == null || (Array.isArray(st.labels) && st.labels.every((l) => typeof l === 'string')));
  }
  return c.title == null || typeof c.title === 'string';
}

/** Hình hợp lệ (đọc từ localStorage hoặc tệp nhập): kiểm kiểu, bỏ đối tượng lạ / hỏng / trùng id. Trả bản đã làm sạch hoặc null. */
export function validItem(it) {
  if (!it || typeof it !== 'object' || typeof it.id !== 'string' || !it.id || it.id.length > 64) return null;
  if (!Array.isArray(it.objects) || !isNum(it.w) || !isNum(it.h)) return null;
  const seen = new Set();
  const objects = it.objects.filter((o) => validObject(o) && !seen.has(o.id) && seen.add(o.id)).slice(0, MAX_OBJECTS);
  // NV-3 (R4): thẻ khối 3D / thí nghiệm (tùy chọn; hình lưu trước đây không có)
  const cards = (Array.isArray(it.cards) ? it.cards : []).filter((c) => validCard(c) && !seen.has(c.id) && seen.add(c.id)
    && (c.html == null || typeof c.html === 'string')).slice(0, 20);
  if (!objects.length && !cards.length) return null;
  const assets = {};
  for (const [k, v] of Object.entries(it.assets && typeof it.assets === 'object' ? it.assets : {})) {
    if (typeof v === 'string' && v.startsWith('data:image/')) assets[k] = v;
  }
  const out = { id: it.id, name: cleanName(it.name), at: isNum(it.at) ? it.at : 0, w: it.w, h: it.h, objects, assets };
  if (cards.length) out.cards = cards;
  return out;
}

/** Đọc thư viện từ chuỗi đã lưu (localStorage). Hỏng → []. */
export function parseStore(text) {
  try {
    const v = JSON.parse(text || '[]');
    return Array.isArray(v) ? v.map(validItem).filter(Boolean).slice(0, MAX_ITEMS) : [];
  } catch { return []; }
}

/** Nội dung tệp .json để chia sẻ cho đồng nghiệp. */
export function exportText(items, now = new Date()) {
  return JSON.stringify({ app: 'BangDayHocAI', kind: FILE_KIND, ver: 1, saved: now.toISOString(), items });
}

/**
 * Gộp tệp nhập vào thư viện: bỏ hình hỏng, hình đã có (cùng id). Trả { items (mới), added, skipped, error }.
 * error: 'json' (không đọc được), 'kind' (không phải tệp thư viện).
 */
export function mergeImport(items, text) {
  let d;
  try { d = JSON.parse(text); } catch { return { items, added: 0, skipped: 0, error: 'json' }; }
  const list = Array.isArray(d) ? d : d && d.kind === FILE_KIND && Array.isArray(d.items) ? d.items : null;
  if (!list) return { items, added: 0, skipped: 0, error: 'kind' };
  const have = new Set(items.map((it) => it.id));
  const out = items.slice();
  let added = 0, skipped = 0;
  for (const raw of list) {
    const it = validItem(raw);
    if (!it || have.has(it.id) || out.length >= MAX_ITEMS) { skipped++; continue; }
    have.add(it.id);
    out.push(it);
    added++;
  }
  return { items: out, added, skipped, error: null };
}

/** Lỗi do bộ nhớ trình duyệt đầy (mỗi trình duyệt đặt tên khác nhau). */
export const isQuotaError = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED'
  || e.code === 22 || e.code === 1014);
