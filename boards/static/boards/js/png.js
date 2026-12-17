// Ảnh PNG mang dữ liệu hình: ghi/đọc khối tEXt, khối pHYs (độ phân giải để Word chèn đúng cỡ), CRC.
// Không phụ thuộc DOM (chạy được trong Node để kiểm thử).
// Chuyển từ HinhHocTHCS (tác giả cho phép): crc32/pngDpi (xuất hình, dòng 1112–1192), pngPut/pngGet (khối hinhsuajs).
import { validCard, validObject } from './mylib.js';

export const PNG_KEY = 'BangDayHocAI'; // từ khóa của khối tEXt chứa dữ liệu hình
export const PX_PER_CM = 40; // trên bảng: 40 px = 1 cm
// Mã HTML thí nghiệm kèm trong ảnh (S5) — bằng trần MAX_SIM_HTML của server (ai/schema.py); lớn hơn thì không kèm.
export const SIM_HTML_MAX = 120000;
const SIG = [137, 80, 78, 71, 13, 10, 26, 10];

let CRC_T = null;
export function crc32(u8, start = 0, end = u8.length) {
  if (!CRC_T) {
    CRC_T = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_T[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const bytesOf = (png) => (png instanceof Uint8Array ? png : new Uint8Array(png));
export function isPng(png) {
  const u = bytesOf(png);
  return u.length >= 33 && SIG.every((b, i) => u[i] === b);
}

// Danh sách khối: { type, start (vị trí đầu khối), len (độ dài dữ liệu), data }.
export function pngChunks(png) {
  const u = bytesOf(png);
  if (!isPng(u)) throw new Error('Không phải ảnh PNG');
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const out = [];
  let p = 8;
  while (p + 12 <= u.length) {
    const len = dv.getUint32(p);
    const type = String.fromCharCode(u[p + 4], u[p + 5], u[p + 6], u[p + 7]);
    if (p + 12 + len > u.length) break; // tệp bị cắt cụt
    out.push({ type, start: p, len, data: u.subarray(p + 8, p + 8 + len) });
    p += 12 + len;
    if (type === 'IEND') break;
  }
  return out;
}

// Một khối hoàn chỉnh: độ dài + kiểu + dữ liệu + CRC (tính trên kiểu + dữ liệu).
export function makeChunk(type, data) {
  const ch = new Uint8Array(12 + data.length);
  const dv = new DataView(ch.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) ch[4 + i] = type.charCodeAt(i);
  ch.set(data, 8);
  dv.setUint32(8 + data.length, crc32(ch, 4, 8 + data.length));
  return ch;
}

// Ghép lại PNG: bỏ các khối `drop(c)` trả true, chèn `add` (mảng khối) ngay sau khối `after` (kiểu) hoặc trước IEND.
function rebuild(png, { drop = () => false, add = [], after = null }) {
  const u = bytesOf(png);
  const chunks = pngChunks(u);
  if (!chunks.some((c) => c.type === 'IEND')) throw new Error('PNG thiếu khối IEND');
  const parts = [u.subarray(0, 8)];
  for (const c of chunks) {
    if (!after && c.type === 'IEND') parts.push(...add);
    if (!drop(c)) parts.push(u.subarray(c.start, c.start + 12 + c.len));
    if (after && c.type === after) parts.push(...add);
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// tEXt chỉ chứa Latin-1: chữ có dấu phải mã hóa trước (xem asciiJson).
const latin1 = (s) => {
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c > 255) throw new Error('Khối tEXt chỉ nhận chữ Latin-1');
    u[i] = c;
  }
  return u;
};
const fromLatin1 = (u) => {
  let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
  return s;
};

// Thêm (hoặc thay) khối tEXt `key` → PNG mới. Đặt trước IEND như HinhHocTHCS.
export function addText(png, key, text) {
  if (!/^[\x20-\x7e]{1,79}$/.test(key)) throw new Error('Từ khóa tEXt không hợp lệ');
  const body = latin1(`${key}\0${text}`);
  const same = (c) => c.type === 'tEXt' && keyOf(c.data) === key;
  return rebuild(png, { drop: same, add: [makeChunk('tEXt', body)] });
}
const keyOf = (data) => {
  const z = data.indexOf(0);
  return z > 0 ? fromLatin1(data.subarray(0, z)) : null;
};
export function readText(png, key) {
  if (!isPng(png)) return null;
  for (const c of pngChunks(png)) {
    if (c.type !== 'tEXt' || keyOf(c.data) !== key) continue;
    return fromLatin1(c.data.subarray(c.data.indexOf(0) + 1));
  }
  return null;
}

// pHYs: số điểm ảnh trên mét (đơn vị 1 = mét) → Word/PowerPoint chèn đúng kích thước thật.
export function setDpi(png, ppm) {
  const d = new Uint8Array(9);
  const dv = new DataView(d.buffer);
  dv.setUint32(0, ppm);
  dv.setUint32(4, ppm);
  d[8] = 1;
  return rebuild(png, { drop: (c) => c.type === 'pHYs', add: [makeChunk('pHYs', d)], after: 'IHDR' });
}
export function readDpi(png) {
  const c = pngChunks(png).find((k) => k.type === 'pHYs');
  if (!c || c.len !== 9) return null;
  const dv = new DataView(c.data.buffer, c.data.byteOffset, 9);
  return { x: dv.getUint32(0), y: dv.getUint32(4), unit: c.data[8] };
}
// Ảnh xuất phóng `scale` lần: 1 cm (40 px trên bảng) = 40·scale điểm ảnh.
export const pxPerMeter = (scale, pxPerCm = PX_PER_CM) => Math.round(pxPerCm * scale * 100);
// Kích thước ảnh (đọc từ IHDR).
export function pngSize(png) {
  const c = pngChunks(png)[0];
  if (!c || c.type !== 'IHDR') return null;
  const dv = new DataView(c.data.buffer, c.data.byteOffset, 8);
  return { w: dv.getUint32(0), h: dv.getUint32(4) };
}

// ---- base64 / data URL (atob, btoa có cả trong trình duyệt lẫn Node) ----
export function toBase64(u8) {
  return btoa(fromLatin1(u8));
}
export function fromBase64(b64) {
  const s = atob(b64.replace(/\s+/g, ''));
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
export function dataUrlBytes(url) {
  const m = /^data:image\/png;base64,([\s\S]*)$/i.exec(url || '');
  return m ? fromBase64(m[1]) : null;
}
// Ảnh PNG dạng data URL trong đoạn HTML (bộ nhớ tạm của trình duyệt: Chrome mã hóa lại ảnh PNG khi chép,
// làm mất tEXt — nhưng bản HTML giữ nguyên ảnh gốc).
export function htmlPngUrls(html) {
  const out = [];
  const re = /<img\b[^>]*?\bsrc\s*=\s*(["'])(data:image\/png;base64,[^"']+)\1/gi;
  let m;
  while ((m = re.exec(html || ''))) out.push(m[2].replace(/&#43;/g, '+').replace(/&#x2b;/gi, '+'));
  return out;
}

// ---- dữ liệu hình kèm ảnh ----
// JSON chỉ còn ký tự ASCII (chữ có dấu → \uXXXX): hợp lệ cho tEXt, JSON.parse vẫn đọc lại đúng.
export const asciiJson = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));
// Thẻ trên bảng: khối 3D (có state) hay thí nghiệm.
export const cardKind = (c) => (isObj(c?.state) ? 'solid' : 'sim');

// Đóng gói các đối tượng đang chọn. `resolveEnd(seg, w)` → {x,y}, `segLabel(seg, w)` → tên đầu mút (để đầu mút đoạn
// gắn vào hình KHÔNG được chọn thành điểm tự do, như khi xóa hình đó). Ảnh mang theo dữ liệu ảnh (assets).
export function packBoardData({ objects = [], cards = [], assets = {}, box }, { resolveEnd, segLabel } = {}) {
  const ids = new Set(objects.map((o) => o.id));
  const objs = objects.map((o) => {
    const c = clone(o);
    delete c.readToken;
    if (c.read?.status === 'pending') delete c.read;
    if (c.type === 'segment') {
      for (const w of ['a', 'b']) {
        const r = c[w];
        if (!r || r.ref === 'free' || ids.has(r.obj)) continue;
        const p = resolveEnd ? resolveEnd(o, w) : r.fallback || { x: 0, y: 0 };
        const lbl = segLabel ? segLabel(o, w) : null;
        c[w] = { ref: 'free', x: p.x, y: p.y };
        if (Array.isArray(c.labels) && lbl) c.labels[w === 'a' ? 0 : 1] = lbl;
        if (c.edgeEnd === w) delete c.edgeEnd;
      }
    }
    if (c.curve?.plot && !ids.has(c.curve.plot)) delete c.curve;
    if (c.type === 'plot' && Array.isArray(c.curves)) for (const k of c.curves) if (k.writing && !ids.has(k.writing)) delete k.writing;
    return c;
  });
  const used = new Set(objs.filter((o) => o.type === 'image').map((o) => o.asset));
  const as = Object.fromEntries(Object.entries(assets).filter(([k, v]) => used.has(k) && typeof v === 'string'));
  // Thí nghiệm mang theo mã HTML (`html` do main.js gắn vào) để mở lại không phải gọi AI viết lại; quá lớn thì bỏ.
  const cs = clone(cards).map((c) => {
    if (cardKind(c) !== 'sim' || !isSimHtml(c.html)) delete c.html;
    return c;
  });
  return { app: PNG_KEY, v: 1, box: box ? { x: box.x, y: box.y, w: box.w, h: box.h } : null, objects: objs, cards: cs, assets: as };
}
const isSimHtml = (h) => typeof h === 'string' && h.length > 0 && h.length <= SIM_HTML_MAX;

// Đọc lại dữ liệu từ tEXt; sai định dạng → null.
export function parseBoardData(text) {
  if (typeof text !== 'string' || !text) return null;
  let d;
  try { d = JSON.parse(text); } catch { return null; }
  if (!isObj(d) || d.app !== PNG_KEY || typeof d.v !== 'number' || d.v > 1) return null;
  // Ảnh có thể bị sửa tay / hỏng: chỉ nhận đối tượng, thẻ đủ trường để vẽ (S5) — lọt vào bảng thì lỗi mỗi khung hình
  // và bảng tự lưu luôn bản hỏng.
  const seen = new Set();
  const once = (x) => !seen.has(x.id) && seen.add(x.id);
  const objects = Array.isArray(d.objects) ? d.objects.filter((o) => validObject(o) && once(o)) : [];
  const cards = Array.isArray(d.cards) ? d.cards.filter((c) => validCard(c) && once(c)) : [];
  for (const c of cards) if (cardKind(c) !== 'sim' || !isSimHtml(c.html)) delete c.html;
  if (!objects.length && !cards.length) return null;
  const assets = isObj(d.assets) ? Object.fromEntries(Object.entries(d.assets).filter(([, v]) => typeof v === 'string' && v.startsWith('data:image/'))) : {};
  const b = d.box;
  const box = isObj(b) && [b.x, b.y, b.w, b.h].every(Number.isFinite) ? { x: b.x, y: b.y, w: b.w, h: b.h } : null;
  return { objects, cards, assets, box };
}
export const boardDataOfPng = (png) => (isPng(png) ? parseBoardData(readText(png, PNG_KEY)) : null);

// Dấu vân của ảnh (S5): nhận ra ảnh vừa chép khi trình duyệt đã mã hóa lại (mất tEXt) — thay vì chỉ so kích thước.
// Lấy `n` hàng cách đều (ảnh ×4 cao ~4000 px → cứ ~8 px một hàng, tức 2 px trên bảng), cả chiều ngang: alpha mọi điểm
// + màu các điểm đục (alpha 255). Điểm bán trong suốt bỏ màu vì mã hóa lại kiểu nhân trước alpha làm lệch màu chút ít.
// `rowAt(y)` → RGBA của hàng y. Trả chuỗi (FNV-1a 32 bit + cỡ).
export function pixelPrint(w, h, rowAt, n = 512) {
  let x = 0x811c9dc5;
  const mix = (v) => { x ^= v; x = Math.imul(x, 0x01000193) >>> 0; };
  const rows = Math.min(n, h);
  for (let i = 0; i < rows; i++) {
    const r = rowAt(Math.floor(((i + 0.5) * h) / rows));
    for (let k = 0; k + 3 < r.length && k < w * 4; k += 4) {
      const a = r[k + 3];
      mix(a);
      if (a === 255) { mix(r[k]); mix(r[k + 1]); mix(r[k + 2]); }
    }
  }
  return `${w}x${h}:${x.toString(16)}`;
}

// Đặt id mới cho mọi đối tượng (và ảnh, nhóm), sửa các chỗ trỏ tới nhau. `newId(kind)`: kind = 'obj' | 'image' |
// 'asset' | 'solid' | 'sim' | 'group'. Trả bản sao, không sửa dữ liệu vào.
export function reidBoardData(data, newId) {
  const d = clone(data);
  const map = new Map(), assets = new Map(), groups = new Map();
  for (const o of d.objects) map.set(o.id, newId(o.type === 'image' ? 'image' : 'obj'));
  const grp = (g) => {
    if (!groups.has(g)) groups.set(g, newId('group'));
    return groups.get(g);
  };
  for (const o of d.objects) {
    o.id = map.get(o.id);
    if (o.group != null) o.group = grp(o.group);
    if (o.type === 'segment') {
      for (const w of ['a', 'b']) if (o[w] && o[w].ref !== 'free' && o[w].obj != null) o[w].obj = map.get(o[w].obj) ?? o[w].obj;
    }
    if (o.curve?.plot) o.curve.plot = map.get(o.curve.plot) ?? o.curve.plot;
    if (o.type === 'plot' && Array.isArray(o.curves)) for (const k of o.curves) if (k.writing) k.writing = map.get(k.writing) ?? k.writing;
    if (o.type === 'image' && o.asset) {
      if (!assets.has(o.asset)) assets.set(o.asset, newId('asset'));
      o.asset = assets.get(o.asset);
    }
  }
  for (const c of d.cards) {
    c.id = newId(cardKind(c));
    if (c.group != null) c.group = grp(c.group);
  }
  d.assets = Object.fromEntries([...assets].filter(([old]) => d.assets[old]).map(([old, nu]) => [nu, d.assets[old]]));
  return d;
}

// Độ lệch để đặt khung `box` (tọa độ bảng cũ) sao cho tâm khung trùng `at`; không có `at` thì đặt góc trên trái ở `corner`.
export function placeOffset(box, { at, corner } = {}) {
  if (!box) return { x: 0, y: 0 };
  if (at) return { x: at.x - (box.x + box.w / 2), y: at.y - (box.y + box.h / 2) };
  if (corner) return { x: corner.x - box.x, y: corner.y - box.y };
  return { x: 0, y: 0 };
}
