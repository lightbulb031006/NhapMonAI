// Bộ dựng hình phẳng theo bước (kiểu GeoGebra) cho hình Thầy Bút dựng từ đề bài.
// AI chỉ viết CÁC BƯỚC DỰNG (điểm tự do + quan hệ: chân đường vuông góc, tiếp điểm, giao điểm…); tọa độ chính xác do
// bộ giải ở đây tính — đúng pipeline lai: LLM suy luận quan hệ, máy tính hình. Tọa độ toán học, trục y hướng lên.
// Không phụ thuộc DOM để test được bằng Node.
import { add, cross, dist, dot, len, norm, rotateAbout, scale, sub, DEG } from './geom.js';

const EPS = 1e-9;
const POINT_OPS = new Set(['point', 'on', 'midpoint', 'ratio', 'foot', 'intersect', 'tangent_point', 'centroid',
  'circumcenter', 'incenter', 'orthocenter', 'reflect', 'rotate', 'translate', 'angle_point', 'dilate']);
const LINE_OPS = new Set(['line', 'parallel', 'perpendicular', 'perp_bisector', 'angle_bisector', 'tangent', 'angle_ray']);
// `arc` (cung dựng hình) là một đường tròn — giao được với đường khác — nhưng chỉ vẽ một cung ngắn.
const CIRCLE_OPS = new Set(['circle', 'arc']);
const DRAW_OPS = new Set(['segment', 'polygon', 'right_angle', 'equal_marks', 'parallel_marks', 'angle_mark', 'length_mark',
  'fill', 'locus']);
// Bước vẽ ghi các cặp điểm (đoạn nào mang kí hiệu / ghi độ dài): of = [[A, B], [C, D]…]
const PAIR_OPS = new Set(['equal_marks', 'parallel_marks', 'length_mark']);
// Điểm kéo được bằng tay (điểm tự do, điểm di động trên đường): hình tự dựng lại theo.
export const DRAGGABLE = new Set(['point', 'on']);

const P = (a) => ({ x: a[0], y: a[1] });
// Góc có hướng của bước angle_point / angle_ray (radian): dir = -1 là cùng chiều kim đồng hồ.
const angleArg = (s, deg) => (s.dir === -1 || s.dir === 'cw' ? -1 : 1) * deg * DEG;
// Số trong bước có thể là hằng số hoặc giá trị thanh trượt {"param": "a"} (bước `param`).
export const isParamRef = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && typeof v.param === 'string';
const TWO_REF = /^([A-Z][0-9']*)([A-Z][0-9']*)$/;

// ---------------------------------------------------------------- tham chiếu giữa các bước (MỘT hàm dùng chung)
// Trường chứa TÊN đối tượng khác (điểm, đường, đường tròn, thanh trượt). `at` / `near` chỉ là tên khi là chuỗi
// (tangent, arc; còn lại là toạ độ); `minus` của fill là danh sách { of, circle }; số có thể là thanh trượt {"param": "a"}.
// Dùng chung cho construct (tạm biến mất), snap (chống vòng khi kéo), replay (gom bước), locus (bước cần giải).
const REF_FIELDS = ['of', 'through', 'from', 'to', 'center', 'around', 'by', 'over', 'circle', 'diameter', 'incircle',
  'excircle', 'tangent_to', 'not', 'vertex', 'left_of', 'aim', 'point', 'driver', 'path'];
/** Các tên mà một bước tham chiếu tới (kể cả cách ghi gộp "AB" = đường thẳng qua A, B → thêm A, B). */
export function stepRefs(step) {
  const out = [];
  if (!step || typeof step !== 'object') return out;
  const take = (v) => {
    if (Array.isArray(v)) { v.forEach(take); return; }
    if (isParamRef(v)) { out.push(v.param); return; }
    if (typeof v !== 'string' || !v) return;
    out.push(v);
    const m = v.match(TWO_REF);
    if (m) out.push(m[1], m[2]);
  };
  for (const f of REF_FIELDS) if (step[f] !== undefined) take(step[f]);
  if (typeof step.at === 'string') take(step.at);
  if (typeof step.near === 'string') take(step.near);
  if (Array.isArray(step.minus)) for (const m of step.minus) if (m && typeof m === 'object') { take(m.of); take(m.circle); }
  for (const [k, v] of Object.entries(step)) if (!REF_FIELDS.includes(k) && isParamRef(v)) take(v); // góc, tỉ số, bán kính…
  return out;
}

/** Ném lỗi nếu hai bước trùng id (hình sẽ kéo nhầm điểm, giải sai). */
export function assertUniqueIds(steps) {
  const seen = new Set(), dup = new Set();
  for (const s of steps || []) {
    if (!s || typeof s.id !== 'string' || !s.id) continue;
    if (seen.has(s.id)) dup.add(s.id);
    seen.add(s.id);
  }
  if (dup.size) throw new Error(`trùng id bước dựng: ${[...dup].join(', ')}`);
}

// Lỗi "tạm biến mất": hai đường không cắt nhau / điểm vào trong đường tròn (khi kéo hình) — ẩn tạm, không phải dựng sai.
const vanish = (msg) => Object.assign(new Error(msg), { vanish: true });
const perp = (v) => ({ x: -v.y, y: v.x });
// K-04: đường cho bởi hai điểm trùng nhau / vectơ chỉ phương 0 (kéo ba điểm thẳng hàng, A ≡ B…) → báo lỗi, không sinh
// đường có d = (0; 0) rồi giao điểm giả / NaN.
const same = () => new Error('hai điểm trùng nhau');
// Đường thẳng: điểm p, vectơ chỉ phương đơn vị d; kèm hai điểm định nghĩa (a, b) để vẽ dạng đoạn/tia.
const lineThrough = (a, b) => {
  if (!(dist(a, b) >= EPS)) throw same();
  return { kind: 'line', p: a, d: norm(sub(b, a)), a, b };
};
const lineDir = (p, d) => {
  if (!(len(d) >= EPS)) throw same();
  return { kind: 'line', p, d: norm(d), a: p, b: add(p, d) };
};
const project = (q, L) => add(L.p, scale(L.d, dot(sub(q, L.p), L.d)));

