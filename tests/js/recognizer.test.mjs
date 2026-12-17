// Chạy: node --test tests/js
import assert from 'node:assert/strict';
import test from 'node:test';

import { analyzeQuad, analyzeTriangle, computeMarks, orderVertices, regularize } from '../../boards/static/boards/js/beautify.js';
import { DEG, angleAt, dist } from '../../boards/static/boards/js/geom.js';
import { recognizeGroup, recognizeStroke } from '../../boards/static/boards/js/recognizer.js';

// Bộ sinh số giả ngẫu nhiên cố định để test ổn định.
function rng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}
const jitter = (pts, amp, seed = 7) => { const r = rng(seed); return pts.map((p) => ({ x: p.x + (r() - 0.5) * amp, y: p.y + (r() - 0.5) * amp })); };

function line(a, b, n = 30) {
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }));
}
function poly(vs, closed = true) {
  const out = [];
  const m = closed ? vs.length : vs.length - 1;
  for (let i = 0; i < m; i++) out.push(...line(vs[i], vs[(i + 1) % vs.length], 25).slice(i ? 1 : 0));
  return out;
}
function ellipse(cx, cy, rx, ry, n = 80, from = 0, to = 2 * Math.PI) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = from + (to - from) * i / n;
    return { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) };
  });
}
const P = (x, y) => ({ x, y });

test('đường tròn vẽ tay → ellipse gần tròn', () => {
  const r = recognizeStroke(jitter(ellipse(200, 200, 80, 78), 6));
  assert.equal(r.type, 'ellipse');
  assert.ok(Math.abs(r.rx - 80) < 10 && Math.abs(r.ry - 80) < 10);
});

test('elip dẹt (đáy hình trụ) → ellipse', () => {
  assert.equal(recognizeStroke(jitter(ellipse(200, 200, 90, 28), 4)).type, 'ellipse');
});

test('hình vuông một nét → đa giác 4 đỉnh', () => {
  const r = recognizeStroke(jitter(poly([P(100, 100), P(260, 104), P(258, 262), P(98, 258)]), 5));
  assert.equal(r.type, 'polygon');
  assert.equal(r.pts.length, 4);
});

test('tam giác một nét, vẽ lố cuối nét → 3 đỉnh', () => {
  const pts = poly([P(200, 80), P(100, 260), P(320, 260)]);
  pts.push(...line(P(200, 80), P(160, 150), 8).slice(1));
  const r = recognizeStroke(jitter(pts, 4));
  assert.equal(r.type, 'polygon');
  assert.equal(r.pts.length, 3);
});

test('nét thẳng → đoạn thẳng; nét quá nhỏ → ink', () => {
  assert.equal(recognizeStroke(jitter(line(P(0, 0), P(300, 40)), 3)).type, 'line');
  assert.equal(recognizeStroke(line(P(0, 0), P(5, 3))).type, 'ink');
});

test('tam giác vẽ bằng 3 nét rời → đa giác', () => {
  const g = recognizeGroup([line(P(200, 80), P(102, 258)), line(P(98, 262), P(320, 260)), line(P(322, 255), P(204, 84))]);
  assert.equal(g.kind, 'shapes');
  assert.equal(g.items[0].type, 'polygon');
  assert.equal(g.items[0].pts.length, 3);
});

test('hình lập phương vẽ bằng 2 hình vuông + 4 nét nối → cube', () => {
  const f = [P(100, 160), P(240, 160), P(240, 300), P(100, 300)];
  const b = f.map((p) => P(p.x + 60, p.y - 55));
  const strokes = [poly(f), poly(b), ...f.map((p, i) => line(p, b[i]))].map((s, i) => jitter(s, 3, i + 1));
  const g = recognizeGroup(strokes);
  assert.equal(g.kind, 'solid');
  assert.equal(g.solid.kind, 'cube');
});

test('hình chóp tứ giác: đáy + 4 cạnh bên → square_pyramid', () => {
  const base = [P(100, 300), P(260, 300), P(300, 250), P(140, 250)];
  const S = P(200, 80);
  const g = recognizeGroup([poly(base), ...base.map((p) => line(S, p))]);
  assert.equal(g.kind, 'solid');
  assert.equal(g.solid.kind, 'square_pyramid');
});

test('hình vuông + 2 đường chéo là hình phẳng, không phải tứ diện', () => {
  const sq = [P(100, 100), P(260, 100), P(260, 260), P(100, 260)];
  const g = recognizeGroup([poly(sq), line(sq[0], sq[2]), line(sq[1], sq[3])]);
  assert.equal(g.kind, 'shapes');
});

test('hình trụ: 2 elip + 2 đường sinh → cylinder', () => {
  const g = recognizeGroup([ellipse(200, 100, 80, 24), ellipse(200, 300, 80, 24), line(P(120, 100), P(120, 300)), line(P(280, 100), P(280, 300))]);
  assert.equal(g.solid?.kind, 'cylinder');
});

test('hình nón: elip đáy + 2 đường sinh tới đỉnh → cone', () => {
  const g = recognizeGroup([ellipse(200, 300, 90, 26), line(P(110, 300), P(200, 80)), line(P(290, 300), P(200, 80))]);
  assert.equal(g.solid?.kind, 'cone');
});

test('mặt cầu: đường tròn + elip xích đạo → sphere', () => {
  const g = recognizeGroup([ellipse(200, 200, 100, 100), ellipse(200, 200, 100, 30)]);
  assert.equal(g.solid?.kind, 'sphere');
});

