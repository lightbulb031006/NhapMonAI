// Tam giác biết 3 yếu tố (c.c.c, c.g.c, g.c.g, tam giác vuông): kiểm tra dựng được không, tính toạ độ đúng kích thước
// và sinh các bước dựng cho `figure` — vẽ ngay, hoặc dựng từng bước theo SGK (thước, compa, thước đo góc, ê ke)
// để mở phát lại.
// Chuyển từ HinhHocTHCS (tác giả cho phép): khối TRI3 (CASES, geo, steps, drawNow) — đổi sang các bước của construct.js
// (cung compa `arc`, tia theo số đo góc `angle_ray`, đường vuông góc, giao điểm) để hình chạy theo khi kéo đáy.
// Thuần (không phụ thuộc DOM), có test trong tests/js/triangle.test.mjs. Đơn vị: cm (1 đơn vị của hình = 1 cm).
import { DEG } from './geom.js';

export const MAX_SIDE = 40; // cm — dài hơn thì bảng không đủ chỗ (1 cm = 40 px)

// Vai trò A, B, C: cạnh đáy nằm ngang, đỉnh thứ ba ở trên. Tam giác vuông: vuông tại đỉnh thứ nhất (A).
export const TRI_CASES = [
  { k: 'ccc', group: 'Tam giác thường', title: 'Ba cạnh (c.c.c)',
    fields: [{ t: 's', a: 'A', b: 'B' }, { t: 's', a: 'B', b: 'C' }, { t: 's', a: 'C', b: 'A' }], def: [4, 6, 5] },
  { k: 'cgc', group: 'Tam giác thường', title: 'Hai cạnh và góc xen giữa (c.g.c)',
    fields: [{ t: 's', a: 'A', b: 'B' }, { t: 'a', v: 'A' }, { t: 's', a: 'A', b: 'C' }], def: [5, 50, 4] },
  { k: 'gcg', group: 'Tam giác thường', title: 'Một cạnh và hai góc kề (g.c.g)',
    fields: [{ t: 's', a: 'B', b: 'C' }, { t: 'a', v: 'B' }, { t: 'a', v: 'C' }], def: [6, 60, 45] },
  { k: 'v2l', group: 'Tam giác vuông tại A', title: 'Hai cạnh góc vuông',
    fields: [{ t: 's', a: 'A', b: 'B' }, { t: 's', a: 'A', b: 'C' }], def: [3, 4] },
  { k: 'vhl', group: 'Tam giác vuông tại A', title: 'Cạnh huyền và một cạnh góc vuông',
    fields: [{ t: 's', a: 'B', b: 'C', hyp: true }, { t: 's', a: 'A', b: 'B' }], def: [5, 3] },
  { k: 'vha', group: 'Tam giác vuông tại A', title: 'Cạnh huyền và một góc nhọn',
    fields: [{ t: 's', a: 'B', b: 'C', hyp: true }, { t: 'a', v: 'B' }], def: [5, 35] },
];
export const caseOf = (k) => TRI_CASES.find((c) => c.k === k) || null;

// Số kiểu Việt Nam: dấu phẩy, bỏ số 0 thừa (tối đa 2 chữ số thập phân).
export const vnNum = (x) => String(+Number(x).toFixed(2)).replace('.', ',');
const role = (N, r) => (N ? N[r] : r);

/** Nhãn ô nhập: "AB", "BC (cạnh huyền)", "Góc B". N = { A, B, C } tên giáo viên đặt. */
export function fieldLabel(f, N) {
  if (f.t === 'a') return `Góc ${role(N, f.v)}`;
  return `${role(N, f.a)}${role(N, f.b)}${f.hyp ? ' (cạnh huyền)' : ''}`;
}

