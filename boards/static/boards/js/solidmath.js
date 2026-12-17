// Khối 3D (Prompt 15): kích thước, công thức SGK, lưới khai triển, phép quay.
// Thuần (không phụ thuộc DOM / Three.js) để chạy test node:test. Đơn vị: cm; trục y hướng lên, đáy nằm dưới.
// Chuyển từ HinhHocTHCS (tác giả cho phép): ý khai triển hình hộp / chóp đều / trụ / nón theo tham số gập–mở,
// tạo trụ / nón / cầu bằng phép quay (câu chữ giải thích), công thức S_xq, S_tp, V. Họ dùng nội suy tuyến tính cho
// mặt cong; ở đây mặt bên trụ / nón được "lăn phẳng" đúng hình học (độ cong giảm dần) rồi mới đặt nằm xuống.
import { normMinus, parseVN } from './vnum.js';

const PI = Math.PI;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// ---------- Vectơ 3 chiều (mảng [x, y, z]) ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---------- Tên, kích thước mặc định ----------
export const CURVED = ['cylinder', 'cone', 'frustum', 'sphere'];
export const REVOLVABLE = ['cylinder', 'cone', 'frustum', 'sphere'];
export const canUnfold = (kind) => kind !== 'sphere';

const triNames = (L) => (L && L.length >= 3 ? L : ['A', 'B', 'C']);

/** Ô nhập kích thước của từng khối: [{key, label, def}] (def tính bằng cm, gần tỉ lệ hình cũ). */
export function dimFields(kind, opts = {}, labels) {
  const F = (key, label, def) => ({ key, label, def });
  switch (kind) {
    case 'cube': return [F('a', 'Cạnh a', 4)];
    case 'box': return [F('a', 'Chiều dài a', 5), F('b', 'Chiều rộng b', 3), F('c', 'Chiều cao c', 3)];
    case 'tri_prism': {
      const [A, B, C] = triNames(labels);
      return [F('a', `Cạnh đáy ${B}${C}`, 4), F('b', `Cạnh đáy ${C}${A}`, 4), F('c', `Cạnh đáy ${A}${B}`, 4), F('h', 'Chiều cao h', 4)];
    }
    case 'tetrahedron': return [F('a', 'Cạnh a', 4)];
    case 'tri_pyramid': return [F('a', 'Cạnh đáy a', 4), F('h', 'Chiều cao h', 4)];
    case 'square_pyramid':
      return opts.base === 'rectangle'
        ? [F('a', 'Chiều dài đáy a', 5), F('b', 'Chiều rộng đáy b', 3), F('h', 'Chiều cao h', 4)]
        : [F('a', 'Cạnh đáy a', 4), F('h', 'Chiều cao h', 4)];
    case 'pyramid_frustum': return [F('a', 'Cạnh đáy lớn a', 4), F('b', 'Cạnh đáy nhỏ b', 2), F('h', 'Chiều cao h', 2.5)];
    case 'cylinder': return [F('r', 'Bán kính đáy r', 2), F('h', 'Chiều cao h', 4)];
    case 'cone': return [F('r', 'Bán kính đáy r', 3), F('h', 'Chiều cao h', 6)];
    case 'frustum': return [F('R', 'Bán kính đáy lớn R', 2), F('r', 'Bán kính đáy nhỏ r', 1), F('h', 'Chiều cao h', 4)];
    case 'sphere': return [F('R', 'Bán kính R', 3)];
    default: return [];
  }
}

/** "2,5" / "2.5" / 2.5 → 2.5 (quy tắc chung vnum.js); không phải số hoặc có dấu trừ → null. */
export function parseDim(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = normMinus(v).trim();
  return s.startsWith('-') ? null : parseVN(s);
}

/** Kiểm tra + bổ sung kích thước (ô trống / thiếu → mặc định). → { dims, error } */
export function normDims(kind, dims, opts = {}, labels) {
  const spec = dimFields(kind, opts, labels);
  const out = {};
  for (const f of spec) {
    const raw = dims ? dims[f.key] : undefined;
    const v = raw === undefined || raw === null || raw === '' ? f.def : parseDim(raw);
    if (v === null || !(v > 0)) return { dims: null, error: `${f.label}: cần nhập một số dương` };
    if (v > 1000) return { dims: null, error: `${f.label}: số quá lớn (tối đa 1000 cm)` };
    out[f.key] = v;
  }
  const vals = Object.values(out);
  if (vals.length && Math.max(...vals) / Math.min(...vals) > 40) {
    return { dims: null, error: 'Các kích thước chênh nhau quá nhiều (lớn nhất không quá 40 lần nhỏ nhất) nên không vẽ rõ được' };
  }
  if (kind === 'tri_prism') {
    const { a, b, c } = out;
    if (a >= b + c - 1e-9 || b >= a + c - 1e-9 || c >= a + b - 1e-9) {
      return { dims: null, error: 'Ba cạnh đáy không tạo thành tam giác (mỗi cạnh phải nhỏ hơn tổng hai cạnh kia)' };
    }
  }
  if (kind === 'pyramid_frustum' && out.b >= out.a) return { dims: null, error: 'Cạnh đáy nhỏ b phải nhỏ hơn cạnh đáy lớn a' };
  if (kind === 'frustum' && out.r >= out.R) return { dims: null, error: 'Bán kính đáy nhỏ r phải nhỏ hơn bán kính đáy lớn R' };
  return { dims: out, error: null };
}

