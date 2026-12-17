// Phân loại & làm chuẩn đa giác. Mỗi loại suy luận được trở thành "chip" để giáo viên chọn.
import {
  DEG, add, angleAt, angleOf, centroid, cross, dist, len, lerp, norm, projectT, rotate, rotateAbout,
  scale, signedArea, sub,
} from './geom.js';

export const TRI_VARIANTS = ['scalene', 'isosceles', 'right', 'right_isosceles', 'equilateral'];
export const QUAD_VARIANTS = ['generic', 'trapezoid', 'parallelogram', 'rhombus', 'rectangle', 'square'];

const NAMES = {
  scalene: 'Tam giác thường', isosceles: 'Tam giác cân', right: 'Tam giác vuông',
  right_isosceles: 'Tam giác vuông cân', equilateral: 'Tam giác đều',
  generic: 'Tứ giác', trapezoid: 'Hình thang', parallelogram: 'Hình bình hành',
  rhombus: 'Hình thoi', rectangle: 'Hình chữ nhật', square: 'Hình vuông',
};
export const variantName = (v) => NAMES[v] || v;

export function describe(kind, variant, at, labels) {
  const name = labels.join('');
  if (kind === 'triangle') {
    const adj = { scalene: '', isosceles: ' cân', right: ' vuông', right_isosceles: ' vuông cân', equilateral: ' đều' }[variant];
    const tail = at && variant !== 'equilateral' && variant !== 'scalene' ? ` tại ${at}` : '';
    return variant === 'scalene' ? `Tam giác ${name} (thường)` : `Tam giác ${name}${adj}${tail}`;
  }
  if (kind === 'quad') {
    if (variant === 'trapezoid' && at) {
      const [A, B, C, D] = labels;
      return `Hình thang ${name} (${at === 'AB' ? `${A}${B} ∥ ${C}${D}` : `${A}${D} ∥ ${B}${C}`})`;
    }
    return `${variantName(variant)} ${name}`;
  }
  return `Đa giác ${name}`;
}

// Sắp xếp đỉnh theo quy ước: tam giác — A ở trên cùng, đi ngược chiều kim đồng hồ;
// tứ giác — A ở góc trên-trái, đi thuận chiều kim đồng hồ (A, B ở trên; C, D ở dưới).
export function orderVertices(pts) {
  let p = pts.slice();
  const tri = p.length === 3;
  if ((tri && signedArea(p) > 0) || (!tri && signedArea(p) < 0)) p.reverse();
  let start = 0;
  p.forEach((q, i) => {
    const key = tri ? q.y : q.x + q.y;
    const best = tri ? p[start].y : p[start].x + p[start].y;
    if (key < best) start = i;
  });
  return p.slice(start).concat(p.slice(0, start));
}

const angles = (P) => P.map((p, i) => angleAt(P[(i + P.length - 1) % P.length], p, P[(i + 1) % P.length]));
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const ratioOk = (a, b, r) => Math.min(a, b) / Math.max(a, b) >= r;

function parallel(a1, a2, b1, b2, tol) {
  const u = norm(sub(a2, a1)), v = norm(sub(b2, b1));
  return Math.abs(cross(u, v)) < Math.sin(tol);
}

// G-02: chỉ tự làm tròn thành tam giác đều / hình vuông khi các cạnh lệch nhau ít (≤ 4% so với cạnh trung bình).
// Trước đây góc lệch tới 9° vẫn thành tam giác đều (224/224/200 → đều), HCN 200×170 thành hình vuông — "mạnh tay".
// Giáo viên vẫn tự bấm chip "Tam giác đều" / "Hình vuông" được.
export const REGULAR_TOL = 0.04;
const sidesNear = (P, tol = REGULAR_TOL) => {
  const s = P.map((p, i) => dist(p, P[(i + 1) % P.length]));
  const m = s.reduce((t, x) => t + x, 0) / s.length;
  return m > 0 && s.every((x) => Math.abs(x - m) <= tol * m);
};

export function analyzeTriangle(P) {
  const ang = angles(P);
  const detected = [];
  if (ang.every((a) => near(a, 60 * DEG, 9 * DEG)) && sidesNear(P)) detected.push({ variant: 'equilateral' });
  for (let k = 0; k < 3; k++) {
    const u = dist(P[k], P[(k + 1) % 3]), w = dist(P[k], P[(k + 2) % 3]);
    const right = near(ang[k], 90 * DEG, 11 * DEG), iso = ratioOk(u, w, 0.94);
    if (right && iso) detected.push({ variant: 'right_isosceles', at: k });
    if (right) detected.push({ variant: 'right', at: k });
    if (iso && !detected.some((d) => d.variant === 'equilateral')) detected.push({ variant: 'isosceles', at: k });
  }
  const order = ['equilateral', 'right_isosceles', 'right', 'isosceles'];
  detected.sort((a, b) => order.indexOf(a.variant) - order.indexOf(b.variant));
  return { detected, suggest: detected[0] || { variant: 'scalene' } };
}

