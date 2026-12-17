// Bộ mã hóa ảnh động GIF (GIF89a) tự viết: bảng màu, LZW, bỏ khung trùng (cộng dồn thời gian), chỉ ghi vùng đổi.
// Không phụ thuộc DOM (chạy được trong Node để kiểm thử). Có kèm bộ đọc GIF tối giản để kiểm tra lại.
// Chuyển từ HinhHocTHCS (tác giả cho phép): gifPalette, gifLZW, GifW (dòng 4636–4711). Khác bản gốc: ghi hình
// TRỰC TIẾP từ màn hình (không biết trước mọi khung) nên bảng màu lớn dần: khung đầu chọn màu theo tần suất,
// màu mới xuất hiện sau được thêm vào chỗ còn trống; thời gian mỗi khung tính theo mốc thời gian lúc chụp.

const MAX_COLORS = 256;
const SEED_COLORS = 216; // khung đầu dùng tối đa chừng này màu, chừa chỗ cho màu xuất hiện sau
const NEAR = 2 * 6 * 6 + 4 * 6 * 6 + 3 * 6 * 6; // hai màu "gần như nhau" (lệch ~6 mỗi kênh, có trọng số mắt người)
const key15 = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
const dist2 = (c, r, g, b) => {
  const dr = c[0] - r, dg = c[1] - g, db = c[2] - b;
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
};

// ---- LZW (mã có độ dài thay đổi, tối đa 12 bit) ----
// Trả: [cỡ mã tối thiểu, các khối con ≤ 255 byte…, 0]. `tables` dùng lại giữa các khung cho đỡ cấp phát.
export function lzwEncode(idx, minCode = 8, tables = null) {
  const CLR = 1 << minCode, EOI = CLR + 1;
  const T = tables || newTables();
  T.gen++;
  if (T.gen > 0x7ffffff0) { T.stp.fill(0); T.gen = 1; }
  const { tbl, stp } = T;
  let gen = T.gen, next = EOI + 1, size = minCode + 1, cur = 0, sh = 0;
  const bytes = [];
  const put = (c) => {
    cur |= c << sh;
    sh += size;
    while (sh >= 8) { bytes.push(cur & 255); cur >>>= 8; sh -= 8; }
  };
  put(CLR);
  if (!idx.length) { put(EOI); if (sh > 0) bytes.push(cur & 255); return blocks(minCode, bytes); }
  let ib = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i], key = (ib << 8) | k;
    if (stp[key] === gen) { ib = tbl[key]; continue; }
    put(ib);
    if (next === 4096) {
      put(CLR);
      next = EOI + 1;
      size = minCode + 1;
      gen = ++T.gen;
    } else {
      if (next >= 1 << size) size++;
      tbl[key] = next++;
      stp[key] = gen;
    }
    ib = k;
  }
  put(ib);
  put(EOI);
  if (sh > 0) bytes.push(cur & 255);
  return blocks(minCode, bytes);
}
export const newTables = () => ({ tbl: new Int16Array(1 << 20), stp: new Int32Array(1 << 20), gen: 0 });
function blocks(minCode, bytes) {
  const n = Math.ceil(bytes.length / 255);
  const out = new Uint8Array(1 + bytes.length + n + 1);
  out[0] = minCode;
  let o = 1;
  for (let i = 0; i < bytes.length; i += 255) {
    const m = Math.min(255, bytes.length - i);
    out[o++] = m;
    for (let j = 0; j < m; j++) out[o++] = bytes[i + j];
  }
  out[o] = 0;
  return out;
}

