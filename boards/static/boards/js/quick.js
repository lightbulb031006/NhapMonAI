// Dựng nhanh khi chọn điểm / đường bên trong hình dựng (figure).
// Chuyển từ HinhHocTHCS (tác giả cho phép): nối 3/4 điểm, đường tròn nội/ngoại tiếp, các đường đặc biệt trong tam giác,
// tứ giác nội/ngoại tiếp. Mã của họ vẽ SVG trực tiếp; ở đây chỉ SINH CÁC BƯỚC DỰNG (construct.js) nên hình chạy
// theo khi kéo đỉnh. Không phụ thuộc DOM để test được bằng Node.
//
// Vào: danh sách phần tử đang chọn (theo thứ tự chạm) + hình đã giải (solveFigure).
//   phần tử điểm:  { kind: 'point', id }            — id = id bước dựng ra điểm đó
//   phần tử đường: { kind: 'curve', ref: { step } | { pair: [A, B] } }
// Ra: `quickActions` → danh sách nút hiện trên thanh nổi; `buildQuick` → các bước sẽ thêm vào hình.
import { cross, dist, norm, sub } from './geom.js';

const EPS = 1e-9;
const COLL = 0.02; // ba điểm coi là thẳng hàng khi khoảng cách tới đường thẳng < 2% cỡ hình
const at = (p) => [+p.x.toFixed(4), +p.y.toFixed(4)];
const samePair = (u, v) => (u[0] === v[0] && u[1] === v[1]) || (u[0] === v[1] && u[1] === v[0]);
// Hình đã có gạch bằng nhau cho hai nửa a–m, m–b chưa (dùng lại trung điểm có sẵn thì không gạch thêm lần nữa).
const hasHalves = (solved, [a, b], m) => (solved.draws || []).some((d) => d.op === 'equal_marks' && Array.isArray(d.of)
  && [[a, m], [m, b]].every((pr) => d.of.some((q) => Array.isArray(q) && samePair(q, pr))));

export const LABELS = {
  segment: 'Đoạn thẳng',
  ray: 'Tia',
  line: 'Đường thẳng',
  midpoint: 'Trung điểm',
  circle_diameter: 'Đường tròn đường kính',
  triangle: 'Tam giác',
  circumcircle: 'Đường tròn ngoại tiếp',
  incircle: 'Đường tròn nội tiếp',
  centroid: 'Trọng tâm',
  orthocenter: 'Trực tâm',
  angle_mark: 'Kí hiệu góc',
  quad: 'Tứ giác',
  circle4: 'Đường tròn qua 4 điểm',
  incircle_quad: 'Đường tròn nội tiếp tứ giác',
  perp: 'Đường vuông góc',
  parallel: 'Đường song song',
  altitude: 'Đường cao',
  median: 'Trung tuyến',
  bisector: 'Phân giác',
  perp_bisector: 'Trung trực',
  tangent: 'Tiếp tuyến',
};

// ---------------------------------------------------------------- đọc hình đã giải
export function pointAt(solved, id) {
  const o = solved.objs.get(id);
  return o && o.kind === 'point' ? { x: o.x, y: o.y } : null;
}

// Cỡ hình (đơn vị toán học) — dùng cho các ngưỡng tương đối.
export function figScale(solved) {
  const ps = [...solved.objs.values()].filter((o) => o.kind === 'point');
  if (!ps.length) return 1;
  const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1e-6);
}

/**
 * Thông tin một đường đang chọn: loại, hai điểm định nghĩa (nếu có), hình học (đường thẳng p/d hoặc đường tròn c/r).
 * Đường ghi bằng cặp điểm (cạnh đa giác, đoạn thẳng) chưa chắc có bước riêng trong hình — phần ghi tên để main.js lo.
 */
export function curveInfo(solved, c) {
  if (!c || c.kind !== 'curve' || !c.ref) return null;
  if (c.ref.pair) {
    const [a, b] = c.ref.pair.map((n) => pointAt(solved, n));
    if (!a || !b || dist(a, b) < EPS) return null;
    return { kind: 'line', pts: [...c.ref.pair], p: a, d: norm(sub(b, a)), a, b };
  }
  const o = solved.objs.get(c.ref.step);
  if (!o || o.kind === 'point') return null;
  if (o.kind === 'circle') return { kind: 'circle', pts: o.step.center ? [o.step.center] : [], c: o.c, r: o.r };
  const pts = o.step.op === 'line' && Array.isArray(o.step.through) ? [...o.step.through] : [];
  return { kind: 'line', pts, p: o.p, d: o.d, a: o.a, b: o.b };
}

