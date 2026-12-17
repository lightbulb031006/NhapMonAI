// Nhận dạng nét vẽ tay thành hình cơ bản (đoạn thẳng, gấp khúc, đa giác, elip/đường tròn)
// và nhận dạng nhóm nét thành khối 3D. Chạy hoàn toàn ở trình duyệt, không cần AI.
import {
  DEG, angleAt, bbox, centroid, dist, distToSegment, norm, pathLength, rdp, resample, rotate,
} from './geom.js';

const MIN_SIZE = 16;

function fitEllipse(pts) {
  const c = centroid(pts);
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of pts) {
    const dx = p.x - c.x, dy = p.y - c.y;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  const rot = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const uv = pts.map((p) => rotate({ x: p.x - c.x, y: p.y - c.y }, -rot));
  const us = uv.map((q) => q.x), vs = uv.map((q) => q.y);
  const umin = Math.min(...us), umax = Math.max(...us), vmin = Math.min(...vs), vmax = Math.max(...vs);
  const uc = (umin + umax) / 2, vc = (vmin + vmax) / 2;
  const a = Math.max((umax - umin) / 2, 1), b = Math.max((vmax - vmin) / 2, 1);
  let err = 0;
  for (const q of uv) err += Math.abs(Math.hypot((q.x - uc) / a, (q.y - vc) / b) - 1);
  const center = rotate({ x: uc, y: vc }, rot);
  return { cx: c.x + center.x, cy: c.y + center.y, rx: a, ry: b, rot, err: err / uv.length };
}

// Gộp đỉnh quá gần nhau và bỏ đỉnh gần như thẳng hàng.
function cleanupVertices(verts, closed, diag) {
  const v = verts.slice();
  for (let guard = 0; guard < 64; guard++) {
    const n = v.length;
    if (n <= (closed ? 3 : 2)) break;
    let changed = false;
    for (let i = 0; i < (closed ? n : n - 1) && !changed; i++) {
      const j = (i + 1) % n;
      if (dist(v[i], v[j]) >= 0.1 * diag) continue;
      let merged = { x: (v[i].x + v[j].x) / 2, y: (v[i].y + v[j].y) / 2 };
      if (!closed && i === 0) merged = v[0];
      else if (!closed && j === n - 1) merged = v[n - 1];
      if (j === 0) { v[0] = merged; v.splice(i, 1); } else v.splice(i, 2, merged);
      changed = true;
    }
    for (let i = closed ? 0 : 1; i < (closed ? v.length : v.length - 1) && !changed; i++) {
      const m = v.length;
      if (angleAt(v[(i - 1 + m) % m], v[i], v[(i + 1) % m]) > 155 * DEG) { v.splice(i, 1); changed = true; }
    }
    if (!changed) break;
  }
  return v;
}

function polylineError(pts, verts, closed) {
  let err = 0;
  for (const p of pts) {
    let best = Infinity;
    const m = closed ? verts.length : verts.length - 1;
    for (let i = 0; i < m; i++) best = Math.min(best, distToSegment(p, verts[i], verts[(i + 1) % verts.length]));
    err += best;
  }
  return err / pts.length;
}

function polygonFromClosed(pts, diag) {
  const c = centroid(pts);
  let far = 0;
  pts.forEach((p, i) => { if (dist(p, c) > dist(pts[far], c)) far = i; });
  const ring = pts.slice(far).concat(pts.slice(0, far));
  ring.push(ring[0]);
  const idx = rdp(ring, 0.045 * diag);
  idx.pop();
  const verts = cleanupVertices(idx.map((i) => ring[i]), true, diag);
  return { verts, err: verts.length >= 3 ? polylineError(ring, verts, true) / diag : 1 };
}

// Cắt phần vẽ lố ở cuối nét khép kín.
function trimOvershoot(pts) {
  const start = Math.floor(pts.length * 0.7);
  let best = pts.length - 1;
  for (let i = start; i < pts.length; i++) if (dist(pts[i], pts[0]) < dist(pts[best], pts[0])) best = i;
  return pts.slice(0, best + 1);
}

