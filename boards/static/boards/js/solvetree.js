// Giải bài – phân tích đi lên: cây suy ngược từ kết luận về giả thiết (logic thuần, không phụ thuộc DOM).
// Chuyển từ HinhHocTHCS (tác giả cho phép): khối giaibaijs — norm/normR (chuẩn hóa cây), KEY + gộp nhánh chung
// trong treeHtml, toOutline/fromOutline (dàn ý sửa tay).
//
// Nút cây: { t: mệnh đề (LaTeX trong $…$), why: căn cứ ("c.g.c", "gt", "" …), from: [các nút con = điều kiện đủ] }.

const NBSP = '\u00A0';
const MAX_DEPTH = 14;

/** Chuẩn hóa một nút (nhận chữ trơn, tên trường khác: text/ly_do/children…); nút rỗng → null. */
export function normNode(n, d = 0) {
  if (n == null) return null;
  if (typeof n === 'string') n = { t: n };
  if (typeof n !== 'object') return null;
  const o = { t: String(n.t ?? n.text ?? n.s ?? '').trim(), why: String(n.why ?? n.ly_do ?? n.reason ?? '').trim(), from: [] };
  if (n.gt === true && !o.why) o.why = 'gt';
  const f = n.from || n.children || n.con || [];
  if (d < MAX_DEPTH && Array.isArray(f)) for (const c of f) { const k = normNode(c, d + 1); if (k && k.t) o.from.push(k); }
  return o;
}

/** Kết quả AI/máy chủ → { de, gt[], kl[], parts:[{ name, goal, tree, solution[], note, warning }] }. */
export function normResult(d) {
  d = d || {};
  const L = (a) => (Array.isArray(a) ? a.map((x) => String(x)).filter(Boolean) : a ? [String(a)] : []);
  const raw = Array.isArray(d.parts) ? d.parts : d.tree ? [d] : [];
  const parts = raw.map((p, i) => ({
    name: String(p.name || (raw.length > 1 ? `${String.fromCharCode(97 + i)})` : '')),
    goal: String(p.goal || ''),
    tree: normNode(p.tree || { t: p.goal || '' }) || { t: '', why: '', from: [] },
    solution: L(p.solution || p.loi_giai),
    note: String(p.note || ''),
    warning: String(p.warning || ''),
  }));
  return { de: String(d.de || ''), gt: L(d.gt), kl: L(d.kl), parts };
}

/** Khóa so trùng: cùng chữ (bỏ dấu cách) và cùng toàn bộ nhánh dưới. */
export const nodeKey = (n) => JSON.stringify([n.t.replace(/\s+/g, ''), n.from.map(nodeKey)]);

/**
 * Xếp các nút con để vẽ: nút con giống hệt nhau chỉ giữ một; các nút con cùng được suy ra từ MỘT điều giống hệt nhau
 * (mỗi nút có đúng một con, các con đó trùng nhau) gộp thành một nhóm — vẽ các nút cạnh nhau, nhánh chung vẽ một lần ở dưới.
 * Trả [{ nodes: [nút], shared: nút chung | null }].
 */
export function groupKids(from) {
  const seen = new Set(), kids = [];
  for (const c of from) { const k = nodeKey(c); if (!seen.has(k)) { seen.add(k); kids.push(c); } }
  const groups = [], byKey = new Map();
  for (const c of kids) {
    const k = c.from.length === 1 ? nodeKey(c.from[0]) : null;
    if (k && byKey.has(k)) { byKey.get(k).nodes.push(c); continue; }
    const g = { nodes: [c], shared: null };
    if (k) byKey.set(k, g);
    groups.push(g);
  }
  for (const g of groups) if (g.nodes.length > 1) g.shared = g.nodes[0].from[0];
  return groups;
}

export function countNodes(n) {
  return n ? 1 + n.from.reduce((s, c) => s + countNodes(c), 0) : 0;
}
export function treeDepth(n) {
  return n ? 1 + Math.max(0, ...n.from.map(treeDepth)) : 0;
}