test('phân loại tam giác vuông và làm chuẩn góc 90°', () => {
  const tri = orderVertices([P(100, 100), P(104, 300), P(250, 296)]);
  const { suggest } = analyzeTriangle(tri);
  assert.equal(suggest.variant, 'right');
  const reg = regularize(tri, 'right', suggest.at);
  const k = suggest.at;
  assert.ok(Math.abs(angleAt(reg[(k + 2) % 3], reg[k], reg[(k + 1) % 3]) - 90 * DEG) < 1e-6);
  assert.deepEqual(computeMarks(reg).right, [k]);
});

test('tứ giác gần vuông → hình vuông, cạnh bằng nhau tuyệt đối', () => {
  const q = orderVertices([P(100, 100), P(252, 106), P(248, 255), P(96, 250)]);
  assert.equal(analyzeQuad(q).suggest.variant, 'square');
  const s = regularize(q, 'square');
  const sides = s.map((p, i) => dist(p, s[(i + 1) % 4]));
  assert.ok(Math.max(...sides) - Math.min(...sides) < 1e-6);
  assert.ok(Math.abs(s[0].y - s[1].y) < 1e-6, 'cạnh AB phải nằm ngang sau khi nắn');
});

test('hình thang: chỉ một cặp cạnh song song', () => {
  const q = orderVertices([P(140, 100), P(260, 102), P(320, 250), P(80, 252)]);
  const { suggest } = analyzeQuad(q);
  assert.equal(suggest.variant, 'trapezoid');
  assert.equal(suggest.at, 'AB');
});

test('hình chóp vẽ kiểu SGK: cạnh khuất nét đứt, đường cao AH, ký hiệu góc vuông', () => {
  const dashes = (a, b, n) => Array.from({ length: n }, (_, i) => line(
    { x: a.x + (b.x - a.x) * (i / n), y: a.y + (b.y - a.y) * (i / n) },
    { x: a.x + (b.x - a.x) * ((i + 0.55) / n), y: a.y + (b.y - a.y) * ((i + 0.55) / n) }, 6));
  const A = P(540, 175), B = P(360, 437), C = P(630, 437), D = P(805, 355), Hh = P(560, 355);
  const strokes = [
    poly([A, B, C]),                       // mặt trước ABC
    poly([A, D, C], false),                // cạnh AD, DC một nét
    ...dashes(B, Hh, 5), ...dashes(Hh, D, 6), // cạnh khuất BD vẽ gấp khúc qua H
    ...dashes(A, Hh, 5),                   // đường cao AH
    line(P(560, 340), P(575, 340), 4), line(P(575, 340), P(575, 355), 4), // ký hiệu góc vuông
    [P(700, 300), P(701, 301)],            // chấm nhỏ
  ].map((s, i) => jitter(s, 2, i + 3));
  const g = recognizeGroup(strokes);
  assert.equal(g.kind, 'solid');
  assert.equal(g.solid.kind, 'tri_pyramid');
  assert.equal(g.solid.complete, true);
  const [apex] = g.solid.sketch;
  assert.ok(dist(apex, A) < 20, 'đỉnh chóp là A');
});

test('nét vẽ thật của giáo viên: tứ diện một nét + nét đứt hụt + chữ A, B, C', async () => {
  const fs = await import('node:fs');
  const data = JSON.parse(fs.readFileSync(new URL('./fixtures/tetra_teacher.json', import.meta.url)));
  const strokes = data.strokes.map((s) => s.map(([x, y]) => ({ x, y })));
  const g = recognizeGroup(strokes);
  assert.equal(g.kind, 'solid');
  assert.equal(g.solid.kind, 'tri_pyramid');
  assert.equal(g.solid.complete, true);
  assert.deepEqual(g.annotations, [9, 10, 11, 12, 13, 14], 'các nét chữ cái được tách riêng');
});

// Giáo viên dùng thử báo: khoanh một tứ giác vẽ tay (cạnh run, góc bo) thì "chưa nhận ra hình". Bộ nhận dạng nét phải ra đúng tứ giác
// để làm kết quả dự phòng khi AI không nhận ra.
test('tứ giác vẽ tay run nét (một nét khép kín, hở góc, hoặc 4 nét rời) → đa giác 4 đỉnh', () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const side = (a, b, amp) => Array.from({ length: 41 }, (_, i) => {
    const t = i / 40, nx = -(b.y - a.y), ny = b.x - a.x, L = Math.hypot(nx, ny);
    const w = amp * Math.sin(1 + t * 7) + (rnd() - 0.5) * amp * 0.5;
    return { x: a.x + (b.x - a.x) * t + (nx / L) * w, y: a.y + (b.y - a.y) * t + (ny / L) * w };
  });
  const C = [{ x: 1262, y: 248 }, { x: 850, y: 255 }, { x: 860, y: 495 }, { x: 1303, y: 503 }];
  const sides = C.map((p, i) => side(p, C[(i + 1) % 4], 6));
  for (const strokes of [[sides.flat()], [sides.flat().slice(0, -5)], sides.map((s) => s.slice(2, -2))]) {
    const res = recognizeGroup(strokes);
    assert.equal(res.kind, 'shapes');
    assert.equal(res.items.find((it) => it.type === 'polygon')?.pts.length, 4);
  }
});