export function recognizeStroke(raw) {
  const box = bbox(raw);
  if (raw.length < 2 || box.diag < MIN_SIZE) return { type: 'ink', tiny: true };
  const L = pathLength(raw);
  let pts = resample(raw, Math.max(1.5, box.diag / 64));
  if (pts.length < 4) pts = raw.map((p) => ({ x: p.x, y: p.y }));
  const gap = dist(pts[0], pts[pts.length - 1]);
  // Khép kín nếu phần cuối nét quay về gần điểm đầu (kể cả khi vẽ lố qua điểm đầu).
  let closeGap = gap;
  for (let i = Math.floor(pts.length * 0.7); i < pts.length; i++) closeGap = Math.min(closeGap, dist(pts[i], pts[0]));
  const closed = closeGap < Math.max(20, 0.2 * box.diag) && L > 1.9 * box.diag;

  if (closed) {
    pts = trimOvershoot(pts);
    const e = fitEllipse(pts);
    const poly = polygonFromClosed(pts, box.diag);
    const n = poly.verts.length;
    if (e.err < 0.075) return { type: 'ellipse', ...e };
    if (n >= 3 && n <= 6 && poly.err < 0.03) return { type: 'polygon', pts: poly.verts };
    if (e.err < 0.16) return { type: 'ellipse', ...e };
    if (n >= 3 && n <= 8 && poly.err < 0.05) return { type: 'polygon', pts: poly.verts };
    return { type: 'ink' };
  }

  const straight = gap / L;
  if (straight > 0.93) return { type: 'line', a: pts[0], b: pts[pts.length - 1] };
  const idx = rdp(pts, 0.04 * box.diag);
  const verts = cleanupVertices(idx.map((i) => pts[i]), false, box.diag);
  if (verts.length === 2) {
    const err = polylineError(pts, verts, false) / box.diag;
    return err < 0.04 ? { type: 'line', a: verts[0], b: verts[1] } : { type: 'ink' };
  }
  if (verts.length <= 6 && polylineError(pts, verts, false) / box.diag < 0.03) return { type: 'polyline', pts: verts };
  return { type: 'ink' };
}

// Đường gấp khúc thô của một nét (không giả định khép kín) — dùng để dựng khung khối
// khi giáo viên vẽ nhiều cạnh bằng một nét liền, ví dụ A → B → D → A → C → D.
export function strokePolyline(raw) {
  const box = bbox(raw);
  if (raw.length < 2 || box.diag < MIN_SIZE) return null;
  const pts = resample(raw, Math.max(1.5, box.diag / 80));
  if (pts.length < 2) return null;
  const idx = rdp(pts, Math.max(4, 0.03 * box.diag));
  const verts = cleanupVertices(idx.map((i) => pts[i]), false, box.diag);
  return polylineError(pts, verts, false) / box.diag < 0.04 ? verts : null;
}

// ---------- Đồ thị đỉnh–cạnh từ các đoạn thẳng ----------

export function segmentsOf(prim) {
  if (prim.type === 'line') return [[prim.a, prim.b, !!prim.dashed]];
  if (prim.type === 'polyline') return prim.pts.slice(1).map((p, i) => [prim.pts[i], p]);
  if (prim.type === 'polygon') return prim.pts.map((p, i) => [p, prim.pts[(i + 1) % prim.pts.length]]);
  return [];
}

export function buildGraph(segs, tol) {
  const verts = [];
  const vid = (p) => {
    for (let i = 0; i < verts.length; i++) {
      const v = verts[i];
      if (dist(v, p) < tol) {
        v.x = (v.x * v.n + p.x) / (v.n + 1);
        v.y = (v.y * v.n + p.y) / (v.n + 1);
        v.n++;
        return i;
      }
    }
    verts.push({ x: p.x, y: p.y, n: 1 });
    return verts.length - 1;
  };
  const edges = new Map();
  const dashed = new Set();
  for (const [a, b, d] of segs) {
    const i = vid(a), j = vid(b);
    if (i === j) continue;
    const key = i < j ? `${i}-${j}` : `${j}-${i}`;
    edges.set(key, [Math.min(i, j), Math.max(i, j)]);
    if (d) dashed.add(key);
  }
  return mergeClose({ verts, edges: [...edges.values()], dashed }, tol);
}

