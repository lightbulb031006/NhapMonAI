// Tô màu miền của hình dựng: tìm miền kín nhỏ nhất bao quanh chỗ chạm.
// Ý tưởng từ HinhHocTHCS (tác giả cho phép): họ "loang" màu theo điểm ảnh; ở đây làm theo HÌNH HỌC — tìm chu trình
// nhỏ nhất của các đoạn bao quanh điểm chạm (hoặc cả hình tròn), lưu thành danh sách tên điểm để màu chạy theo
// khi kéo điểm. Thuần (không phụ thuộc DOM), toạ độ toán học (y hướng lên); test trong tests/js/regions.test.mjs.
//
// scene = {
//   segs:    [{ a:{x,y}, b:{x,y}, ref }]   — mọi nét thẳng đang hiện (đoạn, cạnh đa giác, đường thẳng đã cắt khung)
//   circles: [{ id, c:{x,y}, r }]          — đường tròn đang hiện
//   points:  [{ id, x, y }]                — điểm có tên (để gọi tên đỉnh của miền)
// }

const cross = (a, b) => a.x * b.y - a.y * b.x;
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Diện tích có dấu (y hướng lên: dương = ngược chiều kim đồng hồ). */
export function ringArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) s += cross(pts[i], pts[(i + 1) % pts.length]);
  return s / 2;
}
export function insideRing(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function distToSeg(p, a, b) {
  const ab = sub(b, a), l2 = ab.x * ab.x + ab.y * ab.y;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / l2)) : 0;
  return Math.hypot(p.x - a.x - ab.x * t, p.y - a.y - ab.y * t);
}
const distToRing = (p, pts) => {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) d = Math.min(d, distToSeg(p, pts[i], pts[(i + 1) % pts.length]));
  return d;
};

