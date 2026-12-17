// Sinh lại fixture nét vẽ tay cho test marks.js: node tests/js/fixtures/make_marks_strokes.mjs
// Nét được sinh bằng mã (gấp khúc / cung tròn + nhiễu ±0,9 px, hạt cố định) nên chạy lại cho kết quả y nguyên.
import fs from 'node:fs';
import path0 from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path0.join(path0.dirname(fileURLToPath(import.meta.url)), 'marks_strokes.json');

let seed = 20261206;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
const J = 0.9; // nhiễu tay (px)
const jit = (p) => [+(p[0] + rnd() * J * 2).toFixed(1), +(p[1] + rnd() * J * 2).toFixed(1)];

// Nối các điểm bằng đoạn, lấy mẫu mỗi ~3 px, thêm nhiễu.
function path(nodes, step = 3) {
  const out = [];
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1], b = nodes[i];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(d / step));
    for (let j = i === 1 ? 0 : 1; j <= n; j++) out.push(jit([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]));
  }
  return out;
}
// Cung tròn tâm c bán kính r, từ góc a0 tới a1 (radian, toạ độ màn hình y hướng xuống).
function arc(c, r, a0, a1raw, step = 3) {
  const a1 = a0 + Math.atan2(Math.sin(a1raw - a0), Math.cos(a1raw - a0)); // luôn đi đường ngắn
  const n = Math.max(4, Math.round((Math.abs(a1 - a0) * r) / step));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push(jit([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]));
  }
  return out;
}
const ang = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]);
const at = (p, dir, d) => [p[0] + Math.cos(dir) * d, p[1] + Math.sin(dir) * d];

// ---- hai hình dùng để thử (toạ độ toán học, view k = 40 px/đơn vị)
const figures = {
  // Tam giác ABC vuông tại B: A(100,140), B(100,300), C(340,300) trên bảng.
  ABC: {
    steps: [
      { op: 'point', id: 'A', at: [0, 4] }, { op: 'point', id: 'B', at: [0, 0] }, { op: 'point', id: 'C', at: [6, 0] },
      { op: 'polygon', of: ['A', 'B', 'C'] },
    ],
    view: { x0: 100, y0: 300, k: 40 },
  },
  // Tam giác PQR có góc tù tại Q: P(-20,300), Q(100,220), R(260,300).
  PQR: {
    steps: [
      { op: 'point', id: 'P', at: [-3, 0] }, { op: 'point', id: 'Q', at: [0, 2] }, { op: 'point', id: 'R', at: [4, 0] },
      { op: 'polygon', of: ['P', 'Q', 'R'] },
    ],
    view: { x0: 100, y0: 300, k: 40 },
  },
  // Tam giác ABC có đường cao AH: A(140,180), B(100,300), C(340,300), H(140,300) trên bảng.
  AHC: {
    steps: [
      { op: 'point', id: 'A', at: [1, 3] }, { op: 'point', id: 'B', at: [0, 0] }, { op: 'point', id: 'C', at: [6, 0] },
      { op: 'polygon', of: ['A', 'B', 'C'] },
      { op: 'foot', id: 'H', from: 'A', to: 'BC' }, { op: 'segment', of: ['A', 'H'] },
    ],
    view: { x0: 100, y0: 300, k: 40 },
  },
};
const A = [100, 140], B = [100, 300], C = [340, 300];
const A2 = [140, 180], H = [140, 300];
const P = [-20, 300], Q = [100, 220], R = [260, 300];

const note = 'Nét mẫu sinh bằng make_marks_strokes.mjs (gấp khúc/cung + nhiễu ±0,9 px, hạt cố định). Toạ độ pixel trên bảng.';
const strokes = [];
// steps: bước kí hiệu đã có sẵn trên hình (để thử "vẽ thêm cung/gạch" → 2, 3).
const add = (name, figure, pts, expect, steps) => strokes.push({ name, figure, pts, expect, ...(steps ? { steps } : {}) });

// a) cung ở góc nhọn C (≈33,7°) và góc tù Q (≈119,8°)
add('cung ở góc nhọn C', 'ABC', arc(C, 34, ang(C, B), ang(C, A)), { kind: 'angle', vertex: 'C', count: 1 });
add('cung ở góc tù Q', 'PQR', arc(Q, 30, ang(Q, P), ang(Q, R)), { kind: 'angle', vertex: 'Q', count: 1 });
// b) chữ L ở góc vuông B; chữ L ở góc KHÔNG vuông (góc C) → null
add('chữ L ở góc vuông B', 'ABC',
  path([at(B, ang(B, A), 17), at(at(B, ang(B, A), 17), ang(B, C), 17), at(B, ang(B, C), 17)]),
  { kind: 'right', vertex: 'B' });
