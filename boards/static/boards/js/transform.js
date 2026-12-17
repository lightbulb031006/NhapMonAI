// Phép biến hình và thanh trượt trên hình dựng `figure`: tịnh tiến, quay, đối xứng tâm, đối xứng trục, vị tự.
// Thuần (không phụ thuộc DOM) để test bằng Node; hộp thoại, chọn tâm/trục/vectơ và hoạt cảnh nằm ở main.js.
// Chuyển từ HinhHocTHCS (tác giả cho phép): khối dyn2 (tfMap, primeName, build — ảnh là điểm PHỤ THUỘC: kéo hình gốc,
// tâm, trục hay thanh trượt thì ảnh đi theo; slFreeName, setVal của thanh trượt) và 4540–4588 (tfFn — hoạt cảnh hình chạy
// từ vị trí ban đầu tới ảnh). Ở đây ảnh là các bước của construct.js (translate, rotate, reflect, dilate).
import { constructionSteps } from './aids.js';
import { isParamRef } from './construct.js';
import { DEG, add, dot, rotateAbout, scale, sub } from './geom.js';
import { parseVN } from './vnum.js';

export const TF_KINDS = [
  ['translate', 'Tịnh tiến', 'Theo vectơ: chạm điểm đầu rồi điểm cuối'],
  ['rotate', 'Phép quay', 'Tâm + góc quay (dương: ngược chiều kim đồng hồ)'],
  ['central', 'Đối xứng tâm', 'Qua một điểm'],
  ['reflect', 'Đối xứng trục', 'Qua một đường thẳng / đoạn thẳng'],
  ['dilate', 'Vị tự', 'Tâm + tỉ số k (ví dụ 2; −1; 1/2)'],
];
export const TF_NAME = Object.fromEntries(TF_KINDS.map(([k, t]) => [k, t]));
export const IMG_COLOR = '#1971c2'; // ảnh: xanh dương (quy ước "dựng thêm")
// Cần chạm chọn gì trên hình cho từng phép.
export const TF_PICKS = { translate: ['from', 'to'], rotate: ['center'], central: ['center'], reflect: ['axis'], dilate: ['center'] };

/** Số kiểu Việt Nam (quy tắc chung vnum.js), nhận cả phân số: "2", "-1", "1/2", "0,5", "−3". null nếu không phải số. */
export function parseTfNumber(text) {
  const parts = String(text ?? '').split('/');
  if (parts.length > 2) return null;
  const a = parseVN(parts[0]);
  if (parts.length === 1) return a;
  const b = parseVN(parts[1]);
  if (a === null || b === null || b === 0) return null;
  const v = a / b;
  return Number.isFinite(v) ? v : null;
}

/** Tên ảnh: A → A', A' → A'' … không trùng tên đã có. */
export function primeName(name, used) {
  let x = `${name}'`;
  while (used.has(x)) x += "'";
  return x;
}

const ptOf = (solved, id) => { const g = solved.objs.get(id); return g && g.kind === 'point' ? g : null; };
const valOf = (solved, v) => (isParamRef(v) ? solved.params?.get(v.param) : Number(v));

// Trục đối xứng: id bước đường thẳng, "AB", hoặc { step } / { pair: [A, B] } (phần tử đang chọn).
function axisLine(solved, axis) {
  const ref = axis && typeof axis === 'object' && !Array.isArray(axis) ? (axis.step || axis.pair) : axis;
  const two = (a, b) => (a && b && Math.hypot(b.x - a.x, b.y - a.y) > 1e-9 ? { a, d: scale(sub(b, a), 1 / Math.hypot(b.x - a.x, b.y - a.y)) } : null);
  if (Array.isArray(ref)) return two(ptOf(solved, ref[0]), ptOf(solved, ref[1]));
  if (typeof ref !== 'string') return null;
  const g = solved.objs.get(ref);
  if (g && g.kind === 'line') return { a: g.p, d: g.d };
  const m = !g && ref.match(/^([A-Z][0-9']*)([A-Z][0-9']*)$/);
  return m ? two(ptOf(solved, m[1]), ptOf(solved, m[2])) : null;
}

