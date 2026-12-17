// Đường thẳng vẽ gọn kiểu SGK (trimLine): giáo viên dùng thử báo "nét thừa" — AM kéo quá A và M, BM kéo quá M và N,
// tiếp tuyến tại D chạy hết bề ngang hình (đề Câu 4: đường kính AB ⊥ CD, M trên cung nhỏ BC, E = AM ∩ CD, N = tiếp
// tuyến tại D ∩ BM). Chạy: node --test tests/js/trimline.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { TRIM_TAIL, clipLine, figureBounds, solveFigure, trimLine } from '../../boards/static/boards/js/construct.js';

const CAU4 = [
  { op: 'point', id: 'O', at: [0, 0] },
  { op: 'point', id: 'B', at: [4, 0] },
  { op: 'circle', id: 'c', center: 'O', through: 'B' },
  { op: 'reflect', id: 'A', of: 'B', over: 'O' },
  { op: 'rotate', id: 'C', of: 'B', around: 'O', angle: 90 },
  { op: 'reflect', id: 'D', of: 'C', over: 'O' },
  { op: 'on', id: 'M', of: 'c', near: [3, 2.7] },
  { op: 'line', id: 'ab', through: ['A', 'B'], show: 'segment' },
  { op: 'line', id: 'cd', through: ['C', 'D'], show: 'segment' },
  { op: 'line', id: 'am', through: ['A', 'M'], show: 'line' },
  { op: 'line', id: 'bm', through: ['B', 'M'], show: 'line' },
  { op: 'intersect', id: 'E', of: ['am', 'cd'] },
  { op: 'tangent', id: 'd', at: 'D', circle: 'c' },
  { op: 'intersect', id: 'N', of: ['d', 'bm'] },
  { op: 'segment', id: 'en', of: ['E', 'N'] },
  { op: 'segment', id: 'cb', of: ['C', 'B'] },
];

const along = (L, q) => (q.x - L.p.x) * L.d.x + (q.y - L.p.y) * L.d.y;
const span = (L, ends) => ends.map((q) => along(L, q)).sort((a, b) => a - b);

function setup() {
  const solved = solveFigure(CAU4);
  assert.deepEqual(solved.errors, []);
  const pts = [...solved.objs.values()].filter((g) => g.kind === 'point');
  const mb = figureBounds(solved);
  const size = Math.max(mb.maxX - mb.minX, mb.maxY - mb.minY);
  const P = (n) => solved.objs.get(n);
  return { solved, pts, mb, size, P, L: (id) => solved.objs.get(id) };
}

test('dừng đúng ở điểm ngoài cùng, không dư (giáo viên báo "vẫn bị quá" ở A, M, N)', () => {
  const { pts, mb, P, L } = setup();
  assert.equal(TRIM_TAIL, 0);
  for (const [id, ends] of [['am', ['A', 'M']], ['bm', ['M', 'N']], ['d', ['D', 'N']]]) {
    const cut = trimLine(L(id), pts, mb);
    const want = ends.map(P);
    const ok = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-9;
    assert.ok((ok(cut[0], want[0]) && ok(cut[1], want[1])) || (ok(cut[0], want[1]) && ok(cut[1], want[0])), id);
  }
});

test('AM chỉ vẽ từ A tới M (E ở giữa)', () => {
  const { pts, mb, size, P, L } = setup();
  const am = L('am');
  const [lo, hi] = span(am, trimLine(am, pts, mb));
  const ts = ['A', 'E', 'M'].map((n) => along(am, P(n))).sort((a, b) => a - b);
  const tail = Math.min(TRIM_TAIL * size, 0.3 * (ts[2] - ts[0]));
  assert.ok(Math.abs(lo - (ts[0] - tail)) < 1e-9 && Math.abs(hi - (ts[2] + tail)) < 1e-9);
  const [f0, f1] = span(am, clipLine(am, mb));
  assert.ok(hi - lo < f1 - f0 - 1); // ngắn hơn hẳn cách vẽ cũ (hết khung)
});

test('đường BM vẽ từ M tới N (qua B); tiếp tuyến tại D vẽ từ D tới N', () => {
  const { pts, mb, size, P, L } = setup();
  for (const [id, ends] of [['bm', ['M', 'N']], ['d', ['D', 'N']]]) {
    const g = L(id);
    const [lo, hi] = span(g, trimLine(g, pts, mb));
    const ts = ends.map((n) => along(g, P(n))).sort((a, b) => a - b);
    const tail = Math.min(TRIM_TAIL * size, 0.3 * (ts[1] - ts[0]));
    assert.ok(Math.abs(lo - (ts[0] - tail)) < 1e-9, id);
    assert.ok(Math.abs(hi - (ts[1] + tail)) < 1e-9, id);
  }
});

test('đường chỉ có một điểm: đoạn quanh điểm đó; không có điểm nào: null (vẽ như cũ)', () => {
  const { solved, mb, size, P } = setup();
  const d = solved.objs.get('d');
  const D = P('D');
  const ends = trimLine(d, [D], mb);
  const [lo, hi] = span(d, ends);
  const t = along(d, D);
  assert.ok(Math.abs(lo - (t - 0.3 * size)) < 1e-9 && Math.abs(hi - (t + 0.3 * size)) < 1e-9);
  assert.equal(trimLine(d, [P('O')], mb), null);
});

test('tia: từ gốc tới điểm xa nhất theo chiều tia; chỉ có gốc → null', () => {
  const steps = [
    { op: 'point', id: 'O', at: [0, 0] },
    { op: 'point', id: 'A', at: [2, 0] },
    { op: 'point', id: 'B', at: [5, 0] },
    { op: 'point', id: 'Z', at: [-3, 0] },
    { op: 'point', id: 'K', at: [0, 4] },
    { op: 'line', id: 'Ox', through: ['O', 'A'], show: 'ray' },
  ];
  const solved = solveFigure(steps);
  const pts = [...solved.objs.values()].filter((g) => g.kind === 'point');
  const mb = figureBounds(solved);
  const L = solved.objs.get('Ox');
  const [a, b] = trimLine(L, pts, mb, { ray: true });
  assert.ok(Math.abs(a.x) < 1e-9 && Math.abs(a.y) < 1e-9); // bắt đầu đúng ở gốc O, không lùi về phía Z
  assert.ok(Math.abs(b.x - 5) < 1e-9 && Math.abs(b.y) < 1e-9); // dừng đúng ở B, điểm xa nhất trên tia
  assert.equal(trimLine(L, [solved.objs.get('O'), solved.objs.get('K')], mb, { ray: true }), null);
});

test('không bao giờ dài hơn phần đường trong khung hình', () => {
  const { solved, pts, mb } = setup();
  for (const g of solved.objs.values()) {
    if (g.kind !== 'line') continue;
    const cut = trimLine(g, pts, mb);
    if (!cut) continue;
    const [f0, f1] = span(g, clipLine(g, mb));
    for (const t of span(g, cut)) assert.ok(t >= f0 - 1e-9 && t <= f1 + 1e-9, g.step.id);
  }
});
