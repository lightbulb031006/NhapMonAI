// Đợt sửa lỗi S5: tải trang không phụ thuộc three.js, dời chữ đã nắn, giải phóng bộ nhớ khối 3D.
// Chạy: node --test tests/js/s5.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { shiftObject } from '../../boards/static/boards/js/mylib.js';
import { DEFAULT_LABELS, SOLID_NAMES, disposeTree, solidTitle } from '../../boards/static/boards/js/solidinfo.js';

const JS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../boards/static/boards/js');
const src = (name) => fs.readFileSync(path.join(JS, name), 'utf8');
// Các import TĨNH ở đầu module (import ... from '...'; không tính import() động).
const staticImports = (code) => [...code.matchAll(/^\s*import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]);

test('tải trang: main.js và mọi module nạp tĩnh không kéo theo three.js (mất mạng CDN bảng vẫn chạy)', () => {
  const seen = new Set();
  const bad = [];
  const walk = (name) => {
    if (seen.has(name)) return;
    seen.add(name);
    for (const spec of staticImports(src(name))) {
      if (spec.startsWith('./')) walk(spec.slice(2));
      else bad.push(`${name} → ${spec}`);
    }
  };
  walk('main.js');
  assert.deepEqual(bad, []);
  assert.ok(!seen.has('solids.js'), 'solids.js phải nạp bằng import() động');
  assert.match(src('main.js'), /import\(\s*['"]\.\/solids\.js['"]\s*\)/);
});

test('tên khối, nhãn mặc định dùng được khi chưa nạp three.js', () => {
  assert.equal(SOLID_NAMES.cube, 'Hình lập phương');
  assert.equal(DEFAULT_LABELS.cube.length, 8);
  assert.equal(solidTitle('cube', ['D', 'C', 'B', 'A', "D'", "C'", "B'", "A'"]), "Hình lập phương ABCD.A'B'C'D'");
  assert.equal(solidTitle('tetrahedron'), 'Tứ diện ABCD');
});

// Lấy đúng mã hàm `translate` trong main.js để chạy thử (main.js phụ thuộc DOM nên không import được).
function mainTranslate() {
  const code = src('main.js');
  const i = code.indexOf('\nfunction translate(o, d) {');
  assert.ok(i >= 0, 'không thấy function translate trong main.js');
  const j = code.indexOf('\n}\n', i);
  return new Function('shiftObject', `${code.slice(i, j + 2)}\nreturn translate;`)(shiftObject);
}

test('dời chữ đã nắn: lề chữ in (fit.x) dời theo nét viết', () => {
  const translate = mainTranslate();
  const w = { id: 'w', type: 'writing', strokes: [[[100, 50], [140, 60]]], fit: { x: 96, s: 1.2 } };
  translate(w, { x: 30, y: -10 });
  assert.deepEqual(w.strokes[0], [[130, 40], [170, 50]]);
  assert.equal(w.fit.x, 126);
  // Các loại khác vẫn dời như cũ.
  const poly = { type: 'polygon', pts: [{ x: 0, y: 0 }], raw: [{ x: 1, y: 1 }] };
  translate(poly, { x: 2, y: 3 });
  assert.deepEqual(poly, { type: 'polygon', pts: [{ x: 2, y: 3 }], raw: [{ x: 3, y: 4 }] });
  const fig = { type: 'figure', steps: [], view: { x0: 5, y0: 6, k: 40 } };
  translate(fig, { x: 1, y: 1 });
  assert.deepEqual(fig.view, { x0: 6, y0: 7, k: 40 });
});

test('khối 3D dựng lại: giải phóng cả geometry lẫn material (không rò bộ nhớ)', () => {
  const log = [];
  const mat = (n) => ({ dispose: () => log.push(`m:${n}`) });
  const label = { element: { remove: () => log.push('lbl') } };
  const root = {
    traverse(fn) { [this, ...this.kids].forEach(fn); },
    kids: [
      { geometry: { dispose: () => log.push('g1') }, material: mat(1) },
      { geometry: { dispose: () => log.push('g2') }, material: [mat(2), mat(3)] },
      label,
    ],
  };
  disposeTree(root);
  assert.deepEqual(log.sort(), ['g1', 'g2', 'lbl', 'm:1', 'm:2', 'm:3']);
  // build() và dispose() của SolidView đều dùng chung disposeTree.
  const s = src('solids.js');
  const build = s.slice(s.indexOf('  build() {'), s.indexOf('  build() {') + 300);
  assert.match(build, /disposeTree\(this\.root\)/);
  assert.doesNotMatch(build, /o\.geometry\?\.dispose\(\); if \(o\.element\)/);
});
