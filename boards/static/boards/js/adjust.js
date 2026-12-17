// Chỉnh hình dựng theo số: gõ độ dài một đoạn (cm) hoặc số đo một góc (°) → dời đúng MỘT điểm "ít neo nhất"
// cho khớp số đo, phần còn lại của hình giữ nguyên (các điểm phụ thuộc tự chạy theo quan hệ dựng).
// Chuyển từ HinhHocTHCS (tác giả cho phép): ý tưởng ô nhập độ dài / số đo góc và "mức neo" của điểm
// (segSetLen, angSetDeg, ptAnchor). Ở đây làm lại trên các bước của construct.js: dời điểm = sửa `at`
// (điểm tự do) hoặc `near` (điểm di động trên đường) rồi giải lại cả hình.
// Thuần (không phụ thuộc DOM), có test trong tests/js/adjust.test.mjs.
import { solveFigure } from './construct.js';
import { DEG, dist, dot, norm, sub } from './geom.js';
import { parseVN } from './vnum.js';

const clone = (steps) => JSON.parse(JSON.stringify(steps));
const nA = (a) => { let v = a % (2 * Math.PI); if (v <= -Math.PI) v += 2 * Math.PI; if (v > Math.PI) v -= 2 * Math.PI; return v; };

/**
 * Mức neo của điểm `id` (càng cao càng khó dời):
 * 3 = điểm phụ thuộc (trung điểm, giao điểm, chân đường vuông góc…) — KHÔNG dời;
 * 2 = điểm di động trên một đường (`on`); 1 = điểm tự do nối từ hai đường trở lên; 0 = điểm tự do (nhiều nhất một đường).
 * `lines` = số đường đi qua điểm (cạnh đa giác, đoạn, đường thẳng, đường tròn) — dùng để xếp các điểm cùng mức.
 */
export function anchorInfo(steps, id) {
  const s = (steps || []).find((x) => x && x.id === id);
  if (!s) return { level: 3, lines: 0, step: null };
  if (s.op !== 'point' && s.op !== 'on') return { level: 3, lines: 0, step: s };
  const nb = new Set();
  let circles = 0;
  for (const t of steps) {
    if (!t) continue;
    const list = Array.isArray(t.of) ? t.of : [];
    if (t.op === 'polygon' && list.includes(id)) {
      const n = list.length;
      list.forEach((v, i) => { if (v === id) { nb.add(list[(i + 1) % n]); nb.add(list[(i + n - 1) % n]); } });
    } else if (t.op === 'segment' && list.includes(id)) {
      list.forEach((v) => { if (v !== id) nb.add(v); });
    } else if (t.op === 'line' && Array.isArray(t.through) && t.through.includes(id)) {
      t.through.forEach((v) => { if (v !== id) nb.add(v); });
    } else if ((t.op === 'circle' || t.op === 'arc')
      && (t.center === id || t.through === id || (Array.isArray(t.through) && t.through.includes(id)))) {
      circles += 1;
    }
  }
  nb.delete(id);
  const lines = nb.size + circles;
  return { level: s.op === 'on' ? 2 : lines >= 2 ? 1 : 0, lines, step: s };
}

const pointOf = (solved, id) => {
  const g = solved.objs.get(id);
  return g && g.kind === 'point' ? g : null;
};
/** Độ dài đoạn AB (đơn vị của hình = cm). NaN nếu thiếu điểm. */
export function measureLength(solved, pair) {
  const a = pointOf(solved, pair[0]), b = pointOf(solved, pair[1]);
  return a && b ? dist(a, b) : NaN;
}
/** Số đo góc PVQ (độ, 0–180). NaN nếu thiếu điểm hoặc cạnh suy biến. */
export function measureAngle(solved, [p, v, q]) {
  const P = pointOf(solved, p), V = pointOf(solved, v), Q = pointOf(solved, q);
  if (!P || !V || !Q) return NaN;
  const u = sub(P, V), w = sub(Q, V), lu = Math.hypot(u.x, u.y), lw = Math.hypot(w.x, w.y);
  if (lu < 1e-12 || lw < 1e-12) return NaN;
  return Math.acos(Math.max(-1, Math.min(1, dot(u, w) / (lu * lw)))) / DEG;
}