/**
 * Hình học của phép biến hình trên hình đã giải (toạ độ toán). tf = { kind, from, to, center, angle, axis, k }
 * (angle, k: số hoặc {param}). null nếu thiếu dữ kiện.
 */
export function resolveTf(tf, solved) {
  if (!tf) return null;
  if (tf.kind === 'translate') {
    const u = ptOf(solved, tf.from), v = ptOf(solved, tf.to);
    return u && v ? { kind: 'translate', d: sub(v, u) } : null;
  }
  if (tf.kind === 'reflect') { const L = axisLine(solved, tf.axis); return L ? { kind: 'reflect', ...L } : null; }
  const c = ptOf(solved, tf.center);
  if (!c) return null;
  if (tf.kind === 'central') return { kind: 'rotate', c, a: Math.PI };
  if (tf.kind === 'rotate') { const a = valOf(solved, tf.angle); return Number.isFinite(a) ? { kind: 'rotate', c, a: a * DEG } : null; }
  if (tf.kind === 'dilate') { const k = valOf(solved, tf.k); return Number.isFinite(k) && k !== 0 ? { kind: 'dilate', c, k } : null; }
  return null;
}

/** Ảnh của điểm p khi phép biến hình mới đi được một phần t ∈ [0, 1] (t = 1: ảnh thật) — dùng cho hoạt cảnh. */
export function tfPoint(geo, p, t = 1) {
  switch (geo.kind) {
    case 'translate': return add(p, scale(geo.d, t));
    case 'rotate': return rotateAbout(p, geo.c, geo.a * t);
    case 'dilate': return add(geo.c, scale(sub(p, geo.c), 1 + (geo.k - 1) * t));
    case 'reflect': { // gập dần qua trục: thành phần vuông góc với trục co từ 1 về −1
      const q = sub(p, geo.a), u = dot(q, geo.d), along = scale(geo.d, u);
      return add(geo.a, add(along, scale(sub(q, along), 1 - 2 * t)));
    }
    default: return p;
  }
}

// Điểm có tên mà một đường (không cho bởi hai điểm) chắc chắn đi qua.
function anchorOf(st) {
  if (!st) return null;
  if (st.op === 'parallel' || st.op === 'perpendicular') return st.through;
  if (st.op === 'angle_ray') return st.vertex;
  if (st.op === 'tangent') return st.at;
  if (st.op === 'angle_bisector') return Array.isArray(st.of) ? st.of[1] : null;
  return null;
}

// Bước construct cho ảnh của một điểm.
function imageStep(tf, of, id) {
  switch (tf.kind) {
    case 'translate': return { op: 'translate', id, of, by: [tf.from, tf.to] };
    case 'rotate': return { op: 'rotate', id, of, around: tf.center, angle: tf.angle };
    case 'central': return { op: 'reflect', id, of, over: tf.center };
    case 'reflect': return { op: 'reflect', id, of, over: tf.axisId };
    default: return { op: 'dilate', id, of, center: tf.center, k: tf.k };
  }
}

/**
 * Phần hình sẽ biến đổi. sel = các phần tử đang chọn [{kind:'point', id} | {kind:'curve', ref:{step}|{pair}}];
 * sel rỗng = cả hình (mọi điểm, đường, đường tròn đang hiện).
 */