// Giải mã LZW (dữ liệu đã nối các khối con) → mảng chỉ số màu (tối đa `count` phần tử).
export function lzwDecode(data, minCode, count) {
  const CLR = 1 << minCode, EOI = CLR + 1;
  const prefix = new Int16Array(4096), suffix = new Uint8Array(4096), first = new Uint8Array(4096), len = new Uint16Array(4096);
  for (let i = 0; i < CLR; i++) { prefix[i] = -1; suffix[i] = i; first[i] = i; len[i] = 1; }
  const out = new Uint8Array(count);
  let o = 0, size = minCode + 1, next = EOI + 1, prev = -1, bit = 0;
  const total = data.length * 8;
  const emit = (code) => {
    const L = len[code];
    let p = o + L - 1, c = code;
    while (c >= 0 && p >= o) { if (p < count) out[p] = suffix[c]; c = prefix[c]; p--; }
    o += L;
  };
  while (bit + size <= total && o < count) {
    let code = 0;
    for (let i = 0; i < size; i++, bit++) code |= ((data[bit >> 3] >> (bit & 7)) & 1) << i;
    if (code === CLR) { size = minCode + 1; next = EOI + 1; prev = -1; continue; }
    if (code === EOI) break;
    if (prev < 0) { emit(code); prev = code; continue; }
    if (code > next) throw new Error('Mã LZW hỏng');
    if (next < 4096) {
      const base = code < next ? code : prev;
      prefix[next] = prev;
      suffix[next] = first[base];
      first[next] = first[prev];
      len[next] = len[prev] + 1;
      next++;
      if (next === 1 << size && size < 12) size++;
    }
    emit(code);
    prev = code;
  }
  return out;
}

// ---- Bộ mã hóa nhiều khung ----
export class GifEncoder {
  constructor(width, height, { loop = 0 } = {}) {
    this.w = Math.max(1, Math.round(width));
    this.h = Math.max(1, Math.round(height));
    this.loop = loop;
    this.pal = []; // [[r,g,b]…] chỉ thêm, không đổi thứ tự → chỉ số cũ vẫn đúng
    this.lut = new Int16Array(32768).fill(-1); // màu (15 bit) → chỉ số
    this.frames = []; // { x, y, w, h, t, data }
    this.prev = null;
    this.tables = newTables();
  }

  get frameCount() { return this.frames.length; }

  // Màu gần nhất trong bảng; còn chỗ và chưa có màu đủ gần → thêm màu này.
  colorIndex(r, g, b) {
    let bi = -1, bd = Infinity;
    for (let i = 0; i < this.pal.length; i++) {
      const d = dist2(this.pal[i], r, g, b);
      if (d < bd) { bd = d; bi = i; }
    }
    if ((bi < 0 || bd > NEAR) && this.pal.length < MAX_COLORS) {
      this.pal.push([r, g, b]);
      return this.pal.length - 1;
    }
    return bi;
  }

