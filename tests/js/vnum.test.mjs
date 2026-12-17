// Chạy: node --test tests/js/vnum.test.mjs
// Hàm đọc số kiểu Việt Nam dùng chung (lỗi S2-8): một quy tắc cho biểu đồ, khối 3D, bảng giá trị, ô chỉnh số đo…
import assert from 'node:assert/strict';
import test from 'node:test';

import { normMinus, parseVN } from '../../boards/static/boards/js/vnum.js';

test('dấu phẩy là dấu thập phân', () => {
  assert.equal(parseVN('1,25'), 1.25);
  assert.equal(parseVN('-3,5'), -3.5);
  assert.equal(parseVN('0,5'), 0.5);
  assert.equal(parseVN(',5'), 0.5);
  assert.equal(parseVN('1,250'), 1.25);
  assert.equal(parseVN('2,5,1'), null); // hai dấu phẩy: không rõ
});

test('dấu chấm: một dấu chấm là thập phân; nhóm nghìn khi có nhiều nhóm hoặc đi kèm dấu phẩy', () => {
  assert.equal(parseVN('2.5'), 2.5);
  assert.equal(parseVN('1.250'), 1.25); // một dấu chấm → thập phân (như máy tính cầm tay, ô "Cạnh", "Độ dài")
  assert.equal(parseVN('1.732'), 1.732);
  assert.equal(parseVN('0.125'), 0.125);
  assert.equal(parseVN('1.234.567'), 1234567);
  assert.equal(parseVN('1.234,5'), 1234.5);
  assert.equal(parseVN('-12.500,25'), -12500.25);
  assert.equal(parseVN('1.2.3'), null);
  assert.equal(parseVN('1.23.456'), null);
  assert.equal(parseVN('1,234.5'), null); // kiểu Anh: không đoán
  assert.equal(parseVN('1.5,2'), null);
});

test('dấu trừ Unicode, dấu cộng, khoảng trắng', () => {
  assert.equal(parseVN('−2'), -2);
  assert.equal(parseVN('–2,5'), -2.5);
  assert.equal(parseVN('+4'), 4);
  assert.equal(parseVN('  7 '), 7);
  assert.equal(parseVN('- 3'), -3); // dấu cách sau dấu trừ
  assert.equal(parseVN('1 250'), null); // dấu cách thường giữa hai số: không ghép
  assert.equal(parseVN('5 6 7'), null);
  assert.equal(parseVN('1\u00a0250'), 1250); // dấu cách không ngắt (Word/Excel định dạng nhóm nghìn)
  assert.equal(parseVN('12\u202f345,5'), 12345.5);
  assert.equal(parseVN('1\u00a0234\u00a0567'), 1234567);
  assert.equal(parseVN('1\u00a025'), null); // nhóm không đủ 3 chữ số
  assert.equal(normMinus('−1 – 2'), '-1 - 2');
});

test('phần trăm chỉ nhận khi cho phép; chữ, số mũ, ô trống → null', () => {
  assert.equal(parseVN('45%'), null);
  assert.equal(parseVN('45%', { percent: true }), 45);
  assert.equal(parseVN('12,5 %', { percent: true }), 12.5);
  for (const bad of ['', '   ', 'abc', '1e3', '0x10', 'Infinity', 'NaN', '-', '.', ',', '3cm', '--2', null, undefined]) {
    assert.equal(parseVN(bad), null, String(bad));
  }
  assert.equal(parseVN(2.5), 2.5); // số sẵn
  assert.equal(parseVN(Number.NaN), null);
});
