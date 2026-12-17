// Phát lại từng bước dựng hình `figure`: tách các bước dựng thành "bước hiển thị" và sinh chú thích tiếng Việt.
// Thuần (không phụ thuộc DOM) để test bằng Node; phần hoạt cảnh và thanh điều khiển nằm ở main.js.
// Chuyển từ HinhHocTHCS (tác giả cho phép): ý tưởng anSteps/anDesc (gom bước, chú thích tiếng Việt) —
// ở đây làm lại trên các bước của construct.js chứ không trên hình SVG của họ.
import { stepRefs } from './construct.js';
import { constructionSteps } from './aids.js';

export const POINT_OPS = new Set(['point', 'on', 'midpoint', 'ratio', 'foot', 'intersect', 'tangent_point',
  'centroid', 'circumcenter', 'incenter', 'orthocenter', 'reflect', 'rotate', 'translate', 'angle_point', 'dilate']);
export const CURVE_OPS = new Set(['line', 'parallel', 'perpendicular', 'perp_bisector', 'angle_bisector', 'tangent', 'circle',
  'arc', 'angle_ray']);
export const SHAPE_OPS = new Set(['segment', 'polygon']);
export const MARK_OPS = new Set(['right_angle', 'equal_marks', 'parallel_marks', 'angle_mark', 'length_mark', 'fill']);

const TWO = /^([A-Z][0-9']*)([A-Z][0-9']*)$/;
const POLY_NAMES = { 3: 'tam giác', 4: 'tứ giác', 5: 'ngũ giác', 6: 'lục giác' };