  // Khung đầu: ít màu (hình vẽ nét) → lấy đúng từng màu theo tần suất; nhiều màu (ảnh, dải màu) → giữ đúng vài màu
  // nhiều nhất (nền, nét chính) rồi chia phần còn lại bằng "cắt trung vị" (median cut).
  seed(rgba) {
    const H = new Uint32Array(32768), R = new Float64Array(32768), G = new Float64Array(32768), B = new Float64Array(32768);
    for (let j = 0; j < rgba.length; j += 4) {
      const k = key15(rgba[j], rgba[j + 1], rgba[j + 2]);
      H[k]++; R[k] += rgba[j]; G[k] += rgba[j + 1]; B[k] += rgba[j + 2];
    }
    const keys = [];
    for (let k = 0; k < 32768; k++) if (H[k]) keys.push(k);
    keys.sort((a, b) => H[b] - H[a]);
    const avg = (k) => [Math.round(R[k] / H[k]), Math.round(G[k] / H[k]), Math.round(B[k] / H[k])];
    const add = (c) => { if (!this.pal.some((p) => dist2(p, c[0], c[1], c[2]) <= NEAR)) this.pal.push(c); };
    if (keys.length <= SEED_COLORS) { keys.forEach((k) => add(avg(k))); return; }
    keys.slice(0, 16).forEach((k) => add(avg(k)));
    const rest = keys.slice(16).map((k) => ({ n: H[k], c: avg(k) }));
    const boxes = [rest];
    const span = (bx) => {
      let best = 0, ch = 0;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const e of bx) { if (e.c[c] < lo) lo = e.c[c]; if (e.c[c] > hi) hi = e.c[c]; }
        if (hi - lo > best) { best = hi - lo; ch = c; }
      }
      return { best, ch };
    };
    while (boxes.length + this.pal.length < SEED_COLORS) {
      // Tách hộp "to" nhất (độ trải × số điểm ảnh) theo kênh trải rộng nhất, tại trung vị có trọng số.
      let bi = -1, score = 0, sp = null;
      boxes.forEach((bx, i) => {
        if (bx.length < 2) return;
        const s = span(bx), n = bx.reduce((t, e) => t + e.n, 0), sc = s.best * Math.sqrt(n);
        if (sc > score) { score = sc; bi = i; sp = s; }
      });
      if (bi < 0) break;
      const bx = boxes[bi].sort((a, b) => a.c[sp.ch] - b.c[sp.ch]);
      const half = bx.reduce((t, e) => t + e.n, 0) / 2;
      let acc = 0, cut = 1;
      for (; cut < bx.length - 1; cut++) { acc += bx[cut - 1].n; if (acc >= half) break; }
      boxes.splice(bi, 1, bx.slice(0, cut), bx.slice(cut));
    }
    for (const bx of boxes) {
      const n = bx.reduce((t, e) => t + e.n, 0);
      if (!n) continue;
      add([0, 1, 2].map((c) => Math.round(bx.reduce((t, e) => t + e.c[c] * e.n, 0) / n)));
    }
  }

  indexFrame(rgba) {
    const n = this.w * this.h, idx = new Uint8Array(n), lut = this.lut;
    for (let p = 0, j = 0; p < n; p++, j += 4) {
      const r = rgba[j], g = rgba[j + 1], b = rgba[j + 2], k = key15(r, g, b);
      let v = lut[k];
      if (v < 0) { v = this.colorIndex(r, g, b); lut[k] = v; }
      idx[p] = v;
    }
    return idx;
  }

  /**
   * Thêm khung (RGBA w×h, coi như không trong suốt) chụp ở mốc `tMs` (tính từ lúc bắt đầu ghi).
   * Khung giống hệt khung trước thì bỏ (khung trước hiện lâu hơn). Trả true nếu là khung mới.
   */
  addFrame(rgba, tMs) {
    if (rgba.length < this.w * this.h * 4) throw new Error('Khung ảnh sai kích thước');
    if (!this.pal.length) this.seed(rgba);
    const idx = this.indexFrame(rgba), prev = this.prev, w = this.w, h = this.h;
    let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
    if (prev) {
      x0 = w; y0 = h; x1 = -1; y1 = -1;
      for (let y = 0; y < h; y++) {
        const r = y * w;
        for (let x = 0; x < w; x++) {
          if (idx[r + x] === prev[r + x]) continue;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
      if (x1 < 0) return false; // giống hệt khung trước: cộng dồn thời gian
    }
    const fw = x1 - x0 + 1, fh = y1 - y0 + 1;
    const sub = new Uint8Array(fw * fh);
    for (let y = 0; y < fh; y++) sub.set(idx.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + fw), y * fw);
    this.frames.push({ x: x0, y: y0, w: fw, h: fh, t: Math.max(0, tMs), data: lzwEncode(sub, 8, this.tables) });
    this.prev = idx;
    return true;
  }

  // Thời gian hiện mỗi khung (phần trăm giây, ≥ 2 vì trình duyệt coi 0–1 là "nhanh nhất"), làm tròn dồn
  // để tổng thời gian không lệch dần.
  delays(endMs) {
    const f = this.frames, out = [];
    let shown = 0; // phần trăm giây đã dùng
    for (let i = 0; i < f.length; i++) {
      const end = i + 1 < f.length ? f[i + 1].t : endMs != null ? Math.max(endMs, f[i].t + 20) : f[i].t + 100;
      const until = Math.round(end / 10);
      const d = Math.max(2, Math.min(65535, until - shown));
      out.push(d);
      shown += d;
    }
    return out;
  }

  // Ghép tệp GIF. `endMs`: mốc kết thúc (khung cuối hiện tới lúc đó).
  finish(endMs) {
    const pal = this.pal.length ? this.pal : [[255, 255, 255]];
    const delays = this.delays(endMs);
    const head = [];
    const s = (t) => { for (let i = 0; i < t.length; i++) head.push(t.charCodeAt(i)); };
    const u16 = (v) => head.push(v & 255, (v >> 8) & 255);
    s('GIF89a');
    u16(this.w); u16(this.h);
    head.push(0xf7, 0, 0); // có bảng màu chung 256 màu, 8 bit/kênh
    for (let i = 0; i < 256; i++) { const c = pal[i] || [0, 0, 0]; head.push(c[0], c[1], c[2]); }
    head.push(0x21, 0xff, 11); s('NETSCAPE2.0'); head.push(3, 1, this.loop & 255, (this.loop >> 8) & 255, 0);
    const parts = [Uint8Array.from(head)];
    this.frames.forEach((f, i) => {
      const d = delays[i];
      // Điều khiển đồ họa: giữ khung trước (disposal 1), thời gian hiện; rồi mô tả ảnh (vùng đổi) + dữ liệu LZW.
      parts.push(Uint8Array.from([0x21, 0xf9, 4, 4, d & 255, d >> 8, 0, 0,
        0x2c, f.x & 255, f.x >> 8, f.y & 255, f.y >> 8, f.w & 255, f.w >> 8, f.h & 255, f.h >> 8, 0]), f.data);
    });
    parts.push(Uint8Array.from([0x3b]));
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
}

// ---- Đọc GIF (tối giản: đủ để kiểm tra tệp mình ghi) ----
export function readGif(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const sig = String.fromCharCode(...u.subarray(0, 6));
  if (sig !== 'GIF89a' && sig !== 'GIF87a') throw new Error('Không phải tệp GIF');
  const r16 = (p) => u[p] | (u[p + 1] << 8);
  const width = r16(6), height = r16(8), flags = u[10];
  let p = 13, palette = null, loop = null, delay = 0;
  const readPal = (fl) => {
    const n = 2 << (fl & 7), pal = [];
    for (let i = 0; i < n; i++) pal.push([u[p + 3 * i], u[p + 3 * i + 1], u[p + 3 * i + 2]]);
    p += 3 * n;
    return pal;
  };
  if (flags & 0x80) palette = readPal(flags);
  const subBlocks = () => {
    const parts = [];
    while (u[p]) { parts.push(u.subarray(p + 1, p + 1 + u[p])); p += 1 + u[p]; }
    p++;
    const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
    let o = 0;
    for (const x of parts) { out.set(x, o); o += x.length; }
    return out;
  };
  const frames = [];
  while (p < u.length) {
    const b = u[p++];
    if (b === 0x3b) break;
    if (b === 0x21) {
      const label = u[p++];
      const data = subBlocks();
      if (label === 0xf9) delay = data[1] | (data[2] << 8);
      else if (label === 0xff && String.fromCharCode(...data.subarray(0, 11)) === 'NETSCAPE2.0') loop = data[12] | (data[13] << 8);
    } else if (b === 0x2c) {
      const x = r16(p), y = r16(p + 2), w = r16(p + 4), h = r16(p + 6), fl = u[p + 8];
      p += 9;
      const local = fl & 0x80 ? readPal(fl) : null;
      const minCode = u[p++];
      const indices = lzwDecode(subBlocks(), minCode, w * h);
      frames.push({ x, y, w, h, delay, indices, palette: local });
      delay = 0;
    } else throw new Error('Khối GIF lạ');
  }
  return { width, height, palette, loop, frames };
}

// Ảnh RGBA sau khi vẽ lần lượt các khung 0..n (giữ khung trước, như disposal 1) — để kiểm thử.
export function composeFrame(gif, n) {
  const out = new Uint8Array(gif.width * gif.height * 4);
  for (let i = 0; i <= n && i < gif.frames.length; i++) {
    const f = gif.frames[i], pal = f.palette || gif.palette;
    for (let y = 0; y < f.h; y++) {
      for (let x = 0; x < f.w; x++) {
        const c = pal[f.indices[y * f.w + x]], j = ((f.y + y) * gif.width + f.x + x) * 4;
        out[j] = c[0]; out[j + 1] = c[1]; out[j + 2] = c[2]; out[j + 3] = 255;
      }
    }
  }
  return out;
}
