// Chạy: node --test tests/js
import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeSpeech, pickAlternative } from '../../boards/static/boards/js/speech.js';

test('tên điểm đọc theo âm sau từ hình học → ký hiệu', () => {
  assert.equal(normalizeSpeech('cho hình chóp ét a bê xê đê đáy là hình vuông'), 'cho hình chóp S.ABCD đáy là hình vuông');
  assert.equal(normalizeSpeech('vẽ tam giác a bê xê vuông tại a'), 'vẽ tam giác ABC vuông tại A');
  assert.equal(normalizeSpeech('gọi em mờ là trung điểm của ét bê'), 'gọi M là trung điểm của SB');
  assert.equal(normalizeSpeech('đường tròn tâm o tiếp xúc đường thẳng đê tại hát'), 'đường tròn tâm O tiếp xúc đường thẳng đê tại H');
  assert.equal(normalizeSpeech('lăng trụ a bê xê a phẩy bê phẩy xê phẩy'), "lăng trụ ABCA'B'C'");
  assert.equal(normalizeSpeech('nối hai điểm em mờ en nờ'), 'nối hai điểm MN');
});

test('không đổi chữ thường trong câu', () => {
  assert.equal(normalizeSpeech('vẽ cho tôi hình bài 6'), 'vẽ cho tôi hình bài 6');
  assert.equal(normalizeSpeech('cạnh a bằng 3'), 'cạnh a bằng 3');
  assert.equal(normalizeSpeech('y bằng x bình phương trừ 3'), 'y bằng x bình phương trừ 3');
});

test('chọn phương án nhận dạng có nhiều từ Toán hơn khi độ tin cậy gần nhau', () => {
  assert.equal(pickAlternative([
    { transcript: 'cho hình chóp đáy là hình vuông', confidence: 0.80 },
    { transcript: 'cho hình chớp đấy là hình vuông', confidence: 0.82 },
  ]), 'cho hình chóp đáy là hình vuông');
  assert.equal(pickAlternative([{ transcript: 'xin chào', confidence: 0.9 }]), 'xin chào');
});