function intersectLL(L1, L2) {
  const den = cross(L1.d, L2.d);
  if (Math.abs(den) < EPS) return [];
  const t = cross(sub(L2.p, L1.p), L2.d) / den;
  return [add(L1.p, scale(L1.d, t))];
}
function intersectLC(L, C) {
  const f = project(C.c, L), h2 = C.r * C.r - dist(f, C.c) ** 2;
  if (h2 < -1e-7 * C.r * C.r) return [];
  const h = Math.sqrt(Math.max(0, h2));
  return h < 1e-7 * C.r ? [f] : [add(f, scale(L.d, -h)), add(f, scale(L.d, h))];
}
function intersectCC(A, B) {
  const d = dist(A.c, B.c);
  if (d < EPS || d > A.r + B.r + 1e-7 || d < Math.abs(A.r - B.r) - 1e-7) return [];
  const a = (A.r * A.r - B.r * B.r + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A.r * A.r - a * a));
  const u = scale(sub(B.c, A.c), 1 / d), m = add(A.c, scale(u, a)), n = perp(u);
  return h < 1e-7 * A.r ? [m] : [add(m, scale(n, h)), add(m, scale(n, -h))];
}
function circumcircle(a, b, c) {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < EPS) return null;
  const s = (p) => p.x * p.x + p.y * p.y;
  const x = (s(a) * (b.y - c.y) + s(b) * (c.y - a.y) + s(c) * (a.y - b.y)) / d;
  const y = (s(a) * (c.x - b.x) + s(b) * (a.x - c.x) + s(c) * (b.x - a.x)) / d;
  return { kind: 'circle', c: { x, y }, r: Math.hypot(a.x - x, a.y - y) };
}

// Chọn một trong các nghiệm (giao điểm, tiếp điểm): khác điểm "not" (đề hay ghi "A khác H"), rồi gần "near" nhất.
// prev (Map id → vị trí lần giải trước, khi đang kéo / cho chạy): lấy nghiệm gần vị trí trước → giữ đúng nhánh, không nhảy.
function pick(cands, step, get, prev = null) {
  if (!cands.length) return null;
  if (Array.isArray(step.left_of) && step.left_of.length === 2) {
    // Nghiệm nằm bên TRÁI đường có hướng u → v (vd. đỉnh tam giác ở phía trên cạnh đáy): không đổi nhánh khi kéo hình.
    const [u, v] = step.left_of.map((n) => get(n, 'point'));
    const left = cands.filter((c) => cross(sub(v, u), sub(c, u)) > 1e-12);
    if (left.length) cands = left;
  }
  if (step.not) {
    const ex = get(step.not, 'point');
    const scaleRef = Math.max(1, ...cands.map(len));
    const others = cands.filter((c) => dist(c, ex) > 1e-6 * scaleRef);
    if (others.length) cands = others;
  }
  const last = prev && step.id ? prev.get(step.id) : null;
  if (last && Number.isFinite(last.x) && Number.isFinite(last.y)) {
    const ds = cands.map((c) => dist(c, last));
    const best = ds.indexOf(Math.min(...ds));
    // Vị trí trước cách đều các nghiệm (vừa qua chỗ tiếp xúc): không biết nhánh nào → theo `near` như khi giải từ đầu.
    const tie = ds.some((d, i) => i !== best && Math.abs(d - ds[best]) < 1e-7 * Math.max(1, len(last)));
    if (!tie) return cands[best];
  }
  if (step.near) { const n = P(step.near); return cands.reduce((m, c) => (dist(c, n) < dist(m, n) ? c : m)); }
  return cands[0];
}

// Tra một tên trong hình đã dựng. "AB" = đường thẳng qua hai điểm A, B đã có (không cần khai báo riêng).
function resolveRef(objs, ref, want) {
  let o = objs.get(ref);
  if (!o && want !== 'point' && typeof ref === 'string') {
    const m = ref.match(/^([A-Z][0-9']*)([A-Z][0-9']*)$/);
    if (m && objs.get(m[1])?.kind === 'point' && objs.get(m[2])?.kind === 'point') {
      o = { ...lineThrough(objs.get(m[1]), objs.get(m[2])), show: 'segment' };
    }
  }
  if (!o) throw new Error(`chưa có ${ref}`);
  const ok = !want || (want === 'curve' ? o.kind !== 'point' : o.kind === want);
  if (!ok) throw new Error(`${ref} không phải ${{ point: 'điểm', line: 'đường thẳng', circle: 'đường tròn', curve: 'đường' }[want]}`);
  return o;
}

/**
 * Giải danh sách bước dựng. Trả { objs: Map id → {kind:'point'|'line'|'circle', ...}, draws: [...], errors: [...],
 * missing: Set id tạm biến mất (giao điểm không còn — và các bước dựa vào nó), params: Map tên thanh trượt → giá trị }.
 * Bước lỗi (tham chiếu sai, hình suy biến) được bỏ qua và ghi vào errors; các bước sau vẫn chạy nếu không phụ thuộc.
 * opts.prev: Map id → {x, y} của lần giải ngay trước (khi kéo, cho chạy, kéo thanh trượt) để giao điểm giữ đúng nhánh.
 */