add('chữ L ở góc không vuông C', 'ABC',
  path([at(C, ang(C, B), 24), at(at(C, ang(C, B), 24), ang(C, A), 24), at(C, ang(C, A), 24)]), null);
// c) gạch ngang giữa đoạn BC
add('gạch ngang giữa BC', 'ABC', path([[220, 289], [220, 311]]), { kind: 'ticks', a: 'B', b: 'C', count: 1 });
add('gạch ngang giữa AB (xiên)', 'ABC', path([[91, 215], [110, 226]]), { kind: 'ticks', a: 'A', b: 'B', count: 1 });
// d) dấu ">" trên đoạn BC
add('dấu > trên BC', 'ABC', path([[216, 291], [229, 300], [216, 309]]), { kind: 'parallel', a: 'B', b: 'C', count: 1 });
// chữ viết bình thường cạnh hình → null
add('chữ A viết cạnh đỉnh A', 'ABC', path([[78, 128], [90, 100], [102, 128], [96, 114], [84, 114]]), null);
add('số 2 viết trong góc vuông B', 'ABC',
  [...arc([133, 262], 9, Math.PI, -0.35), ...path([[136, 268], [124, 282], [144, 282]])], null);
add('nét vẽ to (hình, không phải kí hiệu)', 'ABC', path([[150, 260], [300, 260], [300, 180], [150, 260]]), null);
// ô vuông nhỏ ở góc vuông B
const bu = at(B, ang(B, A), 16), bc = at(B, ang(B, C), 16);
add('ô vuông nhỏ ở góc vuông B', 'ABC', path([bu, [bu[0] + 16, bu[1]], bc, B, bu]), { kind: 'right', vertex: 'B' });
// vẽ thêm: cung thứ hai, gạch thứ hai, mũi tên thứ hai; quá số tối đa thì giữ nguyên nét mực
add('cung thứ hai ở góc C', 'ABC', arc(C, 41, ang(C, B), ang(C, A)), { kind: 'angle', vertex: 'C', count: 2 },
  [{ op: 'angle_mark', of: ['B', 'C', 'A'], arcs: 1 }]);
add('gạch thứ hai trên BC', 'ABC', path([[231, 289], [231, 311]]), { kind: 'ticks', a: 'B', b: 'C', count: 2 },
  [{ op: 'equal_marks', of: [['B', 'C']], count: 1 }]);
add('gạch thứ tư trên BC (quá 3 gạch)', 'ABC', path([[231, 289], [231, 311]]), null,
  [{ op: 'equal_marks', of: [['B', 'C']], count: 3 }]);
add('mũi tên thứ hai trên BC', 'ABC', path([[226, 291], [239, 300], [226, 309]]), { kind: 'parallel', a: 'B', b: 'C', count: 2 },
  [{ op: 'parallel_marks', of: [['B', 'C']], count: 1 }]);
// chân đường vuông góc H: đỉnh góc vuông nằm giữa cạnh BC
const hu = at(H, ang(H, A2), 16), hc = at(H, ang(H, C), 16);
add('chữ L ở chân đường cao H', 'AHC', path([hu, [hu[0] + 16, hu[1]], hc]), { kind: 'right', vertex: 'H' });
add('gạch trên đoạn BH', 'AHC', path([[120, 292], [120, 308]]), { kind: 'ticks', a: 'B', b: 'H', count: 1 });

// Ghi gọn: mỗi hình / mỗi nét một dòng cho dễ đọc diff.
const lines = [
  ` "note": ${JSON.stringify(note)},`,
  ' "figures": {',
  ...Object.entries(figures).map(([k, v], i, a) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}${i < a.length - 1 ? ',' : ''}`),
  ' },',
  ' "strokes": [',
  ...strokes.map((s, i) => `  ${JSON.stringify(s)}${i < strokes.length - 1 ? ',' : ''}`),
  ' ]',
];
fs.writeFileSync(OUT, `{\n${lines.join('\n')}\n}\n`);
console.log('đã ghi', OUT, strokes.length, 'nét');