/** G-12: lỗi kích thước khi CÓ truyền kích thước mà không hợp lệ (null/undefined = bảng cũ, dùng mặc định → không lỗi). */
export function dimsError(kind, dims, opts = {}) {
  if (dims === null || dims === undefined) return null;
  return normDims(kind, dims, opts).error || null;
}

/** Kích thước dùng để vẽ: dữ liệu đã lưu nếu hợp lệ, không thì mặc định (bảng cũ không có dims). */
export function solidDims(kind, dims, opts = {}) {
  return normDims(kind, dims, opts).dims || normDims(kind, null, opts).dims;
}

// ---------- Khối đa diện ----------
function triBase(side, y) {
  const r = side / Math.sqrt(3);
  return [210, 330, 90].map((d) => [r * Math.cos(d * PI / 180), y, -r * Math.sin(d * PI / 180)]);
}
function quadBase(w, d, y) {
  return [[-w, d], [w, d], [w, -d], [-w, -d]].map(([x, z]) => [x / 2, y, z / 2]);
}
// Tam giác đáy theo 3 cạnh (BC = a, CA = b, AB = c): A trái trước, B phải trước, C phía sau (như hình cũ).
function triSides(a, b, c, y) {
  const p = (b * b + c * c - a * a) / (2 * c);
  const q = Math.sqrt(Math.max(0, b * b - p * p));
  return [[-c / 2, y, 0], [c / 2, y, 0], [-c / 2 + p, y, -q]];
}

/** Hướng các mặt ra ngoài (pháp tuyến theo quy tắc tay phải chỉ ra xa tâm khối). */
export function orientFaces(verts, faces) {
  const c = mul(verts.reduce(add, [0, 0, 0]), 1 / verts.length);
  return faces.map((f) => {
    const p = f.map((i) => verts[i]);
    const n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    const fc = mul(p.reduce(add, [0, 0, 0]), 1 / p.length);
    return dot(n, sub(fc, c)) < 0 ? f.slice().reverse() : f;
  });
}

/**
 * Đỉnh + mặt của khối đa diện theo kích thước (cm), cùng thứ tự đỉnh/mặt với hình cũ (màu mặt đã tô vẫn đúng mặt).
 * Mặt 0 luôn là đáy (nằm dưới). Toạ độ đã dời tâm hộp bao về gốc. Khối tròn → null.
 */
export function polyModel(kind, dims, opts = {}) {
  const d = solidDims(kind, dims, opts);
  let verts, faces;
  switch (kind) {
    case 'cube': case 'box': {
      const [w, h, dp] = kind === 'cube' ? [d.a, d.a, d.a] : [d.a, d.c, d.b];
      verts = [...quadBase(w, dp, 0), ...quadBase(w, dp, h)];
      faces = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
      break;
    }
    case 'pyramid_frustum': {
      verts = [...quadBase(d.a, d.a, 0), ...quadBase(d.b, d.b, d.h)];
      faces = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
      break;
    }
    case 'tri_prism': {
      verts = [...triSides(d.a, d.b, d.c, 0), ...triSides(d.a, d.b, d.c, d.h)];
      faces = [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]];
      break;
    }
    case 'tetrahedron': {
      verts = [...triBase(d.a, 0), [0, d.a * Math.sqrt(2 / 3), 0]];
      faces = [[0, 1, 2], [0, 1, 3], [1, 2, 3], [2, 0, 3]];
      break;
    }
    case 'tri_pyramid': case 'square_pyramid': {
      const base = kind === 'tri_pyramid' ? triBase(d.a, 0)
        : opts.base === 'rectangle' ? quadBase(d.a, d.b, 0) : quadBase(d.a, d.a, 0);
      const overIdx = opts.apex_over && opts.labels ? opts.labels.indexOf(opts.apex_over) - 1 : -1;
      const top = overIdx >= 0 && base[overIdx] ? [base[overIdx][0], d.h, base[overIdx][2]] : [0, d.h, 0];
      verts = [top, ...base];
      const n = base.length;
      faces = [base.map((_, i) => i + 1)];
      for (let i = 0; i < n; i++) faces.push([0, i + 1, ((i + 1) % n) + 1]);
      break;
    }
    default: return null;
  }
  const bb = bbox(verts);
  const c = [(bb.min[0] + bb.max[0]) / 2, (bb.min[1] + bb.max[1]) / 2, (bb.min[2] + bb.max[2]) / 2];
  verts = verts.map((v) => sub(v, c));
  return { verts, faces: orientFaces(verts, faces), dims: d };
}

export function bbox(points) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
  return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

