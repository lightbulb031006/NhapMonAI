// Dụng cụ vẽ ảo (thước thẳng, compa, ê ke, thước đo góc) chạy trong lúc phát lại từng bước dựng.
// Chuyển từ HinhHocTHCS (tác giả cho phép): hình dụng cụ `rulerSvg`/`ekeSvg`/`protSvg`/compa và cách
// đặt dụng cụ của khối "dungjs" (rulerAt, eset/ekeFit, protPlace, mở compa, giao hai cung).
// Họ vẽ bằng SVG + hàng đợi hành động; ở đây tính TƯ THẾ dụng cụ theo một tiến độ p (0→1) của bước
// đang phát lại, rồi vẽ bằng canvas (Path2D dựng sẵn và nhớ lại theo kích thước).
//
// Phần tính toán ở nửa trên của file là thuần (không phụ thuộc DOM) và có test trong tests/js/tools2d.test.mjs.
// Nửa dưới chỉ nhận `ctx` của canvas để vẽ, không đọc DOM.

export const PX_CM = 40; // 40 px = 1 cm (cùng quy ước với figure view.k)
export const ENTER = 0.16; // phần đầu mỗi bước: dụng cụ trượt tới chỗ cần đặt
export const DRAW_END = 0.82; // nét vẽ xong (trùng mốc của drawFigure), sau đó dụng cụ rời đi
const SLIDE = 0.3; // trong mỗi chặng (bước có nhiều chặng): phần đầu dành cho việc trượt dụng cụ

export const smooth = (t) => t * t * (3 - 2 * t); // ease-in-out, giống drawFigure
export const nA = (a) => { let v = a % (2 * Math.PI); if (v <= -Math.PI) v += 2 * Math.PI; if (v > Math.PI) v -= 2 * Math.PI; return v; };
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const angOf = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const pol = (c, r, a) => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const lerp = (a, b, t) => a + (b - a) * t;
const lerpP = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const lerpA = (a, b, t) => a + nA(b - a) * t; // quay theo đường ngắn nhất

// ---------------------------------------------------------------- ánh xạ bước dựng → dụng cụ
// (theo yêu cầu: đoạn/đường/cạnh đa giác → thước; đường tròn → compa; midpoint → compa rồi thước;
//  foot/perpendicular → ê ke; parallel → ê ke + thước; angle_bisector → compa; rotate → thước đo góc)
export const TOOL_OF_OP = {
  segment: 'ruler', polygon: 'ruler', line: 'ruler', ray: 'ruler', tangent: 'ruler', on: 'ruler', ratio: 'ruler',
  circle: 'compass', arc: 'compass', midpoint: 'compass', perp_bisector: 'compass', angle_bisector: 'compass',
  foot: 'eke', perpendicular: 'eke', parallel: 'eke',
  rotate: 'prot', angle_ray: 'prot', angle_point: 'prot',
};
export const toolOfOp = (op) => TOOL_OF_OP[op] || null;

// Bước "cầm lái" của một bước hiển thị: bước nào quyết định dụng cụ nào được dùng.
const DRIVER_ORDER = ['foot', 'midpoint', 'rotate', 'angle_ray', 'angle_point', 'circle', 'arc', 'perpendicular', 'parallel',
  'perp_bisector', 'angle_bisector', 'line', 'segment', 'polygon', 'tangent', 'ratio', 'on'];
export function driverStep(raw) {
  for (const op of DRIVER_ORDER) {
    const s = (raw || []).find((x) => x && x.op === op);
    if (s) return s;
  }
  return null;
}

// ---------------------------------------------------------------- tư thế từng dụng cụ
// Thước: gốc là vạch 0, mép vẽ là cạnh y = 0 trong hệ của thước, thân thước nằm về phía y > 0.
export const rulerLen = (d) => Math.max(200, Math.min(1000, (Math.ceil(d / PX_CM - 1e-6) + 1) * PX_CM));

/**
 * Đặt thước dọc đoạn a→b: vạch 0 ở a, mép vẽ trùng đoạn thẳng, bút chì chạy a→b.
 * Thân thước che một bên nên chọn bên ít đi qua các điểm trong `avoid` nhất (`pose.flip`: thân ở phía kia,
 * chữ số vẫn xuôi để giáo viên đọc được).
 */
