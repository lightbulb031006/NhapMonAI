import assert from 'node:assert/strict';
import test from 'node:test';

import {
  bbox, canUnfold, convexOverlap, curvedNet, dimFields, faceArea3, fmtVN, measures, netPose, netTree, normDims,
  parseDim, polyModel, polyVolume, revCaption, revModel, sceneScale, solidDims, solidFormulas,
} from '../../boards/static/boards/js/solidmath.js';

const near = (a, b, eps = 1e-6, msg) => assert.ok(Math.abs(a - b) < eps, `${msg || ''} ${a} ≠ ${b}`);
const POLY = [
  ['cube', {}, { a: 3 }],
  ['box', {}, { a: 6, b: 2, c: 4 }],
  ['box', {}, { a: 1, b: 1, c: 10 }],
  ['tri_prism', {}, { a: 3, b: 4, c: 5, h: 2 }],
  ['tri_prism', {}, { a: 4, b: 4, c: 4, h: 9 }],
  ['tetrahedron', {}, { a: 5 }],
  ['tri_pyramid', {}, { a: 4, h: 1 }],
  ['tri_pyramid', {}, { a: 2, h: 12 }],
  ['square_pyramid', {}, { a: 4, h: 3 }],
  ['square_pyramid', { base: 'rectangle' }, { a: 6, b: 2, h: 5 }],
  ['tri_pyramid', { apex_over: 'A', labels: ['S', 'A', 'B', 'C'] }, { a: 4, h: 4 }],
  ['square_pyramid', { apex_over: 'B', labels: ['S', 'A', 'B', 'C', 'D'] }, { a: 4, h: 6 }],
  ['pyramid_frustum', {}, { a: 5, b: 4.5, h: 0.5 }],
  ['pyramid_frustum', {}, { a: 4, b: 1, h: 6 }],
];
const name = (k, o, d) => `${k} ${JSON.stringify(o)} ${JSON.stringify(d)}`;

test('kích thước: đọc số kiểu Việt Nam, mặc định, báo lỗi dễ hiểu', () => {
  assert.equal(parseDim('2,5'), 2.5);
  assert.equal(parseDim(' 3.25 '), 3.25);
  assert.equal(parseDim('abc'), null);
  assert.equal(parseDim('-2'), null);
  assert.deepEqual(normDims('cube', null).dims, { a: 4 });
  assert.deepEqual(normDims('box', { a: '6', b: '' }).dims, { a: 6, b: 3, c: 3 });
  assert.match(normDims('cube', { a: 0 }).error, /số dương/);
  assert.match(normDims('cube', { a: 'x' }).error, /số dương/);
  assert.match(normDims('cylinder', { r: 2000 }).error, /quá lớn/);
  assert.match(normDims('tri_prism', { a: 1, b: 2, c: 5 }).error, /không tạo thành tam giác/);
  assert.match(normDims('pyramid_frustum', { a: 2, b: 3 }).error, /nhỏ hơn cạnh đáy lớn/);
  assert.match(normDims('frustum', { R: 1, r: 2 }).error, /nhỏ hơn bán kính đáy lớn/);
  assert.match(normDims('box', { a: 100, b: 1, c: 1 }).error, /chênh nhau/);
  // Dữ liệu cũ hỏng → vẽ theo mặc định, không lỗi.
  assert.deepEqual(solidDims('cone', { r: -1 }), { r: 3, h: 6 });
  assert.deepEqual(dimFields('tri_prism', {}, ['M', 'N', 'P']).map((f) => f.label).slice(0, 3), ['Cạnh đáy NP', 'Cạnh đáy PM', 'Cạnh đáy MN']);
  assert.equal(dimFields('square_pyramid', { base: 'rectangle' }).length, 3);
  assert.equal(fmtVN(16 * Math.PI), '50,27');
  assert.equal(fmtVN(48), '48');
});