export function solveFigure(steps, opts = {}) {
  const objs = new Map(), draws = [], errors = [], missing = new Set(), params = new Map();
  const prev = opts.prev instanceof Map ? opts.prev : null;
  const get = (ref, want) => resolveRef(objs, ref, want);
  const pts = (names) => names.map((n) => get(n, 'point'));
  const numArg = (v) => {
    if (!isParamRef(v)) return Number(v);
    if (!params.has(v.param)) throw new Error(`chưa có thanh trượt ${v.param}`);
    return params.get(v.param);
  };
  for (const s of steps) {
    try {
      const op = s.op;
      let out = null;
      switch (op) {
        case 'param': {
          // Thanh trượt: tên (id), nhỏ nhất, lớn nhất, bước nhảy, giá trị. Bước khác dùng qua {"param": "a"}.
          const lo = Number(s.min ?? 0), hi = Number(s.max ?? 10);
          if (!(hi > lo)) throw new Error('thanh trượt: số lớn nhất phải lớn hơn số nhỏ nhất');
          const v = Number(s.value);
          params.set(s.id, Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo)));
          continue;
        }
        case 'point': out = P(s.at); break;
        case 'on': {
          const o = get(s.of, 'curve'), n = P(s.near || [0, 0]);
          if (o.kind === 'line') {
            out = project(n, o);
            // điểm trên đoạn: giữ trong đoạn. `show` nằm trên BƯỚC khi đường được khai riêng (op 'line'),
            // nằm trên chính đối tượng khi dùng cách ghi gộp "AB".
            if (o.show === 'segment' || o.step?.show === 'segment') {
              const t = Math.max(0, Math.min(1, dot(sub(out, o.a), sub(o.b, o.a)) / Math.max(EPS, dist(o.a, o.b) ** 2)));
              out = add(o.a, scale(sub(o.b, o.a), t));
            }
          } else {
            const v = sub(n, o.c);
            out = add(o.c, scale(len(v) < EPS ? { x: 1, y: 0 } : norm(v), o.r));
          }
          break;
        }
        case 'midpoint': { const [a, b] = pts(s.of); out = scale(add(a, b), 0.5); break; }
        case 'ratio': { const [a, b] = pts(s.of); out = add(a, scale(sub(b, a), numArg(s.t))); break; }
        case 'foot': out = project(get(s.from, 'point'), get(s.to, 'line')); break;
        case 'intersect': {
          const [o1, o2] = s.of.map((r) => get(r, 'curve'));
          const c = o1.kind === 'line' && o2.kind === 'line' ? intersectLL(o1, o2)
            : o1.kind === 'line' ? intersectLC(o1, o2) : o2.kind === 'line' ? intersectLC(o2, o1) : intersectCC(o1, o2);
          out = pick(c, s, get, prev);
          if (!out) throw vanish('hai đường không cắt nhau');
          break;
        }
        case 'tangent_point': {
          const a = get(s.from, 'point'), C = get(s.circle, 'circle'), d = dist(a, C.c);
          if (d < C.r * (1 - 1e-7)) throw vanish('điểm nằm trong đường tròn, không kẻ được tiếp tuyến');
          // Tiếp điểm = giao của (C) với đường tròn đường kính (A, tâm).
          out = pick(intersectCC(C, { c: scale(add(a, C.c), 0.5), r: d / 2 }), s, get, prev) || a;
          break;
        }
        case 'centroid': { const p = pts(s.of); out = scale(p.reduce(add), 1 / p.length); break; }
        case 'circumcenter': { const cc = circumcircle(...pts(s.of)); if (!cc) throw new Error('ba điểm thẳng hàng'); out = cc.c; break; }
        case 'incenter': {
          const [a, b, c] = pts(s.of), la = dist(b, c), lb = dist(a, c), lc = dist(a, b), t = la + lb + lc;
          out = { x: (la * a.x + lb * b.x + lc * c.x) / t, y: (la * a.y + lb * b.y + lc * c.y) / t };
          break;
        }
        case 'orthocenter': {
          const [a, b, c] = pts(s.of);
          [out] = intersectLL(lineDir(a, perp(sub(c, b))), lineDir(b, perp(sub(c, a))));
          if (!out) throw new Error('tam giác suy biến');
          break;
        }
        case 'reflect': {
          const a = get(s.of, 'point'), o = get(s.over, null);
          if (o.kind === 'point') out = sub(scale(o, 2), a);
          else if (o.kind === 'line') out = sub(scale(project(a, o), 2), a);
          else throw new Error('chỉ đối xứng qua điểm hoặc đường thẳng');
          break;
        }
        case 'rotate': out = rotateAbout(get(s.of, 'point'), get(s.around, 'point'), numArg(s.angle) * DEG); break;
        case 'dilate': {
          // Phép vị tự tâm `center` tỉ số k (k âm: ảnh ở phía bên kia tâm; k có thể là thanh trượt).
          const a = get(s.of, 'point'), c = get(s.center, 'point'), k = numArg(s.k);
          if (!Number.isFinite(k)) throw new Error('tỉ số vị tự không hợp lệ');
          out = add(c, scale(sub(a, c), k));
          break;
        }
        case 'translate': { const [u, v] = pts(s.by); out = add(get(s.of, 'point'), sub(v, u)); break; }
        case 'angle_point': {
          // Điểm tạo với tia (đỉnh → from) một góc cho trước: dir 1 = ngược chiều kim đồng hồ, -1 = cùng chiều;
          // length (cm) bỏ trống thì bằng độ dài đỉnh–from (khi đó giống phép quay).
          const v = get(s.vertex, 'point'), f = get(s.from, 'point');
          if (dist(v, f) < EPS) throw new Error('đỉnh trùng điểm gốc');
          const u = norm(sub(rotateAbout(f, v, angleArg(s, numArg(s.angle))), v));
          const l = s.length === undefined ? dist(v, f) : numArg(s.length);
          if (!(l > EPS)) throw new Error('độ dài bằng 0');
          out = add(v, scale(u, l));
          break;
        }
        case 'line': {
          const [a, b] = pts(s.through);
          if (dist(a, b) < EPS) throw new Error('hai điểm trùng nhau');
          out = lineThrough(a, b);
          break;
        }
        case 'parallel': out = lineDir(get(s.through, 'point'), get(s.to, 'line').d); break;
        case 'perpendicular': out = lineDir(get(s.through, 'point'), perp(get(s.to, 'line').d)); break;
        case 'perp_bisector': {
          const [a, b] = pts(s.of);
          if (dist(a, b) < EPS) throw same();
          out = lineDir(scale(add(a, b), 0.5), perp(sub(b, a)));
          break;
        }
        case 'angle_bisector': {
          const [a, b, c] = pts(s.of);
          if (dist(a, b) < EPS || dist(c, b) < EPS) throw same();
          const u = norm(sub(a, b)), w = add(u, norm(sub(c, b)));
          // Góc bẹt (A, B, C thẳng hàng, B ở giữa): phân giác là đường vuông góc với AC tại B (K-04).
          out = lineDir(b, len(w) < 1e-7 ? perp(u) : w);
          break;
        }
        case 'tangent': {
          const a = get(s.at, 'point'), C = get(s.circle, 'circle');
          if (dist(a, C.c) < EPS) throw new Error('tiếp điểm trùng tâm đường tròn');
          out = lineDir(a, perp(sub(a, C.c)));
          break;
        }
        case 'angle_ray': {
          // Tia gốc `vertex` tạo với tia (vertex → from) một góc cho trước (dựng bằng thước đo góc).
          const v = get(s.vertex, 'point'), f = get(s.from, 'point');
          if (dist(v, f) < EPS) throw new Error('đỉnh trùng điểm gốc');
          out = lineDir(v, sub(rotateAbout(f, v, angleArg(s, numArg(s.angle))), v));
          break;
        }
        case 'arc': {
          // Cung dựng hình (compa): tâm, bán kính (cm) hoặc qua một điểm; vẽ ±span° quanh hướng tới `near`
          // (tên điểm hoặc toạ độ [x, y]). Là một đường tròn khi tính giao điểm.
          const c = get(s.center, 'point');
          const r = s.through ? dist(c, get(s.through, 'point')) : numArg(s.radius);
          if (!(r > EPS)) throw new Error('bán kính bằng 0');
          let n = null;
          if (typeof s.near === 'string') n = get(s.near, 'point');
          else if (Array.isArray(s.near)) n = P(s.near);
          const th = n && dist(n, c) > EPS ? Math.atan2(n.y - c.y, n.x - c.x) : 0;
          const sp = (Number.isFinite(s.span) ? s.span : 25) * DEG;
          out = { kind: 'circle', c, r, arc: { t0: th - sp, t1: th + sp } };
          break;
        }
        case 'circle': {
          if (s.incircle || s.excircle) {
            // Nội tiếp: tâm là giao ba phân giác trong; bàng tiếp: đường tròn tiếp xúc cạnh đối diện đỉnh ĐẦU TIÊN (góc A).
            const [a, b, c] = pts(s.incircle || s.excircle);
            const la = dist(b, c), lb = dist(a, c), lc = dist(a, b), area = Math.abs(cross(sub(b, a), sub(c, a))) / 2;
            const wa = s.excircle ? -la : la, t = wa + lb + lc;
            if (area < EPS || Math.abs(t) < EPS) throw new Error('ba điểm thẳng hàng');
            out = { kind: 'circle', c: { x: (wa * a.x + lb * b.x + lc * c.x) / t, y: (wa * a.y + lb * b.y + lc * c.y) / t }, r: (2 * area) / t };
          } else if (s.center) {
            const c = get(s.center, 'point');
            const r = s.tangent_to ? dist(c, project(c, get(s.tangent_to, 'line')))
              : s.through ? dist(c, get(s.through, 'point')) : numArg(s.radius);
            if (!(r > EPS)) throw new Error('bán kính bằng 0');
            out = { kind: 'circle', c, r };
          } else if (s.through) {
            out = circumcircle(...pts(s.through));
            if (!out) throw new Error('ba điểm thẳng hàng');
          } else {
            const [a, b] = pts(s.diameter);
            out = { kind: 'circle', c: scale(add(a, b), 0.5), r: dist(a, b) / 2 };
          }
          break;
        }
        default: {
          if (!DRAW_OPS.has(op)) throw new Error(`không biết bước "${op}"`);
          // Bước chỉ để vẽ: kiểm tra các điểm đã có, vẽ sau.
          if (op === 'fill') {
            // Tô màu miền: đa giác (of = các điểm theo thứ tự) hoặc cả hình tròn (circle); minus = các phần chừa ra.
            for (const part of [s, ...(Array.isArray(s.minus) ? s.minus : [])]) {
              if (part.circle) get(part.circle, 'circle');
              else if (Array.isArray(part.of) && part.of.length >= 3) part.of.forEach((n) => get(n, 'point'));
              else throw new Error('miền tô thiếu đỉnh');
            }
            draws.push(s);
            continue;
          }
          if (op === 'locus') {
            // Quỹ tích của điểm `point` khi điểm `driver` chạy (trên đường của nó, hoặc trên `path`): locus.js lấy mẫu.
            // Điểm cần tìm quỹ tích đang tạm biến mất (ở vị trí hiện tại của điểm chạy) thì quỹ tích vẫn có.
            if (!missing.has(s.point)) get(s.point, 'point');
            get(s.driver, 'point');
            draws.push(s);
            continue;
          }
          for (const n of (PAIR_OPS.has(op) ? s.of.flat() : s.of)) get(n, 'point');
          draws.push(s);
          continue;
        }
      }
      if (POINT_OPS.has(op)) {
        if (!Number.isFinite(out.x) || !Number.isFinite(out.y)) throw new Error('tọa độ không xác định');
        objs.set(s.id, { kind: 'point', x: out.x, y: out.y, step: s });
      } else {
        const fin = (q) => !!q && Number.isFinite(q.x) && Number.isFinite(q.y);
        if (CIRCLE_OPS.has(op) ? !(fin(out.c) && Number.isFinite(out.r)) : !(fin(out.p) && fin(out.d))) {
          throw new Error('tọa độ không xác định');
        }
        objs.set(s.id, { ...out, kind: CIRCLE_OPS.has(op) ? 'circle' : 'line', step: s });
      }
    } catch (err) {
      errors.push(`${s.id || s.op}: ${err.message}`);
      // Giao điểm tạm biến mất (và mọi bước dựa vào nó): vẫn ghi lỗi như trước, đánh dấu thêm để vẽ/quỹ tích biết là ẩn tạm.
      if (s.id && (err.vanish || stepRefs(s).some((r) => missing.has(r)))) {
        missing.add(s.id);
      }
    }
  }
  // Cung compa có `aim` (tên điểm dựng SAU cung, vd. giao điểm của hai cung): quay phần cung vẽ về phía điểm đó,
  // để kéo hình thì cung vẫn đi qua giao điểm.
  for (const o of objs.values()) {
    if (o.kind !== 'circle' || !o.arc || !o.step.aim) continue;
    const q = objs.get(o.step.aim);
    if (!q || q.kind !== 'point' || dist(q, o.c) < EPS) continue;
    const th = Math.atan2(q.y - o.c.y, q.x - o.c.x), half = (o.arc.t1 - o.arc.t0) / 2;
    o.arc = { t0: th - half, t1: th + half };
  }
  return { objs, draws, errors, missing, params };
}

