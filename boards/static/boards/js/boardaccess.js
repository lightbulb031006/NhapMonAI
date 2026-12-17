// S6 – quyền sửa bảng (phần không phụ thuộc DOM, có test tests/js/boardaccess.test.mjs).
// - "Bảng của tôi": trình duyệt tự nhớ các bảng máy này có quyền sửa (localStorage) → menu ☰ và trang chủ liệt kê, máy
//   chủ không liệt kê bảng của người khác.
// - Mã sửa XXXX-XXXX: gõ không phân biệt hoa thường, có / không gạch, dấu cách đều được.

export const MY_BOARDS_KEY = 'bangve.myboards';
export const MY_BOARDS_MAX = 60;
const URL_RE = /^\/b\/[a-z0-9]{6,16}\/$/; // chỉ đường dẫn bảng dạng mã (chặn href lạ ghi vào localStorage)
export const EDIT_CODE_LEN = 8;

const cleanTitle = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || 'Bảng';

/** Danh sách đã lưu (chuỗi JSON hoặc mảng) → [{url, title, at}] hợp lệ, mới nhất trước, không trùng. */
export function parseBoards(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    try { list = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const b of list) {
    if (!b || typeof b.url !== 'string' || !URL_RE.test(b.url) || seen.has(b.url)) continue;
    seen.add(b.url);
    out.push({ url: b.url, title: cleanTitle(b.title), at: Number.isFinite(b.at) ? b.at : 0 });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, MY_BOARDS_MAX);
}

/** Ghi nhớ (hoặc đưa lên đầu, đổi tên) một bảng. Đường dẫn không phải dạng mã (bảng cũ /boards/<số>/) → bỏ qua. */
export function rememberBoard(list, { url, title }, now = Date.now()) {
  const cur = parseBoards(list);
  if (typeof url !== 'string' || !URL_RE.test(url)) return cur;
  return parseBoards([{ url, title, at: now }, ...cur.filter((b) => b.url !== url)]);
}

export function forgetBoard(list, url) {
  return parseBoards(list).filter((b) => b.url !== url);
}

/** Mục menu ☰: [{name, href}], bảng đang mở có dấu ●. */
export function boardMenuItems(list, currentUrl, max = 12) {
  return parseBoards(list).slice(0, max).map((b) => ({ name: `${b.url === currentUrl ? '● ' : ''}${b.title}`, href: b.url }));
}

export function loadBoards(storage) {
  try { return parseBoards(storage?.getItem(MY_BOARDS_KEY) || '[]'); } catch { return []; }
}

export function saveBoards(storage, list) {
  try { storage?.setItem(MY_BOARDS_KEY, JSON.stringify(parseBoards(list))); return true; } catch { return false; }
}

/** 'abcd efgh' / 'ABCD-EFGH' → 'ABCDEFGH' (máy chủ so khớp cùng cách). */
export function normalizeEditCode(s) {
  return String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

/** Hiện trong ô nhập khi đang gõ: 'abcdefg' → 'ABCD-EFG'. */
export function formatEditCode(s) {
  const n = normalizeEditCode(s).slice(0, EDIT_CODE_LEN);
  return n.length > 4 ? `${n.slice(0, 4)}-${n.slice(4)}` : n;
}

export const editCodeComplete = (s) => normalizeEditCode(s).length === EDIT_CODE_LEN;