/** Cây → dàn ý: mỗi dòng một nút, thụt 2 dấu cách mỗi tầng, căn cứ sau dấu "|". */
export function toOutline(n, d = 0) {
  if (!n) return '';
  let s = `${'  '.repeat(d)}${n.t}${n.why ? ` | ${n.why}` : ''}\n`;
  for (const c of n.from) s += toOutline(c, d + 1);
  return s;
}

/**
 * Dàn ý → cây. Dòng thụt vào sâu hơn dòng trên = điều kiện để suy ra dòng đó; tab = 2 dấu cách; bỏ gạch đầu dòng
 * (-, •, *, ⇑, ↑); căn cứ sau dấu "|". Nhiều dòng gốc → gom dưới một gốc "?". Trống → null.
 */
export function fromOutline(txt) {
  const L = String(txt || '').replace(/\t/g, '  ').replace(/\u00A0/g, ' ').split(/\r?\n/).filter((l) => l.trim());
  if (!L.length) return null;
  const root = { t: '', why: '', from: [] }, stk = [{ d: -1, n: root }];
  for (const l of L) {
    const d = l.match(/^ */)[0].length;
    const b = l.trim().replace(/^[-•*⇑↑]\s*/, '');
    const bar = b.lastIndexOf('|');
    // "|" nằm trong công thức ($|x|$) không phải dấu tách căn cứ: chỉ tách ở dấu "|" ngoài mọi cặp $…$.
    const outside = bar >= 0 && (b.slice(0, bar).split('$').length - 1) % 2 === 0;
    const n = { t: (outside ? b.slice(0, bar) : b).trim(), why: outside ? b.slice(bar + 1).trim() : '', from: [] };
    if (!n.t) continue;
    while (stk.length > 1 && stk[stk.length - 1].d >= d) stk.pop();
    stk[stk.length - 1].n.from.push(n);
    stk.push({ d, n });
  }
  if (!root.from.length) return null;
  return root.from.length === 1 ? root.from[0] : { t: '?', why: '', from: root.from };
}

const whyText = (n) => (n.why && n.why !== 'gt' ? ` (${n.why})` : '');

/**
 * Sơ đồ đặt lên bảng (đối tượng chữ nhiều dòng): dòng đầu là tiêu đề, rồi gốc; mỗi nút con thụt lề theo tầng,
 * đầu dòng "⇑" (đọc: dòng dưới suy ra dòng trên). Nhánh đã viết ở chỗ khác thì chỉ ghi "(như trên)".
 */
export function boardOutline(part) {
  const head = ['Sơ đồ phân tích đi lên', [part.name, part.goal].filter(Boolean).join(' ')].filter(Boolean).join(' – ');
  const lines = [head];
  const done = new Set();
  const walk = (n, d) => {
    const pad = NBSP.repeat(4 * d);
    const key = n.from.length ? nodeKey(n) : null;
    if (key && done.has(key)) { lines.push(`${pad}⇑ ${n.t}${whyText(n)} (như trên)`); return; }
    if (key) done.add(key);
    lines.push(d ? `${pad}⇑ ${n.t}${whyText(n)}` : `${n.t}${whyText(n)}`);
    const seen = new Set();
    for (const c of n.from) { const k = nodeKey(c); if (!seen.has(k)) { seen.add(k); walk(c, d + 1); } }
  };
  if (part.tree?.t) walk(part.tree, 0);
  return lines;
}

/**
 * Số ký tự NHÌN THẤY của một dòng (công thức đã dựng): "$\widehat{ABC}$" → 3, "$\triangle ABC$" → 4.
 * Dùng để ngắt dòng theo bề ngang thật thay vì theo độ dài mã LaTeX (mã dài gấp 2–3 lần chữ hiện ra).
 */