// Khoảng cách từ điểm tới đường (đường thẳng coi là vô hạn, đúng như construct.js tính chân đường vuông góc).
export function distToCurve(q, info) {
  if (info.kind === 'circle') return Math.abs(dist(q, info.c) - info.r);
  return Math.abs(cross(info.d, sub(q, info.p)));
}
const footOn = (q, info) => {
  const t = (q.x - info.p.x) * info.d.x + (q.y - info.p.y) * info.d.y;
  return { x: info.p.x + info.d.x * t, y: info.p.y + info.d.y * t };
};

// Hình đã có đoạn (hoặc cạnh đa giác, đoạn khai bằng op `line`) nối hai điểm này chưa?
export function hasSegment(solved, x, y) {
  for (const s of solved.draws) {
    if (s.op === 'segment' && Array.isArray(s.of) && s.of.length === 2 && samePair(s.of, [x, y])) return true;
    if (s.op === 'polygon' && Array.isArray(s.of)) {
      const n = s.of.length;
      for (let i = 0; i < n; i++) if (samePair([s.of[i], s.of[(i + 1) % n]], [x, y])) return true;
    }
  }
  for (const o of solved.objs.values()) {
    const s = o.step;
    if (o.kind === 'line' && s.op === 'line' && !s.hidden && Array.isArray(s.through) && samePair(s.through, [x, y])) return true;
  }
  return false;
}

// Xếp các điểm theo góc quanh trọng tâm để cạnh không cắt nhau (như polyOrder của HinhHocTHCS).
export function polyOrder(names, solved) {
  if (names.length < 4) return names.slice();
  const ps = names.map((n) => pointAt(solved, n));
  const c = { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length };
  return names.map((n, i) => ({ n, a: Math.atan2(ps[i].y - c.y, ps[i].x - c.x) }))
    .sort((u, v) => u.a - v.a).map((u) => u.n);
}

const circum = (a, b, c) => {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < EPS) return null;
  const s = (p) => p.x * p.x + p.y * p.y;
  const x = (s(a) * (b.y - c.y) + s(b) * (c.y - a.y) + s(c) * (a.y - b.y)) / d;
  const y = (s(a) * (c.x - b.x) + s(b) * (a.x - c.x) + s(c) * (b.x - a.x)) / d;
  return { c: { x, y }, r: Math.hypot(a.x - x, a.y - y) };
};

// Ba điểm có tạo thành tam giác "thật" không (không gần thẳng hàng).
export function isTriangle(ps, s) {
  const [a, b, c] = ps;
  if (!a || !b || !c) return false;
  const base = Math.max(dist(a, b), dist(b, c), dist(a, c));
  if (base < EPS) return false;
  return Math.abs(cross(sub(b, a), sub(c, a))) / base > COLL * s;
}

// Bốn điểm cùng nằm trên một đường tròn? Trả { c, r } hoặc null.
export function concyclic(ps, s) {
  const [a, b, c, d] = ps;
  const cc = circum(a, b, c);
  if (!cc) return null;
  return Math.abs(dist(d, cc.c) - cc.r) < Math.max(0.012 * cc.r, 0.01 * s) ? cc : null;
}

// Tứ giác lồi và tổng hai cặp cạnh đối bằng nhau (định lí Pitot) → có đường tròn nội tiếp. Trả tâm gần đúng.
export function pitot(ps) {
  const n = 4;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const u = sub(ps[(i + 1) % n], ps[i]), v = sub(ps[(i + 2) % n], ps[(i + 1) % n]);
    const z = cross(u, v);
    if (Math.abs(z) < EPS) return null;
    if (sign === 0) sign = Math.sign(z); else if (Math.sign(z) !== sign) return null;
  }
  const e = [dist(ps[0], ps[1]), dist(ps[1], ps[2]), dist(ps[2], ps[3]), dist(ps[3], ps[0])];
  const per = e.reduce((x, y) => x + y, 0);
  if (Math.abs(e[0] + e[2] - e[1] - e[3]) > 0.006 * per) return null;
  // Tâm = giao hai phân giác trong tại hai đỉnh kề nhau.
  const bis = (v, x, y) => {
    const a = norm(sub(x, v)), b = norm(sub(y, v));
    return { p: v, u: { x: a.x + b.x, y: a.y + b.y } };
  };
  const l1 = bis(ps[0], ps[1], ps[3]), l2 = bis(ps[1], ps[2], ps[0]);
  const den = cross(l1.u, l2.u);
  if (Math.abs(den) < EPS) return null;
  const t = cross(sub(l2.p, l1.p), l2.u) / den;
  return { x: l1.p.x + l1.u.x * t, y: l1.p.y + l1.u.y * t };
}

