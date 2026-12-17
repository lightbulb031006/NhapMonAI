// Chạy: node --test tests/js/png.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';

import {
  PNG_KEY, addText, asciiJson, boardDataOfPng, cardKind, crc32, dataUrlBytes, htmlPngUrls, isPng, makeChunk,
  packBoardData, parseBoardData, placeOffset, pngChunks, pngSize, pxPerMeter, readDpi, readText, reidBoardData,
  SIM_HTML_MAX, pixelPrint, setDpi, toBase64,
} from '../../boards/static/boards/js/png.js';

// PNG thật nhỏ (w×h, RGBA) dựng bằng zlib của Node để đối chiếu.
function tinyPng(w = 3, h = 2) {
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = new Uint8Array(h * (1 + w * 4));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([x * 80, y * 120, 200, 255], y * (1 + w * 4) + 1 + x * 4);
  const idat = new Uint8Array(zlib.deflateSync(raw));
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), makeChunk('IHDR', ihdr), makeChunk('IDAT', idat), makeChunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
// Mọi khối đều có CRC đúng (tính lại bằng zlib.crc32 nếu Node có, không thì bằng crc32 của mình).
function crcOk(png) {
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return pngChunks(png).every((c) => {
    const want = dv.getUint32(c.start + 8 + c.len);
    const body = png.subarray(c.start + 4, c.start + 8 + c.len);
    return (zlib.crc32 ? zlib.crc32(body) : crc32(body)) >>> 0 === want;
  });
}

test('crc32 khớp giá trị chuẩn', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  assert.equal(crc32(new TextEncoder().encode('IEND')), 0xae426082);
});

test('đọc khối, kích thước; tệp không phải PNG', () => {
  const png = tinyPng(5, 4);
  assert.ok(isPng(png));
  assert.deepEqual(pngChunks(png).map((c) => c.type), ['IHDR', 'IDAT', 'IEND']);
  assert.deepEqual(pngSize(png), { w: 5, h: 4 });
  assert.ok(crcOk(png));
  assert.equal(isPng(new Uint8Array([1, 2, 3])), false);
  assert.equal(readText(new Uint8Array(40), PNG_KEY), null);
  assert.equal(boardDataOfPng(new Uint8Array(40)), null);
});

test('tEXt: ghi, đọc lại, thay khóa cũ, đặt trước IEND, ảnh vẫn giải nén được', () => {
  const png = tinyPng();
  const a = addText(png, PNG_KEY, '{"x":1}');
  assert.equal(readText(a, PNG_KEY), '{"x":1}');
  assert.equal(readText(a, 'Khac'), null);
  const types = pngChunks(a).map((c) => c.type);
  assert.deepEqual(types, ['IHDR', 'IDAT', 'tEXt', 'IEND']);
  assert.ok(crcOk(a));
  const b = addText(addText(a, 'Comment', 'hello'), PNG_KEY, 'moi');
  assert.equal(readText(b, PNG_KEY), 'moi');
  assert.equal(readText(b, 'Comment'), 'hello');
  assert.equal(pngChunks(b).filter((c) => c.type === 'tEXt').length, 2);
  // IDAT giữ nguyên: giải nén ra đúng dữ liệu điểm ảnh ban đầu.
  const idat = (p) => zlib.inflateSync(pngChunks(p).find((c) => c.type === 'IDAT').data);
  assert.deepEqual(idat(b), idat(png));
  assert.throws(() => addText(png, PNG_KEY, 'Tiếng Việt'), /Latin-1/);
});