test('bảng cũ (không có dims) giữ cỡ hình như trước', () => {
  const ext = (k, o = {}) => Math.max(...bbox(polyModel(k, null, o).verts).size) * sceneScale(k, null, o);
  near(ext('cube'), 2.2, 1e-9);
  near(ext('box'), 3.2, 1e-9);
  near(ext('square_pyramid', { base: 'rectangle' }), 3.2, 1e-9);
  near(sceneScale('cylinder') * 4, 2.4, 1e-9); // h = 4 cm → 2,4 như hình cũ
  near(sceneScale('sphere') * 3, 1.5, 1e-9);
  // Thứ tự mặt giữ như cũ (màu mặt đã tô vẫn đúng mặt): mặt 0 là đáy, nằm dưới cùng.
  for (const [k, o, d] of POLY) {
    const m = polyModel(k, d, o);
    const ymin = Math.min(...m.verts.map((v) => v[1]));
    for (const i of m.faces[0]) near(m.verts[i][1], ymin, 1e-9, name(k, o, d));
  }
  const sp = polyModel('square_pyramid', null, { apex_over: 'A', labels: ['S', 'A', 'B', 'C', 'D'] });
  near(sp.verts[0][0], sp.verts[1][0], 1e-9); // S nằm thẳng trên A
  near(sp.verts[0][2], sp.verts[1][2], 1e-9);
});

test('công thức S_xq, S_tp, V khớp với số đo trên hình dựng', () => {
  for (const [k, o, d] of POLY) {
    const m = polyModel(k, d, o), ms = measures(k, d, o);
    const area = m.faces.reduce((s, f) => s + faceArea3(f.map((i) => m.verts[i])), 0);
    near(ms.stp, area, 1e-9, `S_tp ${name(k, o, d)}`);
    near(ms.v, polyVolume(m.verts, m.faces), 1e-9, `V ${name(k, o, d)}`);
  }
  // Số trong SGK
  assert.deepEqual(measures('cube', { a: 4 }), { sxq: 64, stp: 96, v: 64 });
  assert.deepEqual(measures('box', { a: 5, b: 3, c: 3 }), { sxq: 48, stp: 78, v: 45 });
  const pr = measures('tri_prism', { a: 3, b: 4, c: 5, h: 2 });
  near(pr.sday, 6); near(pr.sxq, 24); near(pr.stp, 36); near(pr.v, 12);
  const sp = measures('square_pyramid', { a: 6, h: 4 }); // trung đoạn 5
  near(sp.d, 5); near(sp.sxq, 60); near(sp.stp, 96); near(sp.v, 48);
  near(measures('pyramid_frustum', { a: 4, b: 2, h: 3 }).v, 28);
  const cy = measures('cylinder', { r: 2, h: 5 });
  near(cy.sxq, 20 * Math.PI); near(cy.stp, 28 * Math.PI); near(cy.v, 20 * Math.PI);
  const co = measures('cone', { r: 3, h: 4 });
  near(co.l, 5); near(co.sxq, 15 * Math.PI); near(co.stp, 24 * Math.PI); near(co.v, 12 * Math.PI);
  const fr = measures('frustum', { R: 4, r: 1, h: 4 });
  near(fr.l, 5); near(fr.sxq, 25 * Math.PI); near(fr.stp, 42 * Math.PI); near(fr.v, 28 * Math.PI);
  const sh = measures('sphere', { R: 3 });
  near(sh.s, 36 * Math.PI); near(sh.v, 36 * Math.PI);
  // Hình nón cụt = hình nón lớn − hình nón nhỏ
  const big = measures('cone', { r: 4, h: 16 / 3 }), small = measures('cone', { r: 1, h: 4 / 3 });
  near(fr.v, big.v - small.v); near(fr.sxq, big.sxq - small.sxq);
});

test('dòng công thức có thay số, dấu phẩy thập phân, π gọn', () => {
  const cy = solidFormulas('cylinder', { r: 2, h: 4 });
  assert.equal(cy.length, 3);
  assert.match(cy[0].tex, /S_\{xq\} = 2\\pi r h = 2\\pi\\cdot 2\\cdot 4 = 16\\pi \\approx 50\{,\}27/);
  assert.match(cy[2].tex, /16\\pi/);
  const co = solidFormulas('cone', { r: 3, h: 4 });
  assert.match(co[0].tex, /= 5\\ /); // đường sinh l = 5
  assert.match(co[1].tex, /15\\pi/);
  const box = solidFormulas('box', { a: 2.5, b: 2, c: 4 });
  assert.match(box[2].tex, /2\{,\}5\\cdot 2\\cdot 4 = 20/);
  assert.match(solidFormulas('square_pyramid', { a: 6, h: 4 })[1].tex, /d = .* = 5/);
  assert.match(solidFormulas('tri_pyramid', null, { apex_over: 'A', labels: ['S', 'A', 'B', 'C'] }).map((f) => f.tex).join(' '), /tổng diện tích các mặt bên/);
  assert.equal(solidFormulas('sphere').length, 2);
  for (const k of ['cube', 'box', 'tri_prism', 'tetrahedron', 'tri_pyramid', 'square_pyramid', 'pyramid_frustum', 'cylinder', 'cone', 'frustum', 'sphere']) {
    const L = solidFormulas(k);
    assert.ok(L.length >= 2, k);
    for (const f of L) { assert.ok(f.name && f.tex, k); assert.ok(!/NaN|undefined|Infinity/.test(f.tex), `${k}: ${f.tex}`); }
  }
});