/**
 * Ghi nhánh giao điểm / tiếp điểm đang thấy (`live`: lần giải liên tục khi kéo, cho chạy) vào `near` của bước, để giải lại
 * từ đầu (mở lại bảng, hoàn tác) vẫn ra đúng hình đó. Sửa các bước tại chỗ; trả số bước đã ghi.
 */
export function pinBranches(steps, live) {
  let n = 0;
  for (let guard = 0; guard < 40; guard++) {
    const S = solveFigure(steps);
    const bad = steps.find((s) => (s.op === 'intersect' || s.op === 'tangent_point') && s.id
      && live.objs.get(s.id)?.kind === 'point' && S.objs.get(s.id)?.kind === 'point'
      && dist(S.objs.get(s.id), live.objs.get(s.id)) > 1e-6 * Math.max(1, len(live.objs.get(s.id))));
    if (!bad) return n;
    const q = live.objs.get(bad.id);
    bad.near = [+q.x.toFixed(4), +q.y.toFixed(4)];
    n++;
  }
  return n;
}

// Kí hiệu (góc vuông, gạch bằng nhau, mũi tên song song) có còn đúng trên hình đã giải không.
const MARK_CHECK = new Set(['right_angle', 'equal_marks', 'parallel_marks']);
function markHolds(solved, d) {
  const pt = (n) => { const g = solved.objs.get(n); return g && g.kind === 'point' ? g : null; };
  const vec = (pr) => { const a = pt(pr?.[0]), b = pt(pr?.[1]); return a && b ? sub(b, a) : null; };
  if (d.op === 'right_angle') {
    const [a, b, c] = (d.of || []).map(pt);
    if (!a || !b || !c) return false;
    const u = sub(a, b), v = sub(c, b), l = len(u) * len(v);
    return l > EPS && Math.abs(dot(u, v)) / l < Math.sin(0.5 * DEG);
  }
  const vs = (d.of || []).map(vec);
  if (vs.length < 2 || vs.some((v) => !v || len(v) < EPS)) return false;
  if (d.op === 'equal_marks') {
    const ls = vs.map(len);
    return Math.max(...ls) - Math.min(...ls) <= 5e-3 * Math.max(...ls);
  }
  return vs.every((v) => Math.abs(cross(norm(v), norm(vs[0]))) < Math.sin(0.5 * DEG)); // parallel_marks
}

