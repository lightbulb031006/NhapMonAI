// R3 – lưu bảng an toàn: bảng quá lớn (K-18), hai tab / hai máy cùng sửa (K-19), bảng đã bị xóa (K-38).
// Phần tính toán không phụ thuộc DOM (có test tests/js/savesync.test.mjs); `showSaveBlock` là thanh báo trên giao diện.
//
// Máy chủ (boards/views.py): PUT kèm `base_version` (updated_at lúc mở / lần lưu trước) → 409 {conflict, updated_at} khi
// bảng đã được lưu từ nơi khác; > 8 MB → 413 {too_big}; bảng đã xóa → 404 {gone}. Ba trường hợp này NGỪNG tự lưu (thử lại
// mỗi 5 s chỉ gửi lại 8 MB vô ích / ghi đè bản của máy khác / báo "máy chủ trả lỗi 404" mãi).

export const MAX_BOARD_BYTES = 8 * 1024 * 1024;

export const SAVE_MSG = {
  too_big: 'bảng quá lớn để lưu (tối đa 8 MB) — hãy xóa bớt ảnh / nét hoặc tách sang bảng mới',
  conflict: 'bảng đã được sửa ở nơi khác (tab hoặc máy khác)',
  gone: 'bảng đã bị xóa',
  auth: 'phiên làm việc hết hạn — hãy tải lại trang',
};

/** Số byte UTF-8 của chuỗi (không tạo bản sao 8 MB như TextEncoder). */
export function utf8Bytes(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) { n += 4; i++; } // cặp thay thế (emoji…)
    else n += 3;
  }
  return n;
}

/** Thân request lưu có vượt giới hạn của máy chủ không (đo nhanh: chắc chắn vừa / chắc chắn quá thì không đếm byte). */
export function bodyTooBig(body, max = MAX_BOARD_BYTES) {
  const limit = Number.isFinite(max) && max > 0 ? max : MAX_BOARD_BYTES;
  if (body.length * 3 <= limit) return false;
  if (body.length > limit) return true;
  return utf8Bytes(body) > limit;
}

/**
 * Phản hồi của PUT lưu bảng → việc cần làm:
 *  { kind: 'ok', version }            lưu xong (version: phiên bản mới cho lần lưu sau)
 *  { kind: 'too_big' | 'conflict' | 'gone', message, version? }   NGỪNG tự lưu, báo giáo viên
 *  { kind: 'retry', message }         lỗi tạm (mạng, 5xx, 429, 403…): thử lại như trước
 */
export function saveOutcome(status, data, { isJson = true, redirected = false } = {}) {
  const d = data && typeof data === 'object' ? data : {};
  if (status >= 200 && status < 300 && isJson && !redirected) {
    return { kind: 'ok', version: typeof d.updated_at === 'string' ? d.updated_at : null };
  }
  if (status === 413 || d.too_big) return { kind: 'too_big', message: SAVE_MSG.too_big };
  if (status === 409 || d.conflict) {
    return { kind: 'conflict', message: SAVE_MSG.conflict, version: typeof d.updated_at === 'string' ? d.updated_at : null };
  }
  if (status === 404 || status === 410 || d.gone) return { kind: 'gone', message: SAVE_MSG.gone };
  const msg = typeof d.error === 'string' && d.error ? d.error : status === 403 ? SAVE_MSG.auth : `máy chủ trả lỗi ${status}`;
  return { kind: 'retry', message: msg };
}

/** Nội dung thanh báo theo trường hợp: { text, actions: [[id, nhãn]] }. */
export function blockText(kind) {
  if (kind === 'conflict') {
    return {
      text: 'Bảng này vừa được sửa ở tab hoặc máy khác nên mình tạm dừng lưu để không ghi đè. Thầy cô chọn:',
      actions: [['reload', 'Tải lại bảng mới nhất'], ['overwrite', 'Ghi đè bằng bản đang thấy']],
    };
  }
  if (kind === 'too_big') {
    return {
      text: 'Bảng quá lớn để lưu (tối đa 8 MB), các thay đổi mới chưa được lưu. Hãy xóa bớt ảnh / nét vẽ, hoặc tạo bảng mới '
        + 'cho phần tiếp theo. Bảng nhỏ lại thì mình tự lưu tiếp.',
      actions: [['close', 'Đã hiểu']],
    };
  }
  return {
    text: 'Bảng này đã bị xóa (ở tab hoặc máy khác) nên không lưu được nữa. Muốn giữ nội dung đang thấy, hãy lưu ảnh '
      + '(menu ☰) hoặc tạo bảng mới.',
    actions: [['home', 'Về trang chủ'], ['close', 'Đóng']],
  };
}

let blockEl = null;
/** Thanh báo cố định ở trên cùng (nút ≥ 44 px cho ngón tay). onAction(id) — 'close' tự đóng thanh. */
export function showSaveBlock(kind, onAction) {
  hideSaveBlock();
  const { text, actions } = blockText(kind);
  const bar = document.createElement('div');
  bar.className = 'save-block';
  bar.setAttribute('role', 'alertdialog');
  bar.dataset.kind = kind;
  Object.assign(bar.style, {
    position: 'fixed', left: '50%', top: 'calc(64px + env(safe-area-inset-top, 0px))', transform: 'translateX(-50%)',
    zIndex: 60, maxWidth: 'min(640px, 92vw)', background: '#fff8e6', color: '#5c3b00', border: '1px solid #f0b429',
    borderRadius: '12px', boxShadow: '0 8px 24px rgba(0,0,0,.18)', padding: '12px 14px', font: '15px/1.45 system-ui, sans-serif',
  });
  const p = document.createElement('div');
  p.textContent = text;
  bar.appendChild(p);
  const row = document.createElement('div');
  Object.assign(row.style, { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px', justifyContent: 'flex-end' });
  for (const [id, label] of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.dataset.action = id;
    Object.assign(b.style, {
      minHeight: '44px', padding: '0 16px', borderRadius: '10px', cursor: 'pointer', font: 'inherit', fontWeight: 600,
      border: id === actions[0][0] ? '0' : '1px solid #d9a400', background: id === actions[0][0] ? '#3d5afe' : '#fff',
      color: id === actions[0][0] ? '#fff' : '#5c3b00',
    });
    b.addEventListener('click', () => { if (id === 'close') hideSaveBlock(); onAction?.(id); });
    row.appendChild(b);
  }
  bar.appendChild(row);
  document.body.appendChild(bar);
  blockEl = bar;
  return bar;
}

export function hideSaveBlock() {
  blockEl?.remove();
  blockEl = null;
}
