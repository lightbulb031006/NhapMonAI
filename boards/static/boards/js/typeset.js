// "Chữ đẹp": đặt chữ in vào đúng chỗ nét viết tay — kích cỡ đo từ chính nét giáo viên viết.
export const PRETTY_FONT = '"Playpen Sans", "Segoe Print", "Comic Sans MS", cursive';
// Playpen Sans: chữ tay đơn giản, chữ hoa bình thường (Playwrite VN có chữ hoa uốn lượn quá cầu kỳ); độ đậm 300 cho nét mảnh.
export const prettyFont = (size) => `300 ${size}px ${PRETTY_FONT}`;

// Có phải công thức toán (hiển thị bằng KaTeX) hay chữ thường (vẽ bằng font viết tay)?
export function isMath(read) {
  if (!read) return false;
  if (read.kind === 'function' || read.kind === 'equation') return true;
  return !!read.latex && /[\\^_{}]/.test(read.latex);
}

/**
 * Bố cục chữ in khớp với nét viết tay.
 * lines: các dòng; box: khung bao nét gốc {minX, minY, w, h};
 * measure(text, size) → {width, ascent, descent}: kích thước MỰC thật của dòng chữ in ở cỡ `size`
 * (canvas measureText: actualBoundingBoxAscent/Descent — gồm cả dấu tiếng Việt, phần chữ thòng xuống).
 * Chiều cao mực chữ in = chiều cao nét viết tay (chia đều theo dòng); bề ngang không vượt nét gốc quá `widthSlack`.
 * Trả {size, lines, x, baselines[]} — baseline từng dòng để vẽ với textBaseline = 'alphabetic'.
 */
export function layoutText(lines, box, measure, { minSize = 12, maxSize = 200, widthSlack = 1.1, ref = 100, fit } = {}) {
  const n = Math.max(1, lines.length);
  const slot = box.h / n; // chiều cao dành cho mỗi dòng viết tay
  // Đo ở cỡ tham chiếu rồi co giãn tuyến tính (kích thước chữ tỉ lệ với cỡ font).
  const m = lines.map((l) => measure(l, ref));
  const inkH = Math.max(...m.map((k) => k.ascent + k.descent), 1);
  const width = Math.max(...m.map((k) => k.width), 1);
  let size = ref * (slot / inkH);
  size = Math.min(size, ref * (Math.max(box.w, 20) * widthSlack / width));
  // fit: cỡ chữ và lề trái lấy theo dòng đã nắn ngay phía trên (các dòng cùng đoạn thẳng hàng, đều cỡ).
  if (fit?.size) size = fit.size;
  size = Math.max(minSize, Math.min(maxSize, size));
  const k = size / ref;
  // Mỗi dòng: mực chữ căn giữa theo chiều dọc trong phần khung của dòng đó.
  const baselines = m.map((mm, i) => {
    const h = (mm.ascent + mm.descent) * k;
    return box.minY + slot * i + (slot - h) / 2 + mm.ascent * k;
  });
  return { size, lines, x: fit?.x ?? box.minX, baselines };
}

// S4-13: KaTeX không có số đo cho chữ Việt dựng sẵn ở dải U+1E00–U+1EFF (ổ, ử, ạ…) nên cảnh báo "No character metrics".
// Tách các \text{…} có chữ đó ở MỨC NGOÀI CÙNG của công thức ra thành chữ thường (hiện cạnh công thức).
// Trả [{ tex }, { text }, …] theo thứ tự; \text{} nằm trong ngoặc nhọn (chỉ số…) thì giữ nguyên.
const VIET_EXT = /[Ḁ-ỿ]/;
export function splitVietText(tex) {
  const s = String(tex || ''), out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && depth === 0 && s.startsWith('\\text{', i)) {
      let d = 1, j = i + 6;
      for (; j < s.length && d; j++) {
        if (s[j] === '\\') { j++; continue; }
        if (s[j] === '{') d++;
        else if (s[j] === '}') d--;
      }
      const body = s.slice(i + 6, j - 1);
      if (!d && VIET_EXT.test(body) && !/[\\{}]/.test(body)) {
        if (i > from) out.push({ tex: s.slice(from, i) });
        out.push({ text: body });
        from = j;
      }
      i = j - 1;
      continue;
    }
    if (c === '\\') { i++; continue; }
    if (c === '{') depth++;
    else if (c === '}') depth = Math.max(0, depth - 1);
  }
  if (from < s.length || !out.length) out.push({ tex: s.slice(from) });
  return out;
}
