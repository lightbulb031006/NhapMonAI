// Bắt điểm thông minh cho công cụ Đoạn thẳng và việc kéo điểm trong hình dựng.
// Chuyển từ HinhHocTHCS (tác giả cho phép): gsnapXY (bắt ô li), lineGuide/guideSvg (gợi ý vuông góc, song song,
// phân giác), xsOld/xsLine/psSnap (giao điểm, hút vào đường, tháo khỏi đường), extCands (kéo dài đoạn).
// Họ dùng SVG + biến toàn cục; ở đây là hàm thuần trên "sân" (scene) do main.js trích từ figureLayout.
// Mọi tọa độ tính theo PX TRÊN BẢNG (y hướng xuống) để ngưỡng bắt đúng bằng khoảng cách trên màn hình.
// Không phụ thuộc DOM để test được bằng Node.
import { DEG, add, dist, dot, len, norm, scale, sub } from './geom.js';
import { stepRefs } from './construct.js';

export const SNAP_R = 18; // ngưỡng bắt điểm / giao điểm / điểm trên đường (≥ 16 px để dùng được bằng ngón tay)
export const GRID_R = 11; // ngưỡng bắt giao ô lưới (nhỏ hơn: lưới dày, không nên hút mạnh)
export const GUIDE_TOL = 4 * DEG; // lệch dưới 4° thì coi là muốn vẽ vuông góc / song song / phân giác
export const DETACH_R = 30; // kéo điểm `on` ra xa hơn mức này thì tháo khỏi đường
export const SAME_PT = 2.5; // hai vị trí cách nhau dưới mức này coi như trùng nhau

const EPS = 1e-9;
const perp = (v) => ({ x: -v.y, y: v.x });
const hostOf = (it) => it.figId || 'raw';

/** Tên gọi của một đường trong câu gợi ý ("BC", "d", "đường tròn (O)"). */
export function curveName(cv) {
  if (!cv) return '';
  if (cv.name) return cv.name;
  if (cv.kind === 'circle') return 'đường tròn';
  return 'đoạn thẳng';
}

// ---------------------------------------------------------------- hình học trên một đường
/** Điểm trên đường gần p nhất. Trả { at, t, inside } (t: tham số 0→1 với đoạn, góc rad với đường tròn). */
export function nearestOn(cv, p) {
  if (cv.kind === 'circle') {
    const v = sub(p, cv.c);
    const u = len(v) < EPS ? { x: 1, y: 0 } : norm(v);
    return { at: add(cv.c, scale(u, cv.r)), t: Math.atan2(u.y, u.x), inside: true };
  }
  const ab = sub(cv.b, cv.a), l2 = dot(ab, ab);
  const raw = l2 < EPS ? 0 : dot(sub(p, cv.a), ab) / l2;
  const t = Math.max(0, Math.min(1, raw));
  return { at: add(cv.a, scale(ab, t)), t, inside: raw > -0.02 && raw < 1.02 };
}

const onExtent = (cv, q) => {
  const n = nearestOn(cv, q);
  return dist(n.at, q) < 0.8 && (cv.kind === 'circle' || n.inside);
};

/** Giao điểm của hai đường (chỉ lấy điểm nằm trong phần đang vẽ ra của cả hai). */
export function pairIntersect(c1, c2) {
  const out = [];
  const keep = (q) => { if (onExtent(c1, q) && onExtent(c2, q) && !out.some((o) => dist(o, q) < 0.5)) out.push(q); };
  if (c1.kind === 'seg' && c2.kind === 'seg') {
    const u = sub(c1.b, c1.a), v = sub(c2.b, c2.a), den = u.x * v.y - u.y * v.x;
    if (Math.abs(den) < 1e-7) return out;
    const w = sub(c2.a, c1.a);
    const t = (w.x * v.y - w.y * v.x) / den;
    keep(add(c1.a, scale(u, t)));
    return out;
  }
  if (c1.kind === 'circle' && c2.kind === 'circle') {
    const d = dist(c1.c, c2.c);
    if (d < EPS || d > c1.r + c2.r || d < Math.abs(c1.r - c2.r)) return out;
    const a = (c1.r * c1.r - c2.r * c2.r + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, c1.r * c1.r - a * a));
    const u = scale(sub(c2.c, c1.c), 1 / d), m = add(c1.c, scale(u, a)), n = perp(u);
    keep(add(m, scale(n, h)));
    keep(add(m, scale(n, -h)));
    return out;
  }
  const L = c1.kind === 'seg' ? c1 : c2, C = c1.kind === 'circle' ? c1 : c2;
  const u = norm(sub(L.b, L.a)), f = sub(L.a, C.c);
  const b = dot(f, u), cc = dot(f, f) - C.r * C.r, D = b * b - cc;
  if (D < 0) return out;
  const q = Math.sqrt(D);
  for (const t of [-b - q, -b + q]) keep(add(L.a, scale(u, t)));
  return out;
}