export function rulerPose(a, b, avoid = []) {
  const ang = angOf(a, b);
  const L = rulerLen(dist(a, b) + 0.6 * PX_CM);
  const start = pol(a, -0.35 * PX_CM, ang); // chừa một đoạn trước vạch 0 cho dễ kẻ
  let best = null;
  for (const flip of [false, true]) {
    const s = flip ? -1 : 1;
    const n = { x: -Math.sin(ang) * s, y: Math.cos(ang) * s }; // thân thước về phía này
    let bad = 0;
    for (const w of avoid) {
      const t = (w.x - start.x) * Math.cos(ang) + (w.y - start.y) * Math.sin(ang);
      const h = (w.x - start.x) * n.x + (w.y - start.y) * n.y;
      if (t < -30 || t > L + 30 || h <= 2) continue;
      if (h < 50) bad += 1; // bị thân thước che hẳn
      else if (h < 170) bad += 0.2; // nằm cùng phía, nên tránh nếu được
    }
    if (!best || bad < best.bad) best = { bad, pose: { kind: 'ruler', x: start.x, y: start.y, a: ang, L, flip }, from: a, to: b };
  }
  return best;
}

/** Ê ke: đỉnh góc vuông ở V, một cạnh góc vuông theo `dirBase`, cạnh kia theo `dirPerp`. */
export function ekePose(V, dirBase, dirPerp, lenBase = 170, lenPerp = 120) {
  const diff = nA(dirPerp - dirBase);
  const la = Math.max(80, lenBase), lb = Math.max(70, lenPerp);
  // Trong hệ của ê ke: cạnh la theo trục x, cạnh lb theo trục y (lệch +90°).
  if (diff >= 0) return { kind: 'eke', x: V.x, y: V.y, a: dirBase, la, lb };
  return { kind: 'eke', x: V.x, y: V.y, a: dirPerp, la: lb, lb: la };
}

/** Compa: kim ở `center`, chân bút cách kim `r`, đang ở góc `phi`. */
export const compassPose = (center, r, phi) => ({ kind: 'compass', x: center.x, y: center.y, r: Math.max(6, r), phi });

/** Khớp nối hai chân compa (đỉnh compa) — tính như compSvg của HinhHocTHCS. */
export function compassHead(pose) {
  const pen = pol(pose, pose.r, pose.phi);
  const m = mid(pose, pen), legs = Math.max(140, pose.r / 2 + 70);
  const h = Math.sqrt(Math.max(1, legs * legs - (pose.r * pose.r) / 4));
  let nx = -(pen.y - pose.y) / pose.r, ny = (pen.x - pose.x) / pose.r;
  if (ny > 0) { nx = -nx; ny = -ny; } // đỉnh compa luôn hướng lên
  return { pen, head: { x: m.x + nx * h, y: m.y + ny * h }, legs };
}

export const PROT_R = 118; // bán kính thước đo góc (px)
/**
 * Thước đo góc cho một phép quay `delta` radian (dương = ngược chiều kim đồng hồ theo toán học,
 * trên bảng y hướng xuống nên ảnh nằm ở góc `zero - delta`).
 * Góc âm thì phải đặt ngược thước và đọc ở hàng số phía trong (180° − |góc|), như HinhHocTHCS làm.
 */
export function protractorPlan(center, zeroDir, delta) {
  const flip = delta < 0;
  const a = flip ? zeroDir + Math.PI : zeroDir;
  const degrees = Math.abs(delta) * 180 / Math.PI;
  return {
    pose: { kind: 'prot', x: center.x, y: center.y, a, R: PROT_R },
    read: flip ? 180 - degrees : degrees, // số đọc trên thước
    inner: flip, // đọc hàng số phía trong
    markAngle: zeroDir - delta, // hướng (trên bảng) của vạch cần đánh dấu
  };
}

// ---------------------------------------------------------------- lập kế hoạch cho một bước hiển thị
const segOf = (prims) => { const p = (prims || []).find((x) => x && x.seg); return p ? p.seg : null; };
const circOf = (prims) => { const p = (prims || []).find((x) => x && x.circle); return p ? p.circle : null; };
const dirOfSeg = (seg) => (seg ? angOf(seg[0], seg[1]) : null);

