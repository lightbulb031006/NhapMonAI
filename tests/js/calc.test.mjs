// Chạy: node --test tests/js/calc.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CFG, V, analyze, analyzeAll, evalToks, fmt, ineqSolve, keysOf, numToks, planKeys, planKeysAll, polyFrom, rootsTex,
  solveLin, stat1, statNumbers, textToks, toksTex, tree, parseList,
} from '../../boards/static/boards/js/calc.js';

const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;
const calc = (s) => evalToks(textToks(s, { x: 'X', y: 'Y', z: 'Z' }));
const reset = () => Object.assign(CFG, { ang: 'D', out: 'math', fix: null, sci: 0, eng: 0, mixed: false });

test('tính biểu thức: phân số, căn, lũy thừa, lượng giác (độ), giai thừa', () => {
  reset();
  assert.equal(calc('(3/4 + 1/2)*sqrt(16)'), 5);
  assert.ok(near(calc('2^10'), 1024));
  assert.ok(near(calc('sin(30)'), 0.5));
  assert.equal(calc('cos(90)'), 0); // góc đặc biệt: đúng 0, không 6e-17
  assert.equal(evalToks(['5', '!']), 120);
  assert.throws(() => calc('1/0'));
  assert.throws(() => evalToks(['2', '+']));
  CFG.ang = 'R';
  assert.ok(near(calc('sin(pi/2)'), 1));
  reset();
});

test('định dạng kết quả kiểu Math: phân số, căn, π; Fix/Dec', () => {
  reset();
  assert.equal(fmt(1 / 3), '\\frac{1}{3}');
  assert.equal(fmt(Math.sqrt(8)), '2\\sqrt{2}');
  assert.equal(fmt(Math.PI / 2), '\\frac{\\pi}{2}');
  assert.equal(fmt(-0.75), '-\\frac{3}{4}');
  CFG.out = 'dec';
  assert.equal(fmt(1 / 4), '0.25');
  CFG.fix = 2;
  assert.equal(fmt(2 / 3), '0.67');
  reset();
  CFG.mixed = true;
  assert.equal(fmt(7 / 3), '2\\frac{1}{3}');
  reset();
});

test('phương trình bậc 2, 3 (nghiệm đúng, căn, phức) và đa thức đọc từ hàm', () => {
  reset();
  assert.deepEqual(rootsTex([1, -3, 2]).roots.map((r) => r.re).sort(), [1, 2]);
  assert.deepEqual(rootsTex([2, -3, 1]).roots.map((r) => r.tex).sort(), ['1', '\\frac{1}{2}']);
  assert.deepEqual(rootsTex([1, 0, -2]).roots.map((r) => r.tex), ['\\sqrt{2}', '-\\sqrt{2}']);
  const cx = rootsTex([1, 0, 1]).roots;
  assert.ok(cx.every((r) => r.im !== 0) && cx[0].tex.includes('i'));
  const c3 = rootsTex([1, -6, 11, -6]).roots.map((r) => r.re).sort((a, b) => a - b);
  c3.forEach((v, i) => assert.ok(near(v, i + 1, 1e-9)));
  assert.equal(rootsTex([1, -2, 1]).roots.length, 1); // nghiệm kép
  assert.deepEqual(polyFrom((x) => 2 * x * x - 3 * x + 1, 6), [2, -3, 1]);
});

test('hệ phương trình bậc nhất 2, 3 ẩn; vô nghiệm / vô số nghiệm', () => {
  const s2 = solveLin([[1, 2, 5], [3, -1, 1]]);
  assert.ok(near(s2.x[0], 1) && near(s2.x[1], 2));
  const s3 = solveLin([[1, 1, 1, 6], [2, -1, 1, 3], [1, 2, -1, 2]]);
  [1, 2, 3].forEach((v, i) => assert.ok(near(s3.x[i], v)));
  assert.equal(solveLin([[1, 1, 2], [2, 2, 5]]).sing, 'none');
  assert.equal(solveLin([[1, 1, 2], [2, 2, 4]]).sing, 'inf');
});

