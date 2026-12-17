// Đợt sửa lỗi R2 (Bao_cao_kiem_tra_toan_bo.md): K-04 đường suy biến, K-05 cắt gọn đường, K-29 mốc cắt gọn,
// K-08 bài mẫu kéo điểm. Chạy: node --test tests/js/r2fix.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { constructionSteps } from '../../boards/static/boards/js/aids.js';
import {
  EXT_TAIL, clipLine, figureBounds, figureTrimContext, solveFigure, trimFigureLine, trimLine,
} from '../../boards/static/boards/js/construct.js';
import { LESSONS, lessonSteps } from '../../boards/static/boards/js/lessons.js';
import { displaySteps } from '../../boards/static/boards/js/replay.js';
import { buildTransform, placeSlider } from '../../boards/static/boards/js/transform.js';
import { analyzeQuad, analyzeTriangle, orderVertices, regularize } from '../../boards/static/boards/js/beautify.js';
import { retickAutoGroup } from '../../boards/static/boards/js/marks.js';
import { toFigure } from '../../boards/static/boards/js/tofigure.js';

const P = (id, x, y) => ({ op: 'point', id, at: [x, y] });
const finite = (q) => Number.isFinite(q.x) && Number.isFinite(q.y);
const allFinite = (solved) => [...solved.objs.values()].every((g) => (g.kind === 'point' ? finite(g)
  : g.kind === 'circle' ? finite(g.c) && Number.isFinite(g.r) : finite(g.p) && finite(g.d)));

// ---------------------------------------------------------------- K-04
test('K-04: phân giác góc bẹt là đường vuông góc tại đỉnh; giao với (A; 4) đúng (3; ±√7)', () => {
  const sv = solveFigure([P('A', 0, 0), P('B', 3, 0), P('C', 6, 0),
    { op: 'angle_bisector', id: 'p', of: ['A', 'B', 'C'] },
    { op: 'circle', id: 'c', center: 'A', radius: 4 },
    { op: 'intersect', id: 'X', of: ['p', 'c'], near: [3, 3] }]);
  assert.deepEqual(sv.errors, []);
  const p = sv.objs.get('p');
  assert.ok(Math.abs(p.d.x) < 1e-9 && Math.abs(Math.abs(p.d.y) - 1) < 1e-9);
  const X = sv.objs.get('X');
  assert.ok(Math.abs(X.x - 3) < 1e-9 && Math.abs(X.y - Math.sqrt(7)) < 1e-9);
});

test('K-04: trung trực A ≡ B, song song / vuông góc với đường suy biến → báo "hai điểm trùng nhau", không NaN', () => {
  const sv = solveFigure([P('A', 1, 1), P('B', 1, 1), P('C', 4, 0),
    { op: 'perp_bisector', id: 't', of: ['A', 'B'] },
    { op: 'line', id: 'ab', through: ['A', 'B'] },
    { op: 'parallel', id: 'q', through: 'C', to: 'ab' },
    { op: 'perpendicular', id: 'r', through: 'C', to: 'AB' },
    { op: 'angle_bisector', id: 'u', of: ['A', 'B', 'C'] },
    { op: 'circle', id: 'c', center: 'C', radius: 2 },
    { op: 'intersect', id: 'X', of: ['t', 'c'] }]);
  for (const id of ['t', 'ab', 'q', 'r', 'u']) assert.ok(!sv.objs.has(id), id);
  assert.ok(sv.errors.some((e) => /hai điểm trùng nhau/.test(e)));
  assert.ok(!sv.objs.has('X'));
  assert.ok(allFinite(sv));
});

test('K-04: clipLine / trimLine với vectơ chỉ phương 0 trả null, không trả toạ độ null', () => {
  const b = { minX: 0, minY: 0, maxX: 5, maxY: 5 };
  const bad = { kind: 'line', p: { x: 1, y: 1 }, d: { x: 0, y: 0 }, a: { x: 1, y: 1 }, b: { x: 1, y: 1 } };
  assert.equal(clipLine(bad, b), null);
  assert.equal(trimLine(bad, [{ x: 1, y: 1 }], b), null);
  const nan = { ...bad, d: { x: NaN, y: 1 } };
  assert.equal(clipLine(nan, b), null);
});

