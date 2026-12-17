// Đợt R1 (07/12/2026) — phần tính toán thuần của đồ thị, không phụ thuộc DOM (có test tests/js/r1fix.test.mjs):
//  • exprToLatex: biểu thức ASCII (mathparse) → LaTeX cho KaTeX — dòng "y = …" thiếu latex không còn hiện chuỗi thô
//    "x2" (K-01, lỗi video demo "X2").
//  • labelSpot: chọn chỗ ghi nhãn điểm đánh dấu (đỉnh, giao điểm) tránh nhãn khác, đường cong, hai trục (K-09).

const FN_TEX = {
  sin: '\\sin', cos: '\\cos', tan: '\\tan', cot: '\\cot', tg: '\\tan', cotg: '\\cot', ln: '\\ln', log: '\\log',
  arcsin: '\\arcsin', arccos: '\\arccos', arctan: '\\arctan',
};
const NAMES = [...Object.keys(FN_TEX), 'sqrt', 'cbrt', 'abs', 'exp', 'sign', 'pi', 'e'].sort((a, b) => b.length - a.length);

/** "x^2-3" → "x^{2}-3"; "sqrt(x)" → "\sqrt{x}"; "cbrt(x)" → "\sqrt[3]{x}"; "abs(u)" → "\left|u\right|"; "*" → "\cdot". */
export function exprToLatex(expr) {
  const s = String(expr ?? '').trim()
    .replace(/(?<![a-z])x(?=[0-9])/gi, 'x^') // "x2" đọc là x² (K-01)
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/[−–]/g, '-').replace(/[×·]/g, '*')
    .replace(/π/g, 'pi').replace(/∛/g, 'cbrt').replace(/√/g, 'sqrt')
    .replace(/\s+/g, ' ');
  let i = 0;
  const group = () => { i++; const inner = seq(')'); if (s[i] === ')') i++; return inner; }; // s[i] === '('
  const atom = () => {
    if (s[i] === '(') return group();
    const m = /^-?(?:[0-9.]+|[a-z])/i.exec(s.slice(i));
    if (!m) return '';
    i += m[0].length;
    return m[0];
  };
  function seq(stop) {
    let out = '';
    while (i < s.length && s[i] !== stop) {
      const ch = s[i];
      const run = /^[a-z]+/i.exec(s.slice(i));
      if (run) {
        const r = run[0], low = r.toLowerCase();
        i += r.length;
        for (let j = 0; j < r.length;) {
          const name = NAMES.find((k) => low.startsWith(k, j) && !(k === 'e' && r[j] === 'E'));
          if (!name) { out += r[j]; j++; continue; }
          j += name.length;
          const call = j === r.length && s[i] === '(';
          if (name === 'pi') out += '\\pi\u0001';
          else if (name === 'e') out += 'e';
          else if (name === 'sqrt') out += call ? `\\sqrt{${group()}}` : '\\sqrt\u0001';
          else if (name === 'cbrt') out += call ? `\\sqrt[3]{${group()}}` : '\\sqrt[3]';
          else if (name === 'abs') out += call ? `\\left|${group()}\\right|` : '\\operatorname{abs}\u0001';
          else if (name === 'exp') out += call ? `e^{${group()}}` : '\\exp\u0001';
          else if (name === 'sign') out += '\\operatorname{sign}\u0001';
          else out += `${FN_TEX[name]}\u0001`;
        }
        continue;
      }
      if (ch === '^') { i++; out += `^{${atom()}}`; continue; }
      if (ch === '*') { i++; out += '\\cdot\u0001'; continue; }
      if (ch === '(') { out += `(${group()})`; continue; }
      if (ch === ')') { i++; continue; } // ngoặc đóng thừa: bỏ
      out += ch;
      i++;
    }
    return out;
  }
  // \u0001 đánh dấu cuối lệnh LaTeX: dính chữ/số phía sau ("\pi x", "\cdot x") thì thành dấu cách, còn lại bỏ
  return seq(null).replace(/\u0001(?=[a-zA-Z0-9])/g, ' ').replace(/\u0001/g, '').trim();
}

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Chỗ ghi nhãn rộng tw × th cho chấm tại (px, py). Vật cản: `placed` (khung các nhãn/chấm đã có), `curves` (các điểm
 * mẫu của đường cong, toạ độ bảng), `axes` = { x: hoành độ trục Oy, y: tung độ trục Ox } (pixel), `frame` (khung đồ
 * thị). `up` = đỉnh parabol mở lên → ưu tiên ghi phía dưới. Trả khung nhãn { x, y, w, h } ít đè nhất (gần chấm nhất).
 */
export function labelSpot({ px, py, tw, th, up = false }, { placed = [], curves = [], axes = null, frame = null }) {
  const tries = [];
  const vys = up ? [1, -1, 2.6, -2.6, 4.5, -4.5] : [-1, 1, -2.6, 2.6, -4.5, 4.5];
  for (const vy of vys) for (const hx of [1, -1]) tries.push([hx, vy]);
  tries.push([0, -3.2], [0, 3.2]); // ngay trên / ngay dưới chấm, căn giữa
  let best = null;
  tries.forEach(([hx, vy], k) => {
    const x = hx > 0 ? px + 8 : hx < 0 ? px - 8 - tw : px - tw / 2;
    const y = vy < 0 ? py + vy * 6 - th : py + vy * 6;
    const bb = { x, y, w: tw, h: th };
    let score = k * 0.01; // cùng điểm phạt: lấy chỗ gần chấm (thứ tự thử)
    score += 10 * placed.filter((q) => overlaps(bb, q)).length;
    const pad = { x: x - 2, y: y - 2, w: tw + 4, h: th + 4 };
    const hits = curves.filter((p) => p.x >= pad.x && p.x <= pad.x + pad.w && p.y >= pad.y && p.y <= pad.y + pad.h).length;
    if (hits) score += 6 + Math.min(4, hits * 0.2);
    if (axes) {
      if (axes.y > pad.y && axes.y < pad.y + pad.h) score += 3;
      if (axes.x > pad.x && axes.x < pad.x + pad.w) score += 3;
    }
    if (frame && (x < frame.x + 2 || x + tw > frame.x + frame.w - 2 || y < frame.y + 2 || y + th > frame.y + frame.h - 2)) score += 8;
    if (!best || score < best.score) best = { bb, score };
  });
  return best.bb;
}