// Cỡ hình trên màn (đơn vị Three.js) theo từng khối, bằng cỡ hình cũ để bảng đã lưu trông như trước.
const TARGET = { cube: 2.2, box: 3.2, pyramid_frustum: 2.8, tri_prism: 2.6, tetrahedron: 2.6, tri_pyramid: 2.6, square_pyramid: 2.6, cylinder: 2.4, cone: 2.8, frustum: 2.6, sphere: 3 };
/** Hệ số đổi cm → đơn vị cảnh 3D: cạnh dài nhất của hộp bao bằng cỡ chuẩn của loại khối. */
export function sceneScale(kind, dims, opts = {}) {
  const d = solidDims(kind, dims, opts);
  let ext;
  if (kind === 'cylinder' || kind === 'cone') ext = Math.max(2 * d.r, d.h);
  else if (kind === 'frustum') ext = Math.max(2 * d.R, d.h);
  else if (kind === 'sphere') ext = 2 * d.R;
  else { const m = polyModel(kind, d, opts); ext = Math.max(...bbox(m.verts).size); }
  const target = kind === 'square_pyramid' && opts.base === 'rectangle' ? 3.2 : TARGET[kind] || 2.6;
  return target / ext;
}

// ---------- Khai triển khối đa diện ----------
// Ma trận affine 3×4: { R: [[3]×3], t: [3] }.
const IDENT = { R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] };
const apply = (M, p) => [0, 1, 2].map((i) => M.R[i][0] * p[0] + M.R[i][1] * p[1] + M.R[i][2] * p[2] + M.t[i]);
function compose(A, B) { // A ∘ B
  const R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => A.R[i][0] * B.R[0][j] + A.R[i][1] * B.R[1][j] + A.R[i][2] * B.R[2][j]));
  return { R, t: apply(A, B.t) };
}
// Quay quanh đường thẳng qua điểm p, hướng đơn vị u, góc th (Rodrigues).
function axisRot(p, u, th) {
  const c = Math.cos(th), s = Math.sin(th), C = 1 - c, [x, y, z] = u;
  const R = [
    [c + x * x * C, x * y * C - z * s, x * z * C + y * s],
    [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
    [z * x * C - y * s, z * y * C + x * s, c + z * z * C],
  ];
  const Rp = [0, 1, 2].map((i) => R[i][0] * p[0] + R[i][1] * p[1] + R[i][2] * p[2]);
  return { R, t: sub(p, Rp) };
}
const faceNormal = (verts, f) => unit(cross(sub(verts[f[1]], verts[f[0]]), sub(verts[f[2]], verts[f[0]])));

/**
 * Cây khai triển: mặt đáy (gốc) giữ nguyên; mỗi mặt khác quay quanh một cạnh chung với mặt cha.
 * Ưu tiên gắn vào đáy (các mặt bên tỏa quanh đáy), mặt còn lại gắn vào mặt bên đầu tiên có cạnh chung
 * → hình hộp ra hình chữ thập, chóp ra hình sao, lăng trụ ra dải mặt bên + hai đáy.
 */
export function netTree(verts, faces, base = 0) {
  const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const edgesOf = (f) => f.map((v, i) => [v, f[(i + 1) % f.length]]);
  const placed = new Map([[base, { f: base, parent: -1, angle: 0 }]]);
  const order = [placed.get(base)];
  const queue = [base];
  while (queue.length) {
    const p = queue.shift();
    const pEdges = new Map(edgesOf(faces[p]).map(([a, b]) => [edgeKey(a, b), [a, b]]));
    faces.forEach((f, fi) => {
      if (placed.has(fi)) return;
      const hit = edgesOf(f).find(([a, b]) => pEdges.has(edgeKey(a, b)));
      if (!hit) return;
      const [a, b] = hit;
      const u = unit(sub(verts[b], verts[a]));
      const nf = faceNormal(verts, f), np = faceNormal(verts, faces[p]);
      // Góc quay đưa pháp tuyến mặt con trùng pháp tuyến mặt cha: mặt con nằm phẳng cùng mặt cha, ở phía bên kia cạnh.
      const angle = Math.atan2(dot(u, cross(nf, np)), dot(nf, np));
      const node = { f: fi, parent: p, a, b, angle };
      placed.set(fi, node);
      order.push(node);
      queue.push(fi);
    });
  }
  return order;
}

/** Vị trí các mặt khi mở t ∈ [0, 1] (0 = khối gập kín, 1 = nằm phẳng trên mặt phẳng đáy). → [[điểm…] theo từng mặt] */
export function netPose(model, tree, t) {
  const { verts, faces } = model;
  const M = new Map();
  const out = new Array(faces.length);
  for (const node of tree) {
    let T = IDENT;
    if (node.parent >= 0) {
      const u = unit(sub(verts[node.b], verts[node.a]));
      T = compose(M.get(node.parent), axisRot(verts[node.a], u, node.angle * t));
    }
    M.set(node.f, T);
    out[node.f] = faces[node.f].map((i) => apply(T, verts[i]));
  }
  return out;
}

// ---------- Hình học phẳng phụ (kiểm tra lưới không chồng mặt) ----------
export function polyArea2(P) {
  let s = 0;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}
// Phần giao của hai đa giác lồi (Sutherland–Hodgman), trả về diện tích.
export function convexOverlap(P, Q) {
  const ccw = (X) => (polyArea2(X) < 0 ? X.slice().reverse() : X);
  let out = ccw(P);
  const clip = ccw(Q);
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length];
    const side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const inp = out;
    out = [];
    for (let j = 0; j < inp.length; j++) {
      const p = inp[j], q = inp[(j + 1) % inp.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const k = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
    }
  }
  return out.length >= 3 ? Math.abs(polyArea2(out)) : 0;
}