test('K-04: kéo ngẫu nhiên 200 hình (cả ba điểm thẳng hàng / trùng nhau) không bao giờ ra NaN', () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return Math.round(((seed / 2147483647) * 8 - 4)); }; // số nguyên → hay thẳng hàng
  for (let i = 0; i < 200; i++) {
    const sv = solveFigure([P('A', rnd(), rnd()), P('B', rnd(), rnd()), P('C', rnd(), rnd()),
      { op: 'angle_bisector', id: 'p', of: ['A', 'B', 'C'] }, { op: 'perp_bisector', id: 't', of: ['A', 'C'] },
      { op: 'circle', id: 'c', center: 'A', radius: 3 }, { op: 'intersect', id: 'X', of: ['p', 't'] },
      { op: 'intersect', id: 'Y', of: ['p', 'c'] }, { op: 'parallel', id: 'q', through: 'C', to: 'AB' },
      { op: 'intersect', id: 'Z', of: ['q', 't'] }]);
    assert.ok(allFinite(sv), `hình ${i}`);
    const mb = figureBounds(sv) || { minX: -5, minY: -5, maxX: 5, maxY: 5 };
    const ctx = figureTrimContext(sv);
    for (const g of sv.objs.values()) {
      if (g.kind !== 'line') continue;
      const cut = trimFigureLine(g, ctx, mb);
      if (cut) assert.ok(cut.every(finite), `hình ${i} ${g.step.id}`);
    }
  }
});

// ---------------------------------------------------------------- K-05
// Vẽ như main.js figureLayout: nét dựng đang ẩn, khung hình bỏ nét dựng, cắt gọn từng đường.
function drawLesson(ten) {
  const steps = lessonSteps(LESSONS.find((b) => b.ten === ten).id);
  const sv = solveFigure(steps);
  assert.deepEqual(sv.errors, [], ten);
  const aids = constructionSteps(steps);
  const mb = figureBounds(sv, aids) || figureBounds(sv);
  const ctx = figureTrimContext(sv, aids);
  const size = Math.max(mb.maxX - mb.minX, mb.maxY - mb.minY);
  const drawn = (id) => {
    const g = sv.objs.get(id);
    const cut = trimFigureLine(g, ctx, mb);
    assert.ok(cut, `${ten}: ${id}`);
    const ts = cut.map((q) => (q.x - g.p.x) * g.d.x + (q.y - g.p.y) * g.d.y).sort((a, b) => a - b);
    const t = (q) => (q.x - g.p.x) * g.d.x + (q.y - g.p.y) * g.d.y;
    return { ts, t, g };
  };
  // Điểm q nằm hẳn TRONG phần đường được vẽ (đường đi xuyên qua q, quá q ít nhất `m` cỡ hình về cả hai phía).
  const through = (id, q, m = 0.1) => {
    const { ts, t } = drawn(id);
    const v = t(q);
    return v > ts[0] + m * size && v < ts[1] - m * size;
  };
  return { sv, size, drawn, through };
}

test('K-05: "Hai đường thẳng vuông góc", "Từ vuông góc đến song song": hai đường CẮT nhau, không thành chữ T', () => {
  let f = drawLesson('Hai đường thẳng vuông góc');
  assert.ok(f.through('b', f.sv.objs.get('M')), 'b đi xuyên qua M');
  f = drawLesson('Từ vuông góc đến song song');
  assert.ok(f.through('a', f.sv.objs.get('M')), 'a đi xuyên qua M');
  assert.ok(f.through('b', f.sv.objs.get('N')), 'b đi xuyên qua N');
});

test('K-05: ba đường trung trực đi xuyên qua cạnh và qua O, có đuôi', () => {
  const f = drawLesson('Ba đường trung trực của tam giác');
  for (const id of ['#d1', '#d2', '#d3']) {
    const g = f.sv.objs.get(id);
    const on = [...f.sv.objs.values()].filter((q) => q.kind === 'point' && !q.step.hidden
      && Math.abs((q.x - g.p.x) * g.d.y - (q.y - g.p.y) * g.d.x) < 1e-7);
    assert.ok(on.length >= 2, id);
    for (const q of on) assert.ok(f.through(id, q), `${id} qua ${q.step.id}`);
  }
});

test('K-05: "Đường tròn ngoại tiếp": trung trực vẽ tới (quá) giao với đường tròn', () => {
  const f = drawLesson('Đường tròn ngoại tiếp tam giác');
  const C = [...f.sv.objs.values()].find((g) => g.kind === 'circle' && !g.arc && !g.step.hidden);
  for (const id of ['#d1', '#d2']) {
    const { ts, t, g } = f.drawn(id);
    const h = (C.c.x - g.p.x) * g.d.x + (C.c.y - g.p.y) * g.d.y;
    const foot = { x: g.p.x + g.d.x * h, y: g.p.y + g.d.y * h };
    const w = Math.sqrt(Math.max(0, C.r ** 2 - Math.hypot(foot.x - C.c.x, foot.y - C.c.y) ** 2));
    assert.ok(ts[0] <= t(foot) - w + 1e-9 && ts[1] >= t(foot) + w - 1e-9, id);
  }
});