/** Đọc tên ba đỉnh: "ABC", "MNP", "A B C", "A'B'C'", "A1B1C1". Trả { A, B, C } hoặc null. */
export function parseTriNames(text) {
  const L = (String(text || '').match(/[A-Za-z][0-9]*'*/g) || []).map((x) => x[0].toUpperCase() + x.slice(1));
  if (L.length !== 3 || new Set(L).size !== 3) return null;
  return { A: L[0], B: L[1], C: L[2] };
}

const pol = (p, deg, l) => ({ x: p.x + l * Math.cos(deg * DEG), y: p.y + l * Math.sin(deg * DEG) });

/**
 * Toạ độ ba đỉnh (cm, trục y hướng lên) theo vai trò A, B, C, hoặc { error } (câu báo lỗi dễ hiểu).
 * vals: các số theo đúng thứ tự `fields` của trường hợp.
 */
export function triangleCoords(k, vals, N = null) {
  const G = caseOf(k);
  if (!G) return { error: 'Chưa chọn trường hợp.' };
  const v = (vals || []).slice(0, G.fields.length).map(Number);
  if (v.length < G.fields.length || !v.every((x) => Number.isFinite(x) && x > 0)) {
    return { error: 'Hãy nhập đủ các số đo (số lớn hơn 0).' };
  }
  for (let i = 0; i < v.length; i++) {
    if (G.fields[i].t === 's' && v[i] > MAX_SIDE) return { error: `Cạnh ${fieldLabel(G.fields[i], N)} dài quá (tối đa ${MAX_SIDE} cm cho vừa bảng).` };
    if (G.fields[i].t === 'a' && v[i] >= 180) return { error: `Góc ${role(N, G.fields[i].v)} phải nhỏ hơn 180°.` };
  }
  const [a, b, c] = v;
  const n = (r) => role(N, r);
  if (k === 'ccc') {
    const AB = a, BC = b, CA = c;
    const tests = [[AB, BC, CA, `${n('A')}${n('B')} + ${n('B')}${n('C')}`, `${n('C')}${n('A')}`],
      [BC, CA, AB, `${n('B')}${n('C')} + ${n('C')}${n('A')}`, `${n('A')}${n('B')}`],
      [CA, AB, BC, `${n('C')}${n('A')} + ${n('A')}${n('B')}`, `${n('B')}${n('C')}`]];
    for (const [p, q, r, sum, other] of tests) {
      if (p + q <= r + 1e-9) {
        return { error: `Không tạo được tam giác: ${sum} = ${vnNum(p + q)} cm không lớn hơn ${other} = ${vnNum(r)} cm (bất đẳng thức tam giác).` };
      }
    }
    const x = (AB * AB - CA * CA + BC * BC) / (2 * BC);
    return { P: { B: { x: 0, y: 0 }, C: { x: BC, y: 0 }, A: { x, y: Math.sqrt(Math.max(0, AB * AB - x * x)) } } };
  }
  if (k === 'cgc') return { P: { A: { x: 0, y: 0 }, B: { x: a, y: 0 }, C: pol({ x: 0, y: 0 }, b, c) } };
  if (k === 'gcg') {
    if (b + c >= 180 - 1e-9) return { error: `Tổng hai góc kề: góc ${n('B')} + góc ${n('C')} = ${vnNum(b + c)}° — phải nhỏ hơn 180°.` };
    const AB = (a * Math.sin(c * DEG)) / Math.sin((b + c) * DEG);
    return { P: { B: { x: 0, y: 0 }, C: { x: a, y: 0 }, A: pol({ x: 0, y: 0 }, b, AB) } };
  }
  if (k === 'v2l') return { P: { A: { x: 0, y: 0 }, B: { x: a, y: 0 }, C: { x: 0, y: b } } };
  if (k === 'vhl') {
    if (a <= b + 1e-9) return { error: `Cạnh huyền ${n('B')}${n('C')} phải dài hơn cạnh góc vuông ${n('A')}${n('B')}.` };
    return { P: { A: { x: 0, y: 0 }, B: { x: b, y: 0 }, C: { x: 0, y: Math.sqrt(a * a - b * b) } } };
  }
  if (k === 'vha') {
    if (b >= 90 - 1e-9) return { error: `Góc nhọn ${n('B')} phải nhỏ hơn 90°.` };
    return { P: { B: { x: 0, y: 0 }, C: { x: a, y: 0 }, A: pol({ x: 0, y: 0 }, b, a * Math.cos(b * DEG)) } };
  }
  return { error: 'Chưa chọn trường hợp.' };
}

const r4 = (x) => Math.round(x * 1e4) / 1e4;
const at = (p) => [r4(p.x), r4(p.y)];
// Số chữ số thập phân của độ dài đề cho (để ghi đúng "3,25 cm" thay vì làm tròn 3,3).
const decimals = (x) => { const m = String(+Number(x).toFixed(3)).split('.')[1]; return m ? m.length : 0; };

/**
 * Các bước dựng của figure. opts.construct = true: dựng từng bước theo SGK (mỗi bước hiển thị có `stage` và
 * `caption` để phát lại); false: vẽ ngay (ba điểm tự do + tam giác). opts.numbers (mặc định true): ghi số đo đã cho
 * (độ dài tự cập nhật, góc "auto"). Trả { steps, P } hoặc { error }.
 */
export function triangleSteps(k, vals, N = { A: 'A', B: 'B', C: 'C' }, opts = {}) {
  const geo = triangleCoords(k, vals, N);
  if (geo.error) return geo;
  const G = caseOf(k);
  const v = vals.slice(0, G.fields.length).map(Number);
  const numbers = opts.numbers !== false;
  const P = geo.P;
  const n = (r) => N[r];
  const right = k[0] === 'v';
  // Kí hiệu số đo đã cho: độ dài (tự cập nhật), góc (số đo "auto"), góc vuông.
  const marks = () => {
    const out = [];
    if (right) out.push({ op: 'right_angle', of: [n('B'), n('A'), n('C')] });
    if (!numbers) return out;
    let arcs = 0;
    G.fields.forEach((f, i) => {
      if (f.t === 's') {
        const st = { op: 'length_mark', of: [[n(f.a), n(f.b)]] };
        if (decimals(v[i]) > 1) st.digits = Math.min(3, decimals(v[i]));
        out.push(st);
      } else {
        const [p, q] = ['A', 'B', 'C'].filter((r) => r !== f.v);
        arcs += 1;
        out.push({ op: 'angle_mark', of: [n(p), n(f.v), n(q)], text: 'auto', ...(arcs > 1 ? { arcs } : {}) });
      }
    });
    return out;
  };
  const pt = (r) => ({ op: 'point', id: n(r), at: at(P[r]) });

  if (!opts.construct) {
    // Vẽ ngay: hai đỉnh đáy trước (đáy nằm ngang), rồi đỉnh thứ ba.
    const base = { ccc: ['B', 'C', 'A'], cgc: ['A', 'B', 'C'], gcg: ['B', 'C', 'A'], v2l: ['A', 'B', 'C'], vhl: ['A', 'B', 'C'], vha: ['B', 'C', 'A'] }[k];
    return { P, steps: [...base.map(pt), { op: 'polygon', of: [n('A'), n('B'), n('C')] }, ...marks()] };
  }

  // ---- Dựng từng bước theo SGK
  const T = (...r) => r.map(n).join('');
  const steps = [];
  // Mỗi bước hiển thị: cùng số `stage`; chú thích gắn vào bước HIỆN đầu tiên (bước ẩn không được phát lại).
  const stage = (no, caption, list) => {
    const first = list.findIndex((s) => !s.hidden);
    list.forEach((s, i) => steps.push({ ...s, stage: no, ...(i === first ? { caption } : {}) }));
  };
  const seg = (a, b) => ({ op: 'segment', of: [n(a), n(b)] });
  // near: hướng cung lúc đầu; aim: sau khi giải, cung luôn quay về phía đỉnh cần tìm (kéo đáy vẫn đúng).
  const arc = (id, ce, r, target) => ({ op: 'arc', id, center: n(ce), radius: r4(r), near: at(P[target]), aim: n(target), span: 14 });
  const ray = (id, ve, from, deg, dir, label) => ({ op: 'angle_ray', id, vertex: n(ve), from: n(from), angle: r4(deg), dir, show: 'ray', thin: true, label });
  // left_of: đỉnh cần tìm nằm bên trái cạnh đáy (phía trên) — giữ đúng nhánh giao điểm khi kéo đỉnh đáy.
  const meet = (r, a, b, base) => ({ op: 'intersect', id: n(r), of: [a, b], near: at(P[r]), left_of: base.map(n) });
  const perpRay = () => [
    { op: 'line', id: '#d1', through: [n('A'), n('B')], hidden: true },
    { op: 'perpendicular', id: '#p1', through: n('A'), to: '#d1', show: 'ray', thin: true, label: 'x' },
  ];
  const f = vnNum;
  const [a, b, c] = v;
  if (k === 'ccc') {
    stage(1, `Dùng thước vẽ đoạn thẳng ${T('B', 'C')} = ${f(b)} cm.`, [pt('B'), pt('C'), seg('B', 'C')]);
    stage(2, `Vẽ cung tròn tâm ${n('B')} bán kính ${f(a)} cm.`, [arc('#a1', 'B', a, 'A')]);
    stage(3, `Vẽ cung tròn tâm ${n('C')} bán kính ${f(c)} cm, cắt cung trước tại ${n('A')}.`,
      [arc('#a2', 'C', c, 'A'), meet('A', '#a1', '#a2', ['B', 'C'])]);
    stage(4, `Nối ${T('A', 'B')}, ${T('A', 'C')}. Ta được tam giác ${T('A', 'B', 'C')} có ${T('A', 'B')} = ${f(a)} cm, ${T('B', 'C')} = ${f(b)} cm, ${T('C', 'A')} = ${f(c)} cm.`,
      [seg('A', 'B'), seg('A', 'C'), ...marks()]);
  } else if (k === 'cgc') {
    stage(1, `Dùng thước vẽ đoạn thẳng ${T('A', 'B')} = ${f(a)} cm.`, [pt('A'), pt('B'), seg('A', 'B')]);
    stage(2, `Đặt thước đo góc có tâm tại ${n('A')}, vạch 0° trùng ${T('A', 'B')}, vẽ tia ${n('A')}x tạo với ${T('A', 'B')} góc ${f(b)}°.`,
      [ray('#t1', 'A', 'B', b, 1, 'x')]);
    stage(3, `Trên tia ${n('A')}x lấy điểm ${n('C')} sao cho ${T('A', 'C')} = ${f(c)} cm (dùng compa đặt đoạn thẳng).`,
      [arc('#a1', 'A', c, 'C'), meet('C', '#t1', '#a1', ['A', 'B'])]);
    stage(4, `Nối ${T('B', 'C')}. Ta được tam giác ${T('A', 'B', 'C')} có ${T('A', 'B')} = ${f(a)} cm, góc ${n('A')} = ${f(b)}°, ${T('A', 'C')} = ${f(c)} cm.`,
      [seg('A', 'C'), seg('B', 'C'), ...marks()]);
  } else if (k === 'gcg') {
    stage(1, `Dùng thước vẽ đoạn thẳng ${T('B', 'C')} = ${f(a)} cm.`, [pt('B'), pt('C'), seg('B', 'C')]);
    stage(2, `Đặt thước đo góc có tâm tại ${n('B')}, vạch 0° trùng ${T('B', 'C')}, vẽ tia ${n('B')}x tạo với ${T('B', 'C')} góc ${f(b)}°.`,
      [ray('#t1', 'B', 'C', b, 1, 'x')]);
    stage(3, `Tại ${n('C')} vẽ tia ${n('C')}y tạo với ${T('C', 'B')} góc ${f(c)}° (cùng phía với tia ${n('B')}x). Hai tia cắt nhau tại ${n('A')}.`,
      [ray('#t2', 'C', 'B', c, -1, 'y'), meet('A', '#t1', '#t2', ['B', 'C'])]);
    stage(4, `Nối ${T('A', 'B')}, ${T('A', 'C')}. Ta được tam giác ${T('A', 'B', 'C')} có ${T('B', 'C')} = ${f(a)} cm, góc ${n('B')} = ${f(b)}°, góc ${n('C')} = ${f(c)}°.`,
      [seg('A', 'B'), seg('A', 'C'), ...marks()]);
  } else if (k === 'v2l' || k === 'vhl') {
    const AB = k === 'v2l' ? a : b;
    stage(1, `Dùng thước vẽ đoạn thẳng ${T('A', 'B')} = ${f(AB)} cm.`, [pt('A'), pt('B'), seg('A', 'B')]);
    stage(2, `Dùng ê ke kẻ tia ${n('A')}x vuông góc với ${T('A', 'B')} tại ${n('A')}.`, perpRay());
    if (k === 'v2l') {
      stage(3, `Trên tia ${n('A')}x lấy điểm ${n('C')} sao cho ${T('A', 'C')} = ${f(b)} cm (dùng compa đặt đoạn thẳng).`,
        [arc('#a1', 'A', b, 'C'), meet('C', '#p1', '#a1', ['A', 'B'])]);
      stage(4, `Nối ${T('B', 'C')}. Ta được tam giác ${T('A', 'B', 'C')} vuông tại ${n('A')} có ${T('A', 'B')} = ${f(a)} cm, ${T('A', 'C')} = ${f(b)} cm.`,
        [seg('A', 'C'), seg('B', 'C'), ...marks()]);
    } else {
      stage(3, `Vẽ cung tròn tâm ${n('B')} bán kính ${f(a)} cm, cắt tia ${n('A')}x tại ${n('C')}.`,
        [arc('#a1', 'B', a, 'C'), meet('C', '#p1', '#a1', ['A', 'B'])]);
      stage(4, `Nối ${T('B', 'C')}. Ta được tam giác ${T('A', 'B', 'C')} vuông tại ${n('A')} có cạnh huyền ${T('B', 'C')} = ${f(a)} cm, ${T('A', 'B')} = ${f(b)} cm.`,
        [seg('A', 'C'), seg('B', 'C'), ...marks()]);
    }
  } else if (k === 'vha') {
    const g2 = 90 - b;
    stage(1, `Dùng thước vẽ cạnh huyền ${T('B', 'C')} = ${f(a)} cm.`, [pt('B'), pt('C'), seg('B', 'C')]);
    stage(2, `Đặt thước đo góc có tâm tại ${n('B')}, vạch 0° trùng ${T('B', 'C')}, vẽ tia ${n('B')}x tạo với ${T('B', 'C')} góc ${f(b)}°.`,
      [ray('#t1', 'B', 'C', b, 1, 'x')]);
    stage(3, `Tam giác vuông tại ${n('A')} nên góc ${n('C')} = 90° − ${f(b)}° = ${f(g2)}°. Tại ${n('C')} vẽ tia ${n('C')}y tạo với ${T('C', 'B')} góc ${f(g2)}°, cắt tia ${n('B')}x tại ${n('A')}.`,
      [ray('#t2', 'C', 'B', g2, -1, 'y'), meet('A', '#t1', '#t2', ['B', 'C'])]);
    stage(4, `Ta được tam giác ${T('A', 'B', 'C')} vuông tại ${n('A')} có cạnh huyền ${T('B', 'C')} = ${f(a)} cm, góc ${n('B')} = ${f(b)}°.`,
      [seg('A', 'B'), seg('A', 'C'), ...marks()]);
  }
  return { P, steps };
}