// ---------- Khai triển trụ, nón, nón cụt ----------
// Quay điểm trong mặt phẳng (y, z) quanh điểm (cy, cz) góc th: trục y → trục z là chiều dương.
function rotYZ(p, cy, cz, th) {
  const Y = p[1] - cy, Z = p[2] - cz, c = Math.cos(th), s = Math.sin(th);
  return [p[0], cy + Y * c - Z * s, cz + Y * s + Z * c];
}

/** Kích thước khối tròn (cm): trụ/nón {r, h}; nón cụt {R, r, h}; cầu {R}. */
export function curvedSize(kind, dims) { return solidDims(kind, dims); }

/**
 * Lưới khai triển khối tròn khi mở u ∈ [0, 1]: nửa đầu mặt xung quanh "lăn phẳng" (độ cong giảm dần, đường sinh
 * phía trước đứng yên), nửa sau mặt phẳng đó nằm xuống quanh tiếp tuyến của đáy, đáy trên lật theo.
 * Đáy dưới nằm trên y = 0, tâm ở gốc (chưa dời tâm). Trả về
 * { rims: [vành dưới/ngoài, vành trên/trong] (mỗi vành nu+1 điểm), discs: [{ c, rim, name }], apex? }.
 * Hình cầu → null (mặt cầu không khai triển được).
 */
export function curvedNet(kind, dims, u, nu = 64) {
  if (kind === 'sphere' || !CURVED.includes(kind)) return null;
  const d = solidDims(kind, dims);
  const a = clamp01(u * 2), b = clamp01(u * 2 - 1);
  const disc = (c, r, n = nu) => Array.from({ length: n + 1 }, (_, i) => { const t = (2 * PI * i) / n; return [c[0] + r * Math.sin(t), c[1], c[2] + r * Math.cos(t)]; });
  if (kind === 'cylinder') {
    const { r, h } = d;
    const lat = (s, v) => {
      let p;
      if (a < 1 - 1e-9) { const rho = r / (1 - a), f = s / rho; p = [rho * Math.sin(f), v, r - rho + rho * Math.cos(f)]; } else p = [s, v, r];
      return rotYZ(p, 0, r, b * PI / 2);
    };
    const ss = Array.from({ length: nu + 1 }, (_, i) => -PI * r + (2 * PI * r * i) / nu);
    const top = (p) => rotYZ(rotYZ(p, h, r, b * PI / 2), 0, r, b * PI / 2);
    return {
      rims: [ss.map((s) => lat(s, 0)), ss.map((s) => lat(s, h))],
      discs: [{ c: [0, 0, 0], rim: disc([0, 0, 0], r), bottom: true }, { c: top([0, h, 0]), rim: disc([0, h, 0], r).map(top) }],
    };
  }
  // Nón và nón cụt: mặt xung quanh là một phần mặt nón đỉnh (0, H, 0), đường sinh dài l.
  const R = kind === 'cone' ? d.r : d.R;
  const H = kind === 'cone' ? d.h : (d.h * d.R) / (d.R - d.r);
  const l = Math.hypot(R, H), g0 = Math.asin(R / l), Th = (2 * PI * R) / l;
  const lIn = kind === 'cone' ? 0 : (l * d.r) / d.R;
  const g = g0 + a * (PI / 2 - g0), sg = Math.sin(g);
  const lat = (sig, rho) => {
    const f = sig / sg;
    const p = rotYZ([rho * sg * Math.sin(f), -rho * Math.cos(g), rho * sg * Math.cos(f)], 0, 0, g - g0);
    return rotYZ([p[0], p[1] + H, p[2]], 0, R, b * (PI / 2 + g0));
  };
  const sigs = Array.from({ length: nu + 1 }, (_, i) => -Th / 2 + (Th * i) / nu);
  const res = {
    rims: [sigs.map((s) => lat(s, l)), sigs.map((s) => lat(s, lIn))],
    discs: [{ c: [0, 0, 0], rim: disc([0, 0, 0], R), bottom: true }],
    apex: lat(0, 0),
  };
  if (kind === 'frustum') {
    const hy = d.h, rt = d.r;
    const top = (p) => rotYZ(rotYZ(p, hy, rt, b * (PI / 2 - g0)), 0, R, b * (PI / 2 + g0));
    res.discs.push({ c: top([0, hy, 0]), rim: disc([0, hy, 0], rt).map(top) });
  }
  return res;
}