export function tfSource(steps, solved, sel) {
  const byId = new Map(steps.filter((s) => s && s.id).map((s) => [s.id, s]));
  // `userHidden` (giáo viên bấm Ẩn, Prompt 18) cũng coi như không hiện: không dựng ảnh cho phần đang ẩn.
  const visPt = (id) => !!ptOf(solved, id) && !byId.get(id)?.hidden && !byId.get(id)?.userHidden;
  const points = [], curves = [], pairs = [];
  const addPt = (id) => { if (visPt(id) && !points.includes(id)) points.push(id); };
  if (!sel || !sel.length) {
    for (const s of steps) {
      if (!s?.id || s.hidden || s.userHidden) continue;
      const g = solved.objs.get(s.id);
      if (g?.kind === 'point') points.push(s.id);
      else if (g && (g.kind === 'line' || (g.kind === 'circle' && s.op === 'circle'))) curves.push(s.id);
    }
    return { points, curves, pairs, whole: true };
  }
  for (const it of sel) {
    if (it.kind === 'point') addPt(it.id);
    else if (it.ref?.pair) { pairs.push([...it.ref.pair]); it.ref.pair.forEach(addPt); }
    else if (it.ref?.step) {
      const st = byId.get(it.ref.step), g = solved.objs.get(it.ref.step);
      if (!st || !g || (g.kind === 'circle' && st.op !== 'circle')) continue; // cung compa: bỏ qua
      if (!curves.includes(st.id)) curves.push(st.id);
      if (st.op === 'line' && Array.isArray(st.through)) st.through.forEach(addPt);
    }
  }
  return { points, curves, pairs, whole: false };
}

/**
 * Các bước dựng ảnh của phần hình đang chọn. tf = { kind, from, to | center, angle | axis | center, k, names, aux };
 * env = { aux(prefix) → id phụ mới, axisRef(axis) → id đường thẳng dùng được trong bước (có thể thêm bước ẩn) }.
 * Trả { steps, geo, ghost: { points: [[gốc, ảnh]], segs: [[A, B]], circles: [id] }, count, say } hoặc { error }.
 */