function sceneSize(scene) {
  const xs = [], ys = [];
  for (const s of scene.segs || []) { xs.push(s.a.x, s.b.x); ys.push(s.a.y, s.b.y); }
  for (const c of scene.circles || []) { xs.push(c.c.x - c.r, c.c.x + c.r); ys.push(c.c.y - c.r, c.c.y + c.r); }
  if (!xs.length) return 1;
  return Math.max(1, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
}

/**
 * Đồ thị phẳng từ các nét thẳng: cắt nhau ở đâu thì tách ở đó. Trả { verts, edges, adj, comp }.
 * verts[i] = { x, y, segs: Set chỉ số nét đi qua }. Bỏ dần các đỉnh treo (bậc ≤ 1) nếu prune = true.
 */
export function planarGraph(segs, eps, { prune = true, extraCuts = null } = {}) {
  const verts = [];
  const vertexAt = (p, si) => {
    for (let i = 0; i < verts.length; i++) {
      if (Math.abs(verts[i].x - p.x) < eps && Math.abs(verts[i].y - p.y) < eps) { verts[i].segs.add(si); return i; }
    }
    verts.push({ x: p.x, y: p.y, segs: new Set([si]) });
    return verts.length - 1;
  };
  const cuts = segs.map(() => [0, 1]);
  for (let i = 0; i < segs.length; i++) {
    const A = segs[i], r = sub(A.b, A.a), lr = Math.hypot(r.x, r.y);
    if (lr < eps) continue;
    for (let j = i + 1; j < segs.length; j++) {
      const B = segs[j], s = sub(B.b, B.a), ls = Math.hypot(s.x, s.y);
      if (ls < eps) continue;
      const den = cross(r, s), qp = sub(B.a, A.a);
      if (Math.abs(den) < 1e-12 * lr * ls) {
        // Song song: chỉ xét khi trùng đường (hai nét chồng lên nhau) — đầu mút nét này nằm trên nét kia.
        if (Math.abs(cross(qp, r)) / lr > eps) continue;
        const onA = (p) => ((p.x - A.a.x) * r.x + (p.y - A.a.y) * r.y) / (lr * lr);
        const onB = (p) => ((p.x - B.a.x) * s.x + (p.y - B.a.y) * s.y) / (ls * ls);
        for (const p of [B.a, B.b]) { const t = onA(p); if (t > -eps / lr && t < 1 + eps / lr) cuts[i].push(Math.max(0, Math.min(1, t))); }
        for (const p of [A.a, A.b]) { const t = onB(p); if (t > -eps / ls && t < 1 + eps / ls) cuts[j].push(Math.max(0, Math.min(1, t))); }
        continue;
      }
      const t = cross(qp, s) / den, u = cross(qp, r) / den;
      const ta = eps / lr, tb = eps / ls;
      if (t < -ta || t > 1 + ta || u < -tb || u > 1 + tb) continue;
      cuts[i].push(Math.max(0, Math.min(1, t)));
      cuts[j].push(Math.max(0, Math.min(1, u)));
    }
    if (extraCuts) for (const t of extraCuts(i)) cuts[i].push(t);
  }
  const edgeKeys = new Set(), edges = [];
  segs.forEach((S, si) => {
    const ts = [...new Set(cuts[si])].sort((a, b) => a - b);
    let prev = null;
    for (const t of ts) {
      const v = vertexAt({ x: S.a.x + (S.b.x - S.a.x) * t, y: S.a.y + (S.b.y - S.a.y) * t }, si);
      if (prev !== null && prev !== v) {
        const k = prev < v ? `${prev}-${v}` : `${v}-${prev}`;
        if (!edgeKeys.has(k)) { edgeKeys.add(k); edges.push([prev, v]); }
      }
      prev = v;
    }
  });
  let alive = edges;
  if (prune) {
    for (let changed = true; changed;) {
      changed = false;
      const deg = new Array(verts.length).fill(0);
      for (const [a, b] of alive) { deg[a]++; deg[b]++; }
      const next = alive.filter(([a, b]) => deg[a] > 1 && deg[b] > 1);
      if (next.length !== alive.length) { alive = next; changed = true; }
    }
  }
  const adj = verts.map(() => []);
  for (const [a, b] of alive) { adj[a].push(b); adj[b].push(a); }
  for (let i = 0; i < adj.length; i++) {
    const v = verts[i];
    adj[i].sort((p, q) => Math.atan2(verts[p].y - v.y, verts[p].x - v.x) - Math.atan2(verts[q].y - v.y, verts[q].x - v.x));
  }
  // Thành phần liên thông (để biết miền nào là "lỗ" thuộc hình khác nằm bên trong).
  const comp = new Array(verts.length).fill(-1);
  let nc = 0;
  for (let i = 0; i < verts.length; i++) {
    if (comp[i] >= 0 || !adj[i].length) continue;
    const st = [i];
    comp[i] = nc;
    while (st.length) { const u = st.pop(); for (const w of adj[u]) if (comp[w] < 0) { comp[w] = nc; st.push(w); } }
    nc++;
  }
  return { verts, edges: alive, adj, comp };
}

/** Mọi mặt bị chặn của đồ thị phẳng (chu trình ngược chiều kim đồng hồ, diện tích dương). */
export function boundedFaces(G, eps = 1e-9) {
  const { verts, adj } = G;
  const seen = new Set(), faces = [];
  for (let u = 0; u < verts.length; u++) {
    for (const v of adj[u]) {
      if (seen.has(`${u}>${v}`)) continue;
      const ring = [];
      let a = u, b = v, guard = 0;
      while (!seen.has(`${a}>${b}`) && guard++ < 10000) {
        seen.add(`${a}>${b}`);
        ring.push(a);
        // Mặt nằm bên trái cạnh a→b: tại b rẽ sang cạnh kề ngay theo chiều kim đồng hồ tính từ cạnh b→a.
        const nb = adj[b], i = nb.indexOf(a);
        const c = nb[(i - 1 + nb.length) % nb.length];
        a = b; b = c;
      }
      const pts = ring.map((k) => verts[k]);
      const area = ringArea(pts);
      if (ring.length >= 3 && area > eps) faces.push({ ring, pts, area, comp: G.comp[ring[0]] });
    }
  }
  return faces;
}

// Đường tròn cắt qua phần trong của một đa giác? (lấy mẫu trên đường tròn: có chỗ trong, có chỗ ngoài → cắt)
function circleVsRing(c, pts, eps) {
  let inn = 0, out = 0;
  for (let k = 0; k < 96; k++) {
    const t = (k / 96) * 2 * Math.PI, q = { x: c.c.x + c.r * Math.cos(t), y: c.c.y + c.r * Math.sin(t) };
    if (distToRing(q, pts) < 4 * eps) continue;
    if (insideRing(q, pts)) inn++; else out++;
  }
  return inn && out ? 'cross' : inn ? 'inside' : 'outside';
}

// Giữ các "lỗ" lớn nhất (lỗ nằm trong lỗ khác thì không phải lỗ của miền đang tô).
function maximal(holes) {
  const inHole = (h, H) => (H.kind === 'circle'
    ? (h.kind === 'circle' ? dist(h.c, H.c) + h.r <= H.r + 1e-9 : h.pts.every((q) => dist(q, H.c) <= H.r + 1e-9))
    : (h.kind === 'circle' ? insideRing(h.c, H.pts) && distToRing(h.c, H.pts) >= h.r - 1e-9 : h.pts.every((q) => insideRing(q, H.pts) || distToRing(q, H.pts) < 1e-9)));
  return holes.filter((h) => !holes.some((H) => H !== h && H.area > h.area && inHole(h, H)));
}

/**
 * Miền kín nhỏ nhất chứa điểm p. Trả:
 *  { kind:'poly', ring:[{x,y,id?,segs:[…]}], area, holes:[…] }  — đa giác (đỉnh theo chiều ngược kim đồng hồ)
 *  { kind:'circle', id, area, holes:[…] }                        — cả hình tròn
 *  { error:'open' }  — chỗ chạm không nằm trong miền kín nào
 *  { error:'mixed' } — miền có cung tròn cắt qua (nửa hình tròn, hình viên phân…): chưa tô được
 * holes: các hình khác nằm hẳn bên trong miền (tô chừa ra): { kind:'poly', ring } | { kind:'circle', id }.
 */
export function findRegion(scene, p) {
  const size = sceneSize(scene);
  const eps = 1e-7 * size;
  const segs = scene.segs || [], circles = (scene.circles || []).filter((c) => c.r > eps);
  const G = planarGraph(segs, eps);
  const faces = boundedFaces(G, eps * eps);
  const cands = [];
  for (const f of faces) if (insideRing(p, f.pts) && distToRing(p, f.pts) > eps) cands.push({ kind: 'poly', ...f });
  for (const c of circles) if (dist(p, c.c) < c.r - eps) cands.push({ kind: 'circle', ...c, area: Math.PI * c.r * c.r });
  if (!cands.length) return { error: 'open' };
  cands.sort((a, b) => a.area - b.area);
  const R = cands[0];
  const named = scene.points || [];
  const tolName = 1e-5 * size;
  const nameAt = (q) => {
    let best = null;
    for (const n of named) { const d = Math.hypot(n.x - q.x, n.y - q.y); if (d < tolName && (!best || d < best.d)) best = { d, id: n.id }; }
    return best ? best.id : null;
  };
  const ringOut = (f) => f.ring.map((k) => {
    const v = G.verts[k];
    const out = { x: v.x, y: v.y, segs: [...v.segs] };
    const id = nameAt(v);
    if (id) out.id = id;
    return out;
  });
  const holes = [];
  if (R.kind === 'poly') {
    for (const c of circles) {
      const rel = circleVsRing(c, R.pts, eps);
      if (rel === 'cross') return { error: 'mixed' };
      if (rel === 'inside' && dist(p, c.c) >= c.r) holes.push({ kind: 'circle', id: c.id, c: c.c, r: c.r, area: Math.PI * c.r * c.r });
    }
    for (const f of faces) {
      if (f.comp === R.comp || f.area >= R.area || insideRing(p, f.pts)) continue;
      if (f.pts.every((q) => insideRing(q, R.pts) || distToRing(q, R.pts) < 4 * eps)) holes.push({ kind: 'poly', ...f });
    }
  } else {
    for (const c of circles) {
      if (c === R || c.id === R.id) continue;
      const d = dist(c.c, R.c);
      if (d + c.r <= R.r + eps) { if (dist(p, c.c) >= c.r) holes.push({ kind: 'circle', id: c.id, c: c.c, r: c.r, area: Math.PI * c.r * c.r }); continue; }
      if (d < R.r + c.r - eps && d > Math.abs(R.r - c.r) + eps) return { error: 'mixed' }; // hai đường tròn cắt nhau
    }
    // Nét thẳng chia hình tròn ra (dây cung, hai bán kính, tam giác nội tiếp…) → miền không còn là cả hình tròn.
    // Xét đồ thị của các đoạn (không bỏ đỉnh treo) cắt thêm tại chỗ gặp đường tròn; chỉ giữ phần nằm trong hình tròn:
    // một mảnh nối được HAI điểm khác nhau trên đường tròn là đã chia hình tròn.
    const onC = (q) => Math.abs(dist(q, R.c) - R.r) < 1e3 * eps;
    const cutsAt = (i) => {
      const S = segs[i], d = sub(S.b, S.a), f = sub(S.a, R.c);
      const A = d.x * d.x + d.y * d.y, B = 2 * (f.x * d.x + f.y * d.y), C = f.x * f.x + f.y * f.y - R.r * R.r;
      const disc = B * B - 4 * A * C;
      if (!(A > 0) || disc < 0) return [];
      const s = Math.sqrt(disc);
      return [(-B - s) / (2 * A), (-B + s) / (2 * A)].filter((t) => t > 0 && t < 1);
    };
    const H = planarGraph(segs, eps, { prune: false, extraCuts: cutsAt });
    const inside = H.edges.filter(([a, b]) => {
      const m = { x: (H.verts[a].x + H.verts[b].x) / 2, y: (H.verts[a].y + H.verts[b].y) / 2 };
      return dist(m, R.c) < R.r - eps;
    });
    const par = H.verts.map((_, i) => i);
    const find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
    for (const [a, b] of inside) par[find(a)] = find(b);
    const touch = new Map();
    for (const [a, b] of inside) {
      for (const v of [a, b]) {
        if (!onC(H.verts[v])) continue;
        const r = find(v);
        if (!touch.has(r)) touch.set(r, []);
        const list = touch.get(r);
        if (!list.some((q) => dist(q, H.verts[v]) < 1e3 * eps)) list.push(H.verts[v]);
      }
    }
    for (const list of touch.values()) if (list.length >= 2) return { error: 'mixed' };
    for (const f of faces) {
      if (insideRing(p, f.pts)) continue;
      if (f.pts.every((q) => dist(q, R.c) <= R.r + 4 * eps)) holes.push({ kind: 'poly', ...f });
    }
  }
  const keep = maximal(holes).map((h) => (h.kind === 'circle' ? { kind: 'circle', id: h.id } : { kind: 'poly', ring: ringOut(h) }));
  if (R.kind === 'poly') return { kind: 'poly', ring: ringOut(R), area: R.area, holes: keep };
  return { kind: 'circle', id: R.id, area: R.area, holes: keep };
}

/** Điểm p có nằm trong miền đã tô không (đa giác / hình tròn, trừ các lỗ). shape = { ring:[{x,y}] } | { c, r }. */
export function inFill(p, shape, holes = []) {
  const inShape = (s) => (s.ring ? insideRing(p, s.ring) : dist(p, s.c) < s.r);
  return inShape(shape) && !holes.some(inShape);
}