// Giao của hai đường thẳng (mỗi đường cho bởi hai điểm); song song → null.
export function lineX(p1, p2, q1, q2) {
  const r = { x: p2.x - p1.x, y: p2.y - p1.y }, s = { x: q2.x - q1.x, y: q2.y - q1.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((q1.x - p1.x) * s.y - (q1.y - p1.y) * s.x) / den;
  return { x: p1.x + r.x * t, y: p1.y + r.y * t };
}

const linePhase = (pose, from, to, w = 1) => ({ pose, pen: { kind: 'line', from, to }, w });
const arcPhase = (center, r, a0, a1, w = 1) => ({ pose: compassPose(center, r, a0), pen: { kind: 'arc', c: center, r, a0, a1 }, w });

function rulerPhase(a, b, avoid, w = 1) {
  const r = rulerPose(a, b, avoid);
  return linePhase(r.pose, r.from, r.to, w);
}

// Hai cung compa cùng bán kính r quanh A và B (cách dựng trung trực / trung điểm).
function twoArcs(A, B, r) {
  const d = dist(A, B), u = angOf(A, B);
  const th = Math.acos(Math.min(0.99, d / 2 / r)) + 0.3;
  return [arcPhase(A, r, u - th, u + th), arcPhase(B, r, u + Math.PI + th, u + Math.PI - th)];
}

/**
 * Kế hoạch dụng cụ cho MỘT bước hiển thị (`group` do replay.displaySteps trả về).
 * `g` cung cấp hình học đã giải, theo toạ độ bảng: { point(id), prims(ref), avoid }.
 * Trả `{ tool, phases: [...] }` hoặc null nếu bước này không cần dụng cụ (kí hiệu, điểm tự do…).
 */
export function planStep(group, g) {
  if (!group || !g) return null;
  const s = driverStep(group.raw);
  if (!s) return null;
  const tool = toolOfOp(s.op);
  if (!tool) return null;
  const avoid = g.avoid || [];
  const P = (ref) => g.point(ref);
  const prims = (ref) => g.prims(ref) || [];
  const seg = (ref) => segOf(prims(ref));
  const own = prims(s);
  const mk = (phases) => (phases.length ? { tool, op: s.op, phases } : null);

  switch (s.op) {
    case 'circle': {
      const c = circOf(own);
      if (!c) return null;
      return mk([arcPhase(c.c, c.r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI)]);
    }
    case 'arc': {
      // Cung dựng hình: compa quay đúng phần cung (góc trên bảng, đã sắp a0 < a1).
      const p = (own || []).find((x) => x && x.circle && x.arc);
      if (!p) return null;
      return mk([arcPhase(p.circle.c, p.circle.r, p.arc[0], p.arc[1])]);
    }
    case 'angle_ray':
    case 'angle_point': {
      // Thước đo góc tâm ở đỉnh, vạch 0 theo tia đỉnh → from, đánh dấu số đo rồi kẻ bằng thước.
      const V = P(s.vertex), F = P(s.from);
      if (!V || !F) return null;
      const sgn = s.dir === -1 || s.dir === 'cw' ? -1 : 1;
      const plan = protractorPlan(V, angOf(V, F), sgn * (Number(s.angle) || 0) * Math.PI / 180);
      const end = s.op === 'angle_point' ? P(s.id) : (segOf(own) || [])[1];
      if (!end) return null;
      return mk([
        { pose: plan.pose, pen: null, mark: { at: pol(V, Math.min(PROT_R - 18, dist(V, end)), plan.markAngle), read: plan.read, inner: plan.inner }, w: 1.2 },
        rulerPhase(V, end, avoid, 0.8),
      ]);
    }
    case 'midpoint':
    case 'perp_bisector': {
      const [a, b] = (s.of || []).map(P);
      if (!a || !b) return null;
      const d = dist(a, b);
      if (!(d > 4)) return null;
      const r = 0.68 * d, u = angOf(a, b), h = Math.sqrt(Math.max(1, r * r - d * d / 4));
      const m = mid(a, b), e1 = pol(m, h + 0.4 * PX_CM, u - Math.PI / 2), e2 = pol(m, h + 0.4 * PX_CM, u + Math.PI / 2);
      return mk([...twoArcs(a, b, r), rulerPhase(e1, e2, avoid)]);
    }
    case 'angle_bisector': {
      const [a, v, c] = (s.of || []).map(P);
      if (!a || !v || !c) return null;
      const ua = angOf(v, a), uc = angOf(v, c);
      const rr = Math.min(3 * PX_CM, 0.7 * dist(v, a), 0.7 * dist(v, c));
      if (!(rr > 8)) return null;
      const p1 = pol(v, rr, ua), p2 = pol(v, rr, uc);
      const r2 = 0.75 * dist(p1, p2) + 0.4 * PX_CM;
      const um = ua + nA(uc - ua) / 2, X = pol(v, rr + 0.5 * r2, um);
      const phases = [arcPhase(v, rr, ua, uc), arcPhase(p1, r2, angOf(p1, X) + 1, angOf(p1, X) - 1),
        arcPhase(p2, r2, angOf(p2, X) - 1, angOf(p2, X) + 1)];
      const ray = seg(s) || seg(s.id);
      phases.push(rulerPhase(v, ray ? ray[1] : X, avoid));
      return mk(phases);
    }
    case 'foot': {
      const F = P(s.id), A = P(s.from), base = seg(s.to);
      if (!F || !A || !base) return null;
      const dBase = dirOfSeg(base), dPerp = angOf(F, A);
      const start = pol(F, 2.4 * PX_CM, dBase); // ê ke xuất hiện lệch sang một bên rồi trượt về chân đường vuông góc
      return mk([
        { pose: ekePose(start, dBase, dPerp, Math.max(130, dist(F, A)), Math.max(110, dist(F, A))), pen: null, w: 0.55 },
        linePhase(ekePose(F, dBase, dPerp, Math.max(130, dist(F, A) + 30), Math.max(110, dist(F, A) + 20)), F, A, 1.45),
      ]);
    }
    case 'perpendicular': {
      const own2 = segOf(own), base = seg(s.to);
      if (!own2 || !base) return null;
      const V = lineX(own2[0], own2[1], base[0], base[1]) || mid(own2[0], own2[1]);
      const dBase = dirOfSeg(base);
      const through = P(s.through);
      const dPerp = through && dist(through, V) > 4 ? angOf(V, through) : dirOfSeg(own2);
      const far = pol(V, Math.max(dist(V, own2[0]), dist(V, own2[1])), dPerp);
      const start = pol(V, 2.4 * PX_CM, dBase);
      return mk([
        { pose: ekePose(start, dBase, dPerp), pen: null, w: 0.55 },
        linePhase(ekePose(V, dBase, dPerp, 170, Math.max(120, dist(V, far))), V, far, 1.45),
      ]);
    }
    case 'parallel': {
      const own2 = segOf(own), base = seg(s.to), through = P(s.through);
      if (!own2 || !base || !through) return null;
      const dBase = dirOfSeg(base);
      const F = { // chân đường vuông góc hạ từ `through` xuống đường gốc
        x: base[0].x + Math.cos(dBase) * ((through.x - base[0].x) * Math.cos(dBase) + (through.y - base[0].y) * Math.sin(dBase)),
        y: base[0].y + Math.sin(dBase) * ((through.x - base[0].x) * Math.cos(dBase) + (through.y - base[0].y) * Math.sin(dBase)),
      };
      const dPerp = dist(F, through) > 4 ? angOf(F, through) : dBase + Math.PI / 2;
      // Ê ke dựng đường vuông góc phụ, rồi trượt dọc nó: cạnh góc vuông kia chính là đường song song.
      return mk([
        { pose: ekePose(F, dBase, dPerp, 170, Math.max(120, dist(F, through) + 30)), pen: null, w: 0.6 },
        { pose: ekePose(through, dPerp + Math.PI, dBase, Math.max(120, dist(F, through) + 30), 170), pen: null, w: 0.5 },
        rulerPhase(own2[0], own2[1], avoid, 1.3),
      ]);
    }
    case 'rotate': {
      const V = P(s.around), A = P(s.of), B = P(s.id);
      if (!V || !A || !B) return null;
      const plan = protractorPlan(V, angOf(V, A), (Number(s.angle) || 0) * Math.PI / 180);
      return mk([
        { pose: plan.pose, pen: null, mark: { at: pol(V, Math.min(PROT_R - 18, dist(V, B)), plan.markAngle), read: plan.read, inner: plan.inner }, w: 1.2 },
        rulerPhase(V, B, avoid, 0.8),
      ]);
    }
    default: {
      // Thước cho mọi nét thẳng còn lại (đoạn, đường thẳng, tia, tiếp tuyến, từng cạnh đa giác).
      // Bước hiển thị gồm nhiều đoạn (vd. "Nối AB, AC") thì kẻ lần lượt từng đoạn.
      const owners = s.op === 'segment' ? group.raw.filter((x) => x && x.op === 'segment') : [s];
      const segs = owners.flatMap((o) => prims(o)).filter((p) => p.seg).map((p) => p.seg);
      if (!segs.length) return null;
      return mk(segs.map(([a, b]) => rulerPhase(a, b, avoid, 1 / segs.length)));
    }
  }
}

// ---------------------------------------------------------------- tư thế theo tiến độ
function poseLerp(from, to, t) {
  if (!from || from.kind !== to.kind) return to;
  const out = { ...to, x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) };
  if ('a' in to) out.a = lerpA(from.a ?? to.a, to.a, t);
  if ('phi' in to) out.phi = lerpA(from.phi ?? to.phi, to.phi, t);
  if ('r' in to) out.r = lerp(from.r ?? to.r, to.r, t);
  return out;
}
// Chỗ đứng ban đầu: dụng cụ trượt vào từ phía dưới (như lerpPose của HinhHocTHCS: lệch ~150 px).
const offPose = (pose) => ({ ...pose, x: pose.x - 60, y: pose.y + 150 });

