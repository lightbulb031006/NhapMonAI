// Chuyển hình vẽ tay đã "Biến hình" (polygon / segment / circle) thành hình dựng `figure`.
// Hình vẽ tay chỉ kéo được cả khối; hình dựng kéo được từng đỉnh và dựng thêm được.
// Ràng buộc được giữ theo `variant` của đa giác (vuông tại A, cân tại A, hình thoi…) nên kéo đỉnh
// vẫn đúng loại hình. Không phụ thuộc DOM để test được bằng Node.
import { bbox, cross, lerp, projectT } from './geom.js';
import { computeMarks } from './beautify.js';

export const FIG_K = 40; // 40 px = 1 đơn vị = 1 cm
const LETTERS = 'ABCDEFGHIKLMNPQRSTUVXY'.split(''); // như main.js (bỏ J, O, W, Z)
const CONVERTIBLE = new Set(['polygon', 'segment', 'circle']);
const PLAIN = new Set(['scalene', 'generic']); // không có ràng buộc riêng → đỉnh tự do
const r4 = (v) => +v.toFixed(4);

export const canConvert = (o) => !!o && CONVERTIBLE.has(o.type) && !(o.type === 'circle' && o.mode === 'ellipse');

// Đầu mút đoạn thẳng gắn với đỉnh/cạnh đa giác — bản không phụ thuộc DOM của resolveEnd (main.js).
export function endPoint(seg, which, byId, depth = 0) {
  const r = seg[which];
  if (r.ref === 'free') return { x: r.x, y: r.y };
  const o = byId(r.obj);
  if (!o || !o.pts) return { x: r.x || 0, y: r.y || 0 };
  const n = o.pts.length;
  if (r.ref === 'vertex') return o.pts[r.idx % n];
  const e1 = o.pts[r.edge % n], e2 = o.pts[(r.edge + 1) % n];
  if (r.mode === 'mid') return lerp(e1, e2, 0.5);
  if (r.mode === 'perp' && depth === 0) return lerp(e1, e2, projectT(endPoint(seg, which === 'a' ? 'b' : 'a', byId, 1), e1, e2));
  return lerp(e1, e2, r.t);
}

// Chiều quay từ u sang v: +1 ngược chiều kim đồng hồ (toạ độ toán học, y hướng lên).
const turn = (u, v) => (cross(u, v) >= 0 ? 1 : -1);
const vec = (a, b) => ({ x: b.x - a.x, y: b.y - a.y });

/**
 * Chuyển một nhóm hình vẽ tay liên kết với nhau thành các bước dựng.
 * @param {Array} objects nhóm polygon / segment / circle (segment có thể tham chiếu đỉnh, cạnh của polygon trong nhóm)
 * @param {{alloc?: (n:number, prefer?:string[]) => string[]}} opts alloc: cấp tên điểm mới khi tên cũ bị trùng
 * @returns {{steps: Array, view: {x0:number, y0:number, k:number}}|null} null nếu không có gì chuyển được
 */