test('bất phương trình đa thức', () => {
  reset();
  assert.deepEqual(ineqSolve([1, 0, -4], '>'), ['x<-2', '2<x']);
  assert.deepEqual(ineqSolve([1, 0, -4], '≤'), ['-2\\le x\\le 2']);
  assert.deepEqual(ineqSolve([1, 0, 1], '<'), ['\\text{Vô nghiệm}']);
  assert.deepEqual(ineqSolve([1, -2, 1], '>'), ['x\\ne 1']);
});

test('đọc đề bài: biểu thức, phương trình, hệ, bất phương trình, bảng giá trị, số liệu', () => {
  reset();
  assert.equal(analyze('(3/4 + 1/2)·√16').k, 'expr');
  const p = analyze('2x² − 3x + 1 = 0');
  assert.equal(p.k, 'poly');
  assert.deepEqual(p.c, [2, -3, 1]);
  const s = analyze('x + 2y = 5; 3x − y = 1');
  assert.equal(s.k, 'sys');
  assert.deepEqual(s.M, [[1, 2, 5], [3, -1, 1]]);
  assert.equal(analyze('x² − 4 > 0').k, 'ineq');
  assert.equal(analyze('y = x² − 2x').k, 'table');
  assert.equal(analyze('Giải phương trình $x^{2}-5x+6=0$').k, 'poly');
  assert.ok(analyze('Xin chào').err);
  assert.deepEqual(statNumbers('7; 8; 9; 6,5'), [7, 8, 9, 6.5]);
  assert.deepEqual(statNumbers('Điểm: 5, 6, 7, 8'), [5, 6, 7, 8]);
  assert.deepEqual(statNumbers('1,5 2 3,5'), [1.5, 2, 3.5]);
  assert.equal(statNumbers('x + 1 = 2'), null);
  assert.equal(statNumbers('1; 2'), null);
  assert.equal(analyzeAll('4; 5; 6').k, 'stat');
});

test('dãy phím để xem lại cách bấm (khớp bàn phím máy tính)', () => {
  assert.deepEqual(keysOf(['frac(', '3', '|', '4', ')']), ['FRAC', 'K3', 'RIGHT', 'K4', 'RIGHT']);
  assert.deepEqual(keysOf(numToks(-2.5)), ['NEG', 'FRAC', 'K5', 'RIGHT', 'K2', 'RIGHT']);
  const k = planKeys(analyze('2x² − 3x + 1 = 0'));
  assert.deepEqual(k.slice(0, 4), ['MENU', 'K9', 'K2', 'K2']);
  assert.equal(k[k.length - 1], 'EQ');
  assert.deepEqual(planKeys(analyze('1 + 2'), false), ['AC', 'K1', 'ADD', 'K2', 'EQ']);
  const st = planKeysAll(analyzeAll('4; 5; 6'));
  assert.deepEqual(st, ['MENU', 'K6', 'K1', 'K4', 'EQ', 'K5', 'EQ', 'K6', 'EQ', 'EQ']);
});

test('hiển thị tự nhiên (LaTeX) của dãy phím đang gõ', () => {
  assert.equal(toksTex(['frac(', '1', '|', '2', ')']), '\\frac{1}{2}');
  assert.equal(toksTex(['sqrt(', '2', ')', '*', 'π']), '\\sqrt{2}\\times \\pi ');
  assert.ok(toksTex(['frac(', '|', ')']).includes('\\square')); // ô trống
  assert.equal(parseList(tree(['2', 'X'])).n, 'b'); // 2x = 2·x
});

test('thống kê một biến: trung bình, độ lệch chuẩn, tứ phân vị theo SGK, mốt, tần số', () => {
  const r = stat1([1, 2, 3, 4], null);
  assert.equal(r.n, 4);
  assert.equal(r.mean, 2.5);
  assert.ok(near(r.sigma, Math.sqrt(1.25)) && near(r.s, Math.sqrt(5 / 3)));
  assert.deepEqual([r.q1, r.med, r.q3], [1.5, 2.5, 3.5]);
  const o = stat1([2, 4, 6, 8, 10], null); // n lẻ: không kể trung vị
  assert.deepEqual([o.q1, o.med, o.q3], [3, 6, 9]);
  const f = stat1([5, 6, 7], [2, 5, 3]); // 5 5 6 6 6 6 6 7 7 7
  assert.equal(f.n, 10);
  assert.ok(near(f.mean, 6.1));
  assert.deepEqual(f.modes, [6]);
  assert.deepEqual([f.q1, f.med, f.q3], [6, 6, 7]);
  assert.deepEqual(stat1([1, 2, 3], null).modes, []); // mọi giá trị cùng tần số: không có mốt
  assert.equal(stat1([], null), null);
});