test('khai triển khối đa diện: gập kín = khối, mở hết = phẳng trên mặt đáy, không mặt nào chồng nhau', () => {
  for (const [k, o, d] of POLY) {
    const m = polyModel(k, d, o), tree = netTree(m.verts, m.faces, 0);
    assert.equal(tree.length, m.faces.length, `mọi mặt đều có trong lưới: ${name(k, o, d)}`);
    // t = 0: trùng khối
    const P0 = netPose(m, tree, 0);
    P0.forEach((f, fi) => f.forEach((p, j) => { const v = m.verts[m.faces[fi][j]]; for (let c = 0; c < 3; c++) near(p[c], v[c], 1e-9); }));
    // t = 1: mọi đỉnh nằm trên mặt phẳng đáy
    const P = netPose(m, tree, 1);
    const ymin = Math.min(...m.verts.map((v) => v[1]));
    for (const f of P) for (const p of f) near(p[1], ymin, 1e-9, `phẳng ${name(k, o, d)}`);
    // Diện tích từng mặt giữ nguyên (quay là phép dời hình)
    P.forEach((f, fi) => near(faceArea3(f), faceArea3(m.faces[fi].map((i) => m.verts[i])), 1e-9));
    // Không có hai mặt chồng lên nhau (phần giao có diện tích ≈ 0)
    const flat = P.map((f) => f.map((p) => [p[0], p[2]]));
    for (let i = 0; i < flat.length; i++) {
      for (let j = i + 1; j < flat.length; j++) {
        assert.ok(convexOverlap(flat[i], flat[j]) < 1e-6, `mặt ${i} và ${j} chồng nhau: ${name(k, o, d)}`);
      }
    }
    // Lưới mở hết rộng hơn khối (thật sự trải ra)
    const s1 = bbox(P.flat()).size, s0 = bbox(m.verts).size;
    assert.ok(Math.max(s1[0], s1[2]) > Math.max(s0[0], s0[2]) * 1.2, name(k, o, d));
  }
  // Kiểm tra chính hàm đo chồng: hai hình vuông lệch nửa cạnh chồng 1/2
  near(convexOverlap([[0, 0], [2, 0], [2, 2], [0, 2]], [[1, 0], [3, 0], [3, 2], [1, 2]]), 2);
  assert.equal(convexOverlap([[0, 0], [1, 0], [1, 1], [0, 1]], [[1, 0], [2, 0], [2, 1], [1, 1]]), 0);
});

test('khai triển giữa chừng: các mặt quay dần, mặt đáy đứng yên', () => {
  const m = polyModel('cube', { a: 2 }), tree = netTree(m.verts, m.faces, 0);
  const P = netPose(m, tree, 0.5);
  P[0].forEach((p, j) => assert.deepEqual(p, m.verts[m.faces[0][j]]));
  // Mặt bên quay 45° quanh cạnh đáy: đỉnh trên cách mặt đáy 2·sin 45°
  const ymin = -1;
  const side = P[2].map((p) => p[1] - ymin).sort((a, b) => a - b);
  near(side[3], 2 * Math.SQRT1_2, 1e-9);
});