// Tiếp điểm của hai tiếp tuyến kẻ từ P tới đường tròn (tâm c, bán kính r).
export function tangentPoints(p, info) {
  const d = dist(p, info.c);
  if (d < info.r * (1 + 1e-6)) return null;
  // Bán kính vuông góc với tiếp tuyến: tiếp điểm lệch khỏi hướng tâm → P một góc có cos = r/d.
  const u = norm(sub(p, info.c)), nrm = { x: -u.y, y: u.x };
  const co = info.r / d, si = Math.sqrt(Math.max(0, 1 - co * co));
  const mk = (sg) => ({ x: info.c.x + info.r * (co * u.x + sg * si * nrm.x), y: info.c.y + info.r * (co * u.y + sg * si * nrm.y) });
  return [mk(1), mk(-1)];
}

// ---------------------------------------------------------------- nút hiện trên thanh nổi
/** Cảnh của lựa chọn: điểm, đường, và các suy luận dùng chung cho quickActions / buildQuick. */
export function quickScene(sel, solved) {
  const pts = sel.filter((s) => s.kind === 'point').map((s) => s.id);
  const cvs = sel.filter((s) => s.kind === 'curve');
  const P = pts.map((n) => pointAt(solved, n));
  const s = figScale(solved);
  const sc = { pts, cvs, P, s, ok: P.every(Boolean) };
  if (!sc.ok) return sc;
  if (cvs.length === 1) {
    sc.info = curveInfo(solved, cvs[0]);
    if (sc.info && pts.length === 1) {
      sc.gap = distToCurve(P[0], sc.info);
      // "1 đỉnh + cạnh đối diện của tam giác": cạnh ghi bằng hai điểm, hai cạnh bên đã nối sẵn.
      const q = sc.info.pts;
      sc.tri = sc.info.kind === 'line' && q.length === 2 && !q.includes(pts[0])
        && isTriangle([P[0], pointAt(solved, q[0]), pointAt(solved, q[1])], s)
        && hasSegment(solved, pts[0], q[0]) && hasSegment(solved, pts[0], q[1]) ? q : null;
    }
  }
  return sc;
}

