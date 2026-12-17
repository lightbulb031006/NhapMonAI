// Điểm chạy và quỹ tích trên hình dựng `figure`. Thuần (không phụ thuộc DOM) để test bằng Node;
// phần thanh điều khiển và vẽ nằm ở main.js.
// Chuyển từ HinhHocTHCS (tác giả cho phép): khối "locus" (domain/compute — lấy mẫu vị trí điểm chạy, dựng lại hình,
// ghi vị trí điểm cần tìm; vết khi kéo) và anRegion/anClipT (đường thẳng dài chỉ cho chạy trong vùng nhìn thấy của hình).
// Ở đây làm lại trên các bước của construct.js: điểm chạy là điểm `on` (chạy trên đường của nó) hoặc điểm tự do
// `point` kèm đường đi `path` (tên đường, hoặc cặp điểm [A, B] = đoạn AB).
import { clipLine, figureBounds, solveFigure, stepRefs } from './construct.js';
import { add, dist, dot, scale, sub } from './geom.js';

const TWO = /^([A-Z][0-9']*)([A-Z][0-9']*)$/;

/** Mọi tên mà một bước có thể tham chiếu (kể cả "AB" = đường qua A, B và {param:'a'} của thanh trượt) — hàm chung của construct.js. */
export const stepNames = (step) => stepRefs(step);

/** Tập id các bước mà `ids` cần (chính chúng + mọi bước chúng dựa vào, trực tiếp hoặc gián tiếp). */
export function ancestors(steps, ids) {
  const byId = new Map();
  for (const s of steps || []) if (s && s.id) byId.set(s.id, s);
  const need = new Set();
  const stack = [...ids];
  while (stack.length) {
    const id = stack.pop();
    if (need.has(id) || !byId.has(id)) continue;
    need.add(id);
    for (const n of stepNames(byId.get(id))) if (!need.has(n)) stack.push(n);
  }
  return need;
}

/**
 * Khóa bộ nhớ đệm của một bước `locus` (S4-1): chỉ gồm chính bước đó và các bước nó cần (điểm, điểm chạy, đường đi và
 * mọi bước chúng dựa vào). Kéo điểm không liên quan, dời cả hình (đổi view) hay điểm chạy đi (vị trí tạm nằm ngoài
 * bước) → khóa giữ nguyên, không lấy mẫu lại.
 */
export function locusKey(steps, spec) {
  const pathRefs = Array.isArray(spec.path) ? spec.path : spec.path ? [spec.path] : [];
  const need = ancestors(steps, [spec.point, spec.driver, ...pathRefs]);
  return JSON.stringify([spec, (steps || []).filter((s) => s && s.id && need.has(s.id))]);
}

/** `point` có thay đổi khi `driver` chạy không (point dựng từ driver)? */
export const dependsOn = (steps, point, driver) => point !== driver && ancestors(steps, [point]).has(driver);

/** Điểm cho chạy được: điểm `on` (chạy trên đường của nó) hoặc điểm tự do `point` (cần chọn thêm đường đi). */
export function driverKind(steps, id) {
  const s = (steps || []).find((x) => x && x.id === id);
  if (!s) return null;
  if (s.op === 'on') return 'on';
  if (s.op === 'point') return 'free';
  return null;
}

// Đường mà điểm chạy đi trên đó, theo hình đã giải: đoạn (a, b), đường thẳng / tia (cắt theo khung), đường tròn.
function resolvePath(solved, ref) {
  const pt = (n) => { const g = solved.objs.get(n); return g && g.kind === 'point' ? g : null; };
  if (Array.isArray(ref) && ref.length === 2) {
    const a = pt(ref[0]), b = pt(ref[1]);
    return a && b && dist(a, b) > 1e-9 ? { kind: 'seg', a, b } : null;
  }
  if (typeof ref !== 'string') return null;
  const g = solved.objs.get(ref);
  if (g && g.kind === 'circle') return { kind: 'circle', c: g.c, r: g.r };
  if (g && g.kind === 'line') {
    const show = g.show || g.step?.show;
    if (show === 'segment') return { kind: 'seg', a: g.a, b: g.b };
    return { kind: show === 'ray' ? 'ray' : 'line', L: g };
  }
  const m = !g && ref.match(TWO);
  if (m) return resolvePath(solved, [m[1], m[2]]);
  return null;
}

/** Khung (toạ độ toán) để cắt đường thẳng dài: khung hình + lề 25% (như anRegion của HinhHocTHCS). */
export function runBox(solved) {
  const b = figureBounds(solved) || { minX: -5, minY: -5, maxX: 5, maxY: 5 };
  const m = Math.max(1, 0.25 * Math.max(b.maxX - b.minX, b.maxY - b.minY));
  return { minX: b.minX - m, minY: b.minY - m, maxX: b.maxX + m, maxY: b.maxY + m };
}