// Điểm trong đa giác (không cần lồi) — kiểm tra đáy không đè lên mặt xung quanh.
function inside(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

test('khai triển hình trụ, nón, nón cụt: đúng kích thước, nằm phẳng, đáy không đè mặt xung quanh', () => {
  const cases = [['cylinder', { r: 2, h: 5 }], ['cylinder', { r: 3, h: 1 }], ['cone', { r: 3, h: 4 }], ['cone', { r: 5, h: 2 }], ['cone', { r: 1, h: 8 }],
    ['frustum', { R: 2, r: 1, h: 4 }], ['frustum', { R: 4, r: 3, h: 1 }]];
  for (const [k, d] of cases) {
    // Gập kín: vành đáy là đường tròn bán kính r trên y = 0
    const n0 = curvedNet(k, d, 0);
    const R = k === 'frustum' ? d.R : d.r;
    for (const p of n0.rims[0]) { near(Math.hypot(p[0], p[2]), R, 1e-9); near(p[1], 0, 1e-9); }
    if (k !== 'cone') for (const p of n0.rims[1]) near(p[1], d.h, 1e-9);
    const n = curvedNet(k, d, 1);
    const all = [...n.rims.flat(), ...n.discs.flatMap((c) => c.rim)];
    for (const p of all) near(p[1], 0, 1e-9, `phẳng ${k}`);
    // Độ dài vành sau khi trải = chu vi đáy (lăn không trượt)
    const arc = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[2] - pts[i][2]), 0);
    near(arc(n.rims[0]), 2 * Math.PI * R, 2 * Math.PI * R * 2e-3, `chu vi ${k}`); // dây cung 64 đoạn
    if (k === 'cylinder') {
      near(arc(n.rims[1]), 2 * Math.PI * d.r, 2 * Math.PI * d.r * 2e-3);
      near(Math.hypot(...n.rims[0][0].map((v, i) => v - n.rims[1][0][i])), d.h, 1e-9); // cạnh bên = h
    }
    if (k !== 'cylinder') {
      // mọi điểm vành ngoài cách đỉnh (đã trải) đúng đường sinh l của hình nón (lớn)
      const H = k === 'cone' ? d.h : (d.h * d.R) / (d.R - d.r), l = Math.hypot(R, H);
      for (const p of n.rims[0]) near(Math.hypot(p[0] - n.apex[0], p[2] - n.apex[2]), l, 1e-9);
    }
    // Đáy không nằm đè lên mặt xung quanh
    const outline = [...n.rims[0], ...n.rims[1].slice().reverse()].map((p) => [p[0], p[2]]);
    for (const c of n.discs) {
      const r = Math.hypot(c.rim[0][0] - c.c[0], c.rim[0][2] - c.c[2]);
      for (let i = 0; i < 24; i++) {
        for (const f of [0.2, 0.6, 0.97]) {
          const t = (2 * Math.PI * i) / 24;
          const p = [c.c[0] + r * f * Math.cos(t), c.c[2] + r * f * Math.sin(t)];
          assert.ok(!inside(p, outline), `${k} ${JSON.stringify(d)}: đáy đè mặt xung quanh tại ${p}`);
        }
      }
    }
  }
  assert.equal(curvedNet('sphere', null, 1), null);
  assert.equal(canUnfold('sphere'), false);
  assert.equal(canUnfold('cylinder'), true);
});

test('phép quay: hình phẳng sinh ra khối, câu giải thích dùng đúng tên điểm', () => {
  const cy = revModel('cylinder', { r: 2, h: 4 }, ['O', "O'"]);
  assert.deepEqual(cy.shape, [[0, -2], [2, -2], [2, 2], [0, 2]]);
  assert.deepEqual(cy.axis, [-2, 2]);
  assert.deepEqual(cy.pts.map((p) => p.name), ['O', 'A', "A'", "O'"]);
  const co = revModel('cone', { r: 3, h: 4 }, ['S', 'O']);
  assert.equal(co.shape.length, 3);
  assert.deepEqual(co.gen, [[3, -2], [0, 2]]);
  const sp = revModel('sphere', { R: 2 }, ['I']);
  for (const [x, y] of sp.gen) near(Math.hypot(x, y), 2, 1e-9);
  assert.equal(sp.pts[2].name, 'I');
  assert.ok(revModel('frustum', null));
  assert.equal(revModel('cube', null), null);
  assert.match(revCaption('cone', ['S', 'H']), /tam giác SHA vuông tại H/);
  assert.match(revCaption('cylinder'), /hình chữ nhật OAA'O'/);
  assert.match(revCaption('sphere'), /nửa hình tròn/);
});

// ---- Đợt sửa lỗi S2 ----
test('S2-8: parseDim theo quy tắc chung vnum.js', () => {
  assert.equal(parseDim('1.250'), 1.25);
  assert.equal(parseDim('1.234,5'), 1234.5); // nhóm nghìn + phẩy thập phân (normDims báo quá lớn)
  assert.equal(parseDim('2 5'), null); // không ghép "2 5" thành 25
  assert.equal(parseDim('−2'), null); // số âm vẫn không nhận
  assert.equal(parseDim('1e2'), null);
  assert.match(normDims('cube', { a: '2 5' }).error, /số dương/);
});
