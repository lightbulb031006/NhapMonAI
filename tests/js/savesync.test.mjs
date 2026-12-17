import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_BOARD_BYTES, SAVE_MSG, blockText, bodyTooBig, saveOutcome, utf8Bytes } from '../../boards/static/boards/js/savesync.js';

test('utf8Bytes khớp TextEncoder (tiếng Việt, emoji)', () => {
  for (const s of ['', 'abc', 'Bảng vẽ ∑ tam giác', '😀 x²', 'đ'.repeat(1000)]) {
    assert.equal(utf8Bytes(s), new TextEncoder().encode(s).length, s.slice(0, 20));
  }
});

test('bodyTooBig: đúng giới hạn thì vừa, hơn 1 byte thì quá (K-18)', () => {
  const at = (n) => 'x'.repeat(n);
  assert.equal(bodyTooBig(at(MAX_BOARD_BYTES)), false);
  assert.equal(bodyTooBig(at(MAX_BOARD_BYTES + 1)), true);
  // Chữ có dấu 2–3 byte: số kí tự ít hơn giới hạn nhưng số byte vượt.
  const viet = 'ả'.repeat(Math.floor(MAX_BOARD_BYTES / 3) + 1);
  assert.ok(viet.length < MAX_BOARD_BYTES);
  assert.equal(bodyTooBig(viet), true);
  assert.equal(bodyTooBig('ả'.repeat(10), 30), false);
  assert.equal(bodyTooBig('ả'.repeat(11), 30), true);
  assert.equal(bodyTooBig('abc', undefined), false); // máy chủ cũ không gửi max_bytes
});

test('saveOutcome: 200 → ok kèm phiên bản mới', () => {
  assert.deepEqual(saveOutcome(200, { id: 1, updated_at: '2026-12-07T10:00:00+00:00' }),
    { kind: 'ok', version: '2026-12-07T10:00:00+00:00' });
  assert.deepEqual(saveOutcome(200, { id: 1 }), { kind: 'ok', version: null });
  // Bị chuyển hướng tới trang đăng nhập / HTML: không phải lưu xong.
  assert.equal(saveOutcome(200, {}, { redirected: true }).kind, 'retry');
  assert.equal(saveOutcome(200, {}, { isJson: false }).kind, 'retry');
});

test('saveOutcome: 413 / 409 / 404 ngừng tự lưu (K-18, K-19, K-38)', () => {
  assert.deepEqual(saveOutcome(413, { error: 'x', too_big: true }), { kind: 'too_big', message: SAVE_MSG.too_big });
  assert.equal(saveOutcome(413, {}, { isJson: false }).kind, 'too_big'); // proxy trả 413 HTML
  assert.deepEqual(saveOutcome(409, { conflict: true, updated_at: 'v2' }), { kind: 'conflict', message: SAVE_MSG.conflict, version: 'v2' });
  assert.deepEqual(saveOutcome(404, { gone: true, error: 'bảng đã bị xóa' }), { kind: 'gone', message: SAVE_MSG.gone });
  assert.equal(saveOutcome(410, null, { isJson: false }).kind, 'gone');
});

test('saveOutcome: lỗi tạm vẫn thử lại như trước', () => {
  assert.deepEqual(saveOutcome(429, { error: 'lưu quá nhiều lần' }), { kind: 'retry', message: 'lưu quá nhiều lần' });
  assert.deepEqual(saveOutcome(403, {}), { kind: 'retry', message: SAVE_MSG.auth });
  assert.deepEqual(saveOutcome(502, null, { isJson: false }), { kind: 'retry', message: 'máy chủ trả lỗi 502' });
});

test('blockText: hai lựa chọn khi xung đột, nút tiếng Việt', () => {
  assert.deepEqual(blockText('conflict').actions.map(([id]) => id), ['reload', 'overwrite']);
  assert.match(blockText('too_big').text, /8 MB/);
  assert.match(blockText('gone').text, /đã bị xóa/);
});