function mergeClose(g, tol) {
  const parent = g.verts.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < g.verts.length; i++) {
    for (let j = i + 1; j < g.verts.length; j++) if (dist(g.verts[i], g.verts[j]) < tol) parent[find(j)] = find(i);
  }
  const roots = [...new Set(g.verts.map((_, i) => find(i)))];
  const idx = new Map(roots.map((r, k) => [r, k]));
  const verts = roots.map((r) => {
    const members = g.verts.filter((_, i) => find(i) === r);
    return { x: members.reduce((a, v) => a + v.x, 0) / members.length, y: members.reduce((a, v) => a + v.y, 0) / members.length, n: members.length };
  });
  const edges = new Map();
  const dashed = new Set();
  for (const [i, j] of g.edges) {
    const a = idx.get(find(i)), b = idx.get(find(j));
    if (a === b) continue;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    const wasDashed = g.dashed.has(i < j ? `${i}-${j}` : `${j}-${i}`);
    if (!edges.has(key) || !wasDashed) dashed.delete(key);
    if (!edges.has(key) && wasDashed) dashed.add(key);
    edges.set(key, [Math.min(a, b), Math.max(a, b)]);
  }
  const deg = verts.map(() => 0);
  for (const [i, j] of edges.values()) { deg[i]++; deg[j]++; }
  return { verts, edges: [...edges.values()], deg, dashed };
}

// Nét đứt (cạnh khuất) thường vẽ hụt: nếu đầu nét rơi vào chỗ làm trùng một cạnh liền đã có,
// kéo nó theo hướng nét tới đỉnh hợp lý nhất phía trước.
function resolveDashedEnds(segs, box) {
  const tol = Math.max(14, 0.09 * box.diag);
  const solid = buildGraph(segs.filter((q) => !q[2]), tol);
  if (!solid.verts.length) return segs;
  const near = (p) => {
    let best = -1;
    solid.verts.forEach((v, i) => { if (dist(v, p) < tol && (best < 0 || dist(v, p) < dist(solid.verts[best], p))) best = i; });
    return best;
  };
  const hasEdge = (i, j) => solid.edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i));
  return segs.map((sg) => {
    if (!sg[2]) return sg;
    const out = [sg[0], sg[1], true];
    for (const k of [0, 1]) {
      const o = out[1 - k], e = out[k];
      const vo = near(o);
      if (vo < 0) continue;
      const ve = near(e);
      if (ve >= 0 && ve !== vo && !hasEdge(vo, ve)) { out[k] = solid.verts[ve]; continue; }
      const dir = norm({ x: e.x - o.x, y: e.y - o.y });
      let best = null;
      solid.verts.forEach((v, i) => {
        if (i === vo || hasEdge(vo, i) || dist(v, e) > 0.35 * box.diag) return;
        const d = norm({ x: v.x - o.x, y: v.y - o.y });
        const ang = Math.acos(Math.max(-1, Math.min(1, dir.x * d.x + dir.y * d.y)));
        if (ang < 25 * DEG && (!best || ang < best.ang)) best = { v, ang };
      });
      if (best) out[k] = best.v;
    }
    return out;
  });
}