/** Danh sách nút theo những gì đang chọn. Trả [{ key, label, title }]. */
export function quickActions(sel, solved) {
  const out = [];
  const sc = quickScene(sel, solved);
  if (!sc.ok || !sel.length) return out;
  const push = (key, title) => out.push({ key, label: LABELS[key], title });
  const { pts, cvs, P, s } = sc;
  if (!cvs.length) {
    if (pts.length === 2 && dist(P[0], P[1]) > COLL * s) {
      push('segment', `Vẽ đoạn thẳng ${pts.join('')}`);
      push('ray', `Vẽ tia ${pts.join('')} (gốc là ${pts[0]})`);
      push('line', `Vẽ đường thẳng qua ${pts.join(' và ')}`);
      push('midpoint', `Lấy trung điểm của ${pts.join('')}`);
      push('circle_diameter', `Vẽ đường tròn đường kính ${pts.join('')}`);
    } else if (pts.length === 3 && isTriangle(P, s)) {
      push('triangle', `Vẽ tam giác ${pts.join('')}`);
      push('circumcircle', `Vẽ đường tròn ngoại tiếp tam giác ${pts.join('')} (tâm là giao ba đường trung trực)`);
      push('incircle', `Vẽ đường tròn nội tiếp tam giác ${pts.join('')} (tâm là giao ba đường phân giác)`);
      push('centroid', `Lấy trọng tâm tam giác ${pts.join('')}`);
      push('orthocenter', `Lấy trực tâm tam giác ${pts.join('')}`);
      push('angle_mark', `Đánh dấu góc ${pts.join('')} (đỉnh là ${pts[1]})`);
    } else if (pts.length === 4) {
      const ord = polyOrder(pts, solved);
      const ps = ord.map((n) => pointAt(solved, n));
      push('quad', `Vẽ tứ giác ${ord.join('')}`);
      if (concyclic(ps, s)) push('circle4', `Vẽ đường tròn đi qua ${ord.join(', ')}`);
      if (pitot(ps)) push('incircle_quad', `Vẽ đường tròn nội tiếp tứ giác ${ord.join('')}`);
    }
    return out;
  }
  if (pts.length !== 1 || cvs.length !== 1 || !sc.info) return out;
  const near = 0.01 * s;
  if (sc.info.kind === 'circle') {
    if (sc.gap > near && dist(P[0], sc.info.c) > sc.info.r) push('tangent', `Kẻ hai tiếp tuyến từ ${pts[0]} tới đường tròn`);
    return out;
  }
  if (sc.tri) {
    push('altitude', `Vẽ đường cao từ ${pts[0]} xuống ${sc.tri.join('')}`);
    push('median', `Vẽ trung tuyến từ ${pts[0]} tới trung điểm ${sc.tri.join('')}`);
    push('bisector', `Vẽ phân giác góc ${sc.tri[0]}${pts[0]}${sc.tri[1]}`);
    push('perp_bisector', `Vẽ trung trực của ${sc.tri.join('')}`);
    push('parallel', `Vẽ đường thẳng qua ${pts[0]} và song song với ${sc.tri.join('')}`);
    return out;
  }
  push('perp', sc.gap > near ? `Kẻ đường vuông góc từ ${pts[0]} (có chân đường vuông góc)` : `Kẻ đường vuông góc tại ${pts[0]}`);
  if (sc.gap > near) push('parallel', `Vẽ đường thẳng qua ${pts[0]} và song song với đường đã chọn`);
  return out;
}

// ---------------------------------------------------------------- sinh bước dựng
/**
 * Các bước sẽ thêm cho một nút. env: { alloc(n, prefer) → tên điểm mới, aux(pre) → id phụ, ref(curveSel) → tên đường }.
 * `env.ref` có thể thêm bước `line` ẩn vào hình (main.js lo) nên chỉ gọi khi thật cần. Trả { steps, say } hoặc null.
 */