test('pHYs: đặt ngay sau IHDR, thay giá trị cũ; ×4 → 16000 điểm/mét (1 cm = 40 px)', () => {
  assert.equal(pxPerMeter(4), 16000);
  assert.equal(pxPerMeter(1), 4000);
  const p = setDpi(tinyPng(), pxPerMeter(4));
  assert.deepEqual(pngChunks(p).map((c) => c.type), ['IHDR', 'pHYs', 'IDAT', 'IEND']);
  assert.deepEqual(readDpi(p), { x: 16000, y: 16000, unit: 1 });
  const q = setDpi(addText(p, PNG_KEY, 'a'), 8000);
  assert.deepEqual(readDpi(q), { x: 8000, y: 8000, unit: 1 });
  assert.equal(pngChunks(q).filter((c) => c.type === 'pHYs').length, 1);
  assert.equal(readText(q, PNG_KEY), 'a');
  assert.ok(crcOk(q));
  // 16000 điểm/mét ≈ 406,4 dpi
  assert.ok(Math.abs(16000 * 0.0254 - 406.4) < 1e-9);
});

test('asciiJson: chữ có dấu, emoji đọc lại đúng', () => {
  const v = { t: 'Tam giác ABC vuông tại A — góc 90°', e: '😀' };
  const s = asciiJson(v);
  assert.match(s, /^[\x20-\x7e]*$/);
  assert.deepEqual(JSON.parse(s), v);
});

test('đóng gói → PNG → đọc lại: đầu mút đoạn gắn hình không chọn thành điểm tự do', () => {
  const poly = { id: 'p1', type: 'polygon', pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 80 }], labels: ['A', 'B', 'C'] };
  const seg = { id: 's1', type: 'segment', a: { ref: 'vertex', obj: 'p1', idx: 0 }, b: { ref: 'edge', obj: 'p1', edge: 1, t: 0.5, mode: 'mid' }, labels: [null, 'M'], edgeEnd: 'b' };
  const img = { id: 'im1', type: 'image', asset: 'img1', x: 0, y: 0, w: 10, h: 10 };
  const fig = { id: 'f1', type: 'figure', steps: [{ id: 'A', op: 'point', at: [0, 0] }], view: { x0: 10, y0: 20, k: 40 } };
  const resolveEnd = (s, w) => (w === 'a' ? { x: 0, y: 0 } : { x: 50, y: 40 });
  const segLabel = (s, w) => (w === 'a' ? 'A' : 'M');
  // Chỉ chọn đoạn + ảnh + hình dựng (không chọn tam giác).
  const d = packBoardData({ objects: [seg, img, fig], assets: { img1: 'data:image/png;base64,AAAA', other: 'data:image/png;base64,BBBB' }, box: { x: 1, y: 2, w: 30, h: 40 } },
    { resolveEnd, segLabel });
  assert.deepEqual(d.objects[0].a, { ref: 'free', x: 0, y: 0 });
  assert.deepEqual(d.objects[0].b, { ref: 'free', x: 50, y: 40 });
  assert.deepEqual(d.objects[0].labels, ['A', 'M']);
  assert.equal(d.objects[0].edgeEnd, undefined);
  assert.equal(seg.a.ref, 'vertex'); // không sửa đối tượng gốc
  assert.deepEqual(Object.keys(d.assets), ['img1']);
  const png = addText(tinyPng(), PNG_KEY, asciiJson(d));
  const back = boardDataOfPng(png);
  assert.equal(back.objects.length, 3);
  assert.deepEqual(back.box, { x: 1, y: 2, w: 30, h: 40 });
  assert.deepEqual(back.objects[2], fig);
  // Chọn cả tam giác → đầu mút giữ liên kết.
  const d2 = packBoardData({ objects: [poly, seg] }, { resolveEnd, segLabel });
  assert.equal(d2.objects[1].a.ref, 'vertex');
});

test('parseBoardData: từ chối dữ liệu lạ', () => {
  assert.equal(parseBoardData('không phải json'), null);
  assert.equal(parseBoardData('{"app":"Khac","v":1,"objects":[{"id":"a","type":"ink"}]}'), null);
  assert.equal(parseBoardData('{"app":"BangDayHocAI","v":1,"objects":[]}'), null);
  assert.equal(parseBoardData('{"app":"BangDayHocAI","v":9,"objects":[{"id":"a","type":"ink"}]}'), null);
  const ok = parseBoardData('{"app":"BangDayHocAI","v":1,"objects":[{"id":"a","type":"ink","pts":[]},{"x":1}],"assets":{"k":"javascript:x"}}');
  assert.equal(ok.objects.length, 1);
  assert.deepEqual(ok.assets, {});
  assert.equal(ok.box, null);
});