export function analyzeQuad(P) {
  const [A, B, C, D] = P;
  const ang = angles(P);
  const sides = P.map((p, i) => dist(p, P[(i + 1) % 4]));
  const mean = sides.reduce((s, x) => s + x, 0) / 4;
  const equalSides = sides.every((s) => ratioOk(s, mean, 0.88));
  const rect = ang.every((a) => near(a, 90 * DEG, 10 * DEG));
  const parAB = parallel(A, B, D, C, 9 * DEG), parAD = parallel(A, D, B, C, 9 * DEG);
  const detected = [];
  if (rect && equalSides && sidesNear(P)) detected.push({ variant: 'square' }); // G-02
  if (rect) detected.push({ variant: 'rectangle' });
  if (equalSides && parAB && parAD) detected.push({ variant: 'rhombus' });
  if (parAB && parAD) detected.push({ variant: 'parallelogram' });
  if (parAB) detected.push({ variant: 'trapezoid', at: 'AB' });
  else if (parAD) detected.push({ variant: 'trapezoid', at: 'AD' });
  return { detected, suggest: detected[0] || { variant: 'generic' } };
}

// Chọn đỉnh mặc định cho biến thể cần "tại đỉnh nào" khi giáo viên tự bấm chip.
export function defaultAt(P, variant) {
  if (P.length === 4) return variant === 'trapezoid' ? (parallel(P[0], P[1], P[3], P[2], 30 * DEG) ? 'AB' : 'AD') : undefined;
  if (variant === 'equilateral' || variant === 'scalene') return undefined;
  const ang = angles(P);
  if (variant === 'right' || variant === 'right_isosceles') {
    return ang.reduce((best, a, i) => (Math.abs(a - Math.PI / 2) < Math.abs(ang[best] - Math.PI / 2) ? i : best), 0);
  }
  let best = 0, bestR = 0;
  for (let k = 0; k < 3; k++) {
    const r = Math.min(dist(P[k], P[(k + 1) % 3]), dist(P[k], P[(k + 2) % 3])) / Math.max(dist(P[k], P[(k + 1) % 3]), dist(P[k], P[(k + 2) % 3]));
    if (r > bestR) { bestR = r; best = k; }
  }
  return best;
}

function keepCentroid(orig, pts) {
  const d = sub(centroid(orig), centroid(pts));
  return pts.map((p) => add(p, d));
}

// Xoay nhẹ để cạnh gần ngang/dọc nhất trở nên ngang/dọc hẳn (dưới 7°).
export function snapOrientation(pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = angleOf(sub(pts[(i + 1) % pts.length], pts[i]));
    const q = Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(q - a) < Math.abs(best)) best = q - a;
  }
  if (Math.abs(best) > 7 * DEG || Math.abs(best) < 1e-9) return pts;
  const c = centroid(pts);
  return pts.map((p) => rotateAbout(p, c, best));
}

function regularizeTriangle(P, variant, at) {
  if (variant === 'scalene') return P;
  const k = variant === 'equilateral' ? 0 : at ?? 0;
  const V = P[k], P1 = P[(k + 1) % 3], P2 = P[(k + 2) % 3];
  const u = sub(P1, V), w = sub(P2, V);
  const sign = Math.sign(cross(u, w)) || 1;
  const du = norm(u);
  let n1, n2;
  if (variant === 'equilateral') {
    const s = (len(u) + len(w) + dist(P1, P2)) / 3;
    n1 = add(V, scale(du, s));
    n2 = add(V, scale(rotate(du, sign * 60 * DEG), s));
  } else if (variant === 'right') {
    n1 = P1;
    n2 = add(V, scale(rotate(du, sign * 90 * DEG), len(w)));
  } else if (variant === 'right_isosceles') {
    const L = (len(u) + len(w)) / 2;
    n1 = add(V, scale(du, L));
    n2 = add(V, scale(rotate(du, sign * 90 * DEG), L));
  } else {
    const L = (len(u) + len(w)) / 2;
    const bis = norm(add(du, norm(w)));
    const half = angleAt(P1, V, P2) / 2;
    n1 = add(V, scale(rotate(bis, -sign * half), L));
    n2 = add(V, scale(rotate(bis, sign * half), L));
  }
  const out = [];
  out[k] = V; out[(k + 1) % 3] = n1; out[(k + 2) % 3] = n2;
  return out;
}