export function buildQuick(key, sel, solved, env) {
  const sc = quickScene(sel, solved);
  if (!sc.ok) return null;
  const { pts, cvs, P, s } = sc;
  const one = (n, prefer) => env.alloc(n, prefer);
  const steps = [];
  const nameOf = () => (cvs.length ? env.ref(cvs[0]) : null);
  // Trung điểm của cạnh [a, b]: dùng lại bước midpoint đang hiện nếu hình đã có (không tạo hai điểm chồng nhau),
  // không thì thêm bước mới vào `out`.
  const midOf = ([a, b], out) => {
    const have = [...solved.objs.values()].find((g) => g.kind === 'point' && g.step.op === 'midpoint'
      && !g.step.hidden && !g.step.userHidden && Array.isArray(g.step.of) && g.step.of.length === 2 && samePair(g.step.of, [a, b]));
    if (have) return have.step.id;
    const [m] = one(1, ['M']);
    out.push({ op: 'midpoint', id: m, of: [a, b] });
    return m;
  };

  if (key === 'segment') { steps.push({ op: 'segment', of: [pts[0], pts[1]] }); return { steps, say: `Đã vẽ đoạn ${pts.join('')}` }; }
  if (key === 'ray') {
    steps.push({ op: 'line', id: env.aux('d'), through: [pts[0], pts[1]], show: 'ray' });
    return { steps, say: `Đã vẽ tia ${pts.join('')}` };
  }
  if (key === 'line') {
    steps.push({ op: 'line', id: env.aux('d'), through: [pts[0], pts[1]] });
    return { steps, say: `Đã vẽ đường thẳng qua ${pts.join(' và ')}` };
  }
  if (key === 'midpoint') {
    const [m] = one(1, ['M']);
    steps.push({ op: 'midpoint', id: m, of: [pts[0], pts[1]] });
    if (hasSegment(solved, pts[0], pts[1])) steps.push({ op: 'equal_marks', of: [[pts[0], m], [m, pts[1]]], count: 1 });
    return { steps, say: `${m} là trung điểm của ${pts.join('')}` };
  }
  if (key === 'circle_diameter') {
    steps.push({ op: 'circle', id: env.aux('o'), diameter: [pts[0], pts[1]] });
    return { steps, say: `Đã vẽ đường tròn đường kính ${pts.join('')}` };
  }
  if (key === 'triangle') {
    steps.push({ op: 'polygon', of: [...pts] });
    return { steps, say: `Đã vẽ tam giác ${pts.join('')}` };
  }
  if (key === 'circumcircle' || key === 'circle4') {
    const ord = key === 'circle4' ? polyOrder(pts, solved) : pts;
    const [o] = one(1, ['O']);
    steps.push({ op: 'circumcenter', id: o, of: ord.slice(0, 3) });
    steps.push({ op: 'circle', id: env.aux('o'), center: o, through: ord[0] });
    return { steps, say: key === 'circle4' ? `Đã vẽ đường tròn đi qua ${ord.join(', ')}, tâm ${o}`
      : `Đã vẽ đường tròn ngoại tiếp tam giác ${pts.join('')}, tâm ${o} là giao ba đường trung trực` };
  }
  if (key === 'incircle') {
    const [i] = one(1, ['I']);
    steps.push({ op: 'incenter', id: i, of: [...pts] });
    steps.push({ op: 'circle', id: env.aux('o'), incircle: [...pts] });
    return { steps, say: `Đã vẽ đường tròn nội tiếp tam giác ${pts.join('')}, tâm ${i} là giao ba đường phân giác` };
  }
  if (key === 'centroid') {
    const [g] = one(1, ['G']);
    steps.push({ op: 'centroid', id: g, of: [...pts] });
    return { steps, say: `${g} là trọng tâm tam giác ${pts.join('')}` };
  }
  if (key === 'orthocenter') {
    const [h] = one(1, ['H']);
    steps.push({ op: 'orthocenter', id: h, of: [...pts] });
    return { steps, say: `${h} là trực tâm tam giác ${pts.join('')}` };
  }
  if (key === 'angle_mark') {
    steps.push({ op: 'angle_mark', of: [...pts] });
    return { steps, say: `Đã đánh dấu góc ${pts.join('')}` };
  }
  if (key === 'quad') {
    const ord = polyOrder(pts, solved);
    steps.push({ op: 'polygon', of: ord });
    return { steps, say: `Đã vẽ tứ giác ${ord.join('')}` };
  }
  if (key === 'incircle_quad') {
    const ord = polyOrder(pts, solved);
    const ps = ord.map((n) => pointAt(solved, n));
    const c = pitot(ps);
    if (!c) return null;
    const [i] = one(1, ['I']);
    const b1 = env.aux('b'), b2 = env.aux('b'), d = env.aux('d');
    steps.push({ op: 'angle_bisector', id: b1, of: [ord[1], ord[0], ord[3]], hidden: true });
    steps.push({ op: 'angle_bisector', id: b2, of: [ord[0], ord[1], ord[2]], hidden: true });
    steps.push({ op: 'intersect', id: i, of: [b1, b2], near: at(c) });
    steps.push({ op: 'line', id: d, through: [ord[0], ord[1]], hidden: true, show: 'segment' });
    steps.push({ op: 'circle', id: env.aux('o'), center: i, tangent_to: d });
    return { steps, say: `Đã vẽ đường tròn nội tiếp tứ giác ${ord.join('')}, tâm ${i}` };
  }

  // --- các nút cần một đường đang chọn
  const info = sc.info;
  if (!info) return null;
  if (key === 'tangent') {
    const tp = tangentPoints(P[0], info);
    const r = nameOf();
    if (!tp || !r) return null;
    const [t1, t2] = one(2, ['T', "T'"]);
    steps.push({ op: 'tangent_point', id: t1, from: pts[0], circle: r, near: at(tp[0]) });
    steps.push({ op: 'tangent_point', id: t2, from: pts[0], circle: r, near: at(tp[1]), not: t1 });
    steps.push({ op: 'segment', of: [pts[0], t1] });
    steps.push({ op: 'segment', of: [pts[0], t2] });
    return { steps, say: `Đã kẻ hai tiếp tuyến từ ${pts[0]}, tiếp điểm ${t1} và ${t2}` };
  }
  const side = sc.tri || info.pts || [];
  // Trung tuyến / phân giác / trung trực cần biết HAI đầu của cạnh; đường không ghi bằng hai điểm thì không làm được.
  if (['median', 'perp_bisector', 'bisector', 'altitude'].includes(key) && side.length !== 2) return null;
  if (key === 'median') {
    const m = midOf(side, steps);
    steps.push({ op: 'segment', of: [pts[0], m] });
    if (!hasHalves(solved, side, m)) steps.push({ op: 'equal_marks', of: [[side[0], m], [m, side[1]]], count: 1 });
    return { steps, say: `Đã vẽ trung tuyến ${pts[0]}${m}` };
  }
  if (key === 'perp_bisector') {
    const t = env.aux('t'), q = env.aux('q');
    const m = midOf(side, steps);
    const mid = { x: (pointAt(solved, side[0]).x + pointAt(solved, side[1]).x) / 2,
      y: (pointAt(solved, side[0]).y + pointAt(solved, side[1]).y) / 2 };
    const u = norm(sub(pointAt(solved, side[1]), pointAt(solved, side[0])));
    steps.push({ op: 'perp_bisector', id: t, of: [side[0], side[1]] });
    // Điểm phụ ẩn trên trung trực: chỉ để đặt kí hiệu góc vuông, tự chạy theo khi kéo hình.
    steps.push({ op: 'on', id: q, of: t, near: at({ x: mid.x - u.y * 0.2 * s, y: mid.y + u.x * 0.2 * s }), hidden: true });
    steps.push({ op: 'right_angle', of: [side[1], m, q] });
    if (!hasHalves(solved, side, m)) steps.push({ op: 'equal_marks', of: [[side[0], m], [m, side[1]]], count: 1 });
    return { steps, say: `Đã vẽ trung trực của ${side.join('')}, cắt tại trung điểm ${m}` };
  }
  const r = nameOf();
  if (!r) return null;
  if (key === 'parallel') {
    steps.push({ op: 'parallel', id: env.aux('s'), through: pts[0], to: r });
    return { steps, say: `Đã vẽ đường thẳng qua ${pts[0]} song song với ${side.join('') || 'đường đã chọn'}` };
  }
  if (key === 'bisector') {
    const [d] = one(1, ['D', 'K']);
    const b = env.aux('b');
    const A = pointAt(solved, side[0]), B = pointAt(solved, side[1]);
    const la = dist(P[0], A), lb = dist(P[0], B), k = la / (la + lb || 1);
    steps.push({ op: 'angle_bisector', id: b, of: [side[0], pts[0], side[1]], hidden: true });
    steps.push({ op: 'intersect', id: d, of: [b, r], near: at({ x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k }) });
    steps.push({ op: 'segment', of: [pts[0], d] });
    steps.push({ op: 'angle_mark', of: [side[0], pts[0], d], arcs: 1 });
    steps.push({ op: 'angle_mark', of: [d, pts[0], side[1]], arcs: 1 });
    return { steps, say: `Đã vẽ phân giác góc ${side[0]}${pts[0]}${side[1]}, cắt ${side.join('')} tại ${d}` };
  }
  if (key === 'perp' || key === 'altitude') {
    if (sc.gap <= 0.01 * s) { // điểm nằm trên đường: chỉ kẻ đường vuông góc tại đó
      steps.push({ op: 'perpendicular', id: env.aux('p'), through: pts[0], to: r });
      return { steps, say: `Đã kẻ đường vuông góc tại ${pts[0]}` };
    }
    const [h] = one(1, ['H']);
    const foot = footOn(P[0], info);
    steps.push({ op: 'perpendicular', id: env.aux('p'), through: pts[0], to: r, hidden: true });
    steps.push({ op: 'foot', id: h, from: pts[0], to: r });
    steps.push({ op: 'segment', of: [pts[0], h] });
    // Kí hiệu góc vuông cần một điểm nữa trên đường gốc: lấy đầu xa chân đường vuông góc hơn.
    const ends = (info.pts || []).filter((n) => n !== h);
    if (ends.length) {
      const far = ends.reduce((m, n) => (dist(pointAt(solved, n), foot) > dist(pointAt(solved, m), foot) ? n : m));
      if (dist(pointAt(solved, far), foot) > 0.05 * s) steps.push({ op: 'right_angle', of: [pts[0], h, far] });
    }
    return { steps, say: key === 'altitude' ? `Đã vẽ đường cao ${pts[0]}${h}` : `Đã kẻ ${pts[0]}${h} vuông góc với ${side.join('') || 'đường đã chọn'}` };
  }
  return null;
}