// ---------- Tạo khối tròn bằng phép quay ----------
/**
 * Hình phẳng quay quanh trục (toạ độ (bán kính, y), y đã căn giữa): { shape (đa giác cam), gen (cạnh/đường tạo ra
 * mặt xung quanh), laths (các đường quay thành mặt), pts: [{name, x, y}], axis: [y0, y1] }.
 */
export function revModel(kind, dims, labels = []) {
  const d = solidDims(kind, dims);
  if (kind === 'cylinder') {
    const { r, h } = d, y0 = -h / 2, y1 = h / 2;
    const [O, O2] = [labels[0] || 'O', labels[1] || "O'"];
    return {
      shape: [[0, y0], [r, y0], [r, y1], [0, y1]], gen: [[r, y0], [r, y1]],
      laths: [[[r, y0], [r, y1]], [[0, y0], [r, y0]], [[0, y1], [r, y1]]],
      pts: [{ name: O, x: 0, y: y0 }, { name: 'A', x: r, y: y0 }, { name: "A'", x: r, y: y1 }, { name: O2, x: 0, y: y1 }],
      axis: [y0, y1], rims: [[r, y0], [r, y1]],
    };
  }
  if (kind === 'cone') {
    const { r, h } = d, y0 = -h / 2, y1 = h / 2;
    const [S, O] = [labels[0] || 'S', labels[1] || 'O'];
    return {
      shape: [[0, y1], [0, y0], [r, y0]], gen: [[r, y0], [0, y1]],
      laths: [[[r, y0], [0, y1]], [[0, y0], [r, y0]]],
      pts: [{ name: S, x: 0, y: y1 }, { name: O, x: 0, y: y0 }, { name: 'A', x: r, y: y0 }],
      axis: [y0, y1], rims: [[r, y0]],
    };
  }
  if (kind === 'frustum') {
    const { R, r, h } = d, y0 = -h / 2, y1 = h / 2;
    const [O, O2] = [labels[0] || 'O', labels[1] || "O'"];
    return {
      shape: [[0, y0], [R, y0], [r, y1], [0, y1]], gen: [[R, y0], [r, y1]],
      laths: [[[R, y0], [r, y1]], [[0, y0], [R, y0]], [[0, y1], [r, y1]]],
      pts: [{ name: O, x: 0, y: y0 }, { name: 'A', x: R, y: y0 }, { name: "A'", x: r, y: y1 }, { name: O2, x: 0, y: y1 }],
      axis: [y0, y1], rims: [[R, y0], [r, y1]],
    };
  }
  if (kind === 'sphere') {
    const { R } = d, n = 40;
    const arc = Array.from({ length: n + 1 }, (_, i) => { const t = (PI * i) / n; return [R * Math.sin(t), -R * Math.cos(t)]; });
    return {
      shape: [...arc], gen: arc, laths: [arc],
      pts: [{ name: 'A', x: 0, y: R }, { name: 'B', x: 0, y: -R }, { name: labels[0] || 'O', x: 0, y: 0 }],
      axis: [-R, R], rims: [[R, 0]],
    };
  }
  return null;
}

/** Câu giải thích tạo khối bằng phép quay (theo kiểu SGK). */
export function revCaption(kind, labels = []) {
  if (kind === 'cylinder') {
    const [O, O2] = [labels[0] || 'O', labels[1] || "O'"];
    return `Quay hình chữ nhật ${O}AA'${O2} một vòng quanh cạnh ${O}${O2} cố định ta được hình trụ. Cạnh AA' quét nên mặt xung quanh (AA' là một đường sinh); hai cạnh ${O}A và ${O2}A' quét nên hai đáy là hai hình tròn bằng nhau; ${O}${O2} là trục.`;
  }
  if (kind === 'cone') {
    const [S, O] = [labels[0] || 'S', labels[1] || 'O'];
    return `Quay tam giác ${S}${O}A vuông tại ${O} một vòng quanh cạnh góc vuông ${S}${O} cố định ta được hình nón. Cạnh ${O}A quét nên đáy là hình tròn tâm ${O}; cạnh ${S}A quét nên mặt xung quanh (${S}A là một đường sinh); ${S} là đỉnh, ${S}${O} là đường cao.`;
  }
  if (kind === 'frustum') {
    const [O, O2] = [labels[0] || 'O', labels[1] || "O'"];
    return `Quay hình thang vuông ${O}AA'${O2} (vuông tại ${O} và ${O2}) một vòng quanh cạnh ${O}${O2} cố định ta được hình nón cụt. Cạnh AA' quét nên mặt xung quanh; ${O}A và ${O2}A' quét nên hai đáy.`;
  }
  if (kind === 'sphere') {
    const O = labels[0] || 'O';
    return `Quay nửa hình tròn tâm ${O}, đường kính AB một vòng quanh đường kính AB cố định ta được hình cầu. Nửa đường tròn quét nên mặt cầu; ${O} là tâm, ${O}A là bán kính.`;
  }
  return '';
}