function regularizeQuad(P, variant, at) {
  const [A, B, C, D] = P;
  const c = centroid(P);
  const theta = angleOf(sub(B, A));
  const flip = signedArea(P) < 0 ? -1 : 1;
  const box = (w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => add(c, rotate({ x, y: y * flip }, theta)));
  const sides = P.map((p, i) => dist(p, P[(i + 1) % 4]));
  if (variant === 'square') {
    const s = sides.reduce((a, b) => a + b, 0) / 8;
    return box(s, s);
  }
  if (variant === 'rectangle') return box((sides[0] + sides[2]) / 4, (sides[1] + sides[3]) / 4);
  if (variant === 'rhombus') {
    const dir = norm(sub(C, A));
    let perp = rotate(dir, Math.PI / 2);
    if (projectT(B, c, add(c, perp)) < 0) perp = scale(perp, -1);
    const d1 = dist(A, C) / 2, d2 = dist(B, D) / 2;
    return [add(c, scale(dir, -d1)), add(c, scale(perp, d2)), add(c, scale(dir, d1)), add(c, scale(perp, -d2))];
  }
  if (variant === 'parallelogram') {
    const v1 = scale(add(sub(B, A), sub(C, D)), 0.5), v2 = scale(add(sub(D, A), sub(C, B)), 0.5);
    const A2 = sub(c, scale(add(v1, v2), 0.5));
    return [A2, add(A2, v1), add(add(A2, v1), v2), add(A2, v2)];
  }
  if (variant === 'trapezoid') {
    const pairAB = (at ?? defaultAt(P, 'trapezoid')) === 'AB';
    const [p1, p2, q1, q2] = pairAB ? [A, B, D, C] : [A, D, B, C];
    const dir = norm(add(norm(sub(p2, p1)), norm(sub(q2, q1))));
    const seg = (a, b) => { const m = lerp(a, b, 0.5), h = dist(a, b) / 2; return [sub(m, scale(dir, h)), add(m, scale(dir, h))]; };
    const [n1, n2] = seg(p1, p2), [m1, m2] = seg(q1, q2);
    return pairAB ? [n1, n2, m2, m1] : [n1, m1, m2, n2];
  }
  return P;
}

export function regularize(P, variant, at) {
  if (P.length === 3) return snapOrientation(keepCentroid(P, regularizeTriangle(P, variant, at)));
  if (P.length === 4) {
    const out = regularizeQuad(P, variant, at);
    return variant === 'generic' ? out : snapOrientation(keepCentroid(P, out));
  }
  return P;
}

// Ký hiệu trên hình: góc vuông và gạch đánh dấu cạnh bằng nhau.
export function computeMarks(P) {
  const n = P.length;
  const right = [];
  for (let i = 0; i < n; i++) {
    if (near(angleAt(P[(i + n - 1) % n], P[i], P[(i + 1) % n]), 90 * DEG, 1.5 * DEG)) right.push(i);
  }
  const sides = P.map((p, i) => ({ i, l: dist(p, P[(i + 1) % n]) }));
  const ticks = [];
  const used = new Set();
  let group = 0;
  for (const s of sides) {
    if (used.has(s.i)) continue;
    const same = sides.filter((t) => !used.has(t.i) && Math.abs(t.l - s.l) / s.l < 0.02);
    if (same.length >= 2) {
      group++;
      for (const t of same) { used.add(t.i); ticks.push({ edge: t.i, count: group }); }
    }
  }
  return { right, ticks };
}

// Đầu mút đoạn thẳng nằm trên cạnh đa giác: đề xuất trung điểm / chân đường vuông góc.
export function edgeOptions(other, e1, e2, t) {
  const opts = [{ mode: 'free' }];
  const dirE = norm(sub(e2, e1));
  const foot = lerp(e1, e2, projectT(other, e1, e2));
  const seg = sub(foot, other);
  const perpOk = len(seg) > 1 && Math.abs(cross(norm(sub(lerp(e1, e2, t), other)), dirE)) > Math.cos(12 * DEG);
  if (perpOk) opts.push({ mode: 'perp' });
  if (Math.abs(t - 0.5) < 0.12) opts.push({ mode: 'mid' });
  const suggest = opts.length > 1 ? opts[opts.length - 1] : opts[0];
  return { opts, suggest };
}