// Đường có thể chứa một giao điểm cách p không quá r? (đoạn: tính cả phần nới 2% hai đầu mà onExtent chấp nhận, + 1 px dư)
function nearP(cv, p, r) {
  if (cv.kind === 'circle') return Math.abs(dist(p, cv.c) - cv.r) <= r + 1;
  const ab = sub(cv.b, cv.a), l2 = dot(ab, ab);
  const t = l2 < EPS ? 0 : Math.max(-0.03, Math.min(1.03, dot(sub(p, cv.a), ab) / l2));
  return dist(add(cv.a, scale(ab, t)), p) <= r + 1;
}

const curvesOf = (scene) => (scene.curves || []).filter((cv) => (cv.kind === 'circle' ? cv.r > 2 : dist(cv.a, cv.b) > 3));

/** Giao điểm của hai đường có sẵn quanh p mà CHƯA có điểm nào đặt ở đó. */
export function intersectionsNear(p, scene, r = SNAP_R * 5, opts = {}) {
  // G-11: giao điểm cách p ≤ r thì nằm trên CẢ HAI đường, nên mỗi đường phải đi qua gần p (≤ r). Lọc trước các đường
  // gần p (O(n)) rồi mới xét từng cặp → không còn tăng theo bình phương tổng số đường trên bảng (400 đường: ~13 ms → < 1 ms).
  const list = curvesOf(scene).filter((cv) => !(opts.skip || []).includes(cv.key) && nearP(cv, p, r));
  const pts = scene.points || [];
  const out = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const c1 = list[i], c2 = list[j];
      if (hostOf(c1) !== hostOf(c2)) continue; // giao của hai hình khác nhau: không ghi được thành bước dựng
      for (const q of pairIntersect(c1, c2)) {
        if (dist(q, p) > r) continue;
        if (pts.some((z) => !(opts.exclude || []).includes(z.key) && dist(z.at, q) < SAME_PT)) continue;
        if (out.some((o) => dist(o.at, q) < SAME_PT)) continue;
        out.push({ at: q, curves: [c1, c2] });
      }
    }
  }
  return out.sort((a, b) => dist(a.at, p) - dist(b.at, p));
}

/** Giao ô lưới gần p nhất (pitch = cỡ ô, 0 = không có lưới). */
export const gridPoint = (p, pitch) => (pitch > 0
  ? { x: Math.round(p.x / pitch) * pitch, y: Math.round(p.y / pitch) * pitch } : null);

/**
 * Chỗ sẽ bắt khi đang kéo. Thứ tự ưu tiên: điểm có sẵn → giao điểm hai đường → điểm trên đường
 * → giao ô lưới → tự do.
 * @param {{x:number,y:number}} p vị trí ngón tay / bút (px bảng)
 * @param {{points:Array, curves:Array, grid:number}} scene sân do main.js trích ra
 * @param {{r?:number, exclude?:string[], skip?:string[], grid?:boolean, avoidPoints?:boolean}} opts exclude: key điểm bỏ qua;
 *   skip: key đường bỏ qua; avoidPoints: gần một điểm có sẵn thì trả 'free' (không hút vào điểm, đường hay giao điểm ở đó)
 * @returns {{kind:'point'|'intersect'|'on'|'grid'|'free', at:{x,y}, point?, curves?, curve?, t?}}
 */