/**
 * Tháo điểm `id` (đang nằm trên một đường) thành điểm tự do ở `at` thì những kí hiệu nào đang đúng sẽ thành sai?
 * (vd. tam giác vuông chuyển từ hình vẽ tay: C nằm trên đường vuông góc phụ; tháo C thì kí hiệu góc vuông tại A sai.)
 * Trả danh sách bước kí hiệu sẽ sai (rỗng = tháo được). Không sửa `steps`.
 */
export function detachBreaks(steps, id, at) {
  const before = solveFigure(steps);
  const free = steps.map((s) => {
    if (!s || s.id !== id) return s;
    const { of, near, ...rest } = s; // eslint-disable-line no-unused-vars
    return { ...rest, op: 'point', at };
  });
  const after = solveFigure(free);
  return before.draws.filter((d) => MARK_CHECK.has(d.op) && !d.userHidden && markHolds(before, d) && !markHolds(after, d));
}

// Khung bao hình (chỉ tính điểm và đường tròn hiện ra; đường thẳng vô hạn được cắt theo khung này).
// skip (tuỳ chọn): Set các bước không vẽ (nét dựng đang ẩn — cung compa…) để khung ôm gọn phần hình còn thấy.
export function figureBounds(solved, skip = null) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const take = (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); };
  for (const o of solved.objs.values()) {
    if (o.step.hidden || skip?.has?.(o.step)) continue;
    if (o.kind === 'point') take(o.x, o.y);
    else if (o.kind === 'circle' && o.arc) {
      // Cung dựng hình: chỉ phần cung được vẽ.
      for (let i = 0; i <= 4; i++) {
        const t = o.arc.t0 + ((o.arc.t1 - o.arc.t0) * i) / 4;
        take(o.c.x + o.r * Math.cos(t), o.c.y + o.r * Math.sin(t));
      }
    } else if (o.kind === 'circle') { take(o.c.x - o.r, o.c.y - o.r); take(o.c.x + o.r, o.c.y + o.r); }
  }
  if (minX === Infinity) return null;
  const pad = 0.12 * Math.max(maxX - minX, maxY - minY, 1);
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