function convexHull(points) {
  const p = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (const q of p.reverse()) { while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// Chuẩn hoá đồ thị phác thảo:
// - hai nét đứt gần thẳng hàng gặp nhau (cạnh khuất BD vẽ gấp qua H) → nối thẳng, H chỉ còn là chân đường phụ;
// - bỏ dần các đỉnh treo (bậc ≤ 1) như chân đường cao, nét thừa.
export function normalizeGraph(g) {
  const verts = g.verts.map((v) => ({ x: v.x, y: v.y }));
  const adj = verts.map(() => new Set());
  for (const [i, j] of g.edges) { adj[i].add(j); adj[j].add(i); }
  const key = (i, j) => (i < j ? `${i}-${j}` : `${j}-${i}`);
  const dashed = new Set(g.dashed || []);
  const alive = verts.map(() => true);
  let changed = true;
  while (changed) {
    changed = false;
    for (let v = 0; v < verts.length && !changed; v++) {
      if (!alive[v]) continue;
      const nb = [...adj[v]];
      for (let a = 0; a < nb.length && !changed; a++) {
        for (let b = a + 1; b < nb.length && !changed; b++) {
          const [p, q] = [nb[a], nb[b]];
          if (dashed.has(key(v, p)) && dashed.has(key(v, q)) && angleAt(verts[p], verts[v], verts[q]) > 145 * DEG) {
            adj[v].delete(p); adj[v].delete(q); adj[p].delete(v); adj[q].delete(v);
            adj[p].add(q); adj[q].add(p);
            dashed.add(key(p, q));
            changed = true;
          }
        }
      }
    }
    for (let v = 0; v < verts.length && !changed; v++) {
      if (alive[v] && adj[v].size <= 1) {
        for (const u of adj[v]) adj[u].delete(v);
        adj[v].clear();
        alive[v] = false;
        changed = true;
      }
    }
  }
  const map = new Map();
  const out = { verts: [], edges: [], deg: [] };
  verts.forEach((v, i) => { if (alive[i]) { map.set(i, out.verts.length); out.verts.push(v); } });
  verts.forEach((_, i) => { if (alive[i]) for (const j of adj[i]) if (j > i && alive[j]) out.edges.push([map.get(i), map.get(j)]); });
  out.deg = out.verts.map(() => 0);
  for (const [i, j] of out.edges) { out.deg[i]++; out.deg[j]++; }
  return out;
}

// Thứ tự đỉnh của nét phác khớp với thứ tự nhãn của khối (đỉnh, rồi đáy: trước-trái, trước-phải, sau…).
function pyramidOrder(g, kind) {
  const idx = g.verts.map((_, i) => i);
  const apex = kind === 'square_pyramid' && g.deg.some((d) => d === 4)
    ? g.deg.indexOf(4)
    : idx.reduce((m, i) => (g.verts[i].y < g.verts[m].y ? i : m), 0);
  const base = idx.filter((i) => i !== apex).sort((a, b) => g.verts[b].y - g.verts[a].y);
  const front = base.slice(0, 2).sort((a, b) => g.verts[a].x - g.verts[b].x);
  const back = base.slice(2).sort((a, b) => g.verts[b].x - g.verts[a].x);
  return [apex, ...front, ...back].map((i) => ({ x: g.verts[i].x, y: g.verts[i].y }));
}

const POLY_TABLE = [
  { V: 4, E: 6, kind: 'tri_pyramid', complete: true }, { V: 4, E: 5, kind: 'tri_pyramid' },
  { V: 5, E: 8, kind: 'square_pyramid', complete: true }, { V: 5, E: 7, kind: 'square_pyramid' },
  { V: 6, E: 9, kind: 'tri_prism', complete: true }, { V: 6, E: 8, kind: 'tri_prism' },
  { V: 8, E: 12, kind: 'cube', complete: true }, { V: 8, E: 11, kind: 'cube' }, { V: 8, E: 10, kind: 'cube' },
  { V: 7, E: 9, kind: 'cube' },
];

export const SOLID_ALTERNATIVES = {
  tri_pyramid: ['tri_pyramid', 'tetrahedron'],
  square_pyramid: ['square_pyramid', 'pyramid_frustum'],
  tri_prism: ['tri_prism'],
  cube: ['cube', 'box', 'pyramid_frustum'],
  box: ['box', 'cube'],
  cylinder: ['cylinder', 'frustum'],
  cone: ['cone', 'frustum'],
  frustum: ['frustum', 'cylinder', 'cone'],
  sphere: ['sphere'],
};

function detectPolyhedron(segs, box) {
  if (segs.length < 5) return null;
  const g = normalizeGraph(buildGraph(resolveDashedEnds(segs, box), Math.max(14, 0.09 * box.diag)));
  const row = POLY_TABLE.find((r) => r.V === g.verts.length && r.E === g.edges.length);
  if (!row || g.deg.some((d) => d < 1)) return null;
  // Hình vuông/chữ nhật kèm 2 đường chéo cũng có 4 đỉnh, 6 cạnh — đó là hình phẳng.
  if (row.V === 4) {
    const hull = convexHull(g.verts);
    if (hull.length === 4 && hull.every((p, i) => Math.abs(angleAt(hull[(i + 3) % 4], p, hull[(i + 1) % 4]) - 90 * DEG) < 15 * DEG)) return null;
  }
  let kind = row.kind;
  const ratio = box.w / Math.max(box.h, 1);
  if (kind === 'cube' && (ratio > 1.4 || ratio < 0.7)) kind = 'box';
  const sketch = kind.endsWith('pyramid') ? pyramidOrder(g, kind) : null;
  return { kind, ratio, complete: !!row.complete, sketch };
}

function majorEnds(e) {
  const major = e.rx >= e.ry ? { x: e.rx, y: 0 } : { x: 0, y: e.ry };
  const v = rotate(major, e.rot);
  return [{ x: e.cx - v.x, y: e.cy - v.y }, { x: e.cx + v.x, y: e.cy + v.y }];
}
const roundness = (e) => Math.min(e.rx, e.ry) / Math.max(e.rx, e.ry);
const width = (e) => 2 * Math.max(e.rx, e.ry);

function detectCurved(ells, segs, box) {
  if (ells.length >= 2) {
    const sorted = ells.slice().sort((a, b) => a.cy - b.cy);
    const top = sorted[0], bot = sorted[sorted.length - 1];
    const round = ells.find((e) => roundness(e) > 0.8);
    const flat = ells.find((e) => e !== round && roundness(e) < 0.7);
    if (round && flat && dist({ x: flat.cx, y: flat.cy }, { x: round.cx, y: round.cy }) < 0.4 * width(round)) {
      return { kind: 'sphere', ratio: 1 };
    }
    const sep = Math.abs(bot.cy - top.cy);
    if (sep > 0.4 * Math.min(width(top), width(bot))) {
      const wr = Math.min(width(top), width(bot)) / Math.max(width(top), width(bot));
      return { kind: wr > 0.72 ? 'cylinder' : 'frustum', ratio: sep / width(bot) };
    }
    return null;
  }
  const e = ells[0];
  if (roundness(e) > 0.8 || !segs.length) return null;
  const tol = Math.max(16, 0.12 * width(e));
  const ends = majorEnds(e);
  const others = [];
  for (const [a, b] of segs) {
    for (const end of ends) {
      if (dist(a, end) < tol) others.push(b);
      else if (dist(b, end) < tol) others.push(a);
    }
  }
  if (others.length < 2) return null;
  let spread = 0;
  for (const p of others) for (const q of others) spread = Math.max(spread, dist(p, q));
  const far = others.reduce((m, p) => Math.max(m, Math.abs(p.y - e.cy)), 0);
  if (far < 1.2 * Math.min(e.rx, e.ry)) return null;
  if (spread < 0.3 * width(e)) return { kind: 'cone', ratio: far / width(e), complete: true };
  if (spread > 0.75 * width(e)) return { kind: 'cylinder', ratio: far / width(e) };
  return { kind: 'frustum', ratio: far / width(e) };
}

// Các đoạn thẳng nối thành một vòng kín → đa giác (ví dụ tam giác vẽ bằng 3 nét).
function closedCycle(segs, box) {
  const g = buildGraph(segs, Math.max(14, 0.09 * box.diag));
  const n = g.verts.length;
  if (n < 3 || n > 6 || g.edges.length !== n || g.deg.some((d) => d !== 2)) return null;
  const adj = g.verts.map(() => []);
  for (const [i, j] of g.edges) { adj[i].push(j); adj[j].push(i); }
  const order = [0];
  let prev = -1, cur = 0;
  while (order.length < n) {
    const next = adj[cur].find((k) => k !== prev);
    if (next === undefined || next === 0) return null;
    order.push(next);
    prev = cur; cur = next;
  }
  return order.map((i) => ({ x: g.verts[i].x, y: g.verts[i].y }));
}

// Nối các gạch ngắn thẳng hàng (nét đứt = cạnh khuất) thành một đoạn thẳng.
export function mergeDashes(prims, diag) {
  const small = Math.max(60, 0.25 * diag);
  const ids = prims.map((_, i) => i).filter((i) => prims[i].type === 'line' && dist(prims[i].a, prims[i].b) < small);
  const parent = new Map(ids.map((i) => [i, i]));
  const find = (i) => (parent.get(i) === i ? i : find(parent.get(i)));
  const perpTol = Math.max(7, 0.035 * diag), gapTol = Math.max(45, 0.15 * diag);
  for (const i of ids) {
    for (const j of ids) {
      if (j <= i) continue;
      const A = prims[i], B = prims[j];
      const u = { x: A.b.x - A.a.x, y: A.b.y - A.a.y }, v = { x: B.b.x - B.a.x, y: B.b.y - B.a.y };
      const lu = Math.hypot(u.x, u.y) || 1, lv = Math.hypot(v.x, v.y) || 1;
      const sin = Math.abs(u.x * v.y - u.y * v.x) / (lu * lv);
      const mid = { x: (B.a.x + B.b.x) / 2, y: (B.a.y + B.b.y) / 2 };
      const perp = Math.abs((mid.x - A.a.x) * u.y - (mid.y - A.a.y) * u.x) / lu;
      const gap = Math.min(dist(A.a, B.a), dist(A.a, B.b), dist(A.b, B.a), dist(A.b, B.b));
      if (sin < Math.sin(18 * DEG) && perp < perpTol && gap < gapTol) parent.set(find(j), find(i));
    }
  }
  const groups = new Map();
  for (const i of ids) { const r = find(i); groups.set(r, [...(groups.get(r) || []), i]); }
  const used = new Set();
  const out = [];
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    members.forEach((i) => used.add(i));
    const pts = members.flatMap((i) => [prims[i].a, prims[i].b]);
    let a = pts[0], b = pts[1], best = 0;
    for (const p of pts) for (const q of pts) { const d = dist(p, q); if (d > best) { best = d; a = p; b = q; } }
    out.push({ type: 'line', a, b, dashed: true, members: members.map((i) => prims[i].index ?? i) });
  }
  prims.forEach((p, i) => { if (!used.has(i)) out.push({ ...p, index: p.index ?? i }); });
  return out;
}

// Làm sạch nét phác trước khi nhận dạng khối: bỏ chấm, nối nét đứt, bỏ ký hiệu nhỏ (góc vuông, gạch bằng nhau).
export function cleanSketch(prims, box, strokes) {
  const indexed = prims.map((p, i) => ({ ...p, index: i }));
  const merged = mergeDashes(indexed.filter((p) => !p.tiny), box.diag);
  const markSize = Math.max(26, 0.16 * box.diag);
  const size = (p) => (strokes ? bbox(strokes[p.index]).diag
    : p.type === 'line' ? dist(p.a, p.b) : p.type === 'ellipse' ? 2 * Math.max(p.rx, p.ry) : p.pts ? bbox(p.pts).diag : 0);
  const keep = [], notes = [];
  for (const p of merged) {
    if (p.dashed) keep.push(p);
    else if (p.type === 'ink' ? size(p) < 0.3 * box.diag : size(p) < markSize) notes.push(p.index);
    else keep.push(p);
  }
  keep.annotations = notes; // chữ cái, ký hiệu góc vuông, gạch bằng nhau…
  return keep;
}

/**
 * Nhận dạng một nhóm nét vẽ liên tiếp.
 * Trả về { kind: 'solid', solid, box, alternatives } hoặc { kind: 'shapes', items: [primitive...] }.
 */
export function recognizeGroup(strokes) {
  const prims = strokes.map(recognizeStroke);
  const all = strokes.flat();
  const box = bbox(all);
  const clean = cleanSketch(prims, box, strokes);
  const inkCount = clean.filter((p) => p.type === 'ink').length;
  const ells = clean.filter((p) => p.type === 'ellipse');
  // Khung khối: nét đứt đã nối + đường gấp khúc của từng nét (một nét có thể vẽ nhiều cạnh).
  const frame = clean.flatMap((p) => {
    if (p.dashed) return segmentsOf(p);
    if (p.type === 'ellipse' || p.type === 'ink') return [];
    const pl = strokePolyline(strokes[p.index]);
    return pl ? pl.slice(1).map((q, i) => [pl[i], q, false]) : segmentsOf(p);
  });
  const segs = clean.flatMap(segmentsOf);

  // Dò khối khi ít nét 'ink', HOẶC khi đã có đủ cạnh/elip (chữ nhãn A,B,C… không được tính là ink gây bỏ sót khối).
  if (clean.length >= 1 && (inkCount <= Math.floor(clean.length / 3) || frame.length >= 7 || ells.length >= 2)) {
    const solid = ells.length ? detectCurved(ells, segs, box) : detectPolyhedron(frame, box);
    if (solid) return { kind: 'solid', solid, box, alternatives: SOLID_ALTERNATIVES[solid.kind], annotations: clean.annotations };
    if (!ells.length && inkCount === 0 && prims.every((p) => p.type === 'line' || p.type === 'polyline')) {
      const cyc = closedCycle(segs, box);
      if (cyc) return { kind: 'shapes', items: [{ type: 'polygon', pts: cyc }] };
    }
  }
  return { kind: 'shapes', items: prims.map((p, i) => (p.type === 'ink' ? { type: 'ink', stroke: i } : p)) };
}