export function visibleLen(line) {
  const tex = (s) => s
    .replace(/\\(?:widehat|hat|overline|overrightarrow|vec|text|mathrm|mathbf)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (m, a, b) => 'x'.repeat(Math.max(a.length, b.length) + 1))
    .replace(/\\[a-zA-Z]+/g, 'x').replace(/[\\^_{}\s]/g, ''); // trong công thức dấu cách không hiện
  return String(line || '').replace(/\$([^$]*)\$/g, (m, a) => tex(a)).replace(/\$/g, '').length;
}

// Tách theo dấu cách nằm NGOÀI công thức $…$.
function mathTokens(s) {
  const tokens = [];
  let cur = '', math = false;
  for (const ch of s) {
    if (ch === '$') math = !math;
    if (!math && /\s/.test(ch)) { if (cur) tokens.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) tokens.push(cur);
  return tokens;
}

/**
 * Ngắt một dòng dài thành nhiều dòng ≤ max ký tự nhìn thấy, không cắt ngang công thức $…$.
 * Dòng cuối quá ngắn (vd chỉ còn "$M$.") thì chia lại hai dòng cuối cho cân, không để chữ mồ côi.
 */
export function wrapLine(line, max = 64) {
  const s = String(line || '').trim();
  if (visibleLen(s) <= max) return [s];
  const tokens = mathTokens(s);
  const rows = [];
  let row = [];
  const len = (r) => visibleLen(r.join(' '));
  for (const t of tokens) {
    if (row.length && len([...row, t]) > max) { rows.push(row); row = [t]; } else row.push(t);
  }
  if (row.length) rows.push(row);
  if (rows.length >= 2 && len(rows[rows.length - 1]) < max * 0.3) {
    const both = [...rows[rows.length - 2], ...rows[rows.length - 1]];
    let best = null;
    for (let k = 1; k < both.length; k++) {
      const a = len(both.slice(0, k)), b = len(both.slice(k));
      if (a > max || b > max) continue;
      if (!best || Math.max(a, b) < best.m) best = { k, m: Math.max(a, b) };
    }
    if (best) rows.splice(rows.length - 2, 2, both.slice(0, best.k), both.slice(best.k));
  }
  return rows.map((r) => r.join(' '));
}

// Dòng nối tiếp (phần sau của một câu bị ngắt) thụt vào: đọc trên bảng biết đâu là câu mới, đâu là câu đang dở.
export const CONT_INDENT = NBSP.repeat(4);

/** Lời giải viết lên bảng: dòng đầu là tên ý + mục tiêu, các dòng sau là lời giải (dòng dài được ngắt, phần sau thụt vào). */
export function solutionLines(part, max = 60) {
  const head = [part.name, part.goal].filter(Boolean).join(' ');
  return [...(head ? [head] : []), ...part.solution.flatMap((l) => wrapLine(l, max).map((r, i) => (i ? CONT_INDENT + r : r)))];
}

/**
 * Dòng lời giải AI viết lên bảng (chat Thầy Bút): mẩu cụt rơi xuống dòng riêng ("$M$.", "nhau.") nối lại vào dòng trên
 * khi dòng trên chưa hết câu; rồi ngắt dòng dài như lời giải (phần sau thụt vào).
 */
export function tidyLines(lines, max = 60) {
  const out = [];
  for (const raw of lines || []) {
    const l = String(raw ?? '').trim();
    if (!l) continue;
    const prev = out[out.length - 1];
    if (prev && visibleLen(l) <= 6 && !/[.:;!?]$/.test(prev.replace(/\$/g, '').trim())) out[out.length - 1] = `${prev} ${l}`;
    else out.push(l);
  }
  return out.flatMap((l) => wrapLine(l, max).map((r, i) => (i ? CONT_INDENT + r : r)));
}

/**
 * Cây gọn để đặt lên bảng: các nút LÁ cùng một cha (giả thiết, cạnh chung, góc đối đỉnh…) gộp thành MỘT ô
 * "BH = CH; AH chung" thay vì mỗi lá một nhánh — sơ đồ hẹp lại, đỡ rối. Nút có nhánh con giữ nguyên.
 * Lá trùng nhau chỉ ghi một lần; căn cứ "gt" không ghi (như sơ đồ trong khung chat).
 * Cho ngắn hơn nữa: căn cứ dài (> WHY_MAX chữ, kiểu "điểm nằm giữa hai đầu mút của một dây") bỏ đi — còn trong khung
 * chat; một nhánh đã phân tích ở chỗ khác thì chỗ sau chỉ ghi "(như trên)", không vẽ lại cả nhánh.
 */
export const WHY_MAX = 20;
const shortWhy = (w) => (w && visibleLen(w) <= WHY_MAX ? w : '');
export function compactTree(n, done = new Map(), parent = null) {
  if (!n) return n;
  // nút chỉ có một con: nhánh con có thể là nhánh chung với anh em của nút (groupKids) → tính theo cha của nút
  const owner0 = n.from.length === 1 && parent ? parent : n;
  const kids = [], seen = new Set(), leaves = [];
  let leafAt = -1;
  for (const c of n.from) {
    const k = nodeKey(c);
    if (seen.has(k)) continue;
    seen.add(k);
    if (c.from.length) {
      // cùng một cha (hai nút anh em suy ra từ cùng một điều) thì để groupKids gộp nhánh chung, không ghi "như trên"
      const owner = done.get(k);
      if (owner && owner !== owner0) { kids.push({ t: `${c.t} (như trên)`, why: '', from: [] }); continue; }
      if (!owner) done.set(k, owner0);
      kids.push(compactTree(c, done, n));
    } else { if (leafAt < 0) leafAt = kids.length; leaves.push(c); }
  }
  // lá "như trên" đã nằm trong kids (không phải leaves) nên giữ nguyên thứ tự
  if (leaves.length === 1) kids.splice(leafAt, 0, { ...leaves[0], why: shortWhy(leaves[0].why) });
  else if (leaves.length > 1) {
    // items: từng ý để vẽ mỗi ý một dòng trong ô (t là bản một dòng cho dàn ý / xuất chữ)
    const items = leaves.map((c) => `${c.t}${whyText({ why: shortWhy(c.why) })}`);
    kids.splice(leafAt, 0, { t: items.join('; '), why: '', from: [], items });
  }
  return { t: n.t, why: shortWhy(n.why), from: kids };
}

/** Tiêu đề ngắn của sơ đồ trên bảng: "a) Sơ đồ phân tích đi lên". */
export function treeTitle(part) {
  return [part.name, 'Sơ đồ phân tích đi lên'].filter(Boolean).join(' ');
}

/** Bản chữ của sơ đồ (gửi AI, tìm kiếm, dự phòng khi xuất ảnh): dàn ý ⇑ của cây gọn, không lặp mục tiêu. */
export function treeLines(part) {
  // boardOutline luôn có dòng tiêu đề riêng ở đầu → bỏ, thay bằng tiêu đề ngắn
  return [treeTitle(part), ...boardOutline({ name: '', goal: '', tree: compactTree(part.tree) }).slice(1)];
}

/** Mục tiêu đoán từ đề gõ tay (cho "Tự lập sơ đồ"): "Chứng minh …" / "Tính …" đầu tiên. */
export function guessGoal(de) {
  const m = String(de || '').match(/(chứng minh|c\/m|tính)[^.;\n]*/i);
  return m ? m[0].replace(/^./, (c) => c.toUpperCase()).trim() : '';
}

/** Dàn ý mẫu cho "Tự lập sơ đồ". */
export function outlineTemplate(goal) {
  const root = goal ? goal.replace(/^(chứng minh|c\/m)\s*/i, '').trim() : 'Điều cần chứng minh';
  return `${root}\n  Điều kiện 1 | lí do\n    Giả thiết | gt\n  Điều kiện 2\n`;
}