/**
 * Tư thế dụng cụ (và vị trí bút chì) tại tiến độ `p` của bước đang phát lại.
 * `prev` là tư thế ở khung trước (để dụng cụ trượt mượt giữa các bước). Trả null nếu không vẽ gì.
 */
export function frameAt(plan, p, prev) {
  if (!plan || !plan.phases.length) return null;
  const alpha = p >= 1 ? 0 : p > DRAW_END ? 1 - (p - DRAW_END) / (1 - DRAW_END) : Math.min(1, p / (ENTER * 0.6));
  if (alpha <= 0) return null;
  const d = Math.min(1, p / DRAW_END);
  const total = plan.phases.reduce((t, f) => t + f.w, 0);
  let acc = 0, i = 0, u = 0;
  for (; i < plan.phases.length; i++) {
    const w = plan.phases[i].w / total;
    if (d <= acc + w || i === plan.phases.length - 1) { u = w > 0 ? Math.min(1, (d - acc) / w) : 1; break; }
    acc += w;
  }
  const ph = plan.phases[i];
  const slide = i === 0 ? ENTER / Math.max(ENTER, plan.phases[0].w / total) : SLIDE;
  const sliding = u < slide;
  const v = sliding ? smooth(u / slide) : 1; // phần trượt
  const w2 = sliding ? 0 : (u - slide) / (1 - slide); // phần vẽ
  const base = i === 0 ? (prev && prev.kind === ph.pose.kind ? prev : offPose(ph.pose)) : plan.phases[i - 1].pose;
  let pose = sliding ? poseLerp(base, ph.pose, v) : { ...ph.pose };
  let pen = null;
  const traces = [];
  for (let j = 0; j < i; j++) { const q = plan.phases[j].pen; if (q && q.kind === 'arc') traces.push({ ...q, t: 1 }); }
  if (!sliding && ph.pen) {
    if (ph.pen.kind === 'line') {
      // Bút chì chạy dọc mép thước theo cùng nhịp với nét đang được vẽ trong drawFigure.
      const t = plan.phases.length === 1 ? smooth(d) : smooth(w2);
      pen = lerpP(ph.pen.from, ph.pen.to, t);
    } else {
      const t = plan.phases.length === 1 ? smooth(d) : smooth(w2);
      const a = lerp(ph.pen.a0, ph.pen.a1, t);
      pose = { ...pose, phi: a };
      pen = pol(ph.pen.c, ph.pen.r, a);
      traces.push({ ...ph.pen, t });
    }
  }
  return { tool: plan.tool, pose, pen, traces, mark: ph.mark || null, alpha, phase: i };
}