// ---------- Diện tích, thể tích ----------
export function faceArea3(P) {
  let s = [0, 0, 0];
  for (let i = 1; i < P.length - 1; i++) s = add(s, cross(sub(P[i], P[0]), sub(P[i + 1], P[0])));
  return len(s) / 2;
}
/** Thể tích khối đa diện lồi (mặt hướng ra ngoài) theo công thức phân kì. */
export function polyVolume(verts, faces) {
  let v = 0;
  for (const f of faces) for (let i = 1; i < f.length - 1; i++) v += dot(verts[f[0]], cross(verts[f[i]], verts[f[i + 1]]));
  return v / 6;
}

const heron = (a, b, c) => { const p = (a + b + c) / 2; return Math.sqrt(Math.max(0, p * (p - a) * (p - b) * (p - c))); };
const isRegularPyr = (kind, opts) => !opts.apex_over && !(kind === 'square_pyramid' && opts.base === 'rectangle');

/** Số đo (cm², cm³): { sxq, stp, v, sday?, d?, l? }; hình cầu { s, v }. */
export function measures(kind, dims, opts = {}) {
  const bad = dimsError(kind, dims, opts);
  if (bad) return { error: bad };
  const d = solidDims(kind, dims, opts);
  switch (kind) {
    case 'cube': return { sxq: 4 * d.a ** 2, stp: 6 * d.a ** 2, v: d.a ** 3 };
    case 'box': { const sxq = 2 * (d.a + d.b) * d.c; return { sxq, stp: sxq + 2 * d.a * d.b, v: d.a * d.b * d.c }; }
    case 'tri_prism': {
      const sday = heron(d.a, d.b, d.c), sxq = (d.a + d.b + d.c) * d.h;
      return { sday, sxq, stp: sxq + 2 * sday, v: sday * d.h };
    }
    case 'tetrahedron': {
      const sf = (Math.sqrt(3) / 4) * d.a ** 2;
      return { sday: sf, sxq: 3 * sf, stp: 4 * sf, v: (Math.sqrt(2) / 12) * d.a ** 3, h: d.a * Math.sqrt(2 / 3) };
    }
    case 'tri_pyramid': case 'square_pyramid': {
      const m = polyModel(kind, d, opts);
      const sday = faceArea3(m.faces[0].map((i) => m.verts[i]));
      const sxq = m.faces.slice(1).reduce((s, f) => s + faceArea3(f.map((i) => m.verts[i])), 0);
      const res = { sday, sxq, stp: sxq + sday, v: (sday * d.h) / 3 };
      if (isRegularPyr(kind, opts)) {
        const rin = kind === 'tri_pyramid' ? (d.a * Math.sqrt(3)) / 6 : d.a / 2;
        res.d = Math.hypot(d.h, rin);
      }
      return res;
    }
    case 'pyramid_frustum': {
      const dd = Math.hypot(d.h, (d.a - d.b) / 2), sxq = 2 * (d.a + d.b) * dd;
      return { d: dd, sxq, stp: sxq + d.a ** 2 + d.b ** 2, v: (d.h / 3) * (d.a ** 2 + d.b ** 2 + d.a * d.b) };
    }
    case 'cylinder': return { sxq: 2 * PI * d.r * d.h, stp: 2 * PI * d.r * (d.r + d.h), v: PI * d.r ** 2 * d.h };
    case 'cone': {
      const l = Math.hypot(d.r, d.h);
      return { l, sxq: PI * d.r * l, stp: PI * d.r * (l + d.r), v: (PI * d.r ** 2 * d.h) / 3 };
    }
    case 'frustum': {
      const l = Math.hypot(d.h, d.R - d.r), sxq = PI * (d.R + d.r) * l;
      return { l, sxq, stp: sxq + PI * (d.R ** 2 + d.r ** 2), v: (PI * d.h * (d.R ** 2 + d.r ** 2 + d.R * d.r)) / 3 };
    }
    case 'sphere': return { s: 4 * PI * d.R ** 2, v: (4 / 3) * PI * d.R ** 3 };
    default: return null;
  }
}

// ---------- Công thức (LaTeX cho KaTeX) ----------
/** Số kiểu Việt Nam (tối đa `dp` chữ số thập phân, dấu phẩy). */
export function fmtVN(x, dp = 2) {
  const p = 10 ** dp;
  let v = Math.round(x * p) / p;
  if (Object.is(v, -0) || Math.abs(v) < 1 / p / 2) v = 0;
  return String(v).replace('.', ',');
}
const tx = (x, dp = 2) => fmtVN(x, dp).replace(',', '{,}');
const isRound = (x, dp = 2) => Math.abs(x * 10 ** dp - Math.round(x * 10 ** dp)) < 1e-6;
// "= 16\pi \approx 50{,}27" khi hệ số của π là số gọn, không thì "\approx 50{,}27".
function piVal(coef) {
  if (isRound(coef)) {
    const c = coef === 1 ? '' : tx(coef);
    return `= ${c}\\pi \\approx ${tx(coef * PI)}`;
  }
  return `\\approx ${tx(coef * PI)}`;
}
const eqv = (x) => (isRound(x) ? `= ${tx(x)}` : `\\approx ${tx(x)}`);
const U2 = '\\ (\\text{cm}^2)', U3 = '\\ (\\text{cm}^3)', U1 = '\\ (\\text{cm})';
const sq = (x) => (x === Math.round(x) ? `${tx(x)}^2` : `(${tx(x)})^2`);
const cb = (x) => (x === Math.round(x) ? `${tx(x)}^3` : `(${tx(x)})^3`);