// Họ vị trí MỘT tham số cho điểm sẽ dời: đặt tham số t → sửa bước của điểm đó (trong bản sao W).
function family(st, kind, S0, ref) {
  const M0 = pointOf(S0, st.id);
  if (!M0) return null;
  if (st.op === 'point') {
    if (kind === 'len') {
      // Dời theo tia từ đầu cố định qua điểm đang dời: hình giữ hướng, chỉ dài / ngắn lại.
      const d0 = dist(ref.F0, M0);
      const u = d0 < 1e-9 ? { x: 1, y: 0 } : norm(sub(M0, ref.F0));
      return {
        set: (t) => { st.at = [ref.F0.x + u.x * t, ref.F0.y + u.y * t]; },
        guess: ref.target, t0: d0, lo: 1e-6, hi: Math.max(d0, ref.target) * 4 + 1,
      };
    }
    // Góc: xoay cạnh chứa điểm này quanh đỉnh, giữ nguyên độ dài cạnh, giữ chiều của góc.
    const r = dist(ref.V0, M0);
    if (r < 1e-9) return null;
    const p0 = Math.atan2(M0.y - ref.V0.y, M0.x - ref.V0.x);
    const aF = Math.atan2(ref.F0.y - ref.V0.y, ref.F0.x - ref.V0.x);
    const sg = nA(p0 - aF) < 0 ? -1 : 1;
    return {
      set: (t) => { st.at = [ref.V0.x + r * Math.cos(t), ref.V0.y + r * Math.sin(t)]; },
      guess: aF + sg * ref.target * DEG, t0: p0, lo: p0 - Math.PI, hi: p0 + Math.PI,
    };
  }
  // Điểm di động trên đường: chỉ chạy dọc đường đó (đường không phụ thuộc điểm này nên giữ cố định).
  const cv = S0.objs.get(st.of);
  if (!cv) return null;
  if (cv.kind === 'line') {
    const t0 = dot(sub(M0, cv.p), cv.d);
    const seg = cv.show === 'segment' || cv.step?.show === 'segment';
    let lo, hi;
    if (seg) {
      const ta = dot(sub(cv.a, cv.p), cv.d), tb = dot(sub(cv.b, cv.p), cv.d);
      lo = Math.min(ta, tb); hi = Math.max(ta, tb);
    } else {
      const R = 4 * (ref.size || 1) + 2 * (kind === 'len' ? ref.target : 0) + 2;
      lo = t0 - R; hi = t0 + R;
    }
    return { set: (t) => { st.near = [cv.p.x + cv.d.x * t, cv.p.y + cv.d.y * t]; }, t0, lo, hi };
  }
  if (cv.kind === 'circle') {
    const t0 = Math.atan2(M0.y - cv.c.y, M0.x - cv.c.x);
    return {
      set: (t) => { st.near = [cv.c.x + cv.r * Math.cos(t), cv.c.y + cv.r * Math.sin(t)]; },
      t0, lo: t0 - Math.PI, hi: t0 + Math.PI,
    };
  }
  return null;
}

// Tìm t để g(t) = 0: thử ngay giá trị đoán; không được thì quét miền, lấy khoảng đổi dấu gần chỗ cũ nhất rồi chia đôi.
function solve1D(fam, g, tol) {
  if (fam.guess !== undefined) {
    fam.set(fam.guess);
    const v = g();
    if (Math.abs(v) < tol) return true;
  }
  const N = 240, ts = [], vs = [];
  for (let i = 0; i <= N; i++) {
    const t = fam.lo + (fam.hi - fam.lo) * (i / N);
    fam.set(t);
    ts.push(t);
    vs.push(g());
  }
  const near = fam.guess !== undefined ? fam.guess : fam.t0;
  const cands = [];
  for (let i = 0; i < N; i++) {
    const a = vs[i], b = vs[i + 1];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (a === 0) cands.push([ts[i], ts[i]]);
    else if (a * b < 0) cands.push([ts[i], ts[i + 1]]);
  }
  cands.sort((p, q) => Math.abs((p[0] + p[1]) / 2 - near) - Math.abs((q[0] + q[1]) / 2 - near));
  for (const [x0, x1] of cands) {
    let lo = x0, hi = x1;
    fam.set(lo);
    let flo = g();
    for (let k = 0; k < 80 && hi - lo > 1e-14 * Math.max(1, Math.abs(lo)); k++) {
      const m = (lo + hi) / 2;
      fam.set(m);
      const fm = g();
      if (!Number.isFinite(fm)) break;
      if (fm === 0 || (fm < 0) === (flo < 0)) { lo = m; flo = fm; } else hi = m;
    }
    fam.set((lo + hi) / 2);
    if (Math.abs(g()) < tol) return true;
  }
  return false;
}

const labelOf = (steps, id) => {
  const s = steps.find((x) => x && x.id === id);
  return s ? (s.label ?? s.id) : id;
};

