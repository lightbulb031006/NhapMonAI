// Chạy: node --test tests/js/gif.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { GifEncoder, composeFrame, lzwDecode, lzwEncode, readGif } from '../../boards/static/boards/js/gif.js';

// Khung RGBA w×h: nền trắng, một hình chữ nhật màu `col` tại (x, y, rw, rh), thêm một đường chéo xám nhạt.
function frame(w, h, { x = 2, y = 2, rw = 5, rh = 3, col = [224, 49, 49] } = {}) {
  const d = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const p = (j * w + i) * 4;
    if (i >= x && i < x + rw && j >= y && j < y + rh) d.set([...col, 255], p);
    else if (i === j) d.set([180, 190, 200, 255], p);
  }
  return d;
}
const lzwData = (enc) => {
  // bỏ byte cỡ mã đầu + nối các khối con
  const parts = [];
  let p = 1;
  while (enc[p]) { parts.push(...enc.subarray(p + 1, p + 1 + enc[p])); p += 1 + enc[p]; }
  return Uint8Array.from(parts);
};

test('LZW: mã hóa rồi giải mã lại đúng (dữ liệu dài, đủ 12 bit, có xóa bảng)', () => {
  let s = 12345;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const [n, colors] of [[1, 2], [7, 3], [5000, 4], [60000, 256], [200000, 16]]) {
    const idx = new Uint8Array(n);
    for (let i = 0; i < n; i++) idx[i] = rnd() < 0.7 && i ? idx[i - 1] : Math.floor(rnd() * colors);
    const enc = lzwEncode(idx);
    assert.equal(enc[0], 8);
    assert.equal(enc[enc.length - 1], 0);
    assert.deepEqual(lzwDecode(lzwData(enc), 8, n), idx, `n=${n}`);
  }
  // Ảnh một màu rất dài: nén mạnh.
  const flat = new Uint8Array(100000).fill(3);
  assert.ok(lzwEncode(flat).length < 2000);
  assert.deepEqual(lzwDecode(lzwData(lzwEncode(flat)), 8, flat.length), flat);
});

test('GIF: header, kích thước, lặp vô hạn, giải mã lại khung đầu đúng màu', () => {
  const w = 16, h = 10;
  const enc = new GifEncoder(w, h);
  const f0 = frame(w, h);
  assert.equal(enc.addFrame(f0, 0), true);
  enc.addFrame(frame(w, h, { x: 6 }), 100);
  const gif = enc.finish(300);
  assert.equal(String.fromCharCode(...gif.subarray(0, 6)), 'GIF89a');
  assert.equal(gif[gif.length - 1], 0x3b);
  const g = readGif(gif);
  assert.equal(g.width, w);
  assert.equal(g.height, h);
  assert.equal(g.loop, 0);
  assert.equal(g.palette.length, 256);
  assert.equal(g.frames.length, 2);
  // Khung đầu phủ cả ảnh; giải mã ra đúng màu từng điểm ảnh (màu phẳng → khớp tuyệt đối).
  assert.deepEqual([g.frames[0].x, g.frames[0].y, g.frames[0].w, g.frames[0].h], [0, 0, w, h]);
  const rgba = composeFrame(g, 0);
  for (let p = 0; p < w * h; p++) {
    for (let c = 0; c < 3; c++) assert.equal(rgba[p * 4 + c], f0[p * 4 + c], `điểm ${p}`);
  }
  // Khung 2 chỉ ghi vùng đổi; ghép lại đúng ảnh thứ hai.
  const f1 = frame(w, h, { x: 6 });
  assert.ok(g.frames[1].w < w);
  const rgba1 = composeFrame(g, 1);
  for (let p = 0; p < w * h; p++) for (let c = 0; c < 3; c++) assert.equal(rgba1[p * 4 + c], f1[p * 4 + c]);
  // Thời gian: 100 ms rồi 200 ms (phần trăm giây).
  assert.deepEqual(g.frames.map((f) => f.delay), [10, 20]);
});

test('bỏ khung trùng: cộng dồn thời gian vào khung trước', () => {
  const enc = new GifEncoder(8, 8);
  const a = frame(8, 8), b = frame(8, 8, { x: 1, y: 1 });
  enc.addFrame(a, 0);
  assert.equal(enc.addFrame(frame(8, 8), 80), false);
  assert.equal(enc.addFrame(frame(8, 8), 160), false);
  assert.equal(enc.addFrame(b, 240), true);
  assert.equal(enc.frameCount, 2);
  const g = readGif(enc.finish(1000));
  assert.deepEqual(g.frames.map((f) => f.delay), [24, 76]);
});

test('thời gian làm tròn dồn, không dưới 2 phần trăm giây', () => {
  const enc = new GifEncoder(4, 4);
  for (let i = 0; i < 30; i++) enc.addFrame(frame(4, 4, { x: i % 3, y: 0, rw: 1, rh: 1 + (i % 2) }), i * 33.4);
  const d = enc.delays(30 * 33.4);
  assert.ok(d.every((v) => v >= 2));
  // Tổng ≈ thời lượng thật (sai tối đa vài phần trăm giây).
  assert.ok(Math.abs(d.reduce((s, v) => s + v, 0) - 100) <= 3);
});

test('nhiều màu (dải chuyển màu): bảng màu không quá 256, màu giải mã gần màu gốc', () => {
  const w = 64, h = 48;
  const d = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d.set([i * 4, j * 5, (i + j) * 2, 255], (j * w + i) * 4);
  const enc = new GifEncoder(w, h);
  enc.addFrame(d, 0);
  const g = readGif(enc.finish(100));
  assert.ok(enc.pal.length <= 256);
  const out = composeFrame(g, 0);
  let worst = 0;
  for (let p = 0; p < w * h * 4; p += 4) worst = Math.max(worst, ...[0, 1, 2].map((c) => Math.abs(out[p + c] - d[p + c])));
  assert.ok(worst <= 48, `lệch màu lớn nhất ${worst}`);
  // Màu mới xuất hiện ở khung sau (xanh lá đậm) vẫn được thêm vào bảng màu còn chỗ.
  const enc2 = new GifEncoder(8, 8);
  enc2.addFrame(frame(8, 8), 0);
  const n0 = enc2.pal.length;
  enc2.addFrame(frame(8, 8, { col: [47, 158, 68] }), 100);
  assert.ok(enc2.pal.length > n0);
  const g2 = readGif(enc2.finish(200));
  const px = composeFrame(g2, 1);
  const at = (2 * 8 + 3) * 4;
  assert.deepEqual([...px.subarray(at, at + 3)], [47, 158, 68]);
});

test('sai kích thước khung → báo lỗi; tệp không phải GIF → báo lỗi', () => {
  const enc = new GifEncoder(10, 10);
  assert.throws(() => enc.addFrame(new Uint8ClampedArray(16), 0), /kích thước/);
  assert.throws(() => readGif(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])), /GIF/);
  // Chưa có khung nào: vẫn ra tệp GIF hợp lệ (không khung ảnh).
  const g = readGif(new GifEncoder(3, 3).finish(0));
  assert.equal(g.frames.length, 0);
});