// Số kiểu Việt Nam: dấu phẩy thập phân, bỏ số 0 vô nghĩa.
export function num(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return String(v ?? '');
  return v.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

// Số trong bước: hằng số, hoặc tên thanh trượt {"param": "a"} (ghi đúng tên thanh trượt).
export const numOrParam = (v) => (v && typeof v === 'object' && typeof v.param === 'string' ? v.param
  : num(typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v));

export function indexSteps(steps) {
  if (steps instanceof Map) return steps;
  const m = new Map();
  for (const s of steps || []) if (s && s.id) m.set(s.id, s);
  return m;
}

// Mọi tên có thể bị tham chiếu trong một bước (để biết bước vẽ dùng những điểm nào): hàm chung stepRefs của construct.js.
export const refIds = (s) => stepRefs(s);

// ---------------------------------------------------------------- tên gọi
// Tên hiện trên hình của một bước ("label" nếu có, không thì "id").
const labelOf = (s) => (s ? (s.label ?? s.id) : null);
// Tên một tham chiếu: id đã dựng, hoặc cặp điểm kiểu "BC" (đường thẳng qua B và C — construct.js cho phép).
function refLabel(ref, map) {
  if (typeof ref !== 'string') return String(ref ?? '');
  if (map.has(ref)) return labelOf(map.get(ref));
  const m = ref.match(TWO);
  if (m && map.has(m[1]) && map.has(m[2])) return labelOf(map.get(m[1])) + labelOf(map.get(m[2]));
  return ref;
}
const names = (list, map) => (list || []).map((r) => refLabel(r, map)).join(', ');
const joined = (list, map) => (list || []).map((r) => refLabel(r, map)).join('');

export function kindOf(ref, map) {
  const s = typeof ref === 'string' ? map.get(ref) : null;
  if (s) {
    if (s.op === 'circle' || s.op === 'arc') return 'circle';
    if (CURVE_OPS.has(s.op)) return 'line';
    if (POINT_OPS.has(s.op)) return 'point';
    return 'other';
  }
  return typeof ref === 'string' && TWO.test(ref) ? 'line' : 'other';
}

// Tên ngắn của một đường: đường tròn ghi "(O)", đường thẳng ghi tên của nó.
export function curveShort(ref, map) {
  const s = typeof ref === 'string' ? map.get(ref) : null;
  if (s && (s.op === 'circle' || s.op === 'arc')) {
    const n = s.center ? refLabel(s.center, map) : labelOf(s);
    return `(${n})`;
  }
  return refLabel(ref, map);
}
// Tên dài: "đường tròn (O)", "đường thẳng d", "đoạn thẳng BC", "tia Ax".
export function curveLong(ref, map) {
  const s = typeof ref === 'string' ? map.get(ref) : null;
  if (kindOf(ref, map) === 'circle') return `đường tròn ${curveShort(ref, map)}`;
  const show = s?.show;
  const kind = show === 'segment' ? 'đoạn thẳng' : show === 'ray' ? 'tia' : 'đường thẳng';
  return `${kind} ${refLabel(ref, map)}`;
}

// ---------------------------------------------------------------- chú thích từng bước
/** Chú thích tiếng Việt cho MỘT bước dựng. `ctx` là mảng bước hoặc Map id → bước (để tra tên). */
export function describeStep(step, ctx = []) {
  if (!step || !step.op) return 'Vẽ thêm';
  // Chú thích viết sẵn (vd. các bước dựng tam giác theo SGK) được ưu tiên.
  if (typeof step.caption === 'string' && step.caption.trim()) return step.caption.trim();
  const map = indexSteps(ctx);
  const s = step;
  const id = labelOf(s) || '';
  const R = (r) => refLabel(r, map);
  switch (s.op) {
    case 'point': return `Lấy điểm ${id}`;
    case 'on': return `Lấy điểm ${id} trên ${curveLong(s.of, map)}`;
    case 'midpoint': return `Lấy ${id} là trung điểm của ${joined(s.of, map)}`;
    case 'ratio': {
      const [a, b] = (s.of || []).map(R);
      return `Lấy điểm ${id} sao cho ${a}${id} = ${numOrParam(s.t)}·${a}${b}`;
    }
    case 'foot': return `Kẻ ${R(s.from)}${id} vuông góc với ${R(s.to)} tại ${id}`;
    case 'intersect': {
      const [a, b] = (s.of || []).map((r) => curveShort(r, map));
      return `Gọi ${id} là giao điểm của ${a} và ${b}`;
    }
    case 'tangent_point':
      return `Gọi ${id} là tiếp điểm của tiếp tuyến kẻ từ ${R(s.from)} tới ${curveLong(s.circle, map)}`;
    case 'centroid': return `Lấy ${id} là trọng tâm tam giác ${joined(s.of, map)}`;
    case 'circumcenter': return `Lấy ${id} là tâm đường tròn ngoại tiếp tam giác ${joined(s.of, map)}`;
    case 'incenter': return `Lấy ${id} là tâm đường tròn nội tiếp tam giác ${joined(s.of, map)}`;
    case 'orthocenter': return `Lấy ${id} là trực tâm tam giác ${joined(s.of, map)}`;
    case 'reflect': {
      const over = kindOf(s.over, map) === 'point' ? `điểm ${R(s.over)}` : curveLong(s.over, map);
      return `Lấy ${id} là điểm đối xứng của ${R(s.of)} qua ${over}`;
    }
    case 'rotate':
      return `Lấy ${id} là ảnh của ${R(s.of)} khi quay quanh ${R(s.around)} một góc ${numOrParam(s.angle)}°`;
    case 'dilate':
      return `Lấy ${id} là ảnh của ${R(s.of)} qua phép vị tự tâm ${R(s.center)} tỉ số ${numOrParam(s.k)}`;
    case 'param':
      return `Tạo thanh trượt ${s.id} (từ ${num(Number(s.min ?? 0))} đến ${num(Number(s.max ?? 10))})`;
    case 'translate':
      return `Lấy ${id} là ảnh của ${R(s.of)} qua phép tịnh tiến theo vectơ ${joined(s.by, map)}`;
    case 'angle_point': {
      const v = R(s.vertex), len = s.length !== undefined ? `, ${v}${id} = ${numOrParam(s.length)} cm` : '';
      return `Lấy điểm ${id} sao cho góc ${R(s.from)}${v}${id} = ${numOrParam(s.angle)}°${len}`;
    }
    case 'angle_ray': {
      const v = R(s.vertex);
      return `Vẽ tia ${v}${s.label || ''} tạo với ${v}${R(s.from)} góc ${numOrParam(s.angle)}°`;
    }
    case 'arc': {
      const c = R(s.center);
      if (s.through) return `Vẽ cung tròn tâm ${c} đi qua ${R(s.through)}`;
      return `Vẽ cung tròn tâm ${c} bán kính ${numOrParam(s.radius)} cm`;
    }
    case 'line': {
      const through = s.through || [];
      const ab = joined(through, map);
      if (s.show === 'segment') return `Vẽ đoạn thẳng ${ab}`;
      if (s.show === 'ray') return `Vẽ tia ${ab}`;
      // Điểm phụ AI đặt ẩn (chỉ để xác định phương của đường) không nên xuất hiện trong chú thích.
      const vis = through.filter((r) => !map.get(r)?.hidden);
      if (s.label) return vis.length ? `Kẻ đường thẳng ${s.label} đi qua ${names(vis, map)}` : `Kẻ đường thẳng ${s.label}`;
      if (vis.length === through.length) return `Kẻ đường thẳng ${ab}`;
      return vis.length ? `Kẻ đường thẳng đi qua ${names(vis, map)}` : 'Kẻ một đường thẳng';
    }
    case 'parallel':
      return `Kẻ đường thẳng${s.label ? ` ${s.label}` : ''} qua ${R(s.through)} song song với ${R(s.to)}`;
    case 'perpendicular':
      return `Kẻ đường thẳng${s.label ? ` ${s.label}` : ''} qua ${R(s.through)} vuông góc với ${R(s.to)}`;
    case 'perp_bisector': return `Kẻ đường trung trực của đoạn thẳng ${joined(s.of, map)}`;
    case 'angle_bisector': {
      const [a, b, c] = (s.of || []).map(R);
      return `Kẻ tia phân giác của góc ${a}${b}${c}`;
    }
    case 'tangent': return `Kẻ tiếp tuyến của ${curveLong(s.circle, map)} tại ${R(s.at)}`;
    case 'circle': {
      if (s.incircle) return `Vẽ đường tròn nội tiếp tam giác ${joined(s.incircle, map)}`;
      if (s.excircle) {
        const [a] = (s.excircle || []).map(R);
        return `Vẽ đường tròn bàng tiếp trong góc ${a} của tam giác ${joined(s.excircle, map)}`;
      }
      if (s.center) {
        const c = R(s.center);
        if (s.tangent_to) return `Vẽ đường tròn tâm ${c} tiếp xúc với ${R(s.tangent_to)}`;
        if (s.through) return `Vẽ đường tròn tâm ${c} đi qua ${R(s.through)}`;
        return `Vẽ đường tròn tâm ${c} bán kính ${numOrParam(s.radius)}`;
      }
      if (Array.isArray(s.through)) return `Vẽ đường tròn đi qua ${names(s.through, map)}`;
      if (s.diameter) return `Vẽ đường tròn đường kính ${joined(s.diameter, map)}`;
      return 'Vẽ đường tròn';
    }
    case 'segment':
      return `${s.dashed ? 'Kẻ' : 'Vẽ'} đoạn thẳng ${joined(s.of, map)}${s.dashed ? ' (nét đứt)' : ''}`;
    case 'polygon': {
      const n = (s.of || []).length;
      return `Vẽ ${POLY_NAMES[n] || 'đa giác'} ${joined(s.of, map)}`;
    }
    case 'right_angle': return `Kí hiệu góc vuông tại ${R((s.of || [])[1])}`;
    case 'equal_marks': {
      const segs = (s.of || []).map((pair) => joined(pair, map)).filter(Boolean);
      return `Kí hiệu các đoạn ${segs.join(', ')} bằng nhau`;
    }
    case 'parallel_marks': {
      const segs = (s.of || []).map((pair) => joined(pair, map)).filter(Boolean);
      return `Kí hiệu các đoạn ${segs.join(', ')} song song`;
    }
    case 'angle_mark': {
      const g = joined(s.of, map);
      const auto = s.text && s.text !== 'auto' ? ` bằng ${s.text}` : '';
      return `Kí hiệu góc ${g}${auto}`;
    }
    case 'length_mark': {
      const segs = (s.of || []).map((pair) => joined(pair, map)).filter(Boolean);
      return `Ghi độ dài đoạn ${segs.join(', ')}`;
    }
    case 'fill': {
      if (s.circle) return `Tô màu hình tròn ${curveShort(s.circle, map)}`;
      // Đỉnh chưa có tên (giao điểm ẩn '#x…') không ghi vào chú thích.
      const named = (s.of || []).filter((r) => !String(r).startsWith('#'));
      return named.length >= 2 ? `Tô màu miền ${joined(named, map)}` : 'Tô màu một miền';
    }
    case 'locus': {
      // Điểm chạy trên đường của nó (điểm `on`) hoặc trên đường đi `path` (tên đường / cặp điểm).
      const d = map.get(s.driver);
      const way = d?.op === 'on' ? d.of : Array.isArray(s.path) ? joined(s.path, map) : s.path;
      const on = way ? ` chạy trên ${d?.op === 'on' || !Array.isArray(s.path) ? curveLong(way, map) : `đoạn thẳng ${way}`}` : ' chạy';
      return `Vẽ quỹ tích của điểm ${R(s.point)} khi điểm ${R(s.driver)}${on}`;
    }
    default: return 'Vẽ thêm';
  }
}

// ---------------------------------------------------------------- gom thành bước hiển thị
const lower = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);