test('biến nhớ V dùng được trong biểu thức', () => {
  V.A = 3;
  assert.equal(evalToks(['2', 'A']), 6);
  V.A = 0;
});

// ---- Đợt sửa lỗi S2 ----
const realRoots = (c) => rootsTex(c).roots.filter((r) => r.im === 0);
const solveRoots = (c) => rootsTex(c).roots.map((r) => [r.tex, r.im === 0 ? r.re : 'phức', r.mult || 1]);

test('S2-1: nghiệm bội tìm đúng (nghiệm hữu tỉ trước, rồi chia đa thức), không ra nghiệm phức giả', () => {
  reset();
  // (x−1)³ = 0
  assert.deepEqual(solveRoots([1, -3, 3, -1]), [['1', 1, 3]]);
  // (x−1)²(x−2) = 0: nghiệm đúng 1, không phải 1.000000048
  assert.deepEqual(solveRoots([1, -4, 5, -2]), [['2', 2, 1], ['1', 1, 2]]);
  assert.equal(realRoots([1, -4, 5, -2])[1].re, 1);
  // (x+2)³; (x−1)⁴; (x+1)²(x−1)²
  assert.deepEqual(solveRoots([1, 6, 12, 8]), [['-2', -2, 3]]);
  assert.deepEqual(solveRoots([1, -4, 6, -4, 1]), [['1', 1, 4]]);
  assert.deepEqual(solveRoots([1, 0, -2, 0, 1]), [['1', 1, 2], ['-1', -1, 2]]);
  // hệ số phân số: (x − 1/2)²(x + 1/3) = x³ − 2/3·x² − 1/12·x + 1/12
  const q = rootsTex([1, -2 / 3, -1 / 12, 1 / 12]).roots;
  assert.deepEqual(q.map((r) => [r.tex, r.mult || 1]), [['\\frac{1}{2}', 2], ['-\\frac{1}{3}', 1]]);
  // nghiệm 0 bội 2: x⁴ − x² = 0
  assert.deepEqual(solveRoots([1, 0, -1, 0, 0]), [['1', 1, 1], ['0', 0, 2], ['-1', -1, 1]]);
});