test('K-05: "Tiếp tuyến": tiếp tuyến đi quá tiếp điểm về cả hai phía', () => {
  const f = drawLesson('Tiếp tuyến của đường tròn');
  assert.ok(f.through('d', f.sv.objs.get('A')));
});

test('K-05: đường nối đúng hai điểm có tên vẫn dừng đúng ở điểm (giáo viên không muốn nét thừa)', () => {
  const steps = [P('A', 0, 0), P('M', 4, 3), P('C', 2, -1), P('D', 2, 4),
    { op: 'line', id: 'am', through: ['A', 'M'] }, { op: 'line', id: 'cd', through: ['C', 'D'], show: 'segment' },
    { op: 'intersect', id: 'E', of: ['am', 'cd'] }];
  const sv = solveFigure(steps);
  const mb = figureBounds(sv), ctx = figureTrimContext(sv);
  const cut = trimFigureLine(sv.objs.get('am'), ctx, mb);
  const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-9;
  const A = sv.objs.get('A'), M = sv.objs.get('M');
  assert.ok((near(cut[0], A) && near(cut[1], M)) || (near(cut[0], M) && near(cut[1], A)));
  assert.ok(EXT_TAIL > 0.1 && EXT_TAIL < 0.2);
});

// ---------------------------------------------------------------- K-29
test('K-29: điểm đã Ẩn và điểm không tên không kéo dài đường', () => {
  const steps = [P('A', 0, 0), P('B', 2, 0),
    { op: 'line', id: 'ab', through: ['A', 'B'] },
    { op: 'on', id: 'P', of: 'ab', near: [8, 0], userHidden: true },
    { op: 'on', id: 'Q', of: 'ab', near: [-6, 0], label: '' },
    { op: 'point', id: 'K', at: [1, 3] }];
  const sv = solveFigure(steps);
  const mb = figureBounds(sv);
  const ctx = figureTrimContext(sv);
  assert.deepEqual(ctx.pts.map((g) => g.step.id).sort(), ['A', 'B', 'K']);
  const xs = trimFigureLine(sv.objs.get('ab'), ctx, mb).map((q) => q.x).sort((a, b) => a - b);
  assert.ok(Math.abs(xs[0]) < 1e-9 && Math.abs(xs[1] - 2) < 1e-9, xs.join(' '));
});

// ---------------------------------------------------------------- K-08
test('K-08: mọi bài mẫu — kéo điểm tự do, các đoạn kí hiệu "bằng nhau" vẫn bằng nhau', () => {
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const moves = [[2, 0], [0, 1.5], [-1, 0.7], [1.3, -0.8], [3, 1]];
  for (const b of LESSONS) {
    for (const p of b.steps.filter((s) => s.op === 'point' && !s.hidden)) {
      for (const [dx, dy] of moves) {
        const steps = lessonSteps(b.id);
        const q = steps.find((s) => s.id === p.id);
        q.at = [q.at[0] + dx, q.at[1] + dy];
        const sv = solveFigure(steps);
        for (const s of steps) {
          if (s.op !== 'equal_marks') continue;
          const L = s.of.map(([a, c]) => (sv.objs.get(a) && sv.objs.get(c) ? D(sv.objs.get(a), sv.objs.get(c)) : null));
          if (L.includes(null)) continue; // hình tạm biến mất (hai cung không cắt nhau)
          assert.ok(Math.max(...L) - Math.min(...L) < 1e-6 * Math.max(1, ...L),
            `${b.ten}: kéo ${p.id} (${dx}; ${dy}) → ${s.of.map((x) => x.join('')).join(' = ')}: ${L.map((x) => x.toFixed(2)).join(' / ')}`);
        }
      }
    }
  }
});