// Phần chung của setLength / setAngle: xếp ứng viên theo mức neo rồi thử dời từng điểm.
function adjust(steps, kind, ends, target, measure, ref0) {
  const S0 = solveFigure(steps);
  const cur = measure(S0);
  if (!Number.isFinite(cur)) return { error: 'Chưa đo được phần này trên hình.' };
  const tol = kind === 'len' ? 1e-7 * Math.max(1, target) : 1e-6;
  if (Math.abs(cur - target) < tol) return { steps, same: true };
  const xs = [...S0.objs.values()].filter((o) => o.kind === 'point');
  const size = xs.length ? Math.max(Math.max(...xs.map((p) => p.x)) - Math.min(...xs.map((p) => p.x)),
    Math.max(...xs.map((p) => p.y)) - Math.min(...xs.map((p) => p.y)), 1) : 1;
  const baseErr = S0.errors.length;
  // ends = [[điểm có thể dời, điểm còn lại / đầu cố định, ưu tiên]...]; cùng mức neo thì ưu tiên số nhỏ.
  const cands = ends.map(([id, other, pref]) => ({ id, other, pref, ...anchorInfo(steps, id) }))
    .filter((c) => c.level < 3)
    .sort((a, b) => a.level - b.level || a.lines - b.lines || a.pref - b.pref);
  if (!cands.length) return { error: 'locked' };
  for (const c of cands) {
    const W = clone(steps);
    const st = W.find((x) => x && x.id === c.id);
    const F0 = pointOf(S0, c.other);
    if (!st || !F0) continue;
    const fam = family(st, kind, S0, { ...ref0(S0), F0, target, size });
    if (!fam) continue;
    const g = () => {
      const S = solveFigure(W);
      if (S.errors.length > baseErr) return NaN;
      return measure(S) - target;
    };
    if (solve1D(fam, g, tol)) return { steps: W, moved: c.id, fixed: c.other };
  }
  return { error: 'unreachable' };
}

/**
 * Đặt độ dài đoạn `pair` = `cm`. Trả { steps (bản sao đã sửa), moved, fixed } | { steps, same: true } | { error }.
 * Không sửa mảng `steps` đưa vào.
 */
export function setLength(steps, pair, cm) {
  const [a, b] = pair || [];
  if (!(cm > 0) || !Number.isFinite(cm)) return { error: 'Độ dài phải là số lớn hơn 0.' };
  const res = adjust(steps, 'len', [[b, a, 0], [a, b, 1]], cm, (S) => measureLength(S, [a, b]), () => ({}));
  if (res.error === 'locked') {
    return { error: `Không chỉnh được: ${labelOf(steps, a)} và ${labelOf(steps, b)} đều là điểm dựng từ điểm khác (không dời trực tiếp được).` };
  }
  if (res.error === 'unreachable') {
    return { error: `Không đạt được ${labelOf(steps, a)}${labelOf(steps, b)} = ${String(+cm.toFixed(2)).replace('.', ',')} cm khi chỉ dời một đầu mút (hình đang bị ràng buộc).` };
  }
  return res;
}

/**
 * Đặt số đo góc PVQ (đỉnh V) = `deg` (0° < deg < 180°): xoay một cạnh quanh đỉnh (điểm tự do) hoặc trượt điểm
 * di động trên đường của nó. Cạnh nào "neo" hơn thì giữ.
 */
export function setAngle(steps, ang, deg) {
  const [p, v, q] = ang || [];
  if (!(deg > 0 && deg < 180) || !Number.isFinite(deg)) return { error: 'Số đo góc phải lớn hơn 0° và nhỏ hơn 180°.' };
  const res = adjust(steps, 'ang', [[q, p, 0], [p, q, 1]], deg, (S) => measureAngle(S, [p, v, q]),
    (S) => ({ V0: pointOf(S, v) }));
  const name = `${labelOf(steps, p)}${labelOf(steps, v)}${labelOf(steps, q)}`;
  if (res.error === 'locked') {
    return { error: `Không chỉnh được góc ${name}: ${labelOf(steps, p)} và ${labelOf(steps, q)} đều là điểm dựng từ điểm khác.` };
  }
  if (res.error === 'unreachable') {
    return { error: `Không đạt được góc ${name} = ${String(+deg.toFixed(2)).replace('.', ',')}° khi chỉ dời một cạnh (hình đang bị ràng buộc).` };
  }
  return res;
}

/** Đọc số giáo viên gõ theo quy tắc chung vnum.js (dấu phẩy/chấm thập phân, dấu trừ Unicode "−"); sai → NaN. */
export function parseNumber(text) {
  const v = parseVN(text);
  return v === null ? NaN : v;
}
