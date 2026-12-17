// Nhận kí hiệu vẽ tay trên hình dựng: cung góc, góc vuông, gạch bằng nhau, mũi tên song song.
// Giáo viên vẽ một nét bằng Bút cạnh hình; nhấc bút là máy đổi ngay thành kí hiệu chuẩn, KHÔNG gọi AI.
// Chuyển từ HinhHocTHCS (tác giả cho phép): cách tìm góc theo hai đầu nét (findAngle) và nhận ô vuông/chữ L
// ở góc vuông theo vị trí tâm nét trong góc (findCorner); phần gạch bằng nhau và mũi tên song song viết thêm.
// Không phụ thuộc DOM để test được bằng Node. Mọi tọa độ tính bằng pixel trên bảng.
import {
  DEG, angleAt, angleOf, bbox, centroid, cross, dist, distToSegment, len, pathLength, projectT, rdp, sub,
} from './geom.js';
import { primHidden } from './visibility.js';

const TAU = Math.PI * 2;
// Góc về khoảng (−180°, 180°] và [0°, 360°).
const wrap = (a) => { let r = a % TAU; if (r > Math.PI) r -= TAU; if (r <= -Math.PI) r += TAU; return r; };
const pos = (a) => { const r = a % TAU; return r < 0 ? r + TAU : r; };
// Lệch hướng KHÔNG kể chiều (hai đoạn ngược chiều vẫn là cùng phương): [0°, 90°].
const undir = (a, b) => { const d = Math.abs(wrap(a - b)); return d > Math.PI / 2 ? Math.PI - d : d; };

// Số kí hiệu tối đa cùng một chỗ (vẽ thêm nữa thì giữ nguyên nét mực, không đổi).
export const MARK_MAX = { angle: 3, right: 1, ticks: 3, parallel: 2 };

/**
 * G-02: gạch vẽ tay lên một cạnh thuộc nhóm "bằng nhau" TỰ ĐỘNG (bước equal_marks có `auto`, do Biến hình theo kiểu
 * hình: tam giác đều, hình thoi…) → kí hiệu vẽ tay thắng: cả nhóm (các cạnh bằng nhau thật về hình học) đổi sang số gạch
 * mới; nhóm tự động khác đang dùng đúng số gạch đó thì đổi sang số gạch cũ (không hai nhóm cùng kí hiệu).
 * Trước đây chỉ tách riêng cạnh đó → tam giác đều có kí hiệu 2/1/1 mâu thuẫn. Sửa `steps` tại chỗ; true nếu đã xử lý.
 */
export function retickAutoGroup(steps, step, count) {
  if (!step || step.op !== 'equal_marks' || !step.auto || !steps.includes(step) || (step.of || []).length < 2) return false;
  const old = step.count || 1;
  for (const s of steps) if (s !== step && s.op === 'equal_marks' && s.auto && (s.count || 1) === count) s.count = old;
  step.count = count;
  return true;
}

// Khóa nhận dạng một kí hiệu (để đếm "vẽ thêm cung/gạch" và để không thêm trùng).
export function markKey(kind, t) {
  if (kind === 'angle' || kind === 'right') return `${kind}|${t.vertex}|${[t.from, t.to].sort().join('~')}`;
  return `${kind}|${[t.a, t.b].sort().join('~')}`;
}

// ---------------------------------------------------------------- hình học của hình dựng
/**
 * Lấy phần hình học cần cho việc nhận kí hiệu từ một figure ĐÃ GIẢI (solveFigure) và phép đặt lên bảng toB.
 * Trả { points, segments, marks }: segments là các đoạn giữa HAI ĐIỂM CÓ TÊN liền nhau trên cùng một đường
 * (nhờ vậy chân đường vuông góc H trên BC cho cả BH và HC, dùng được làm cạnh của góc tại H).
 */