export function snapPoint(p, scene, opts = {}) {
  const r = opts.r ?? SNAP_R;
  const exclude = opts.exclude || [], skip = opts.skip || [];
  let best = null;
  for (const z of scene.points || []) {
    if (exclude.includes(z.key)) continue;
    const d = dist(z.at, p);
    if (d < r && (!best || d < best.d)) best = { d, cand: { kind: 'point', at: { ...z.at }, point: z } };
  }
  // avoidPoints (kéo một điểm có sẵn): gần điểm khác thì không hút gì cả — thả xuống không thành hai điểm chồng nhau.
  if (best && opts.avoidPoints) return { kind: 'free', at: { x: p.x, y: p.y } };
  if (best) return best.cand;
  const xs = intersectionsNear(p, scene, r, { exclude, skip });
  if (xs.length) return { kind: 'intersect', at: xs[0].at, curves: xs[0].curves };
  for (const cv of curvesOf(scene)) {
    if (skip.includes(cv.key)) continue;
    const n = nearestOn(cv, p);
    if (!n.inside) continue;
    const d = dist(n.at, p);
    if (d < r && (!best || d < best.d)) best = { d, cand: { kind: 'on', at: n.at, curve: cv, t: n.t } };
  }
  if (best) return best.cand;
  if (opts.grid !== false && scene.grid > 0) {
    const g = gridPoint(p, scene.grid);
    if (g && dist(g, p) < GRID_R) return { kind: 'grid', at: g };
  }
  return { kind: 'free', at: { x: p.x, y: p.y } };
}

// ---------------------------------------------------------------- gợi ý hướng khi kéo
const angDiff = (a, b) => {
  const d = Math.abs(((a - b) % Math.PI + Math.PI) % Math.PI);
  return Math.min(d, Math.PI - d);
};
const segDir = (cv) => Math.atan2(cv.b.y - cv.a.y, cv.b.x - cv.a.x);
// Điểm `from` có nằm trên đường cv không (dùng để biết nên gợi ý vuông góc hay song song).
const through = (cv, from) => { const n = nearestOn(cv, from); return n.inside && dist(n.at, from) < 2.5; };

/** Các tia xuất phát từ `from` dọc theo các đoạn có sẵn (để tìm phân giác). */
function armsAt(from, scene) {
  const out = [];
  for (const cv of curvesOf(scene)) {
    if (cv.kind !== 'seg') continue;
    const ends = [cv.a, cv.b];
    const atEnd = ends.findIndex((q) => dist(q, from) < 2.5);
    const far = [];
    if (atEnd >= 0) far.push(ends[1 - atEnd]);
    else if (through(cv, from)) far.push(...ends);
    for (const q of far) {
      if (dist(q, from) < 8) continue;
      const pt = (scene.points || []).find((z) => dist(z.at, q) < SAME_PT) || null;
      out.push({ curve: cv, to: { ...q }, ang: Math.atan2(q.y - from.y, q.x - from.x), toward: pt?.name || '', pt });
    }
  }
  return out;
}

/**
 * Hướng gợi ý khi kéo từ `from` tới `p`: gần vuông góc / song song với một đoạn có sẵn, hoặc là phân giác
 * của góc tại `from`. Trả null nếu không gần hướng nào (hoặc đoạn còn quá ngắn).
 * @returns {{kind:'perp'|'parallel'|'bisector', dir:{x,y}, at:{x,y}, curve?, arms?, label:string}|null}
 */
export function directionGuide(from, p, scene, opts = {}) {
  const tol = opts.tol ?? GUIDE_TOL;
  const v = sub(p, from), L = len(v);
  if (L < 20) return null;
  const th = Math.atan2(v.y, v.x);
  const cands = [];
  const arms = armsAt(from, scene);
  for (let i = 0; i < arms.length; i++) {
    for (let j = i + 1; j < arms.length; j++) {
      let d = arms[j].ang - arms[i].ang;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      if (Math.abs(Math.abs(d) - Math.PI) < 0.03 || Math.abs(d) < 0.03) continue; // hai tia thẳng hàng
      const vn = opts.vertexName || '';
      cands.push({
        kind: 'bisector', dir: arms[i].ang + d / 2, arms: [arms[i], arms[j]], pri: 0,
        label: `Phân giác góc ${arms[i].toward}${vn}${arms[j].toward}`.trimEnd(),
      });
    }
  }
  for (const cv of curvesOf(scene)) {
    if (cv.kind !== 'seg') continue;
    const sa = segDir(cv), on = through(cv, from);
    cands.push({ kind: 'perp', dir: sa + Math.PI / 2, curve: cv, pri: on ? 0 : 1, label: `Vuông góc với ${curveName(cv)}` });
    if (!on) cands.push({ kind: 'parallel', dir: sa, curve: cv, pri: 1, label: `Song song với ${curveName(cv)}` });
  }
  let best = null;
  for (const g of cands) {
    const d = angDiff(th, g.dir);
    if (d >= tol) continue;
    // Hướng kéo trùng với một đoạn ĐÃ có đi qua điểm đầu → giáo viên đang kéo dọc đoạn cũ, không phải dựng
    // đường vuông góc / song song (dựng kiểu đó sinh ra hai đường trùng nhau, không có giao điểm).
    if (g.kind !== 'bisector' && arms.some((a) => angDiff(a.ang, g.dir) < tol)) continue;
    if (!best || d + g.pri * 1e-3 < best.d + best.pri * 1e-3) best = { ...g, d };
  }
  if (!best) return null;
  let u = { x: Math.cos(best.dir), y: Math.sin(best.dir) };
  if (dot(u, v) < 0) u = scale(u, -1);
  return { ...best, dir: u, at: add(from, scale(u, dot(v, u))) };
}