// ---------------------------------------------------------------- vẽ lên canvas
const PATHS = new Map(); // nhớ lại Path2D theo kích thước để không dựng lại mỗi khung
function cached(key, build) {
  let p = PATHS.get(key);
  if (!p) { p = build(); PATHS.set(key, p); }
  return p;
}
const hasPath2D = () => typeof Path2D !== 'undefined';

function rulerPaths(L) {
  return cached(`r${L}`, () => {
    const body = new Path2D(), ticks = new Path2D();
    body.rect(0, 0, L, 46);
    for (let i = 0; i <= L / 4; i++) {
      const m = i % 10 === 0 ? 16 : i % 5 === 0 ? 11 : 6;
      ticks.moveTo(i * 4, 0); ticks.lineTo(i * 4, m);
    }
    return { body, ticks };
  });
}
function ekePaths(la, lb) {
  return cached(`e${la}|${lb}`, () => {
    const body = new Path2D(), ticks = new Path2D();
    body.moveTo(0, 0); body.lineTo(la, 0); body.lineTo(0, lb); body.closePath();
    ticks.moveTo(16, 0); ticks.lineTo(16, 16); ticks.lineTo(0, 16); // ô vuông báo góc vuông
    for (let i = 1; i <= la / 4; i++) { const m = i % 10 === 0 ? 14 : i % 5 === 0 ? 10 : 5; ticks.moveTo(i * 4, 0); ticks.lineTo(i * 4, m); }
    for (let i = 1; i <= lb / 4; i++) { const m = i % 10 === 0 ? 14 : i % 5 === 0 ? 10 : 5; ticks.moveTo(0, i * 4); ticks.lineTo(m, i * 4); }
    return { body, ticks };
  });
}
function protPaths(R) {
  return cached(`p${R}`, () => {
    const body = new Path2D(), ticks = new Path2D();
    body.moveTo(R, 0); body.arc(0, 0, R, 0, Math.PI, true); body.closePath();
    for (let dg = 0; dg <= 180; dg += 1) {
      const t = dg * Math.PI / 180, l = dg % 10 === 0 ? 16 : dg % 5 === 0 ? 11 : 6;
      const c = Math.cos(t), s = -Math.sin(t);
      ticks.moveTo(R * c, R * s); ticks.lineTo((R - l) * c, (R - l) * s);
    }
    return { body, ticks };
  });
}