test('id mới: liên kết đoạn–đa giác, chữ–đồ thị, ảnh, nhóm, thẻ 3D', () => {
  let n = 0;
  const newId = (kind) => `${kind}-${++n}`;
  const data = {
    objects: [
      { id: 'p1', type: 'polygon', group: 'g1' },
      { id: 's1', type: 'segment', a: { ref: 'vertex', obj: 'p1', idx: 0 }, b: { ref: 'free', x: 1, y: 2 }, group: 'g1' },
      { id: 'w1', type: 'writing', curve: { plot: 'pl1' } },
      { id: 'pl1', type: 'plot', curves: [{ writing: 'w1', src: 'x^2' }] },
      { id: 'im1', type: 'image', asset: 'a1' },
    ],
    cards: [{ id: 's3a', kind: 'cube', state: { kind: 'cube' } }, { id: 'simx', title: 'Con lắc', spec: {} }],
    assets: { a1: 'data:image/png;base64,AAAA' },
    box: null,
  };
  const r = reidBoardData(data, newId);
  const [p, s, w, pl, im] = r.objects;
  assert.notEqual(p.id, 'p1');
  assert.equal(s.a.obj, p.id);
  assert.equal(w.curve.plot, pl.id);
  assert.equal(pl.curves[0].writing, w.id);
  assert.ok(im.id.startsWith('image-'));
  assert.equal(r.assets[im.asset], 'data:image/png;base64,AAAA');
  assert.equal(p.group, s.group);
  assert.notEqual(p.group, 'g1');
  assert.ok(r.cards[0].id.startsWith('solid-'));
  assert.ok(r.cards[1].id.startsWith('sim-'));
  assert.equal(cardKind(r.cards[0]), 'solid');
  assert.equal(data.objects[0].id, 'p1'); // dữ liệu vào giữ nguyên
  // Hai lần mở lại cùng một ảnh → id khác nhau.
  const r2 = reidBoardData(data, newId);
  assert.notEqual(r2.objects[0].id, p.id);
});

test('data URL, ảnh trong HTML bộ nhớ tạm, độ lệch đặt hình', () => {
  const png = addText(tinyPng(), PNG_KEY, 'x');
  const url = `data:image/png;base64,${toBase64(png)}`;
  assert.deepEqual(dataUrlBytes(url), png);
  assert.equal(dataUrlBytes('data:image/jpeg;base64,AAAA'), null);
  const html = `<meta charset="utf-8"><img src="${url}" width="100" style="width:2.5cm">`;
  assert.deepEqual(htmlPngUrls(html), [url]);
  assert.equal(readText(dataUrlBytes(htmlPngUrls(html)[0]), PNG_KEY), 'x');
  assert.deepEqual(htmlPngUrls('<p>chữ</p>'), []);
  const box = { x: 100, y: 200, w: 40, h: 20 };
  assert.deepEqual(placeOffset(box, { at: { x: 0, y: 0 } }), { x: -120, y: -210 });
  assert.deepEqual(placeOffset(box, { corner: { x: 10, y: 10 } }), { x: -90, y: -190 });
  assert.deepEqual(placeOffset(null, { at: { x: 1, y: 1 } }), { x: 0, y: 0 });
});