// Phần đường thẳng nằm trong khung (để vẽ). Trả [p, q] hoặc null.
export function clipLine(L, b) {
  if (!L || !L.p || !L.d || !(len(L.d) > EPS) || !Number.isFinite(L.p.x) || !Number.isFinite(L.p.y)) return null; // K-04
  let t0 = -Infinity, t1 = Infinity;
  for (const [p, d, lo, hi] of [[L.p.x, L.d.x, b.minX, b.maxX], [L.p.y, L.d.y, b.minY, b.maxY]]) {
    if (Math.abs(d) < EPS) { if (p < lo || p > hi) return null; continue; }
    const a = (lo - p) / d, c = (hi - p) / d;
    t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
  }
  if (t0 > t1) return null;
  return [add(L.p, scale(L.d, t0)), add(L.p, scale(L.d, t1))];
}

// Đường thẳng / tia vẽ gọn kiểu SGK: chỉ tới các điểm có tên nằm trên nó — không kéo hết khung hình (giáo viên dùng thử
// báo "nét thừa": AM kéo quá A và M, tiếp tuyến tại D chạy hết bề ngang hình; dư một đoạn ngắn sau A, M, N cũng bị báo
// "vẫn bị quá" → dừng ĐÚNG ở điểm ngoài cùng).
// pts: các điểm đang hiện (toạ độ toán). Đường chỉ có 1 điểm: vẽ một đoạn quanh điểm đó (dài ~0,6 cỡ hình); tia: từ gốc
// tới điểm xa nhất. Không cắt được (không điểm nào trên đường, tia chỉ có gốc) → null: main.js vẽ như cũ (hết khung).
// Kết quả luôn nằm trong phần clipLine(L, bounds) — không bao giờ dài hơn cách vẽ cũ.
export const TRIM_TAIL = 0; // đoạn dư sau điểm ngoài cùng, theo cỡ hình (0 = dừng đúng ở điểm)
// K-05: đuôi của tiếp tuyến, trung trực, đường đi qua giao điểm với một đường thẳng khác (không thì hình thành chữ T).
export const EXT_TAIL = 0.15;
// opts.extra: thêm điểm phải vẽ tới (vd. giao với đường tròn); opts.tailAt(q): điểm ngoài cùng q có cần đuôi EXT_TAIL không.
export function trimLine(L, pts, bounds, { ray = false, extra = [], tailAt = null } = {}) {
  const size = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, EPS);
  // Có đuôi (K-05): cho phép vượt khung hình đúng một đuôi — điểm ngoài cùng thường nằm ngay trên mép khung
  // (vd. M trên đường a nằm ngang ở đáy hình) nên cắt theo khung cũ thì mất đuôi.
  const pad = tailAt ? EXT_TAIL * size : 0;
  const full = clipLine(L, pad ? { minX: bounds.minX - pad, minY: bounds.minY - pad, maxX: bounds.maxX + pad, maxY: bounds.maxY + pad } : bounds);
  if (!full) return null;
  const tol = 1e-6 * size;
  const along = (q) => dot(sub(q, L.p), L.d);
  let ts = [];
  const own = new Map(); // t → điểm có tên tại đó (để hỏi tailAt)
  for (const q of pts) {
    const v = sub(q, L.p);
    if (Math.abs(cross(L.d, v)) <= tol) { const t = along(q); ts.push(t); own.set(t, q); }
  }
  for (const q of extra || []) if (q && Number.isFinite(q.x) && Number.isFinite(q.y)) ts.push(along(q));
  const origin = ray ? along(L.a) : null;
  if (ray) ts = ts.filter((t) => t > origin + tol);
  const [f0, f1] = full.map(along).sort((a, b) => a - b);
  const at = (t) => add(L.p, scale(L.d, Math.min(f1, Math.max(f0, t))));
  const ext = (t) => (tailAt && tailAt(own.get(t) || add(L.p, scale(L.d, t))) ? EXT_TAIL * size : null);
  if (ray) {
    if (!ts.length) return null;
    // Tia chạy theo chiều d từ gốc (main.js chọn đầu xa cùng chiều d).
    const far = Math.max(...ts);
    return [at(origin), at(far + (ext(far) ?? Math.min(TRIM_TAIL * size, 0.3 * (far - origin))))];
  }
  if (!ts.length) return null;
  const lo = Math.min(...ts), hi = Math.max(...ts);
  if (hi - lo <= tol) return [at(lo - 0.3 * size), at(lo + 0.3 * size)];
  const tail = Math.min(TRIM_TAIL * size, 0.3 * (hi - lo));
  return [at(lo - (ext(lo) ?? tail)), at(hi + (ext(hi) ?? tail))];
}