export function figureGeom(solved, toB) {
  // Bỏ cả phần giáo viên bấm Ẩn (userHidden / userHiddenEdges, Prompt 18): kí hiệu không bám vào nét không nhìn thấy.
  const off = (st) => !st || st.hidden || st.userHidden;
  const points = [];
  for (const g of solved.objs.values()) {
    if (g.kind !== 'point' || off(g.step)) continue;
    const b = toB(g);
    points.push({ id: g.step.id, x: b.x, y: b.y });
  }
  const curves = [];
  for (const g of solved.objs.values()) {
    if (off(g.step) || g.kind !== 'line') continue;
    curves.push({ a: toB(g.a), b: toB(g.b), finite: g.step.show === 'segment' });
  }
  const at = (n) => { const o = solved.objs.get(n); return o && o.kind === 'point' && !o.step?.userHidden ? toB(o) : null; };
  const edge = (m, n) => { const a = at(m), b = at(n); if (a && b) curves.push({ a, b, finite: true }); };
  for (const s of solved.draws) {
    if (off(s)) continue;
    if (s.op === 'segment' && s.of?.length === 2) edge(s.of[0], s.of[1]);
    if (s.op === 'polygon' && s.of?.length > 2) {
      s.of.forEach((n, i) => { const m = s.of[(i + 1) % s.of.length]; if (!primHidden(s, { pair: [n, m] })) edge(n, m); });
    }
  }
  const segments = [], seen = new Set();
  for (const c of curves) {
    const d = sub(c.b, c.a), L = len(d);
    if (L < 1e-6) continue;
    const on = points
      .filter((p) => {
        const t = projectT(p, c.a, c.b);
        if (c.finite && (t < -0.02 || t > 1.02)) return false;
        return Math.abs(cross(d, sub(p, c.a))) / L < 1.2;
      })
      .map((p) => ({ p, t: projectT(p, c.a, c.b) }))
      .sort((m, n) => m.t - n.t);
    for (let i = 1; i < on.length; i++) {
      const a = on[i - 1].p, b = on[i].p;
      if (dist(a, b) < 2) continue;
      const key = [a.id, b.id].sort().join('~');
      if (seen.has(key)) continue;
      seen.add(key);
      segments.push({ a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, ids: [a.id, b.id] });
    }
  }
  // Kí hiệu đã có trên hình (để biết đang mấy cung / mấy gạch và sửa đúng bước đó).
  const marks = new Map();
  const rays = vertexRays(segments);
  // Góc ABH và góc ABC là MỘT góc khi H nằm trên tia BC: gọi tên cạnh theo đỉnh xa (như vertexRays) để khớp khóa.
  const sameRay = (v, p) => {
    const vv = rays.find((r) => r.id === v), q = points.find((x) => x.id === p);
    if (!vv || !q) return p;
    const th = angleOf(sub(q, vv));
    return vv.rays.find((r) => Math.abs(wrap(r.th - th)) < 3 * DEG)?.id || p;
  };
  const put = (kind, t, count, step) => {
    const k = markKey(kind, t);
    const old = marks.get(k);
    if (old && old.count >= count) return;
    marks.set(k, { kind, target: t, count, step });
  };
  for (const s of solved.draws) {
    if ((s.op === 'angle_mark' || s.op === 'right_angle') && s.of?.length === 3) {
      const t = { vertex: s.of[1], from: sameRay(s.of[1], s.of[0]), to: sameRay(s.of[1], s.of[2]) };
      put(s.op === 'angle_mark' ? 'angle' : 'right', t, s.op === 'angle_mark' ? s.arcs || 1 : 1, s);
    } else if (s.op === 'equal_marks') (s.of || []).forEach((pr) => put('ticks', { a: pr[0], b: pr[1] }, s.count || 1, s));
    else if (s.op === 'parallel_marks') (s.of || []).forEach((pr) => put('parallel', { a: pr[0], b: pr[1] }, s.count || 1, s));
  }
  return { points, segments, marks };
}

