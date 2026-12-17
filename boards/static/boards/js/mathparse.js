// Bộ đọc biểu thức hàm số an toàn (không dùng eval). Hỗ trợ cách viết quen thuộc của học sinh:
// x², 2x, 3sin(x), √x, |x|, π, dấu phẩy thập phân 1,5, phép nhân ngầm.

const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: (x) => 1 / Math.tan(x),
  sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp,
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  cbrt: Math.cbrt, sign: Math.sign, // K-02: căn bậc lẻ của số âm (∛−8 = −2)
};
// K-02: quy ước SGK "sin 2x" = sin(2x): đối số viết liền (không ngoặc) của hàm lượng giác gồm cả tích ngầm phía sau.
const TRIG = new Set(['sin', 'cos', 'tan', 'cot', 'arcsin', 'arccos', 'arctan']);
const CONSTS = { pi: Math.PI, e: Math.E };
const NAMES = Object.keys(FUNCS).concat(Object.keys(CONSTS)).sort((a, b) => b.length - a.length);

function normalize(src) {
  return src
    .replace(/^\s*(y|f\s*\(\s*x\s*\))\s*=/i, '')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/²/g, '^2').replace(/³/g, '^3')
    .replace(/∛/g, 'cbrt').replace(/√/g, 'sqrt').replace(/π/g, 'pi')
    .replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/')
    .replace(/\btg\b/g, 'tan').replace(/\bcotg\b/g, 'cot');
}

// K-31: số thập phân (1.5, .5) và số khoa học (1e3, 2.5E-4). "5.", "1..2" → báo lỗi tiếng Việt.
const NUM_RE = /^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/;

function tokenize(s) {
  const out = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      const m = NUM_RE.exec(s.slice(i));
      const bad = !m || /^[0-9.]/.test(s.slice(i + m[0].length));
      if (bad) throw new Error(`Số "${/^[0-9.eE+-]+/.exec(s.slice(i))[0]}" viết chưa đúng`);
      out.push({ t: 'num', v: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[a-z]/i.test(ch)) {
      const m = /^[a-z]+/i.exec(s.slice(i))[0];
      const low = m.toLowerCase();
      // Tách "xsinx" → x, sin, x ; "Asinx" → A, sin, x ; chữ cái lẻ khác x, e là tham số
      let j = 0, runParams = 0;
      while (j < m.length) {
        const name = NAMES.find((k) => low.startsWith(k, j) && !(k === 'e' && m[j] === 'E'));
        if (name) { out.push(FUNCS[name] ? { t: 'fn', v: name } : { t: 'const', v: name }); j += name.length; }
        else if (low[j] === 'x') { out.push({ t: 'x' }); j++; }
        else { out.push({ t: 'param', v: m[j] }); j++; runParams++; }
      }
      if (runParams > 2) throw new Error(`Không hiểu "${m}"`);
      i += m.length;
      // K-01: "x2" (chữ viết tay đọc thiếu dấu mũ) là x², không phải 2·x — SGK không bao giờ viết số sau biến.
      if (out[out.length - 1].t === 'x' && /[0-9]/.test(s[i] || '')) out.push({ t: '^' });
      continue;
    }
    if ('+-*/^()|'.includes(ch)) { out.push({ t: ch }); i++; continue; }
    throw new Error(`Ký tự không hợp lệ "${ch}"`);
  }
  return out;
}

export function compile(src) {
  const toks = tokenize(normalize(String(src)));
  if (!toks.length) throw new Error('Biểu thức trống');
  let pos = 0;
  let absDepth = 0;
  const params = new Set();
  const peek = () => toks[pos];
  const eat = (t) => {
    if (peek()?.t !== t) throw new Error(`Thiếu "${t}"`);
    pos++;
  };
  const startsFactor = (tk) => tk && (tk.t === 'num' || tk.t === 'x' || tk.t === 'param' || tk.t === 'const' || tk.t === 'fn' || tk.t === '(' || (tk.t === '|' && absDepth === 0));

  function expr() {
    let left = term();
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = toks[pos++].t, l = left, r = term();
      left = op === '+' ? (x, p) => l(x, p) + r(x, p) : (x, p) => l(x, p) - r(x, p);
    }
    return left;
  }
  function term() {
    let left = unary();
    for (;;) {
      const tk = peek();
      if (tk && (tk.t === '*' || tk.t === '/')) {
        pos++;
        const l = left, r = unary();
        left = tk.t === '*' ? (x, p) => l(x, p) * r(x, p) : (x, p) => l(x, p) / r(x, p);
      } else if (startsFactor(tk)) {
        const l = left, r = power();
        left = (x, p) => l(x, p) * r(x, p);
      } else return left;
    }
  }
  function unary() {
    if (peek()?.t === '-') { pos++; const u = unary(); return (x, p) => -u(x, p); }
    if (peek()?.t === '+') { pos++; return unary(); }
    return power();
  }
  function power() {
    const base = call();
    if (peek()?.t === '^') { pos++; const ex = unary(); return (x, p) => Math.pow(base(x, p), ex(x, p)); }
    return base;
  }
  function call() {
    const tk = peek();
    if (tk?.t === 'fn') {
      pos++;
      const f = FUNCS[tk.v];
      // sin^2 x, sin x, sin(x)
      let exp = null;
      if (peek()?.t === '^') { pos++; const e = primary(); exp = e; }
      const paren = peek()?.t === '(';
      let arg = paren ? primary() : power();
      // sin 2x, sin πx, sin 2x² → cả cụm tích ngầm là đối số; dừng ở + − * / ( | ) hay hàm kế tiếp (sin x cos x).
      if (TRIG.has(tk.v) && !paren) {
        while (startsFactor(peek()) && !['fn', '(', '|'].includes(peek().t)) {
          const l = arg, r = power();
          arg = (x, p) => l(x, p) * r(x, p);
        }
      }
      return exp ? (x, p) => Math.pow(f(arg(x, p)), exp(x, p)) : (x, p) => f(arg(x, p));
    }
    return primary();
  }
  function primary() {
    const tk = toks[pos++];
    if (!tk) throw new Error('Biểu thức chưa kết thúc');
    if (tk.t === 'num') return () => tk.v;
    if (tk.t === 'x') return (x, p) => x;
    if (tk.t === 'param') { params.add(tk.v); return (x, p) => (p && p[tk.v] !== undefined ? p[tk.v] : 1); }
    if (tk.t === 'const') { const v = CONSTS[tk.v]; return () => v; }
    if (tk.t === '(') { const e = expr(); eat(')'); return e; }
    if (tk.t === '|') { absDepth++; const e = expr(); absDepth--; eat('|'); return (x, p) => Math.abs(e(x, p)); }
    throw new Error(`Không mong đợi "${tk.t}"`);
  }

  const fn = expr();
  if (pos < toks.length) throw new Error(`Thừa "${toks[pos].t}"`);
  fn.params = [...params].sort();
  return fn;
}

// Hiển thị đẹp: x^2 → x², * → ·
export function pretty(src) {
  return normalize(String(src)).trim()
    .replace(/(?<![a-z])x(?=[0-9])/gi, 'x^') // "x2" đọc là x² (K-01)
    .replace(/\^2(?![0-9])/g, '²').replace(/\^3(?![0-9])/g, '³')
    .replace(/\bcbrt/g, '∛').replace(/\bsqrt/g, '√').replace(/\bpi\b/g, 'π').replace(/\*/g, '·').replace(/-/g, '−');
}