/** Các dòng công thức SGK có thay số: [{ name, tex }]. */
export function solidFormulas(kind, dims, opts = {}, labels) {
  const bad = dimsError(kind, dims, opts);
  if (bad) return [{ name: 'Kích thước không hợp lệ', tex: `\\text{${bad.replace(/[\\{}$&#^_%~]/g, '')}}`, error: bad }];
  const d = solidDims(kind, dims, opts);
  const m = measures(kind, d, opts);
  const L = [];
  const put = (name, tex) => L.push({ name, tex });
  const n = (x) => tx(x);
  switch (kind) {
    case 'cube':
      put('Diện tích xung quanh', `S_{xq} = 4a^2 = 4\\cdot ${sq(d.a)} ${eqv(m.sxq)}${U2}`);
      put('Diện tích toàn phần', `S_{tp} = 6a^2 = 6\\cdot ${sq(d.a)} ${eqv(m.stp)}${U2}`);
      put('Thể tích', `V = a^3 = ${cb(d.a)} ${eqv(m.v)}${U3}`);
      break;
    case 'box':
      put('Diện tích xung quanh', `S_{xq} = 2(a+b)\\cdot c = 2\\cdot(${n(d.a)}+${n(d.b)})\\cdot ${n(d.c)} ${eqv(m.sxq)}${U2}`);
      put('Diện tích toàn phần', `S_{tp} = S_{xq} + 2ab = ${n(m.sxq)} + 2\\cdot ${n(d.a)}\\cdot ${n(d.b)} ${eqv(m.stp)}${U2}`);
      put('Thể tích', `V = a\\cdot b\\cdot c = ${n(d.a)}\\cdot ${n(d.b)}\\cdot ${n(d.c)} ${eqv(m.v)}${U3}`);
      break;
    case 'tri_prism': {
      const eq = d.a === d.b && d.b === d.c;
      put('Diện tích đáy', eq ? `S_{\\text{đáy}} = \\dfrac{\\sqrt3}{4}a^2 = \\dfrac{\\sqrt3}{4}\\cdot ${sq(d.a)} ${eqv(m.sday)}${U2}`
        : `S_{\\text{đáy}} = \\sqrt{p(p-a)(p-b)(p-c)} ${eqv(m.sday)}${U2}\\ \\ (p\\ \\text{là nửa chu vi đáy})`);
      put('Diện tích xung quanh', `S_{xq} = C_{\\text{đáy}}\\cdot h = (${n(d.a)}+${n(d.b)}+${n(d.c)})\\cdot ${n(d.h)} ${eqv(m.sxq)}${U2}`);
      put('Diện tích toàn phần', `S_{tp} = S_{xq} + 2S_{\\text{đáy}} ${eqv(m.stp)}${U2}`);
      put('Thể tích', `V = S_{\\text{đáy}}\\cdot h ${eqv(m.v)}${U3}`);
      break;
    }
    case 'tetrahedron':
      put('Diện tích một mặt', `S = \\dfrac{\\sqrt3}{4}a^2 = \\dfrac{\\sqrt3}{4}\\cdot ${sq(d.a)} ${eqv(m.sday)}${U2}`);
      put('Diện tích toàn phần', `S_{tp} = 4S = \\sqrt3\\,a^2 ${eqv(m.stp)}${U2}`);
      put('Chiều cao', `h = a\\sqrt{\\tfrac23} ${eqv(m.h)}${U1}`);
      put('Thể tích', `V = \\dfrac13 S\\cdot h = \\dfrac{\\sqrt2}{12}a^3 ${eqv(m.v)}${U3}`);
      break;
    case 'tri_pyramid': case 'square_pyramid': {
      const tri = kind === 'tri_pyramid', rect = !tri && opts.base === 'rectangle';
      put('Diện tích đáy', tri ? `S_{\\text{đáy}} = \\dfrac{\\sqrt3}{4}a^2 = \\dfrac{\\sqrt3}{4}\\cdot ${sq(d.a)} ${eqv(m.sday)}${U2}`
        : rect ? `S_{\\text{đáy}} = a\\cdot b = ${n(d.a)}\\cdot ${n(d.b)} ${eqv(m.sday)}${U2}` : `S_{\\text{đáy}} = a^2 = ${sq(d.a)} ${eqv(m.sday)}${U2}`);
      if (m.d !== undefined) {
        const rin = tri ? '\\left(\\dfrac{a\\sqrt3}{6}\\right)^2' : '\\left(\\dfrac{a}{2}\\right)^2';
        put('Trung đoạn', `d = \\sqrt{h^2 + ${rin}} ${eqv(m.d)}${U1}`);
        const p = (tri ? 3 : 4) * d.a / 2;
        put('Diện tích xung quanh', `S_{xq} = p\\cdot d = ${n(p)}\\cdot ${n(m.d)} ${eqv(m.sxq)}${U2}\\ \\ (p\\ \\text{là nửa chu vi đáy})`);
      } else {
        put('Diện tích xung quanh', `S_{xq} = \\text{tổng diện tích các mặt bên} ${eqv(m.sxq)}${U2}`);
      }
      put('Diện tích toàn phần', `S_{tp} = S_{xq} + S_{\\text{đáy}} ${eqv(m.stp)}${U2}`);
      put('Thể tích', `V = \\dfrac13 S_{\\text{đáy}}\\cdot h = \\dfrac13\\cdot ${n(m.sday)}\\cdot ${n(d.h)} ${eqv(m.v)}${U3}`);
      break;
    }
    case 'pyramid_frustum':
      put('Trung đoạn', `d = \\sqrt{h^2 + \\left(\\dfrac{a-b}{2}\\right)^2} ${eqv(m.d)}${U1}`);
      put('Diện tích xung quanh', `S_{xq} = 4\\cdot\\dfrac{(a+b)\\,d}{2} = 2(a+b)\\,d ${eqv(m.sxq)}${U2}`);
      put('Diện tích toàn phần', `S_{tp} = S_{xq} + a^2 + b^2 ${eqv(m.stp)}${U2}`);
      put('Thể tích', `V = \\dfrac h3\\left(a^2 + b^2 + ab\\right) ${eqv(m.v)}${U3}`);
      break;
    case 'cylinder':
      put('Diện tích xung quanh', `S_{xq} = 2\\pi r h = 2\\pi\\cdot ${n(d.r)}\\cdot ${n(d.h)} ${piVal(2 * d.r * d.h)}${U2}`);
      put('Diện tích toàn phần', `S_{tp} = 2\\pi r(r+h) = 2\\pi\\cdot ${n(d.r)}\\cdot(${n(d.r)}+${n(d.h)}) ${piVal(2 * d.r * (d.r + d.h))}${U2}`);
      put('Thể tích', `V = \\pi r^2 h = \\pi\\cdot ${sq(d.r)}\\cdot ${n(d.h)} ${piVal(d.r ** 2 * d.h)}${U3}`);
      break;
    case 'cone':
      put('Đường sinh', `l = \\sqrt{r^2 + h^2} = \\sqrt{${sq(d.r)} + ${sq(d.h)}} ${eqv(m.l)}${U1}`);
      put('Diện tích xung quanh', `S_{xq} = \\pi r l ${isRound(m.l) ? `= \\pi\\cdot ${n(d.r)}\\cdot ${n(m.l)} ${piVal(d.r * m.l)}` : piVal(d.r * m.l)}${U2}`);
      put('Diện tích toàn phần', `S_{tp} = \\pi r(l + r) ${piVal(d.r * (m.l + d.r))}${U2}`);
      put('Thể tích', `V = \\dfrac13\\pi r^2 h = \\dfrac13\\pi\\cdot ${sq(d.r)}\\cdot ${n(d.h)} ${piVal((d.r ** 2 * d.h) / 3)}${U3}`);
      break;
    case 'frustum':
      put('Đường sinh', `l = \\sqrt{h^2 + (R-r)^2} ${eqv(m.l)}${U1}`);
      put('Diện tích xung quanh', `S_{xq} = \\pi(R + r)\\,l ${piVal((d.R + d.r) * m.l)}${U2}`);
      put('Diện tích toàn phần', `S_{tp} = S_{xq} + \\pi R^2 + \\pi r^2 ${piVal((d.R + d.r) * m.l + d.R ** 2 + d.r ** 2)}${U2}`);
      put('Thể tích', `V = \\dfrac13\\pi h\\left(R^2 + r^2 + Rr\\right) ${piVal((d.h * (d.R ** 2 + d.r ** 2 + d.R * d.r)) / 3)}${U3}`);
      break;
    case 'sphere':
      put('Diện tích mặt cầu', `S = 4\\pi R^2 = 4\\pi\\cdot ${sq(d.R)} ${piVal(4 * d.R ** 2)}${U2}`);
      put('Thể tích', `V = \\dfrac43\\pi R^3 = \\dfrac43\\pi\\cdot ${cb(d.R)} ${piVal((4 / 3) * d.R ** 3)}${U3}`);
      break;
    default: break;
  }
  return L;
}

/** Dòng ghi kích thước ngắn (vd "a = 4 cm, h = 5 cm") để hiện cạnh tên khối. */
export function dimsText(kind, dims, opts = {}) {
  const d = solidDims(kind, dims, opts);
  return dimFields(kind, opts).map((f) => `${f.key} = ${fmtVN(d[f.key])}`).join('; ') + ' (cm)';
}
