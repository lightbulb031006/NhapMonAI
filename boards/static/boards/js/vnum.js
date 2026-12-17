// Đọc số kiểu Việt Nam — hàm DÙNG CHUNG cho mọi ô nhập số (lỗi S2-8: trước đây mỗi module đọc một kiểu, vd biểu đồ đọc
// "1.250" = 1250 còn khối 3D đọc = 1,25). Không phụ thuộc DOM; có test trong tests/js/vnum.test.mjs.
//
// QUY TẮC (một số trong một ô; dãy nhiều số thì nơi gọi tách trước rồi đọc từng số):
// 1. Bỏ khoảng trắng hai đầu. Dấu trừ Unicode "−" (U+2212), gạch "–" "—" "‒", "﹣", "－" đổi thành "-".
//    Cho phép MỘT dấu "+" hoặc "-" ở đầu (có thể có dấu cách sau dấu): "−2" = -2, "- 3" = -3.
// 2. Dấu phẩy "," là dấu thập phân (chỉ một dấu phẩy): "1,25" = 1,25; "-3,5"; ",5" = 0,5; "1,250" = 1,25.
//    Hai dấu phẩy trở lên ("2,5,1", "1,234,567") → không đọc (null).
// 3. Dấu chấm ".":
//    a) Chỉ MỘT dấu chấm và không có dấu phẩy → dấu thập phân: "2.5" = 2,5; "1.250" = 1,25; "1.732" = 1,732.
//       Lí do: bàn phím số của điện thoại/máy tính cầm tay và thói quen gõ của học sinh dùng dấu chấm thập phân;
//       đọc "1.732" (≈ √3) thành 1732 trong ô độ dài sẽ làm hỏng hình. Muốn ghi số nghìn thì gõ "1250".
//    b) Nhiều dấu chấm chia nhóm đúng 3 chữ số ("1.234.567"), hoặc nhóm nghìn bằng dấu chấm đi kèm dấu phẩy thập phân
//       ("1.234,5") → dấu chấm là dấu ngăn nghìn.
//    c) Còn lại ("1.2.3", "1.23.456", kiểu Anh "1,234.5", "1.5,2") → không đọc (null) để giáo viên gõ lại cho rõ.
// 4. Dấu cách THƯỜNG giữa các chữ số → không đọc: "1 250", "5 6 7" → null (không ghép hai số thành một).
//    Dấu cách KHÔNG NGẮT (U+00A0, U+202F, U+2009 — Word/Excel tự chèn khi định dạng) chia nhóm đúng 3 chữ số → ngăn nghìn:
//    "1 250" = 1250, "12 345,5" = 12345,5.
// 5. Dấu "%" ở cuối chỉ nhận khi gọi với { percent: true } (bảng số liệu); giá trị giữ nguyên: "45%" → 45.
// 6. Số viết dở dang "3," hoặc "3." (đang gõ) đọc là 3.
// 7. Không nhận: chữ, đơn vị ("3cm"), số mũ "1e3", "0x10", "Infinity", ô trống → null. Tham số đã là số hữu hạn → giữ nguyên.

const MINUS_RE = /[\u2212\u2012\u2013\u2014\ufe63\uff0d]/g; // − ‒ – — ﹣ －
const NB = '\u00a0\u202f\u2009'; // dấu cách không ngắt / hẹp

/** Đổi các kiểu dấu trừ/gạch Unicode thành "-" (dùng khi tách dãy số trước khi đọc từng số). */
export const normMinus = (s) => String(s ?? '').replace(MINUS_RE, '-');

/** Đọc một số kiểu Việt Nam theo quy tắc ở đầu file. Trả số hữu hạn hoặc null. */
export function parseVN(text, { percent = false } = {}) {
  if (typeof text === 'number') return Number.isFinite(text) ? text : null;
  if (text === null || text === undefined) return null;
  let s = normMinus(text).trim();
  if (percent) s = s.replace(/\s*%$/, '');
  let sign = 1;
  const m = /^([+-])\s*/.exec(s);
  if (m) {
    if (m[1] === '-') sign = -1;
    s = s.slice(m[0].length);
  }
  if (new RegExp(`[${NB}]`).test(s)) { // nhóm nghìn bằng dấu cách không ngắt
    if (!new RegExp(`^\\d{1,3}([${NB}]\\d{3})+(,\\d+)?$`).test(s)) return null;
    s = s.replace(new RegExp(`[${NB}]`, 'g'), '');
  }
  let t;
  if (/^\d+[.,]?$/.test(s)) t = s.replace(/[.,]$/, ''); // 12; "3," đang gõ
  else if (/^\d*,\d+$/.test(s)) t = s.replace(',', '.'); // 1,25; ,5
  else if (/^\d*\.\d+$/.test(s)) t = s; // 2.5; 1.250 (một dấu chấm: thập phân)
  else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) t = s.replace(/\./g, '').replace(',', '.'); // 1.234.567; 1.234,5
  else return null;
  const v = sign * Number(t);
  if (!Number.isFinite(v)) return null;
  return v === 0 ? 0 : v; // không trả -0
}
