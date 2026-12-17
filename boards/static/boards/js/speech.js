// Chuẩn hóa câu nói (Web Speech API vi-VN) cho bài Toán: nhận dạng giọng nói viết tên điểm theo cách đọc
// ("hình chóp ét a bê xê đê", "tam giác a bê xê", "a phẩy") — đổi thành ký hiệu (S.ABCD, ABC, A') khi đứng sau từ hình học.
// Không phụ thuộc DOM để test được bằng Node.

// Cách đọc chữ cái hay gặp (kể cả cách Web Speech hay viết sai) → chữ in hoa. Tên nhiều từ đặt trước.
const LETTER_NAMES = [
  ['en lờ', 'L'], ['e lờ', 'L'], ['em mờ', 'M'], ['en nờ', 'N'], ['e rờ', 'R'], ['ét xì', 'S'], ['ích xì', 'X'], ['i dài', 'Y'],
  ['i cờ rét', 'Y'], ['ép phờ', 'F'], ['đáp liu', 'W'], ['vê kép', 'W'],
  ['a', 'A'], ['bê', 'B'], ['bờ', 'B'], ['xê', 'C'], ['cê', 'C'], ['cờ', 'C'], ['đê', 'D'], ['dê', 'D'], ['đờ', 'D'], ['e', 'E'],
  ['ép', 'F'], ['giê', 'G'], ['gờ', 'G'], ['hát', 'H'], ['hắt', 'H'], ['hờ', 'H'], ['i', 'I'], ['ca', 'K'], ['lờ', 'L'],
  ['mờ', 'M'], ['nờ', 'N'], ['ô', 'O'], ['o', 'O'], ['pê', 'P'], ['pờ', 'P'], ['quy', 'Q'], ['rờ', 'R'], ['ét', 'S'],
  ['sờ', 'S'], ['tê', 'T'], ['tờ', 'T'], ['u', 'U'], ['vê', 'V'], ['vờ', 'V'], ['ích', 'X'], ['dét', 'Z'],
];
const NAMES = LETTER_NAMES.map(([n, l]) => ({ words: n.split(' '), l }));

// Từ hình học đứng trước tên điểm/hình.
const KEYWORDS = /(hình chóp|chóp|tứ diện|lăng trụ|hình hộp|hình lập phương|tam giác|tứ giác|ngũ giác|hình vuông|hình chữ nhật|hình bình hành|hình thoi|hình thang|đường tròn|tâm|điểm|các điểm|đoạn thẳng|đoạn|đường thẳng|tia|cạnh|góc|mặt phẳng|mặt|trung điểm|giao điểm|tiếp tuyến|đường cao|trung tuyến|phân giác|đường kính|bán kính|vectơ|véc tơ|nối|kẻ|của|và|với|gọi|lấy|tại|qua|từ|tới|đến|là|thuộc|đỉnh)$/i;

function letterAt(tokens, i) {
  for (const n of NAMES) {
    if (n.words.every((w, k) => (tokens[i + k] || '').toLowerCase() === w)) return { l: n.l, len: n.words.length };
  }
  // Web Speech đôi khi đã viết đúng chữ in hoa (A, B, SA…) — giữ nguyên.
  if (/^[A-Z]{1,5}$/.test(tokens[i] || '')) return { l: tokens[i], len: 1 };
  return null;
}

export function normalizeSpeech(text) {
  const tokens = text.trim().split(/\s+/);
  const out = [];
  for (let i = 0; i < tokens.length;) {
    const prev = out.slice(-2).join(' ');
    const afterKeyword = KEYWORDS.test(out[out.length - 1] || '') || KEYWORDS.test(prev);
    if (afterKeyword) {
      let j = i, name = '';
      while (j < tokens.length) {
        const hit = letterAt(tokens, j);
        if (!hit) break;
        name += hit.l;
        j += hit.len;
        while (/^(phẩy|phảy|phẩy\.?)$/i.test(tokens[j] || '')) { name += "'"; j++; } // A phẩy → A'
        if (name.replace(/'/g, '').length >= 8) break;
      }
      const letters = name.replace(/'/g, '').length;
      // Một chữ cái đơn lẻ dễ là từ thường ("a", "e", "o") → chỉ đổi khi sau từ chỉ điểm/tâm hoặc có dấu phẩy trên.
      const single = letters === 1 && !/(điểm|tâm|đỉnh|gọi|lấy|tại|qua|thuộc)$/i.test(out[out.length - 1] || '') && !name.includes("'");
      if (letters >= 1 && !single) {
        const pyramid = /chóp$/i.test(out[out.length - 1] || '') && name[0] === 'S' && letters >= 4;
        out.push(pyramid ? `S.${name.slice(1)}` : name);
        i = j;
        continue;
      }
    }
    out.push(tokens[i]);
    i++;
  }
  return out.join(' ');
}

// Từ vựng Toán: chọn phương án nhận dạng (maxAlternatives) chứa nhiều từ chuyên môn hơn khi độ tin cậy gần nhau.
const MATH_WORDS = /hình|chóp|tam giác|tứ giác|đường tròn|tiếp tuyến|vuông góc|song song|trung điểm|giao điểm|đồ thị|hàm số|phương trình|mặt phẳng|cạnh|đỉnh|đáy|vẽ|dựng|tính|chứng minh|bình phương|lập phương|căn|sin|cos|bằng/gi;
export function pickAlternative(alts) {
  let best = null;
  for (const a of alts) {
    const score = (a.confidence || 0) + 0.04 * ((a.transcript.match(MATH_WORDS) || []).length);
    if (!best || score > best.score) best = { score, text: a.transcript };
  }
  return best ? best.text : '';
}