test('S2-1: hằng đẳng thức lớp 8 — nghiệm đúng, căn, phức', () => {
  reset();
  assert.deepEqual(solveRoots([1, 6, 9]), [['-3', -3, 2]]); // (x+3)²
  assert.deepEqual(solveRoots([4, 0, -9]).map((r) => r[0]), ['\\frac{3}{2}', '-\\frac{3}{2}']); // (2x−3)(2x+3)
  assert.deepEqual(solveRoots([1, 3, 3, 1]), [['-1', -1, 3]]); // (x+1)³
  assert.deepEqual(solveRoots([1, -6, 12, -8]), [['2', 2, 3]]); // (x−2)³
  const c8 = rootsTex([1, 0, 0, 8]).roots; // x³ + 8 = (x+2)(x² − 2x + 4)
  assert.equal(c8[0].tex, '-2');
  assert.deepEqual(c8.slice(1).map((r) => r.tex).sort(), ['1+\\sqrt{3}\\,i', '1-\\sqrt{3}\\,i']);
  const c1 = rootsTex([1, 0, 0, -1]).roots; // x³ − 1
  assert.equal(c1.filter((r) => r.im === 0).length, 1);
  assert.equal(c1[0].tex, '1');
  // (x² − 2)²: nghiệm kép ±√2 (gcd(P, P') bậc 2)
  assert.deepEqual(solveRoots([1, 0, -4, 0, 4]).map((r) => [r[0], r[2]]), [['\\sqrt{2}', 2], ['-\\sqrt{2}', 2]]);
  // (x² − 2)(x² − 3): bốn nghiệm căn
  assert.deepEqual(solveRoots([1, 0, -5, 0, 6]).map((r) => r[0]), ['\\sqrt{3}', '\\sqrt{2}', '-\\sqrt{2}', '-\\sqrt{3}']);
  // (x − 1)(x² − 2)
  assert.deepEqual(solveRoots([1, -1, -2, 2]).map((r) => r[0]), ['\\sqrt{2}', '1', '-\\sqrt{2}']);
  // hệ số không hữu tỉ: (x − π)², (x − 1)²(x − √2)
  const pi2 = realRoots([1, -2 * Math.PI, Math.PI * Math.PI]);
  assert.equal(pi2.length, 1);
  assert.ok(near(pi2[0].re, Math.PI, 1e-6) && pi2[0].mult === 2);
  const r2 = Math.SQRT2, m = rootsTex([1, -(2 + r2), 1 + 2 * r2, -r2]).roots;
  assert.ok(m.every((r) => r.im === 0), JSON.stringify(m));
  assert.deepEqual(m.map((r) => r.mult || 1).sort(), [1, 2]);
  assert.equal(m.find((r) => r.mult === 2).re, 1); // làm tròn nghiệm gần hữu tỉ rồi kiểm P(x)=0
});

test('S2-1: bất phương trình xét dấu theo bội chẵn/lẻ', () => {
  reset();
  assert.deepEqual(ineqSolve([1, -3, 3, -1], '≥'), ['1\\le x']); // (x−1)³ ≥ 0
  assert.deepEqual(ineqSolve([1, -3, 3, -1], '<'), ['x<1']);
  assert.deepEqual(ineqSolve([1, 6, 12, 8], '>'), ['-2<x']); // (x+2)³ > 0
  assert.deepEqual(ineqSolve([1, -4, 6, -4, 1], '≤'), ['x=1']); // (x−1)⁴ ≤ 0
  assert.deepEqual(ineqSolve([1, -4, 6, -4, 1], '>'), ['x\\ne 1']);
  assert.deepEqual(ineqSolve([1, -4, 6, -4, 1], '≥'), ['\\text{Mọi số thực}']);
  assert.deepEqual(ineqSolve([1, -4, 6, -4, 1], '<'), ['\\text{Vô nghiệm}']);
  assert.deepEqual(ineqSolve([1, -4, 5, -2], '>'), ['2<x']); // (x−1)²(x−2) > 0
  assert.deepEqual(ineqSolve([1, -4, 5, -2], '≤'), ['x\\le 2']);
  assert.deepEqual(ineqSolve([-1, 3, -3, 1], '>'), ['x<1']); // −(x−1)³ > 0
  // đọc từ đề
  const a = analyze('(x − 1)³ ≥ 0');
  assert.equal(a.k, 'ineq');
  assert.deepEqual(ineqSolve(a.c, a.rel), ['1\\le x']);
  const p = analyze('x³ − 3x² + 3x − 1 = 0');
  assert.equal(p.k, 'poly');
  assert.deepEqual(solveRoots(p.c), [['1', 1, 3]]);
});

test('S2-2: dấu nhân "." kiểu SGK không bị coi là số thứ tự', () => {
  reset();
  const val = (s) => { const a = analyze(s); assert.equal(a.k, 'expr', s); return evalToks(a.toks); };
  assert.equal(val('2 . 3 + 4'), 10);
  assert.equal(val('12 . 5'), 60);
  assert.equal(val('(2 + 3) . 4'), 20);
  assert.equal(val('2. 3 + 1'), 7);
  assert.equal(val('1. Tính 2 + 3'), 5); // số thứ tự đầu dòng (theo sau là chữ) vẫn bỏ
  assert.equal(val('2) 4 + 5'), 9);
  assert.equal(val('Bài 3. 2 . 5'), 10);
  assert.equal(val('1,5 + 2.5'), 4); // số thập phân không đổi
});