/**
 * Đường đi của điểm chạy: { kind:'seg', a, b } (u = 0 → a, u = 1 → b) hoặc { kind:'circle', c, r, closed:true }
 * (u = 0..1 ứng với góc 0..360°). Đường thẳng / tia dài được cắt theo khung `box`. null nếu điểm không chạy được.
 */
export function drivePath(solved, steps, spec, box = null) {
  const kind = driverKind(steps, spec.driver);
  if (!kind) return null;
  const st = steps.find((x) => x.id === spec.driver);
  const ref = kind === 'on' ? st.of : spec.path;
  if (!ref) return null;
  const p = resolvePath(solved, ref);
  if (!p) return null;
  if (p.kind === 'circle') return p.r > 1e-9 ? { kind: 'circle', c: p.c, r: p.r, closed: true } : null;
  if (p.kind === 'seg') return { kind: 'seg', a: p.a, b: p.b, closed: false };
  const ends = clipLine(p.L, box || runBox(solved));
  if (!ends) return null;
  let [a, b] = ends;
  if (p.kind === 'ray') {
    const o = p.L.a; // gốc tia
    const t = dot(sub(a, o), p.L.d);
    if (t < 0) a = o; // khung chứa gốc tia → chạy từ gốc
    if (dot(sub(b, o), p.L.d) <= 0) return null;
  }
  return dist(a, b) > 1e-9 ? { kind: 'seg', a, b, closed: false } : null;
}

/** Vị trí trên đường đi ứng với tham số u ∈ [0, 1]. */
export function pathPoint(path, u) {
  if (path.kind === 'circle') {
    const t = 2 * Math.PI * u;
    return { x: path.c.x + path.r * Math.cos(t), y: path.c.y + path.r * Math.sin(t) };
  }
  return add(path.a, scale(sub(path.b, path.a), u));
}

/** Tham số u của điểm q (chiếu lên đường đi). */
export function pathParam(path, q) {
  if (path.kind === 'circle') {
    const t = Math.atan2(q.y - path.c.y, q.x - path.c.x) / (2 * Math.PI);
    return t < 0 ? t + 1 : t;
  }
  const v = sub(path.b, path.a), l2 = dot(v, v);
  return l2 < 1e-18 ? 0 : Math.max(0, Math.min(1, dot(sub(q, path.a), v) / l2));
}

/** Bản sao các bước với điểm chạy đặt ở q (không sửa mảng gốc). */
export function withDriver(steps, id, q) {
  const at = [q.x, q.y];
  return steps.map((s) => (s.id !== id ? s : s.op === 'on' ? { ...s, near: at } : { ...s, at }));
}

/**
 * Giải hình khi đang "Cho điểm chạy": điểm `id` ở vị trí tạm `pos` ([x, y] toán học, null = không có) mà KHÔNG sửa `steps`
 * (tự lưu, Hoàn tác, thao tác khác trong lúc chạy không mang vị trí tạm vào dữ liệu). Đối tượng của điểm chạy vẫn trỏ về
 * bước gốc (`g.step`) để chọn / ẩn / phát lại theo tham chiếu như thường. opts: như solveFigure (prev).
 */
export function solveDriven(steps, id, pos, opts) {
  if (!pos) return solveFigure(steps, opts);
  const solved = solveFigure(withDriver(steps, id, { x: pos[0], y: pos[1] }), opts);
  const orig = steps.find((s) => s && s.id === id);
  const g = solved.objs.get(id);
  if (g && orig) g.step = orig;
  return solved;
}

// Vị trí các điểm của một lần giải (giữ vị trí cũ của điểm đang tạm biến mất: để khi hiện lại vẫn đúng nhánh).
function positions(solved, prev) {
  const out = new Map(prev || []);
  for (const [id, g] of solved.objs) if (g.kind === 'point') out.set(id, { x: g.x, y: g.y });
  return out;
}

/** Thêm một vị trí vào vết (mảng các nét); q = null → điểm tạm biến mất, nét sau bắt đầu mới. */
export function addTracePoint(trace, q, minStep = 0, maxJump = Infinity) {
  let cur = trace[trace.length - 1];
  if (!q) { if (cur && cur.length) trace.push([]); return trace; }
  if (!cur) { cur = []; trace.push(cur); }
  const last = cur[cur.length - 1];
  if (last && dist(last, q) > maxJump) { cur = []; trace.push(cur); }
  else if (last && dist(last, q) <= minStep) return trace;
  cur.push({ x: q.x, y: q.y });
  return trace;
}