const FONT = '600 11px system-ui, sans-serif';
/** Vẽ lớp phủ dụng cụ. `fr` là kết quả của frameAt. Không đọc/ghi gì ngoài `ctx`. */
export function drawTools(ctx, fr) {
  if (!fr || !hasPath2D()) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, fr.alpha));
  ctx.lineJoin = 'round';
  for (const tr of fr.traces || []) drawTrace(ctx, tr);
  if (fr.tool === 'ruler') drawRuler(ctx, fr.pose);
  else if (fr.tool === 'eke') drawEke(ctx, fr.pose);
  else if (fr.tool === 'prot') drawProt(ctx, fr.pose, fr.mark);
  else if (fr.tool === 'compass') drawCompass(ctx, fr.pose);
  if (fr.mark) drawMark(ctx, fr.mark);
  if (fr.pen && fr.tool !== 'compass') drawPencil(ctx, fr.pen);
  ctx.restore();
}

function drawTrace(ctx, tr) {
  ctx.save();
  ctx.strokeStyle = 'rgba(134,142,150,.85)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([]);
  ctx.beginPath();
  const a = lerp(tr.a0, tr.a1, tr.t);
  ctx.arc(tr.c.x, tr.c.y, tr.r, tr.a0, a, tr.a1 < tr.a0);
  ctx.stroke();
  ctx.restore();
}

function drawRuler(ctx, pose) {
  const L = Math.round(pose.L), { body, ticks } = rulerPaths(L), s = pose.flip ? -1 : 1;
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.a);
  ctx.save();
  ctx.scale(1, s); // lật thân thước sang bên kia mép vẽ
  ctx.fillStyle = 'rgba(244,214,117,.85)';
  ctx.strokeStyle = '#8a6d10';
  ctx.lineWidth = 1;
  ctx.fill(body); ctx.stroke(body);
  ctx.strokeStyle = '#5b4508';
  ctx.lineWidth = 0.9;
  ctx.stroke(ticks);
  ctx.restore();
  ctx.fillStyle = '#5b4508'; // chữ số vẽ ngoài phép lật để không bị soi gương
  ctx.font = FONT;
  ctx.textAlign = 'center';
  for (let i = 10; i < L / 4; i += 10) ctx.fillText(String(i / 10), i * 4, s > 0 ? 30 : -22);
  ctx.textAlign = 'left';
  ctx.fillText('cm', 3, s > 0 ? 43 : -35);
  ctx.restore();
}