// ---- Đợt S5 ----
test('S5: PNG nhập có đối tượng / thẻ hỏng → bị lọc (không vào bảng làm hỏng vẽ)', () => {
  const d = {
    app: PNG_KEY, v: 1,
    objects: [
      { id: 'ok', type: 'ink', pts: [[1, 2], [3, 4]] },
      { id: 'p', type: 'polygon', pts: [{ x: 1 }] }, // thiếu tọa độ
      { id: 'i', type: 'ink', pts: 'hỏng' },
      { id: 'c', type: 'circle' }, // thiếu tâm
      { id: 'z', type: 'lạ' },
    ],
    cards: [
      { id: 's1', x: 0, y: 0, w: 300, h: 300, state: { kind: 'cube', labels: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] } },
      { id: 's2', x: 0, y: 0, w: 300, h: 300, state: { kind: 'khối lạ' } },
      { id: 's3', state: { kind: 'cube' } }, // thiếu vị trí
      { id: 'm1', x: 0, y: 0, w: 400, h: 300, title: 'Con lắc', spec: {} },
      { id: 'm2', title: 'thiếu vị trí' },
    ],
  };
  const r = parseBoardData(JSON.stringify(d));
  assert.deepEqual(r.objects.map((o) => o.id), ['ok']);
  assert.deepEqual(r.cards.map((c) => c.id), ['s1', 'm1']);
});

test('S5: thí nghiệm mang theo mã HTML (có giới hạn dung lượng)', () => {
  const sim = { id: 'm1', x: 0, y: 0, w: 400, h: 300, title: 'Con lắc', spec: {}, html: '<html><body>Con lắc đơn</body></html>' };
  const big = { ...sim, id: 'm2', html: 'x'.repeat(SIM_HTML_MAX + 1) };
  const d = packBoardData({ objects: [], cards: [sim, big] });
  assert.equal(d.cards[0].html, sim.html);
  assert.equal(d.cards[1].html, undefined); // quá lớn → không kèm
  const back = boardDataOfPng(addText(tinyPng(), PNG_KEY, asciiJson(d)));
  assert.equal(back.cards[0].html, sim.html);
  // Đọc lại: html không phải chuỗi / quá lớn bị bỏ; khối 3D không mang html.
  const raw = { app: PNG_KEY, v: 1, objects: [], cards: [{ ...sim, html: 5 }, { ...big }, { id: 's', x: 0, y: 0, w: 1, h: 1, state: { kind: 'cube' }, html: 'x' }] };
  const r = parseBoardData(JSON.stringify(raw));
  assert.equal(r.cards.length, 3);
  assert.ok(r.cards.every((c) => c.html === undefined));
});

test('S5: dấu vân ảnh (nhận ra ảnh vừa chép): bền với mã hóa lại, khác khi khác ảnh', () => {
  const w = 300, h = 200;
  const img = (f) => {
    const a = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.set(f(x, y), (y * w + x) * 4);
    return a;
  };
  const rowsOf = (a) => (y) => a.subarray(y * w * 4, (y + 1) * w * 4);
  const A = img((x, y) => ((x - 150) ** 2 + (y - 100) ** 2 < 2500 ? [20, 30, 200, 255] : x % 7 ? [0, 0, 0, 0] : [10, 10, 10, 128]));
  // Mã hóa lại kiểu nhân trước alpha: màu điểm ảnh bán trong suốt lệch chút, alpha giữ nguyên.
  const B = A.map((v, i) => (i % 4 !== 3 && A[i - (i % 4) + 3] < 255 ? Math.max(0, v - 1) : v));
  const C = img((x, y) => ((x - 151) ** 2 + (y - 100) ** 2 < 2500 ? [20, 30, 200, 255] : x % 7 ? [0, 0, 0, 0] : [10, 10, 10, 128]));
  const fa = pixelPrint(w, h, rowsOf(A));
  assert.equal(typeof fa, 'string');
  assert.equal(pixelPrint(w, h, rowsOf(B)), fa);
  assert.notEqual(pixelPrint(w, h, rowsOf(C)), fa);
  assert.notEqual(pixelPrint(w, h + 1, (y) => rowsOf(A)(Math.min(y, h - 1))), fa);
});