/**
 * Quỹ tích của điểm `spec.point` khi `spec.driver` chạy hết đường đi của nó (toạ độ toán).
 * Lấy mẫu `spec.samples` vị trí, bắt đầu từ vị trí hiện tại của điểm chạy rồi đi hai phía (đường tròn: đi một vòng),
 * mỗi mẫu giải lại hình (chỉ các bước cần thiết; giao điểm giữ nhánh gần mẫu trước). Điểm tạm biến mất (hai đường
 * không cắt nhau) hoặc nhảy xa bất thường → ngắt nét.
 * Trả { lines: [[{x,y}…]…], path, closed, constant } hoặc null nếu không có đường đi.
 */
export function traceLocus(steps, spec, opts = {}) {
  const n = Math.max(16, Math.min(600, Math.round(Number(spec.samples) || 160)));
  const base = opts.solved || solveFigure(steps);
  const path = drivePath(base, steps, spec, opts.box);
  if (!path) return null;
  const pathRefs = Array.isArray(spec.path) ? spec.path : spec.path ? [spec.path] : [];
  const need = ancestors(steps, [spec.point, spec.driver, ...pathRefs]);
  const part = steps.filter((s) => s && s.id && need.has(s.id));
  if (!dependsOn(steps, spec.point, spec.driver)) return { lines: [], path, closed: path.closed, constant: true };
  const drv = base.objs.get(spec.driver);
  const u0 = drv && drv.kind === 'point' ? pathParam(path, drv) : 0;
  const start = positions(base);
  const walk = (us) => {
    let prev = start;
    return us.map((u) => {
      const S = solveFigure(withDriver(part, spec.driver, pathPoint(path, u)), { prev });
      prev = positions(S, prev);
      const q = S.objs.get(spec.point);
      return q && q.kind === 'point' && Number.isFinite(q.x) && Number.isFinite(q.y) ? { x: q.x, y: q.y } : null;
    });
  };
  let pts;
  if (path.closed) {
    const us = [];
    for (let i = 0; i <= n; i++) us.push((u0 + i / n) % 1);
    pts = walk(us);
  } else {
    const fw = [], bw = [];
    const m1 = Math.ceil((1 - u0) * n), m0 = Math.ceil(u0 * n);
    for (let i = 0; i <= m1; i++) fw.push(m1 ? u0 + ((1 - u0) * i) / m1 : u0);
    for (let i = 1; i <= m0; i++) bw.push(u0 - (u0 * i) / m0);
    pts = [...walk(bw).reverse(), ...walk(fw)];
  }
  const b = opts.box || runBox(base);
  const size = Math.max(b.maxX - b.minX, b.maxY - b.minY, 1e-6);
  const trace = [];
  for (const q of pts) addTracePoint(trace, q, size * 1e-7, opts.jump ?? 0.3 * size);
  const lines = trace.filter((l) => l.length >= 2);
  return { lines, path, closed: path.closed, constant: false };
}

// ---------------------------------------------------------------- cho điểm chạy (hoạt cảnh)
export const RUN_MODES = [['bounce', 'Đi rồi về'], ['loop', 'Vòng tròn'], ['once', 'Một lượt']];
export const RUN_SPEEDS = [[8, 'Chậm'], [5, 'Vừa'], [3, 'Nhanh']]; // giây cho một lượt hết đường đi

const mod = (x, m) => ((x % m) + m) % m;
/**
 * Tham số u của điểm chạy sau t giây, bắt đầu ở u0; `period` = số giây chạy hết đường đi một lượt.
 * bounce: đi tới đầu kia rồi quay lại; loop: hết đường thì về đầu (đường tròn: quay mãi); once: chạy một lượt rồi dừng
 * (đoạn: từ chỗ đang đứng tới đầu mút; đứng sẵn ở đầu mút cuối thì chạy ngược về đầu kia; đường tròn: đủ một vòng).
 */
export function runParam(mode, closed, u0, t, period) {
  const s = Math.max(0, t) / Math.max(0.1, period);
  if (closed) {
    if (mode === 'once') return { u: mod(u0 + Math.min(1, s), 1), done: s >= 1 };
    if (mode === 'bounce') { const x = mod(s, 2); return { u: mod(u0 + (x <= 1 ? x : 2 - x), 1), done: false }; }
    return { u: mod(u0 + s, 1), done: false };
  }
  if (mode === 'once') {
    if (u0 >= 0.999) return { u: Math.max(0, 1 - s), done: s >= 1 };
    return { u: Math.min(1, u0 + s), done: u0 + s >= 1 };
  }
  if (mode === 'loop') return { u: mod(u0 + s, 1), done: false };
  const x = mod(u0 + s, 2);
  return { u: x <= 1 ? x : 2 - x, done: false };
}
