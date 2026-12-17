// Nét dựng (cung compa, tia thước đo góc, đường ê ke mảnh, vòng tròn phụ, số đo chỉ dùng để dựng…) của hình `figure`.
// Hình dựng xong chỉ còn hình chính kiểu SGK (đỉnh có tên, cạnh, kí hiệu); nét dựng chỉ hiện khi phát lại từng bước
// (chưa tới bước cuối) hoặc khi giáo viên bật "Hiện nét dựng" (o.showAids, lưu theo từng hình).
// Thuần (không phụ thuộc DOM), có test trong tests/js/aids.test.mjs.

// Thao tác luôn là nét dựng: cung compa, tia vẽ bằng thước đo góc.
export const AID_OPS = new Set(['arc', 'angle_ray']);
// Bước "vẽ đường" có thể là nét dựng khi vẽ mảnh (đường ê ke, đường song song phụ, vòng tròn phụ…).
const CURVE_OPS = new Set(['line', 'parallel', 'perpendicular', 'perp_bisector', 'angle_bisector', 'tangent', 'circle',
  'arc', 'angle_ray']);

const staged = (s) => s.stage !== undefined && s.stage !== null && s.stage !== '';

/**
 * Các bước là nét dựng (Set các object bước). Thứ tự xét:
 * 1. `construction: true` / `false` ghi rõ trên bước (AI hoặc giáo viên đặt) — theo đúng cờ đó;
 * 2. không có cờ (dữ liệu cũ): `arc`, `angle_ray` luôn là nét dựng; đường / đường tròn nét mảnh (`thin`) là nét dựng,
 *    trừ khi nằm ở giai đoạn CUỐI của hình dựng theo giai đoạn (vd. đường chứa cạnh CD của "Tứ giác không lồi" là
 *    phần kết luận nên giữ).
 * Bước ẩn (`hidden`) không vẽ nên không tính.
 */
export function constructionSteps(steps) {
  const list = (steps || []).filter((s) => s && s.op && !s.hidden);
  const st = list.filter(staged);
  const last = st.length ? Math.max(...st.map((s) => Number(s.stage))) : null;
  const out = new Set();
  for (const s of list) {
    if (s.construction === true) { out.add(s); continue; }
    if (s.construction === false) continue;
    if (AID_OPS.has(s.op)) { out.add(s); continue; }
    if (s.thin && CURVE_OPS.has(s.op) && !(staged(s) && last !== null && Number(s.stage) === last)) out.add(s);
  }
  return out;
}

// Khoảng cách từ q tới đoạn ab.
function distSeg(q, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2));
  return Math.hypot(q.x - (a.x + t * dx), q.y - (a.y + t * dy));
}

/**
 * Số đo độ dài của đoạn AB có "bám" vào một nét đang vẽ không (A, B cùng nằm trên một đoạn / đường đang thấy —
 * kể cả phần của cạnh, vd. AD trên cạnh AB). Không bám (đoạn không được vẽ, một đầu là điểm ẩn) thì đó là số đo dùng để
 * dựng: chữ "5 cm" sẽ nằm lơ lửng → chỉ hiện cùng nét dựng. segs: [[p, q]…] toạ độ bảng; tol: px.
 */
export function measureAnchored(A, B, segs, tol = 1.5) {
  if (!A || !B) return false;
  return (segs || []).some(([p, q]) => distSeg(A, p, q) <= tol && distSeg(B, p, q) <= tol);
}