export function toFigure(objects, opts = {}) {
  const list = (objects || []).filter(canConvert);
  const polys = list.filter((o) => o.type === 'polygon');
  const circles = list.filter((o) => o.type === 'circle');
  const segs = list.filter((o) => o.type === 'segment');
  if (!polys.length && !circles.length && !segs.length) return null;
  const byId = (id) => list.find((o) => o.id === id);

  // ------- khung và phép đặt hình: giữ nguyên vị trí cũ trên bảng (sai số < 0,01 px)
  const bpts = [];
  for (const o of polys) bpts.push(...o.pts);
  for (const o of circles) bpts.push({ x: o.cx - o.r, y: o.cy - o.r }, { x: o.cx + o.r, y: o.cy + o.r });
  for (const s of segs) for (const w of ['a', 'b']) bpts.push(endPoint(s, w, byId));
  const b = bbox(bpts);
  const view = { x0: b.minX, y0: b.maxY, k: FIG_K };
  const mp = (p) => ({ x: (p.x - view.x0) / FIG_K, y: (view.y0 - p.y) / FIG_K }); // bảng (y xuống) → toán (y lên)
  const at = (p) => [r4(p.x), r4(p.y)];

  // ------- tên điểm: giữ tên cũ, trùng thì cấp tên mới
  const used = new Set();
  const localAlloc = (n, prefer = []) => {
    const out = [];
    for (const p of prefer) if (p && !used.has(p) && out.length < n) out.push(p);
    for (const L of LETTERS) { if (out.length >= n) break; if (!used.has(L) && !out.includes(L)) out.push(L); }
    for (let i = 0; out.length < n; i++) {
      const L = `${LETTERS[i % LETTERS.length]}${"'".repeat(1 + Math.floor(i / LETTERS.length))}`;
      if (!used.has(L) && !out.includes(L)) out.push(L);
    }
    return out;
  };
  const alloc = opts.alloc || localAlloc;
  const take = (want) => {
    const ok = want && /^[A-Za-z]/.test(want) && !used.has(want);
    let name = ok ? want : null;
    // alloc bên ngoài (allocLabels của bảng) không biết các tên vừa cấp ở đây: xin dần nhiều tên hơn tới khi có tên chưa dùng
    // (n tên khác nhau, n = used.size + 1 thì chắc chắn có tên mới). alloc trả lạ thì dùng cách cấp tên cục bộ.
    for (let n = 1; !name && n <= used.size + 1; n++) {
      name = (alloc(n, [want]) || []).find((x) => typeof x === 'string' && x && !used.has(x)) || null;
    }
    if (!name) name = localAlloc(1)[0];
    used.add(name);
    return name;
  };

  const steps = [];
  // Màu: cả figure mang màu hình đầu nhóm (ensureFigure); bước của hình màu khác ghi màu riêng. Bước ẩn không cần màu.
  const baseColor = list[0].color;
  let owner = null; // hình vẽ tay đang chuyển
  const push = (st) => {
    if (owner && owner.color && owner.color !== baseColor && !st.hidden) st.color = owner.color;
    steps.push(st);
  };
  let aux = 0;
  const auxId = (p) => `#${p}${++aux}`; // id phụ (đường, đường tròn): có '#' nên không trùng tên điểm
  const vname = new Map(); // `${polyId}:${idx}` → tên đỉnh
  const edgeLines = new Map(); // `${polyId}:${edge}:${clamp}` → id đường của cạnh (dùng lại)

  // ------- đa giác
  for (const o of polys) {
    owner = o;
    const P = o.pts.map(mp);
    const n = P.length;
    const nm = (o.labels || []).slice(0, n);
    while (nm.length < n) nm.push(null);
    const name = nm.map((l) => take(l));
    name.forEach((x, i) => vname.set(`${o.id}:${i}`, x));
    const variant = n === 3 || n === 4 ? (o.variant || 'generic') : 'generic';
    const k = o.at;
    const hasAt = Number.isInteger(k) && k >= 0 && k < n;
    const free = (i) => push({ op: 'point', id: name[i], at: at(P[i]) });
    const line = (i, j) => { const id = auxId('d'); push({ op: 'line', id, through: [name[i], name[j]], hidden: true }); return id; };

    if (n === 3 && variant === 'equilateral') {
      free(0); free(1);
      push({ op: 'rotate', id: name[2], of: name[1], around: name[0], angle: 60 * turn(vec(P[0], P[1]), vec(P[0], P[2])) });
    } else if (n === 3 && variant === 'right_isosceles' && hasAt) {
      const i1 = (k + 1) % 3, i2 = (k + 2) % 3;
      free(k); free(i1);
      push({ op: 'rotate', id: name[i2], of: name[i1], around: name[k], angle: 90 * turn(vec(P[k], P[i1]), vec(P[k], P[i2])) });
    } else if (n === 3 && variant === 'right' && hasAt) {
      const i1 = (k + 1) % 3, i2 = (k + 2) % 3;
      free(k); free(i1);
      const d = line(k, i1), pr = auxId('p');
      push({ op: 'perpendicular', id: pr, through: name[k], to: d, hidden: true });
      push({ op: 'on', id: name[i2], of: pr, near: at(P[i2]) });
    } else if (n === 3 && variant === 'isosceles' && hasAt) {
      const i1 = (k + 1) % 3, i2 = (k + 2) % 3;
      free(i1); free(i2);
      const pb = auxId('t');
      push({ op: 'perp_bisector', id: pb, of: [name[i1], name[i2]], hidden: true });
      push({ op: 'on', id: name[k], of: pb, near: at(P[k]) });
    } else if (n === 4 && variant === 'square') {
      free(0); free(1);
      push({ op: 'rotate', id: name[2], of: name[0], around: name[1], angle: 90 * turn(vec(P[1], P[0]), vec(P[1], P[2])) });
      push({ op: 'translate', id: name[3], of: name[2], by: [name[1], name[0]] });
    } else if (n === 4 && variant === 'rectangle') {
      free(0); free(1);
      const d = line(0, 1), pr = auxId('p');
      push({ op: 'perpendicular', id: pr, through: name[1], to: d, hidden: true });
      push({ op: 'on', id: name[2], of: pr, near: at(P[2]) });
      push({ op: 'translate', id: name[3], of: name[2], by: [name[1], name[0]] });
    } else if (n === 4 && variant === 'rhombus') {
      free(0); free(1);
      const c = auxId('c');
      push({ op: 'circle', id: c, center: name[0], through: name[1], hidden: true });
      push({ op: 'on', id: name[3], of: c, near: at(P[3]) });
      push({ op: 'translate', id: name[2], of: name[1], by: [name[0], name[3]] });
    } else if (n === 4 && variant === 'parallelogram') {
      free(0); free(1); free(3);
      push({ op: 'translate', id: name[2], of: name[1], by: [name[0], name[3]] });
    } else if (n === 4 && variant === 'trapezoid') {
      const pairAB = (o.at ?? 'AB') === 'AB'; // 'AB' → AB ∥ CD; 'AD' → AD ∥ BC
      const [f1, f2, f3, last] = pairAB ? [0, 1, 2, 3] : [0, 1, 3, 2];
      free(f1); free(f2); free(f3);
      const d = pairAB ? line(0, 1) : line(0, 3), pl = auxId('s');
      push({ op: 'parallel', id: pl, through: name[pairAB ? 2 : 1], to: d, hidden: true });
      push({ op: 'on', id: name[last], of: pl, near: at(P[last]) });
    } else {
      for (let i = 0; i < n; i++) free(i);
    }
    push({ op: 'polygon', of: name });

    // kí hiệu tự động theo variant (giống drawObject trong main.js)
    if (!PLAIN.has(variant)) {
      const marks = computeMarks(o.pts);
      for (const i of marks.right) push({ op: 'right_angle', of: [name[(i + 1) % n], name[i], name[(i + n - 1) % n]] });
      if (variant !== 'rectangle') {
        const groups = new Map();
        for (const t of marks.ticks) {
          if (!groups.has(t.count)) groups.set(t.count, []);
          groups.get(t.count).push([name[t.edge % n], name[(t.edge + 1) % n]]);
        }
        // auto: kí hiệu tự động theo kiểu hình (G-02: gạch vẽ tay lên một cạnh của nhóm thì đổi cả nhóm, không mâu thuẫn).
        for (const [count, of] of groups) push({ op: 'equal_marks', of, count, auto: true });
      }
    }
    // kí hiệu góc do giáo viên / AI ghi
    if (o.angleMarks) {
      for (let i = 0; i < n; i++) {
        const text = o.angleMarks[i];
        if (text) push({ op: 'angle_mark', of: [name[(i + n - 1) % n], name[i], name[(i + 1) % n]], text });
      }
    }
  }

  // ------- đường tròn
  const circleId = new Map();
  for (const o of circles) {
    owner = o;
    const cn = take(o.label);
    push({ op: 'point', id: cn, at: at(mp({ x: o.cx, y: o.cy })) });
    const id = auxId('o');
    push({ op: 'circle', id, center: cn, radius: r4(o.r / FIG_K) });
    circleId.set(o.id, id);
  }

  // ------- đoạn thẳng (hai lượt: đầu mút thường trước, chân đường vuông góc sau vì cần đầu mút kia)
  const endName = new Map(); // `${segId}:${w}` → tên điểm
  const segLabelOf = (s, w) => {
    const r = s[w];
    if (r.ref === 'vertex') return byId(r.obj)?.labels?.[r.idx];
    return (s.labels || [])[w === 'a' ? 0 : 1];
  };
  // Đường chứa cạnh của đa giác (dùng lại nếu đã tạo). clamp = true → `on` bị giữ trong đoạn.
  const edgeLine = (poly, edge, clamp) => {
    const key = `${poly.id}:${edge}:${clamp ? 1 : 0}`;
    if (edgeLines.has(key)) return edgeLines.get(key);
    const n = poly.pts.length;
    const a = vname.get(`${poly.id}:${edge % n}`), c = vname.get(`${poly.id}:${(edge + 1) % n}`);
    if (!a || !c) return null;
    const id = auxId('e');
    const st = { op: 'line', id, through: [a, c], hidden: true };
    if (clamp) st.show = 'segment';
    push(st);
    edgeLines.set(key, id);
    return id;
  };
  const isPerp = (s, w) => s[w].ref === 'edge' && s[w].mode === 'perp' && byId(s[w].obj);

  for (const pass of [0, 1]) {
    for (const s of segs) {
      owner = s;
      for (const w of ['a', 'b']) {
        if ((isPerp(s, w) ? 1 : 0) !== pass) continue;
        const key = `${s.id}:${w}`;
        if (endName.has(key)) continue;
        const r = s[w], poly = r.obj ? byId(r.obj) : null;
        const p = endPoint(s, w, byId);
        if (r.ref === 'vertex' && poly) {
          const nm = vname.get(`${poly.id}:${r.idx % poly.pts.length}`);
          if (nm) { endName.set(key, nm); continue; }
        }
        if (r.ref === 'edge' && poly) {
          const n = poly.pts.length, e1 = vname.get(`${poly.id}:${r.edge % n}`), e2 = vname.get(`${poly.id}:${(r.edge + 1) % n}`);
          if (e1 && e2 && r.mode === 'mid') {
            const id = take(segLabelOf(s, w) || 'M');
            push({ op: 'midpoint', id, of: [e1, e2] });
            endName.set(key, id);
            // gạch bằng nhau hai nửa cạnh (giống main.js: nhóm gạch mới sau các nhóm có sẵn)
            const base = PLAIN.has(poly.variant || 'generic') ? [] : computeMarks(poly.pts).ticks;
            const count = base.reduce((m, t) => Math.max(m, t.count), 0) + 1;
            push({ op: 'equal_marks', of: [[e1, id], [id, e2]], count });
            continue;
          }
          if (e1 && e2 && isPerp(s, w)) {
            const other = endName.get(`${s.id}:${w === 'a' ? 'b' : 'a'}`);
            if (other) {
              const id = take(segLabelOf(s, w) || 'H');
              push({ op: 'foot', id, from: other, to: edgeLine(poly, r.edge, false) });
              endName.set(key, id);
              const q = endPoint(s, w === 'a' ? 'b' : 'a', byId);
              const t = projectT(q, poly.pts[r.edge % n], poly.pts[(r.edge + 1) % n]);
              push({ op: 'right_angle', of: [other, id, t < 0.5 ? e2 : e1] });
              // chân đường cao ngoài cạnh (tam giác tù): nét đứt kéo dài cạnh tới chân H, như hình vẽ tay (main.js)
              if (t < 0 || t > 1) push({ op: 'segment', of: [id, t < 0 ? e1 : e2], dashed: true });
              continue;
            }
          }
          if (e1 && e2) { // điểm tùy ý trên cạnh
            const id = take(segLabelOf(s, w));
            push({ op: 'on', id, of: edgeLine(poly, r.edge, true), near: at(mp(p)) });
            endName.set(key, id);
            continue;
          }
        }
        const id = take(segLabelOf(s, w)); // đầu mút tự do (hoặc đa giác không có trong nhóm)
        push({ op: 'point', id, at: at(mp(p)) });
        endName.set(key, id);
      }
    }
  }
  for (const s of segs) {
    owner = s;
    const a = endName.get(`${s.id}:a`), c = endName.get(`${s.id}:b`);
    if (!a || !c || a === c) continue;
    const st = { op: 'segment', of: [a, c] };
    if (s.dashed) st.dashed = true;
    if (s.arrow) st.arrow = true; // vectơ / mũi tên: đầu mũi tên ở điểm cuối (b), như drawFigure
    push(st);
  }

  if (!steps.length) return null;
  return { steps, view };
}
