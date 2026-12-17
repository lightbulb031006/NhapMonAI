// Cấp tên điểm mới trên bảng (A, B, C…) — phần thuần của usedLabels / allocLabels trong main.js, để test bằng Node.
// Không phụ thuộc DOM.
export const LETTERS = 'ABCDEFGHIKLMNPQRSTUVXY'.split(''); // bỏ J, O, W, Z (như main.js)
const POINT_NAME = /^[A-Z][0-9']*$/;

/**
 * Tập tên điểm đang dùng trên bảng. `fig` (tuỳ chọn): figure sắp được thêm bước — lấy MỌI id và tên của nó,
 * kể cả bước ẩn (điểm phụ AI đặt) và bước người dùng ẩn, để bước mới không trùng id với bước đã có.
 */
export function usedNames(objects, fig = null) {
  const s = new Set();
  for (const o of objects || []) {
    if (!o) continue;
    (o.labels || []).forEach((l) => l && s.add(l));
    if (o.label) s.add(o.label);
    // Tên điểm của hình Thầy Bút dựng theo đề: hình vẽ tay mới không được trùng tên.
    if (o.type === 'figure') {
      for (const st of o.steps || []) if (st && !st.hidden && POINT_NAME.test(st.id || '')) s.add(st.label ?? st.id);
    }
  }
  if (fig && Array.isArray(fig.steps)) {
    for (const st of fig.steps) {
      if (!st) continue;
      if (typeof st.id === 'string' && st.id) s.add(st.id);
      if (typeof st.label === 'string' && st.label) s.add(st.label);
    }
  }
  return s;
}

/** n tên chưa có trong `used` (ưu tiên `prefer`), rồi A, B, C…, hết chữ thì A', B'…, A''… Không sửa `used`. */
export function allocNames(used, n, prefer = []) {
  const taken = new Set(used);
  const out = [];
  const add = (L) => { out.push(L); taken.add(L); };
  for (const p of prefer || []) if (p && !taken.has(p) && out.length < n) add(p);
  for (const L of LETTERS) {
    if (out.length >= n) break;
    if (!taken.has(L)) add(L);
  }
  for (let i = 0; out.length < n; i++) {
    const L = `${LETTERS[i % LETTERS.length]}${"'".repeat(1 + Math.floor(i / LETTERS.length))}`;
    if (!taken.has(L)) add(L);
  }
  return out;
}