// Bỏ chú thích trùng ý: "Kẻ AH vuông góc với BC tại H" đã nói việc vẽ đoạn AH.
function redundantSegment(seg, raw) {
  if (seg.op !== 'segment' || (seg.of || []).length !== 2) return false;
  const pair = new Set(seg.of);
  return raw.some((p) => p.op === 'foot' && pair.has(p.id) && pair.has(p.from));
}

export function groupCaption(raw, ctx = []) {
  const map = indexSteps(ctx);
  // Bước có chú thích viết sẵn: chú thích đó là chú thích của cả bước hiển thị.
  const given = raw.find((s) => typeof s.caption === 'string' && s.caption.trim());
  if (given) return given.caption.trim();
  const many = raw.length > 1;
  const parts = [];
  for (const s of raw) {
    // Điểm tự do trong bước gộp chỉ "hiện ra" cùng hình, không cần câu riêng.
    if (many && s.op === 'point') continue;
    if (many && redundantSegment(s, raw)) continue;
    const t = describeStep(s, map);
    if (t && !parts.includes(t)) parts.push(t);
  }
  if (!parts.length) parts.push(describeStep(raw[0], map));
  const head = parts.slice(0, 2);
  return head.map((t, i) => (i ? lower(t) : t)).join(', rồi ') + (parts.length > 2 ? '…' : '');
}