// ---------------------------------------------------------------- K-10
test('K-10: tên ảnh không trùng tên điểm của hình khác trên bảng', () => {
  const TRI = [P('A', 0, 0), P('B', 4, 0), P('C', 1, 3), { op: 'polygon', of: ['A', 'B', 'C'] }];
  let n = 0;
  const env = { aux: (p) => `#${p}${++n}`, axisRef: (a) => a, boardNames: new Set(['A', 'B', 'C', "A'", "B'", "C'"]) };
  const res = buildTransform(TRI, solveFigure(TRI), [], { kind: 'rotate', center: 'C', angle: 60 }, env);
  const names = res.steps.filter((s) => s.op === 'rotate').map((s) => s.label ?? s.id);
  assert.deepEqual(names, ["A''", "B''"]); // C là tâm quay: ảnh là chính nó
  // Không truyền boardNames (dữ liệu / lời gọi cũ): như trước.
  const r0 = buildTransform(TRI, solveFigure(TRI), [], { kind: 'rotate', center: 'C', angle: 60 }, { aux: env.aux, axisRef: env.axisRef });
  assert.deepEqual(r0.steps.filter((s) => s.op === 'rotate').map((s) => s.id), ["A'", "B'"]);
});

test('K-10: thanh trượt mới tránh chữ "6 cm" phía trên hình', () => {
  const box = { minX: 100, minY: 200, maxX: 400, maxY: 400 };
  const free = placeSlider(box, [], { w: 150 });
  assert.deepEqual(free, { x: 134, y: 178 }); // chỗ cũ (trên-trái) khi không vướng gì
  const label = { minX: 120, minY: 150, maxX: 170, maxY: 170 }; // chữ "6 cm" nằm đúng chỗ cũ
  const at = placeSlider(box, [label], { w: 150 });
  const r = { minX: at.x - 34, maxX: at.x + 150 + 14, minY: at.y - 34, maxY: at.y + 14 };
  assert.ok(r.maxX < label.minX || r.minX > label.maxX || r.maxY < label.minY || r.minY > label.maxY, JSON.stringify(at));
  // Sát thanh tiêu đề: không đặt phía trên.
  const low = placeSlider(box, [], { w: 150, top: 190 });
  assert.ok(low.y - 34 >= 190);
});

// ---------------------------------------------------------------- NV-6
test('NV-6: ảnh của đường không có điểm tên không biến mất khi đường gốc quay đúng 90°', () => {
  const base = [P('A', 0, 0), P('B', 4, 0), P('O', -3, -2), { op: 'perp_bisector', id: 'd', of: ['A', 'B'] }];
  let n = 0;
  const env = { aux: (p) => `#${p}${++n}`, axisRef: (a) => a };
  const res = buildTransform(base, solveFigure(base), [{ kind: 'curve', ref: { step: 'd' } }], { kind: 'rotate', center: 'O', angle: 30 }, env);
  assert.ok(!res.error, res.error);
  const steps = [...base, ...res.steps];
  const img = res.steps.find((s) => s.op === 'line' && !s.hidden).id;
  steps.find((s) => s.id === 'B').at = [0, 4]; // trung trực quay đúng 90°
  const sv = solveFigure(steps);
  assert.deepEqual(sv.errors, []);
  const g = sv.objs.get(img), d = sv.objs.get('d');
  // Ảnh = đường d quay 30° quanh O: phương lệch 30°, và ảnh của chân vuông góc từ O nằm trên ảnh.
  const ang = Math.abs(Math.atan2(d.d.x * g.d.y - d.d.y * g.d.x, d.d.x * g.d.x + d.d.y * g.d.y)) * 180 / Math.PI;
  assert.ok(Math.abs(ang - 30) < 1e-6 || Math.abs(ang - 150) < 1e-6, String(ang));
});

// ---------------------------------------------------------------- NV-4
test('NV-4: kí hiệu thêm sau hiện ở bước đã có đủ điểm, không dồn về bước cuối', () => {
  const steps = lessonSteps(LESSONS.find((b) => b.ten === 'Tam giác đều').id);
  steps.push({ op: 'equal_marks', of: [['A', 'B'], ['A', 'C']], count: 2 });
  const g = displaySteps(steps);
  const where = g.findIndex((x) => x.raw.some((s) => s.op === 'equal_marks' && s.count === 2));
  const hasC = g.findIndex((x) => x.raw.some((s) => s.id === 'C'));
  assert.equal(where, hasC);
  assert.ok(where < g.length - 1);
  // Đề AI "ba đường cao": kí hiệu góc vuông ghi cuối nhưng hiện cùng bước có chân đường cao.
  const ai = [P('A', 1, 4), P('B', 0, 0), P('C', 6, 0), { op: 'polygon', of: ['A', 'B', 'C'] },
    { op: 'foot', id: 'D', from: 'A', to: 'BC' }, { op: 'segment', of: ['A', 'D'] },
    { op: 'foot', id: 'E', from: 'B', to: 'AC' }, { op: 'segment', of: ['B', 'E'] },
    { op: 'right_angle', of: ['A', 'D', 'C'] }];
  const ga = displaySteps(ai);
  assert.ok(ga[1].raw.some((s) => s.op === 'right_angle'));
  assert.equal(ga.length, 3);
});