function drawEke(ctx, pose) {
  const la = Math.round(pose.la), lb = Math.round(pose.lb), { body, ticks } = ekePaths(la, lb);
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.a);
  ctx.fillStyle = 'rgba(127,214,176,.5)';
  ctx.strokeStyle = '#1f7a5a';
  ctx.lineWidth = 1.5;
  ctx.fill(body); ctx.stroke(body);
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = '#14513b';
  ctx.stroke(ticks);
  ctx.restore();
}

function drawProt(ctx, pose, mark) {
  const R = Math.round(pose.R), { body, ticks } = protPaths(R);
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.a);
  ctx.fillStyle = 'rgba(156,201,238,.45)';
  ctx.strokeStyle = '#2c5d8a';
  ctx.lineWidth = 1.1;
  ctx.fill(body); ctx.stroke(body);
  ctx.lineWidth = 0.8;
  ctx.stroke(ticks);
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let dg = 0; dg <= 180; dg += 10) {
    const t = dg * Math.PI / 180, c = Math.cos(t), s = -Math.sin(t);
    ctx.save();
    ctx.translate((R - 27) * c, (R - 27) * s);
    ctx.rotate(-pose.a);
    ctx.fillStyle = mark && !mark.inner && Math.abs(dg - mark.read) < 0.6 ? '#c2255c' : '#2c5d8a';
    ctx.fillText(String(dg), 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate((R - 44) * c, (R - 44) * s);
    ctx.rotate(-pose.a);
    ctx.fillStyle = mark && mark.inner && Math.abs(180 - dg - (180 - mark.read)) < 0.6 ? '#c2255c' : '#7a93aa';
    ctx.font = '600 9px system-ui, sans-serif';
    ctx.fillText(String(180 - dg), 0, 0);
    ctx.restore();
    ctx.font = FONT;
  }
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, 2 * Math.PI);
  ctx.fillStyle = '#2c5d8a';
  ctx.fill();
  ctx.restore();
}

function drawMark(ctx, mark) {
  ctx.save();
  ctx.strokeStyle = '#e8590c';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(mark.at.x, mark.at.y, 11, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

// Compa kim loại giản lược: hai chân từ khớp nối xuống kim và ngòi chì, đầu có núm vặn.
function drawCompass(ctx, pose) {
  const { pen, head } = compassHead(pose);
  ctx.save();
  ctx.lineCap = 'round';
  const leg = (to, w, col) => {
    ctx.beginPath();
    ctx.moveTo(head.x, head.y); ctx.lineTo(to.x, to.y);
    ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke();
  };
  leg(pose, 7, 'rgba(0,0,0,.14)');
  leg(pen, 7, 'rgba(0,0,0,.14)');
  leg(pose, 4.6, '#aeb5bf');
  leg(pen, 4.6, '#aeb5bf');
  leg(pose, 1.6, 'rgba(255,255,255,.75)');
  leg(pen, 1.6, 'rgba(255,255,255,.75)');
  // ngòi chì và đầu kim
  ctx.beginPath(); ctx.arc(pen.x, pen.y, 3.2, 0, 2 * Math.PI); ctx.fillStyle = '#2b2b2f'; ctx.fill();
  ctx.beginPath(); ctx.arc(pose.x, pose.y, 2.6, 0, 2 * Math.PI); ctx.fillStyle = '#d6336c'; ctx.fill();
  // khớp nối
  ctx.beginPath(); ctx.arc(head.x, head.y, 9, 0, 2 * Math.PI);
  ctx.fillStyle = '#dfe3e9'; ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = '#59606a'; ctx.stroke();
  ctx.restore();
}

function drawPencil(ctx, at) {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(28 * Math.PI / 180);
  ctx.beginPath(); // ngòi
  ctx.moveTo(0, 0); ctx.lineTo(-4, -14); ctx.lineTo(4, -14); ctx.closePath();
  ctx.fillStyle = '#e8c79b'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-1.5, -5); ctx.lineTo(1.5, -5); ctx.closePath();
  ctx.fillStyle = '#333'; ctx.fill();
  ctx.fillStyle = '#f2b705';
  ctx.strokeStyle = '#8a6d10';
  ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.rect(-4, -58, 8, 44); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f08a8a';
  ctx.beginPath(); ctx.rect(-4, -62, 8, 4); ctx.fill(); ctx.stroke();
  ctx.restore();
}