/**
 * K-29: điểm làm mốc cắt gọn đường — chỉ điểm đang hiện VÀ có tên: bỏ điểm phụ (hidden), điểm giáo viên bấm Ẩn
 * (userHidden), điểm không ghi tên (label: '').
 */
export function trimAnchors(solved) {
  return [...solved.objs.values()].filter((g) => g.kind === 'point' && !g.step.hidden && !g.step.userHidden
    && (g.step.label ?? g.step.id) !== '');
}

/**
 * Phần hình đang thấy, dùng để cắt gọn đường thẳng (trimFigureLine): mốc (trimAnchors), các đường thẳng, các đoạn
 * (đoạn, cạnh đa giác, đường vẽ dạng đoạn), các đường tròn. skip: Set bước không vẽ (nét dựng đang ẩn).
 */
export function figureTrimContext(solved, skip = null) {
  const off = (st) => !st || st.hidden || st.userHidden || skip?.has?.(st);
  const lines = [], segs = [], circles = [];
  for (const g of solved.objs.values()) {
    if (off(g.step)) continue;
    if (g.kind === 'line') lines.push(g);
    else if (g.kind === 'circle' && !g.arc) circles.push(g);
  }
  const P = (n) => { const g = solved.objs.get(n); return g && g.kind === 'point' ? g : null; };
  for (const s of solved.draws) {
    if (s.userHidden || (s.op !== 'segment' && s.op !== 'polygon')) continue;
    const of = s.of || [];
    const n = s.op === 'segment' ? Math.min(1, of.length - 1) : of.length;
    for (let i = 0; i < n; i++) {
      const a = P(of[i]), b = P(of[(i + 1) % of.length]);
      if (a && b) segs.push([a, b]);
    }
  }
  return { solved, pts: trimAnchors(solved), lines, segs, circles };
}

/**
 * K-05: cắt gọn một đường thẳng / tia của hình dựng kiểu SGK.
 * - Đường nối đúng hai điểm có tên (op line qua hai điểm đang hiện): dừng ĐÚNG ở điểm ngoài cùng (giáo viên báo "nét thừa").
 * - Tiếp tuyến, trung trực: luôn vẽ quá điểm ngoài cùng một đuôi EXT_TAIL (trung trực còn vẽ tới giao với đường tròn).
 * - Đầu mút là giao điểm với một đường thẳng / đoạn khác (đi xuyên qua, không phải đầu mút của đoạn kia), hoặc là chân
 *   của chính đường vuông góc (điểm qua nằm trên đường gốc): có đuôi, để hình là hai đường CẮT nhau, không thành chữ T.
 * Trả [p, q] (toạ độ toán) hoặc null (main.js vẽ như cũ, hết khung).
 */
export function trimFigureLine(g, ctx, bounds) {
  const st = g.step || {};
  const ray = st.show === 'ray';
  const ids = new Set(ctx.pts.map((q) => q.step?.id));
  const named2 = st.op === 'line' && Array.isArray(st.through) && st.through.length === 2 && st.through.every((n) => ids.has(n));
  if (named2) return trimLine(g, ctx.pts, bounds, { ray });
  const size = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, EPS);
  const tol = 1e-6 * size;
  const always = st.op === 'tangent' || st.op === 'perp_bisector';
  const extra = [];
  if (st.op === 'perp_bisector') for (const C of ctx.circles) extra.push(...intersectLC(g, C));
  const crosses = (L2, q) => Math.abs(cross(L2.d, g.d)) > 1e-6 && dist(q, project(q, L2)) <= tol;
  // Đường gốc của đường vuông góc ("tại" điểm qua khi điểm đó nằm trên đường gốc).
  let base = null;
  if (st.op === 'perpendicular') {
    try { base = resolveRef(ctx.solved.objs, st.to, 'line'); } catch { base = null; }
  }
  const tailAt = (q) => {
    if (always) return true;
    for (const L2 of ctx.lines) {
      if (L2 === g || !crosses(L2, q)) continue;
      const s2 = L2.step || {};
      const t = dot(sub(q, L2.a), L2.d), tb = dot(sub(L2.b, L2.a), L2.d);
      if (s2.show === 'segment' && !(t > tol && t < tb - tol)) continue; // chỉ chạm đầu mút đoạn
      if (s2.show === 'ray' && !(t > tol)) continue;
      return true;
    }
    for (const [a, b] of ctx.segs) {
      const d = sub(b, a), l = len(d);
      if (l < EPS || Math.abs(cross(norm(d), g.d)) <= 1e-6) continue;
      const t = dot(sub(q, a), d) / (l * l);
      if (t * l > tol && (1 - t) * l > tol && distToSeg(q, a, b) <= tol) return true;
    }
    if (base && st.through) {
      const p = ctx.solved.objs.get(st.through);
      if (p && dist(p, q) <= tol && dist(q, project(q, base)) <= tol) return true;
    }
    return false;
  };
  return trimLine(g, ctx.pts, bounds, { ray, extra, tailAt });
}
const distToSeg = (q, a, b) => {
  const d = sub(b, a), l2 = dot(d, d);
  const t = l2 < EPS ? 0 : Math.max(0, Math.min(1, dot(sub(q, a), d) / l2));
  return dist(q, add(a, scale(d, t)));
};