// ---------------------------------------------------------------- G-02
test('G-02: tam giác 224/224/200 không tự thành tam giác đều; HCN 200×170 không thành hình vuông', () => {
  // Cân: đáy 200, hai cạnh bên 224 (toạ độ bảng).
  const h = Math.sqrt(224 ** 2 - 100 ** 2);
  const tri = orderVertices([{ x: 100, y: 300 }, { x: 300, y: 300 }, { x: 200, y: 300 - h }]);
  const t = analyzeTriangle(tri);
  assert.ok(!t.detected.some((d) => d.variant === 'equilateral'));
  assert.equal(t.suggest.variant, 'isosceles');
  // Lệch nhỏ (≤ 4%) vẫn làm tròn thành tam giác đều.
  const h2 = Math.sqrt(204 ** 2 - 100 ** 2);
  assert.equal(analyzeTriangle(orderVertices([{ x: 100, y: 300 }, { x: 300, y: 300 }, { x: 200, y: 300 - h2 }])).suggest.variant, 'equilateral');
  const rect = orderVertices([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 170 }, { x: 0, y: 170 }]);
  assert.equal(analyzeQuad(rect).suggest.variant, 'rectangle');
  const sq = orderVertices([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 194 }, { x: 0, y: 194 }]);
  assert.equal(analyzeQuad(sq).suggest.variant, 'square');
});

test('G-02: gạch vẽ tay lên cạnh tam giác đều (gạch tự động) đổi cả nhóm, không ra 2/1/1', () => {
  const pts = orderVertices([{ x: 100, y: 300 }, { x: 300, y: 300 }, { x: 200, y: 300 - 100 * Math.sqrt(3) }]);
  const o = { id: 'p1', type: 'polygon', kind: 'triangle', color: '#000', variant: 'equilateral', pts: regularize(pts, 'equilateral'), labels: ['A', 'B', 'C'] };
  const res = toFigure([o]);
  const marks = res.steps.filter((s) => s.op === 'equal_marks');
  assert.equal(marks.length, 1);
  assert.ok(marks[0].auto && marks[0].of.length === 3);
  assert.ok(retickAutoGroup(res.steps, marks[0], 2));
  const after = res.steps.filter((s) => s.op === 'equal_marks');
  assert.equal(after.length, 1);
  assert.equal(after[0].count, 2);
  assert.equal(after[0].of.length, 3);
  // Hai nhóm tự động (hình bình hành): nhóm kia đang 2 gạch thì đổi sang số gạch cũ.
  const steps = [{ op: 'equal_marks', of: [['A', 'B'], ['C', 'D']], count: 1, auto: true },
    { op: 'equal_marks', of: [['B', 'C'], ['D', 'A']], count: 2, auto: true }];
  retickAutoGroup(steps, steps[0], 2);
  assert.deepEqual(steps.map((s) => s.count), [2, 1]);
  // Kí hiệu do giáo viên / AI ghi (không auto): không đụng tới (main.js tách riêng đoạn như trước).
  const plain = [{ op: 'equal_marks', of: [['M', 'B'], ['M', 'C']] }];
  assert.equal(retickAutoGroup(plain, plain[0], 2), false);
});

test('R2: biến hình cả hình — ảnh của nét dựng (tia thước đo góc) vẫn là nét dựng, không hiện thành đường xanh', () => {
  const steps = [P('A', 0, 0), P('B', 5, 0),
    { op: 'angle_ray', id: '#t1', vertex: 'A', from: 'B', angle: 50, dir: 1, show: 'ray', thin: true, label: 'x' },
    { op: 'angle_point', id: 'C', vertex: 'A', from: 'B', angle: 50, length: 4 }, { op: 'polygon', of: ['A', 'B', 'C'] }];
  let n = 0;
  const env = { aux: (p) => `#${p}${++n}`, axisRef: (a) => a };
  const res = buildTransform(steps, solveFigure(steps), [], { kind: 'rotate', center: 'C', angle: 90 }, env);
  const lines = res.steps.filter((s) => s.op === 'line');
  assert.equal(lines.length, 1);
  assert.ok(lines[0].construction && lines[0].thin);
  const all = [...steps, ...res.steps];
  assert.ok(constructionSteps(all).has(lines[0]));
});