/** Hướng `dir` có gần song song (hoặc trùng) với đường `cv` không? Hai đường song song thì KHÔNG có giao điểm. */
export function nearlyParallel(dir, cv, tol = 2 * DEG) {
  if (!cv || cv.kind !== 'seg') return false;
  return angDiff(Math.atan2(dir.y, dir.x), segDir(cv)) < tol;
}

// ---------------------------------------------------------------- kéo dài đoạn / tia
/**
 * Các chỗ mà tia (origin, dir) gặp điểm hoặc đường có sẵn, sắp theo khoảng cách t dọc tia.
 * @returns {Array<{at:{x,y}, t:number, curve?:object, point?:object}>}
 */
export function rayHits(origin, dir, scene, opts = {}) {
  const u = norm(dir), minT = opts.minT ?? 6, out = [];
  const push = (q, extra) => {
    const t = dot(sub(q, origin), u);
    if (t < minT) return;
    if (dist(add(origin, scale(u, t)), q) > 1.5) return; // không nằm trên tia
    if (out.some((o) => Math.abs(o.t - t) < 1.5)) return;
    out.push({ at: q, t, ...extra });
  };
  for (const z of scene.points || []) {
    if ((opts.exclude || []).includes(z.key)) continue;
    push(z.at, { point: z });
  }
  for (const cv of curvesOf(scene)) {
    if ((opts.skip || []).includes(cv.key)) continue;
    if (cv.kind === 'seg') {
      const v = sub(cv.b, cv.a), den = u.x * v.y - u.y * v.x;
      if (Math.abs(den) < 1e-7) continue;
      const w = sub(cv.a, origin);
      const t = (w.x * v.y - w.y * v.x) / den;
      const q = add(origin, scale(u, t));
      if (onExtent(cv, q)) push(q, { curve: cv });
    } else {
      const f = sub(origin, cv.c), b = dot(f, u), cc = dot(f, f) - cv.r * cv.r, D = b * b - cc;
      if (D < 0) continue;
      const s = Math.sqrt(D);
      for (const t of [-b - s, -b + s]) push(add(origin, scale(u, t)), { curve: cv });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Chỗ gần nhất trong `hits` theo tham số t (dùng để hút đầu mút khi kéo dài đoạn). */
export function snapAlong(hits, t, r = SNAP_R) {
  let best = null;
  for (const h of hits) {
    const d = Math.abs(h.t - t);
    if (d < r && (!best || d < best.d)) best = { d, hit: h };
  }
  return best ? best.hit : null;
}

// ---------------------------------------------------------------- phụ thuộc giữa các bước (chống vòng)
// stepRefs: một hàm dò tham chiếu duy nhất, đặt ở construct.js (đủ mọi op: vertex, left_of, aim, near là tên điểm…).
export { stepRefs };

/** Tập id phụ thuộc (trực tiếp hoặc gián tiếp) vào `id`, kể cả chính nó. */
export function dependents(steps, id) {
  const out = new Set([id]);
  for (let grow = true; grow;) {
    grow = false;
    for (const s of steps) {
      if (!s.id || out.has(s.id)) continue;
      if (stepRefs(s).some((r) => out.has(r))) { out.add(s.id); grow = true; }
    }
  }
  return out;
}

/** Gắn điểm `pointId` vào các đường `refIds` có tạo vòng phụ thuộc không? (true = gắn được) */
export function canAttach(steps, pointId, refIds) {
  const bad = dependents(steps, pointId);
  return !refIds.some((r) => bad.has(r));
}