/**
 * Nét dựng của hình (bài mẫu, tam giác theo số đo, hình Thầy Bút dựng): cung compa, tia thước đo góc, đường / đường tròn
 * nét mảnh, bước ghi `construction: true`. Vẽ xong thì ẩn đi cho hình gọn (chỉ còn A, B, C…); chỉ hiện khi phát lại
 * hoặc khi giáo viên bật "Hiện nét dựng". Quy tắc ở aids.js (constructionSteps); giữ tên cũ cho main.js.
 */
export const aidSteps = (steps) => constructionSteps(steps);

/** Có nên mời "Từng bước" không: chỉ khi phát lại được từ 2 bước hiển thị trở lên (hình "Vẽ ngay" chỉ có 1 bước). */
export function canReplay(steps) {
  try {
    return displaySteps(steps || []).length > 1;
  } catch {
    return false;
  }
}

/**
 * Tách các bước của một figure thành danh sách BƯỚC HIỂN THỊ theo đúng thứ tự dựng.
 * - bỏ bước `hidden` (điểm/đường phụ AI đặt);
 * - các điểm liên tiếp đều được một bước vẽ (đoạn, đa giác, đường, đường tròn) dùng tới thì gộp vào bước đó;
 * - kí hiệu (góc, góc vuông, gạch bằng nhau) gộp vào bước ngay trước (hiện ở cuối bước).
 * Trả [{ index, raw, points, curves, marks, caption }].
 */