// Các tia xuất phát từ mỗi điểm có tên (hai tia cùng hướng, vd. B→H và B→C với H nằm giữa BC: giữ tia dài hơn
// để gọi tên góc theo đỉnh xa như SGK).
function vertexRays(segments) {
  const byId = new Map();
  const push = (id, p, oid, op) => {
    if (!id || !oid) return;
    if (!byId.has(id)) byId.set(id, { id, x: p.x, y: p.y, rays: [] });
    const v = byId.get(id);
    const d = dist(p, op);
    if (d < 2) return;
    const th = angleOf(sub(op, p));
    const same = v.rays.find((r) => undir(r.th, th) < 2 * DEG && Math.abs(wrap(r.th - th)) < Math.PI / 2);
    if (same) { if (d > same.d) { same.d = d; same.id = oid; same.at = op; } return; }
    v.rays.push({ id: oid, at: op, th, d });
  };
  for (const sg of segments) {
    push(sg.ids[0], sg.a, sg.ids[1], sg.b);
    push(sg.ids[1], sg.b, sg.ids[0], sg.a);
  }
  return [...byId.values()].filter((v) => v.rays.length >= 2);
}

// Mọi góc (≤ 180°) của hình: đỉnh là điểm có tên, hai cạnh là hai tia tại đỉnh đó.
function corners(segments) {
  const out = [];
  for (const v of vertexRays(segments)) {
    const { rays } = v;
    for (let i = 0; i < rays.length; i++) {
      for (let j = 0; j < rays.length; j++) {
        if (i === j) continue;
        const sw = pos(rays[j].th - rays[i].th);
        if (sw < 8 * DEG || sw > Math.PI + 1e-6) continue; // cặp ngược lại cho phần góc còn lại
        out.push({ v, from: rays[i], to: rays[j], sw, bis: rays[i].th + sw / 2, deg: sw / DEG });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- đọc dáng nét
function clean(stroke) {
  const out = [];
  for (const q of stroke || []) {
    const p = Array.isArray(q) ? { x: q[0], y: q[1] } : { x: q?.x, y: q?.y };
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (!out.length || dist(out[out.length - 1], p) > 0.8) out.push(p);
  }
  return out;
}

/**
 * Dáng nét: 'arc' (cung cong), 'straight' (gạch thẳng), 'corner' (một chỗ gấp: chữ L hoặc dấu ">"),
 * 'square' (ô vuông nhỏ khép kín), 'other' (nét rối — chữ viết).
 */
function shapeOf(pts) {
  const box = bbox(pts), L = pathLength(pts);
  const V = rdp(pts, Math.max(2.5, 0.07 * box.diag)).map((i) => pts[i]);
  const turns = [];
  for (let i = 1; i < V.length - 1; i++) {
    turns.push({
      i, at: V[i], turn: wrap(angleOf(sub(V[i + 1], V[i])) - angleOf(sub(V[i], V[i - 1]))),
      armA: dist(V[i - 1], V[i]), armB: dist(V[i], V[i + 1]),
    });
  }
  const sharp = turns.filter((t) => Math.abs(t.turn) > 55 * DEG && Math.min(t.armA, t.armB) > Math.max(4, 0.16 * box.diag));
  const total = turns.reduce((s, t) => s + t.turn, 0);
  const chord = dist(pts[0], pts[pts.length - 1]);
  const closed = chord < 0.45 * box.diag;
  let kind = 'other';
  if (!sharp.length) kind = Math.abs(total) >= 28 * DEG && chord < 0.97 * L ? 'arc' : 'straight';
  else if (sharp.length === 1) kind = 'corner';
  else if (sharp.length <= 4 && closed) kind = 'square';
  return { kind, pts, V, box, L, chord, total, closed, sharp, C: centroid(pts) };
}

// Khoảng cách từ p tới TIA gốc v hướng th (ngoài tia thì tính tới gốc).
function distToRay(p, v, th) {
  const u = { x: Math.cos(th), y: Math.sin(th) }, w = sub(p, v);
  const t = u.x * w.x + u.y * w.y;
  return t <= 0 ? len(w) : Math.abs(cross(u, w));
}

// Kết quả nhận dạng. `step` = bước kí hiệu đã có ở đúng chỗ đó (sửa số cung/số gạch của bước này, không thêm bước mới).
function result(kind, target, marks) {
  if (!target.vertex && !target.a) return null;
  for (const k of Object.keys(target)) if (!target[k]) return null;
  const old = marks?.get(markKey(kind, target));
  const n = (old?.count || 0) + 1;
  return n > MARK_MAX[kind] ? null : { kind, target, count: n, step: old?.step || null };
}

// ---------------------------------------------------------------- bốn loại kí hiệu
// a) Cung nhỏ nối hai cạnh của một góc: hai đầu nét nằm trên hai cạnh, cách đỉnh gần như nhau.
function detectAngle(sh, cs, marks) {
  const { pts } = sh, s = pts[0], e = pts[pts.length - 1], mid = pts[(pts.length - 1) >> 1];
  const tol = Math.max(13, 0.34 * sh.box.diag);
  let best = null;
  for (const c of cs) {
    if (c.deg < 10 || c.deg > 172) continue;
    const rs = dist(s, c.v), re = dist(e, c.v), rm = dist(mid, c.v), ra = (rs + re) / 2;
    if (rs < 5 || re < 5 || rs > 220 || re > 220) continue;
    if (Math.abs(rs - re) > 0.5 * Math.max(rs, re)) continue;
    if (Math.abs(rm - ra) > 0.45 * ra) continue; // phải là cung quanh đỉnh, không phải nét cắt ngang
    if (Math.abs(wrap(angleOf(sub(mid, c.v)) - c.bis)) > c.sw / 2 + 14 * DEG) continue; // cung nằm trong góc
    for (const [r1, r2] of [[c.from, c.to], [c.to, c.from]]) {
      const ds = distToRay(s, c.v, r1.th), de = distToRay(e, c.v, r2.th);
      if (ds > tol || de > tol) continue;
      const cost = ds + de + Math.abs(rs - re) * 0.3;
      if (!best || cost < best.cost) best = { cost, c };
    }
  }
  return best ? result('angle', { vertex: best.c.v.id, from: best.c.from.id, to: best.c.to.id }, marks) : null;
}

// b) Chữ L hoặc ô vuông nhỏ ở góc có hai cạnh vuông góc (±6°) → kí hiệu góc vuông. Góc khác thì không đổi.
function detectRight(sh, cs, marks) {
  let best = null;
  for (const c of cs) {
    if (Math.abs(c.deg - 90) > 6) continue;
    const dv = dist(c.v, sh.C);
    if (dv < 3 || dv > Math.max(46, 1.4 * sh.box.diag)) continue;
    const off = Math.abs(wrap(angleOf(sub(sh.C, c.v)) - c.bis));
    if (off > 0.95 * (c.sw / 2)) continue; // tâm nét phải nằm trong góc
    if (sh.kind === 'corner') { // hai cánh chữ L phải song song với hai cạnh của góc
      const k = sh.sharp[0];
      const arms = [angleOf(sub(sh.V[k.i - 1], k.at)), angleOf(sub(sh.V[k.i + 1], k.at))];
      const fits = [[0, 1], [1, 0]].some(([p, q]) => undir(arms[p], c.from.th) < 22 * DEG && undir(arms[q], c.to.th) < 22 * DEG);
      if (!fits) continue;
    }
    const cost = off + dv * 0.004;
    if (!best || cost < best.cost) best = { cost, c };
  }
  return best ? result('right', { vertex: best.c.v.id, from: best.c.from.id, to: best.c.to.id }, marks) : null;
}

// c) Gạch ngắn cắt ngang một đoạn gần trung điểm → kí hiệu đoạn bằng nhau (1, 2 rồi 3 gạch).
function detectTicks(sh, segments, marks) {
  const { pts } = sh, s = pts[0], e = pts[pts.length - 1];
  const tl = dist(s, e);
  if (tl < 7 || tl > 70) return null;
  const mid = { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 }, th = angleOf(sub(e, s));
  let best = null;
  for (const sg of segments) {
    const sl = dist(sg.a, sg.b);
    if (sl < 24 || tl > 0.62 * sl) continue;
    const d = sub(sg.b, sg.a);
    if (undir(th, angleOf(d)) < 38 * DEG) continue; // phải cắt ngang, không nằm dọc đoạn
    const off = distToSegment(mid, sg.a, sg.b);
    if (off > 9) continue;
    const side = (p) => cross(d, sub(p, sg.a));
    if (side(s) * side(e) > 0 && off > 5) continue; // hai đầu gạch phải ở hai phía của đoạn
    const t = projectT(mid, sg.a, sg.b);
    if (t < 0.22 || t > 0.78) continue;
    const cost = off + Math.abs(t - 0.5) * 12;
    if (!best || cost < best.cost) best = { cost, sg };
  }
  return best ? result('ticks', { a: best.sg.ids[0], b: best.sg.ids[1] }, marks) : null;
}

// d) Dấu ">" nhỏ nằm trên một đoạn (mũi nhọn hướng dọc đoạn) → kí hiệu song song (1 rồi 2 mũi tên).
function detectParallel(sh, segments, marks) {
  if (sh.kind !== 'corner') return null;
  const k = sh.sharp[0], apex = k.at, A = sh.V[k.i - 1], B = sh.V[k.i + 1];
  const la = dist(A, apex), lb = dist(B, apex);
  if (Math.min(la, lb) < 5 || Math.max(la, lb) > 52) return null;
  if (Math.max(la, lb) > 2.6 * Math.min(la, lb)) return null;
  const cdeg = angleAt(A, apex, B) / DEG;
  if (cdeg < 28 || cdeg > 125) return null;
  const axis = angleOf(sub(apex, { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }));
  let best = null;
  for (const sg of segments) {
    if (dist(sg.a, sg.b) < 24) continue;
    const off = undir(axis, angleOf(sub(sg.b, sg.a)));
    if (off > 26 * DEG) continue;
    const dd = distToSegment(apex, sg.a, sg.b);
    if (dd > 10) continue;
    // Dấu ">" cưỡi lên đoạn: hai cánh ở hai phía của đoạn. Chữ L nằm trong một góc hẹp thì cùng một phía.
    const d = sub(sg.b, sg.a);
    if (cross(d, sub(A, sg.a)) * cross(d, sub(B, sg.a)) >= 0) continue;
    const t = projectT(apex, sg.a, sg.b);
    if (t < 0.15 || t > 0.85) continue;
    const cost = dd + (off / DEG) * 0.6;
    if (!best || cost < best.cost) best = { cost, sg };
  }
  return best ? result('parallel', { a: best.sg.ids[0], b: best.sg.ids[1] }, marks) : null;
}

/**
 * Nét vừa vẽ có phải kí hiệu không? geom = figureGeom(...).
 * Trả { kind:'angle'|'right'|'ticks'|'parallel', target, count } hoặc null (null = giữ nguyên nét mực).
 */
export function detectMark(stroke, geom = {}) {
  const pts = clean(stroke);
  if (pts.length < 4) return null;
  const segments = geom.segments || [];
  if (!segments.length) return null;
  const sh = shapeOf(pts);
  if (sh.L < 10 || sh.box.diag < 6) return null; // chạm nhẹ
  if (sh.box.diag > 130) return null; // nét to: hình vẽ, không phải kí hiệu
  if (sh.L > 4.2 * sh.box.diag) return null; // nét rối: chữ viết
  if (sh.kind === 'other') return null;
  const cs = corners(segments);
  if (sh.kind === 'arc') return detectAngle(sh, cs, geom.marks) || (Math.abs(sh.total) < 55 * DEG ? detectTicks(sh, segments, geom.marks) : null);
  // Cung ở góc rất nhọn gần như thẳng (cung 30° bán kính 34 px chỉ dài 20 px): thử gạch trước, rồi tới cung góc.
  if (sh.kind === 'straight') return detectTicks(sh, segments, geom.marks) || detectAngle(sh, cs, geom.marks);
  if (sh.kind === 'square') return detectRight(sh, cs, geom.marks);
  return detectRight(sh, cs, geom.marks) || detectParallel(sh, segments, geom.marks);
}