export function buildTransform(steps, solved, sel, tf, env) {
  const geo = resolveTf(tf, solved);
  if (!geo) return { error: 'Chưa đủ dữ kiện cho phép biến hình này' };
  const src = tfSource(steps, solved, sel);
  if (!src.points.length && !src.curves.length) return { error: 'Chọn phần hình cần biến đổi trước (điểm, đoạn, đường)' };
  const t = { ...tf };
  if (t.kind === 'reflect') {
    t.axisId = env.axisRef(t.axis);
    if (!t.axisId) return { error: 'Chưa dùng được đường này làm trục đối xứng' };
  }
  const byId = new Map(steps.filter((s) => s && s.id).map((s) => [s.id, s]));
  const aidSet = constructionSteps(steps);
  const used = new Set();
  for (const s of steps) { if (s?.id) used.add(s.id); if (typeof s?.label === 'string' && s.label) used.add(s.label); }
  // K-10: tên ảnh không trùng tên điểm ở hình KHÁC trên bảng (env.boardNames: tên đang dùng trên toàn bảng).
  for (const n of env?.boardNames || []) if (typeof n === 'string' && n) used.add(n);
  // Điểm chắc chắn biến thành chính nó: tâm (quay, đối xứng tâm, vị tự); hai điểm xác định trục đối xứng.
  const fixed = new Set();
  if (['rotate', 'central', 'dilate'].includes(t.kind)) fixed.add(t.center);
  if (t.kind === 'reflect') {
    const ax = t.axis && typeof t.axis === 'object' ? t.axis : null;
    const st = byId.get(ax?.step ?? t.axisId);
    const two = ax?.pair || (st?.op === 'line' && Array.isArray(st.through) ? st.through : null);
    if (two) two.forEach((n) => fixed.add(n));
    if (typeof anchorOf(st) === 'string') fixed.add(anchorOf(st));
    // Điểm dựng nằm trên chính trục (điểm trên đường, chân đường vuông góc, giao điểm với trục).
    for (const s of steps) {
      if ((s.op === 'on' && s.of === t.axisId) || (s.op === 'foot' && s.to === t.axisId)
        || (s.op === 'intersect' && Array.isArray(s.of) && s.of.includes(t.axisId))) fixed.add(s.id);
    }
  }
  const names = t.names !== false;
  const out = [], map = new Map(), shown = new Set(src.points);
  const size = (() => {
    const ps = [...solved.objs.values()].filter((g) => g.kind === 'point');
    if (!ps.length) return 1;
    const xs = ps.map((q) => q.x), ys = ps.map((q) => q.y);
    return Math.max(1, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  })();
  const image = (pid, visible) => {
    if (map.has(pid)) return map.get(pid);
    if (fixed.has(pid)) { map.set(pid, pid); return pid; } // tâm, điểm trên trục: biến thành chính nó
    const s0 = byId.get(pid);
    const show = visible && !s0?.hidden && !String(pid).startsWith('#');
    const id = show ? primeName(pid, used) : env.aux('t');
    used.add(id);
    const st = imageStep(t, pid, id);
    if (!show) st.hidden = true;
    else {
      st.color = IMG_COLOR;
      const lab = s0?.label ?? pid;
      if (!names || lab === '') st.label = ''; // điểm gốc không ghi tên → ảnh cũng không
      else if (lab !== pid) { st.label = primeName(lab, used); used.add(st.label); }
    }
    out.push(st);
    map.set(pid, id);
    return id;
  };
  // Điểm phụ ẩn nằm trên một đường (để dựng ảnh của đường không cho bởi hai điểm có tên).
  const helper = (curveId, q) => {
    const id = env.aux('h');
    out.push({ op: 'on', id, of: curveId, near: [+q.x.toFixed(4), +q.y.toFixed(4)], hidden: true });
    return id;
  };
  for (const p of src.points) image(p, true);
  const ghostCircles = [];
  for (const cid of src.curves) {
    const st = byId.get(cid), g = solved.objs.get(cid);
    if (g.kind === 'line') {
      let ends;
      const P0 = anchorOf(st);
      if (st.op === 'line' && Array.isArray(st.through) && st.through.length === 2 && st.through.every((n) => ptOf(solved, n))) {
        ends = st.through.map((n) => image(n, shown.has(n)));
      } else if (typeof P0 === 'string' && ptOf(solved, P0)) {
        // Đường có một điểm có tên (qua P, gốc tia, tiếp điểm, đỉnh góc): điểm thứ hai là giao của đường với đường tròn
        // tâm P (luôn có, luôn khác P, đúng phía của tia) — kéo hình thì vẫn nằm trên đường.
        const R = +(0.5 * size).toFixed(4), H = env.aux('h');
        if (st.op === 'angle_ray') {
          out.push({ op: 'angle_point', id: H, vertex: st.vertex, from: st.from, angle: st.angle, length: R, hidden: true,
            ...(st.dir !== undefined ? { dir: st.dir } : {}) });
        } else {
          const C = env.aux('c'), q = add(ptOf(solved, P0), scale(g.d, R));
          out.push({ op: 'circle', id: C, center: P0, radius: R, hidden: true },
            { op: 'intersect', id: H, of: [cid, C], near: [+q.x.toFixed(4), +q.y.toFixed(4)], hidden: true });
        }
        ends = [image(P0, shown.has(P0)), image(H, false)];
      } else {
        // NV-6: đường không có điểm tên. Trước đây lấy HAI điểm `on` phụ: khi đường gốc quay đúng 90° (kéo hình) cả hai
        // chiếu về cùng một điểm → ảnh biến mất. Nay: một điểm `on` H1, điểm thứ hai là giao của đường với đường tròn
        // tâm H1 (luôn có, luôn khác H1) — không bao giờ suy biến.
        const H1 = helper(cid, g.p), R = +(0.5 * size).toFixed(4), C = env.aux('c'), H2 = env.aux('h');
        const q = add(g.p, scale(g.d, R));
        out.push({ op: 'circle', id: C, center: H1, radius: R, hidden: true },
          { op: 'intersect', id: H2, of: [cid, C], near: [+q.x.toFixed(4), +q.y.toFixed(4)], hidden: true });
        ends = [image(H1, false), image(H2, false)];
      }
      const ln = { op: 'line', id: env.aux('l'), through: ends, color: IMG_COLOR };
      if (st.show) ln.show = st.show;
      if (st.dashed) ln.dashed = true;
      if (st.label && names) ln.label = primeName(st.label, used);
      // R2: ảnh của nét dựng (tia thước đo góc, đường ê ke mảnh…) vẫn là nét dựng — ẩn cùng nét dựng của hình.
      if (aidSet.has(st)) Object.assign(ln, { thin: true, construction: true });
      out.push(ln);
    } else {
      let circ;
      if (typeof st.center === 'string' && ptOf(solved, st.center)) {
        const thr = typeof st.through === 'string' && ptOf(solved, st.through) ? st.through : helper(cid, add(g.c, { x: g.r, y: 0 }));
        circ = { op: 'circle', id: env.aux('c'), center: image(st.center, shown.has(st.center)), through: image(thr, shown.has(thr)) };
      } else {
        // Đường tròn qua 3 điểm / đường kính / nội tiếp / bàng tiếp: cùng cách dựng trên ảnh của các điểm
        // (phép dời hình và vị tự biến đường tròn thành đường tròn, giữ quan hệ nội tiếp, đường kính).
        const key = ['through', 'diameter', 'incircle', 'excircle'].find((f) => Array.isArray(st[f]) && st[f].every((n) => ptOf(solved, n)));
        if (key) circ = { op: 'circle', id: env.aux('c'), [key]: st[key].map((n) => image(n, shown.has(n))) };
        else {
          const hs = [90, 210, 330].map((a) => helper(cid, add(g.c, { x: g.r * Math.cos(a * DEG), y: g.r * Math.sin(a * DEG) })));
          circ = { op: 'circle', id: env.aux('c'), through: hs.map((h) => image(h, false)) };
        }
      }
      circ.color = IMG_COLOR;
      if (st.dashed) circ.dashed = true;
      if (aidSet.has(st)) Object.assign(circ, { thin: true, construction: true }); // vòng tròn phụ: vẫn là nét dựng
      out.push(circ);
      ghostCircles.push(cid);
    }
  }
  // Đoạn, đa giác, kí hiệu của phần đã chọn: chép sang ảnh (đủ điểm của nó nằm trong phần đã chọn).
  const inSel = (ids) => ids.every((n) => shown.has(n) || fixed.has(n));
  const moving = (ids) => ids.some((n) => map.get(n) !== n);
  const segs = [], covered = new Set();
  const key = (a, b) => [a, b].sort().join('~');
  for (const d of solved.draws) {
    if (!steps.includes(d)) continue;
    if (d.op === 'segment' || d.op === 'polygon') {
      if (!d.of.every((n) => map.has(n) || shown.has(n)) || !inSel(d.of) || !moving(d.of)) continue;
      const of = d.of.map((n) => image(n, true));
      out.push({ op: d.op, of, color: IMG_COLOR, ...(d.dashed ? { dashed: true } : {}) });
      d.of.forEach((n, i) => {
        if (d.op === 'segment' && i) return;
        const m = d.of[(i + 1) % d.of.length];
        covered.add(key(n, m));
        segs.push([n, m]);
      });
    } else if ((d.op === 'right_angle' || d.op === 'angle_mark') && inSel(d.of) && moving(d.of)) {
      const mk = { op: d.op, of: d.of.map((n) => image(n, true)) };
      if (d.arcs) mk.arcs = d.arcs;
      if (d.op === 'angle_mark' && d.text) mk.text = d.text;
      out.push(mk);
    } else if (['equal_marks', 'parallel_marks', 'length_mark'].includes(d.op)) {
      const pairs = (d.of || []).filter((pr) => inSel(pr) && moving(pr));
      if (!pairs.length) continue;
      const mk = { op: d.op, of: pairs.map((pr) => pr.map((n) => image(n, true))) };
      if (d.count) mk.count = d.count;
      out.push(mk);
    }
  }
  for (const [a, b] of src.pairs) {
    if (covered.has(key(a, b)) || !moving([a, b])) continue;
    covered.add(key(a, b));
    out.push({ op: 'segment', of: [image(a, true), image(b, true)], color: IMG_COLOR });
    segs.push([a, b]);
  }
  // Đường phụ nét đứt: vectơ tịnh tiến, nối tâm với điểm và ảnh, nối điểm với ảnh (qua tâm / vuông góc với trục).
  const movers = src.points.filter((p) => map.get(p) !== p);
  if (t.aux !== false && movers.length) {
    const dash = (a, b) => { if (a !== b) out.push({ op: 'segment', of: [a, b], dashed: true }); };
    if (t.kind === 'translate') out.push({ op: 'segment', of: [t.from, t.to], dashed: true, arrow: true });
    else if (t.kind === 'rotate') {
      const p = movers[0];
      dash(t.center, p);
      dash(t.center, map.get(p));
      const mk = { op: 'angle_mark', of: [p, t.center, map.get(p)] };
      if (!isParamRef(t.angle) && Math.abs(Number(t.angle)) < 180) mk.text = 'auto';
      out.push(mk);
    } else if (t.kind === 'dilate') {
      for (const p of movers.slice(0, 3)) { dash(t.center, p); dash(t.center, map.get(p)); }
    } else for (const p of movers.slice(0, 4)) dash(p, map.get(p));
  }
  const ghost = { points: movers.map((p) => [p, map.get(p)]), segs, circles: ghostCircles };
  const n = movers.length;
  const par = t.kind === 'rotate' ? ` góc ${isParamRef(t.angle) ? t.angle.param : String(t.angle).replace('.', ',')}°`
    : t.kind === 'dilate' ? ` tỉ số ${isParamRef(t.k) ? t.k.param : String(+Number(t.k).toFixed(4)).replace('.', ',')}` : '';
  const say = `Đã dựng ảnh qua ${TF_NAME[t.kind].toLowerCase()}${par}${n ? ` (${n} điểm)` : ''}`;
  return { steps: out, geo, ghost, count: n, say };
}

// ---------------------------------------------------------------- thanh trượt (bước `param`)
const ANGLE_NAMES = ['α', 'β', 'γ', 'φ', 'θ'];
const NUM_NAMES = ['a', 'b', 'c', 'k', 't', 'm', 'n'];

/** Tên thanh trượt mới chưa dùng (góc: α, β…; số: a, b, c, k…). */
export function sliderName(steps, angle = false) {
  const used = new Set((steps || []).filter((s) => s && s.id).map((s) => s.id));
  for (const n of angle ? ANGLE_NAMES : NUM_NAMES) if (!used.has(n)) return n;
  let i = 1;
  const base = angle ? 'α' : 'a';
  while (used.has(`${base}${i}`)) i++;
  return `${base}${i}`;
}

/** Tên thanh trượt hợp lệ: chữ thường hoặc chữ Hy Lạp, có thể kèm số (không trùng tên điểm viết hoa). */
export const validSliderName = (n) => /^[a-zα-ω][a-zα-ω0-9]{0,3}$/u.test(String(n || ''));

/** Bước `param` mới. kind: 'angle' (độ, 0..360) | 'num' (−5..5). */
export function sliderStep(steps, { angle = false, value, at } = {}) {
  const s = angle ? { min: 0, max: 360, step: 1, value: 45, unit: 'deg' } : { min: -5, max: 5, step: 0.1, value: 1 };
  if (Number.isFinite(value)) s.value = Math.max(s.min, Math.min(s.max, value));
  const st = { op: 'param', id: sliderName(steps, angle), ...s };
  if (at) st.at = [+at.x.toFixed(3), +at.y.toFixed(3)];
  return st;
}

/**
 * K-10: chỗ đặt thanh trượt mới quanh hình, tránh chữ / hình khác. box: khung hình {minX, minY, maxX, maxY} (px bảng);
 * obstacles: [{minX, minY, maxX, maxY}] (ô chữ số đo, tên điểm, đối tượng khác, thanh trượt đã có); w: chiều dài thanh;
 * top: mép trên được phép (dưới thanh tiêu đề). Thanh chiếm [x − 34, x + w + 14] × [y − 34, y + 14] (như main.js).
 * Thử: trên-trái (chỗ cũ), trên-phải, dưới-trái, dưới-phải, phải, trái, rồi xa hơn phía trên / dưới; chỗ đầu tiên không
 * chạm gì thì lấy, không có thì lấy chỗ chạm ít nhất. Trả { x, y } (điểm đầu thanh).
 */
export function placeSlider(box, obstacles = [], { w = 150, top = -Infinity } = {}) {
  const rect = (x, y) => ({ minX: x - 34, maxX: x + w + 14, minY: y - 34, maxY: y + 14 });
  const area = (r) => {
    let s = 0;
    for (const o of obstacles) {
      if (!o) continue;
      const dx = Math.min(r.maxX, o.maxX + 6) - Math.max(r.minX, o.minX - 6);
      const dy = Math.min(r.maxY, o.maxY + 6) - Math.max(r.minY, o.minY - 6);
      if (dx > 0 && dy > 0) s += dx * dy;
    }
    return s;
  };
  const L = box.minX + 34, R = Math.max(L, box.maxX - w - 14);
  const cands = [];
  for (let k = 0; k < 3; k++) {
    const up = box.minY - 22 - 52 * k, down = box.maxY + 52 + 52 * k;
    cands.push([L, up], [R, up], [L, down], [R, down]);
    if (k === 0) cands.push([box.maxX + 48 + 34, box.minY + 34], [box.minX - w - 14 - 48, box.minY + 34]);
  }
  let best = null;
  for (const [x, y] of cands) {
    const r = rect(x, y);
    if (r.minY < top) continue;
    const a = area(r);
    if (!best || a < best.a) best = { x, y, a };
    if (a === 0) break;
  }
  return best ? { x: best.x, y: best.y } : { x: L, y: box.maxY + 52 };
}

/** Giá trị theo vị trí núm f ∈ [0, 1] (làm tròn theo bước nhảy). */
export function sliderValue(st, f) {
  const lo = Number(st.min ?? 0), hi = Number(st.max ?? 10), step = Number(st.step) || 0;
  let v = lo + Math.max(0, Math.min(1, f)) * (hi - lo);
  if (step > 0) v = lo + Math.round((v - lo) / step) * step;
  return +Math.max(lo, Math.min(hi, v)).toFixed(6);
}
/** Vị trí núm của giá trị hiện tại. */
export function sliderFrac(st) {
  const lo = Number(st.min ?? 0), hi = Number(st.max ?? 10);
  return hi > lo ? Math.max(0, Math.min(1, (Number(st.value) - lo) / (hi - lo))) : 0;
}
/** "α = 45°", "k = 0,5" — số chữ số thập phân theo bước nhảy. */
export function sliderText(st, v = Number(st.value)) {
  const dec = Math.max(0, Math.min(4, (String(Number(st.step) || 1).split('.')[1] || '').length));
  return `${st.id} = ${Number(v).toFixed(dec).replace('.', ',')}${st.unit === 'deg' ? '°' : ''}`;
}
/** Các bước dùng thanh trượt `id` (qua {"param": id}). */
export function sliderUsers(steps, id) {
  const uses = (v) => (isParamRef(v) ? v.param === id
    : Array.isArray(v) ? v.some(uses) : v && typeof v === 'object' ? Object.values(v).some(uses) : false);
  return (steps || []).filter((s) => s && s.op !== 'param' && uses(s));
}
/** Đổi tên thanh trượt (cả các bước dùng nó). Trả mảng bước mới. */
export function renameSlider(steps, from, to) {
  const fix = (x) => (isParamRef(x) ? (x.param === from ? { ...x, param: to } : x)
    : Array.isArray(x) ? x.map(fix) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, fix(y)])) : x);
  return steps.map((s) => (s.op === 'param' && s.id === from ? { ...s, id: to } : sliderUsers([s], from).length ? fix(s) : s));
}
/** Xóa thanh trượt: các bước dùng nó giữ nguyên giá trị hiện tại (thành hằng số). Trả mảng bước mới. */
export function dropSlider(steps, id) {
  const st = steps.find((s) => s.op === 'param' && s.id === id);
  if (!st) return steps;
  const v = Number(st.value);
  const fix = (x) => (isParamRef(x) && x.param === id ? v
    : Array.isArray(x) ? x.map(fix) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, fix(y)])) : x);
  return steps.filter((s) => s !== st).map((s) => (sliderUsers([s], id).length ? fix(s) : s));
}