export function displaySteps(steps, ctx) {
  const map = indexSteps(ctx || steps || []);
  // Thanh trượt (`param`) không phải nét vẽ: không thành bước phát lại.
  // Bước người dùng ẩn (`userHidden`, Prompt 18) không vẽ nên cũng không thành bước phát lại.
  const vis = (steps || []).filter((s) => s && s.op && !s.hidden && !s.userHidden && s.op !== 'param');
  const groups = [];
  let pending = [];
  let stage = null; // `stage`: các bước liên tiếp cùng số stage là MỘT bước hiển thị (bước dựng viết sẵn theo SGK)
  const flush = () => { for (const p of pending) groups.push([p]); pending = []; };
  for (const s of vis) {
    if (s.stage !== undefined && s.stage !== null) {
      flush();
      if (stage !== null && stage === s.stage && groups.length) groups[groups.length - 1].push(s);
      else groups.push([s]);
      stage = s.stage;
      continue;
    }
    stage = null;
    if (POINT_OPS.has(s.op)) { pending.push(s); continue; }
    if (CURVE_OPS.has(s.op) || SHAPE_OPS.has(s.op)) {
      const refs = refIds(s);
      if (pending.length && pending.every((p) => refs.includes(p.id))) { groups.push([...pending, s]); pending = []; }
      else { flush(); groups.push([s]); }
      continue;
    }
    flush();
    if (MARK_OPS.has(s.op) && groups.length) groups[groups.length - 1].push(s);
    else groups.push([s]);
  }
  flush();
  // NV-4: kí hiệu thêm sau (nằm cuối danh sách bước, không thuộc giai đoạn viết sẵn) hiện ở bước hiển thị ĐẦU TIÊN đã có
  // đủ các điểm nó dùng, không dồn về bước cuối.
  const at = new Map(); // id → bước hiển thị đầu tiên có nó
  groups.forEach((g, i) => { for (const s of g) if (s.id && !at.has(s.id)) at.set(s.id, i); });
  const all = indexSteps(steps || []);
  const memo = new Map();
  const avail = (id, depth = 0) => {
    if (at.has(id)) return at.get(id);
    if (memo.has(id)) return memo.get(id);
    const s = all.get(id);
    memo.set(id, 0);
    // Bước ẩn (điểm phụ): có ngay khi các bước nó dùng đã có.
    const v = s && depth < 50 ? Math.max(0, ...refIds(s).map((r) => avail(r, depth + 1))) : 0;
    memo.set(id, v);
    return v;
  };
  for (let gi = groups.length - 1; gi > 0; gi--) {
    for (const s of [...groups[gi]]) {
      if (!MARK_OPS.has(s.op) || (s.stage !== undefined && s.stage !== null)) continue;
      const need = Math.max(0, ...refIds(s).map((r) => avail(r)));
      if (need >= gi) continue;
      groups[gi].splice(groups[gi].indexOf(s), 1);
      groups[need].push(s);
    }
  }
  for (let i = groups.length - 1; i >= 0; i--) if (!groups[i].length) groups.splice(i, 1);
  return groups.map((raw, index) => ({
    index,
    raw,
    points: raw.filter((s) => POINT_OPS.has(s.op)),
    curves: raw.filter((s) => CURVE_OPS.has(s.op) || SHAPE_OPS.has(s.op)),
    marks: raw.filter((s) => MARK_OPS.has(s.op)),
    caption: groupCaption(raw, map),
  }));
}