// ---------------------------------------------------------------- kiểm tra quan hệ đề cho
// AI khai các quan hệ của đề ("checks"); ở đây đo lại trên hình đã giải. Quan hệ không thỏa = AI dựng sai bước → trả mô tả
// (tiếng Việt, gửi lại cho AI sửa và báo giáo viên). Sai số: 0,5% cỡ hình cho độ dài, 0,5° cho góc.
const TWO = /^([A-Z][0-9']*)([A-Z][0-9']*)$/;
export function checkFigure(solved, checks = []) {
  const { objs } = solved;
  const out = solved.errors.map((e) => `bước dựng lỗi (${e})`);
  const named = [...objs.values()].filter((o) => o.kind === 'point');
  const xs = named.map((p) => p.x), ys = named.map((p) => p.y);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-6) || 1;
  const tol = 5e-3 * size, ATOL = 0.5 * DEG;
  const pt = (n) => resolveRef(objs, n, 'point'), line = (n) => resolveRef(objs, n, 'line');
  const segLen = (n) => { const m = String(n).match(TWO); if (!m) throw new Error(`chưa có đoạn ${n}`); return dist(pt(m[1]), pt(m[2])); };
  const between = (L1, L2) => { const a = Math.acos(Math.min(1, Math.abs(dot(L1.d, L2.d)))); return a; }; // góc giữa hai đường, [0, 90°]
  const distTo = (p, o) => (o.kind === 'circle' ? Math.abs(dist(p, o.c) - o.r) : dist(p, project(p, o)));
  const deg = (r) => `${(r / DEG).toFixed(0)}°`;
  for (const c of checks) {
    const of = c.of || [];
    try {
      switch (c.type) {
        case 'perp': { const a = between(line(of[0]), line(of[1])); if (Math.abs(a - Math.PI / 2) > ATOL) out.push(`${of[0]} chưa vuông góc với ${of[1]} (đang ${deg(a)})`); break; }
        case 'parallel': { const a = between(line(of[0]), line(of[1])); if (a > ATOL) out.push(`${of[0]} chưa song song với ${of[1]} (lệch ${deg(a)})`); break; }
        case 'on': { if (distTo(pt(of[0]), resolveRef(objs, of[1], 'curve')) > tol) out.push(`điểm ${of[0]} chưa nằm trên ${of[1]}`); break; }
        case 'tangent': {
          const a = resolveRef(objs, of[0], 'curve'), C = resolveRef(objs, of[1], 'circle');
          const gap = a.kind === 'line' ? Math.abs(dist(C.c, project(C.c, a)) - C.r)
            : Math.min(Math.abs(dist(a.c, C.c) - (a.r + C.r)), Math.abs(dist(a.c, C.c) - Math.abs(a.r - C.r)));
          if (gap > tol) out.push(`${of[0]} chưa tiếp xúc với đường tròn ${of[1]}`);
          break;
        }
        case 'equal': { const ls = of.map(segLen); if (Math.max(...ls) - Math.min(...ls) > tol) out.push(`các đoạn ${of.join(', ')} chưa bằng nhau`); break; }
        case 'collinear': {
          const [a, b, ...rest] = of.map(pt);
          if (dist(a, b) < EPS) throw new Error(`${of[0]} trùng ${of[1]}`);
          const L = lineThrough(a, b);
          if (rest.some((p) => dist(p, project(p, L)) > tol)) out.push(`các điểm ${of.join(', ')} chưa thẳng hàng`);
          break;
        }
        case 'midpoint': { const [m, a, b] = of.map(pt); if (dist(m, scale(add(a, b), 0.5)) > tol) out.push(`${of[0]} chưa là trung điểm ${of[1]}${of[2]}`); break; }
        case 'concyclic': {
          const [a, b, d, ...rest] = of.map(pt), cc = circumcircle(a, b, d);
          if (!cc || rest.some((p) => Math.abs(dist(p, cc.c) - cc.r) > tol)) out.push(`các điểm ${of.join(', ')} chưa cùng nằm trên một đường tròn`);
          break;
        }
        case 'angle': {
          const [a, b, d] = of.map(pt), u = sub(a, b), v = sub(d, b);
          const ang = Math.acos(Math.max(-1, Math.min(1, dot(u, v) / ((len(u) * len(v)) || 1))));
          if (Math.abs(ang - c.deg * DEG) > 2 * ATOL) out.push(`góc ${of.join('')} đang ${deg(ang)}, đề cho ${c.deg}°`);
          break;
        }
        default: break;
      }
    } catch (err) {
      out.push(`không kiểm tra được quan hệ ${c.type} ${of.join(', ')} (${err.message})`);
    }
  }
  // Hình suy biến: hai điểm có tên khác nhau nằm chồng lên nhau (vd. chân đường cao trùng đỉnh do chọn số liệu đặc biệt).
  const vis = named.filter((p) => !p.step.hidden);
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
    if (dist(vis[i], vis[j]) < 2e-3 * size) out.push(`hai điểm ${vis[i].step.id} và ${vis[j].step.id} trùng nhau (chọn số liệu tổng quát hơn)`);
  }
  return out;
}
