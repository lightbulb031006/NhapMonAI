// Bài dựng hình mẫu lớp 6–9: thư viện hình dựng có hướng dẫn, mở bằng phát lại từng bước (kèm dụng cụ).
// Chuyển từ HinhHocTHCS (tác giả cho phép): nội dung khối "HƯỚNG DẪN VẼ TỪNG BƯỚC" (GUIDES: 14+ hình tứ giác lớp 8
// dựng theo định nghĩa rồi dấu hiệu nhận biết, các bài dựng lớp 6, 7, 8, 9). Họ ghi toạ độ SVG của từng điểm; ở đây
// viết lại thành BƯỚC của construct.js (cung compa, giao điểm, tia theo số đo góc, đường vuông góc…) nên hình đúng
// quan hệ dựng và kéo điểm tự do vẫn giữ quan hệ. Chỉ các điểm xuất phát mang toạ độ (đơn vị cm, trục y hướng lên).
//
// Mỗi bài: { id, lop, chuong, ten, steps }. Mỗi bước hiển thị khi phát lại = một `stage`, chú thích viết sẵn ở `caption`
// (replay.js đọc). Thuần (không phụ thuộc DOM), có test trong tests/js/lessons.test.mjs.
// Đổi so với bản gốc: "Đường tròn (O; R)" và "Đường kính" chuyển sang lớp 9 (chương trình Kết nối tri thức học đường
// tròn ở lớp 9); bỏ "Hình quạt tròn" (cung đậm chưa vẽ được bằng bước dựng — cung compa luôn là nét mảnh).

export const LESSON_NOTE = 'Hình dựng theo nội dung bài học, kiểm tra lại số liệu khi dùng.';
export const GRADES = [6, 7, 8, 9];

// ---------------------------------------------------------------- bước dựng viết gọn
const pairOf = (p) => (Array.isArray(p) ? p : [p[0], p.slice(1)]); // 'AB' → ['A', 'B'] (tên một chữ cái)
const R = (r) => (typeof r === 'string' ? { through: r } : { radius: r }); // bán kính: số cm, hoặc "qua điểm"

const pt = (id, x, y) => ({ op: 'point', id, at: [x, y] });
const seg = (a, b, o) => ({ op: 'segment', of: [a, b], ...o });
const dseg = (a, b) => seg(a, b, { dashed: true });
const segs = (...list) => list.map((p) => seg(...pairOf(p)));
const line = (id, a, b, o) => ({ op: 'line', id, through: [a, b], ...o });
const hline = (id, a, b) => line(id, a, b, { hidden: true });
const ray = (id, a, b, o) => line(id, a, b, { show: 'ray', ...o });
const circle = (id, center, r, o) => ({ op: 'circle', id, center, ...R(r), ...o });
const on = (id, of, near) => ({ op: 'on', id, of, near });
const mid = (id, a, b) => ({ op: 'midpoint', id, of: [a, b] });
const ratio = (id, a, b, t) => ({ op: 'ratio', id, of: [a, b], t });
const foot = (id, from, to) => ({ op: 'foot', id, from, to });
const meet = (id, a, b, o) => ({ op: 'intersect', id, of: [a, b], ...o });
// Cung compa: `aim` = điểm (dựng sau) mà cung quay về phía đó; span = nửa góc cung.
const arc = (id, center, r, aim, o) => ({ op: 'arc', id, center, ...R(r), ...(aim ? { aim } : {}), span: 14, ...o });
// K-08: compa mở bằng một đoạn có sẵn (vd. "bằng AB"): cung qua điểm ẩn = tâm tịnh tiến theo vectơ AB, nên bán kính
// luôn bằng AB khi kéo A, B (không dùng số cm cố định — kéo điểm thì kí hiệu "bằng nhau" vẫn đúng).
const arcSeg = (id, center, ab, aim, o) => {
  const [a, b] = pairOf(ab);
  return [{ op: 'translate', id: `${id}r`, of: center, by: [a, b], hidden: true }, arc(id, center, `${id}r`, aim, o)];
};
// Điểm đặt sao cho đoạn (from → id) song song, cùng chiều và bằng đoạn ab (tam giác thứ hai "bằng" tam giác thứ nhất).
const copyPt = (id, from, ab) => ({ op: 'translate', id, of: from, by: pairOf(ab) });
// Tia theo số đo góc (thước đo góc): tia gốc v tạo với tia v→from một góc deg; dir −1 = cùng chiều kim đồng hồ.
const aray = (id, v, from, deg, o) => ({ op: 'angle_ray', id, vertex: v, from, angle: deg, dir: 1, show: 'ray', thin: true, ...o });
const apt = (id, v, from, deg, length, o) => ({ op: 'angle_point', id, vertex: v, from, angle: deg, dir: 1,
  ...(length !== undefined ? { length } : {}), ...o });
// Đường vuông góc dựng bằng ê ke (mặc định: tia nét mảnh, phía bên trái của đường gốc theo chiều của nó).
const perp = (id, through, to, o) => ({ op: 'perpendicular', id, through, to, show: 'ray', thin: true, ...o });
const par = (id, through, to, o) => ({ op: 'parallel', id, through, to, thin: true, ...o });
const pbis = (id, a, b, o) => ({ op: 'perp_bisector', id, of: [a, b], ...o });
// Điểm `id` trên đường `curve`, cách `center` một khoảng r (đặt bằng compa/thước — vòng tròn phụ ẩn).
const cut = (id, curve, center, r, pick) => [circle(`#k${id}`, center, r, { hidden: true }), meet(id, curve, `#k${id}`, pick)];
const right = (a, v, b, o) => ({ op: 'right_angle', of: [a, v, b], ...o });
const ang = (a, v, b, arcs = 1, o) => ({ op: 'angle_mark', of: [a, v, b], ...(arcs > 1 ? { arcs } : {}), ...o });
const angA = (a, v, b, arcs = 1) => ang(a, v, b, arcs, { text: 'auto' }); // kèm số đo, tự cập nhật
const ticks = (list, count = 1) => ({ op: 'equal_marks', of: list.map(pairOf), ...(count > 1 ? { count } : {}) });
const pars = (list, count = 1) => ({ op: 'parallel_marks', of: list.map(pairOf), ...(count > 1 ? { count } : {}) });
const lens = (...list) => ({ op: 'length_mark', of: list.map(pairOf) });
const LEFT = (a, b) => ({ left_of: [a, b] }); // chọn giao điểm nằm bên trái đường có hướng a → b
const NOT = (a) => ({ not: a });

/** Ghép các giai đoạn [chú thích, ...bước] thành danh sách bước có `stage` + `caption` (chú thích ở bước hiện đầu tiên). */
export function buildStages(stages) {
  const steps = [];
  stages.forEach(([caption, ...items], i) => {
    const list = items.flat(3).filter(Boolean);
    const first = list.findIndex((s) => !s.hidden);
    if (first < 0) throw new Error(`Bước ${i + 1} không có gì để vẽ`);
    list.forEach((s, j) => steps.push({ ...s, stage: i + 1, ...(j === first ? { caption } : {}) }));
  });
  return steps;
}

// ---------------------------------------------------------------- danh sách bài
const LIST = [];
const slug = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function add(lop, chuong, ten, stages) {
  let id = `${lop}-${slug(ten)}`;
  while (LIST.some((x) => x.id === id)) id += '-2';
  LIST.push({ id, lop, chuong, ten, steps: buildStages(stages) });
}

// ---- các đoạn dựng dùng lại nhiều lần
const base = (a, b, len, what = 'đoạn thẳng') => [`Dùng thước vẽ ${what} ${a}${b} = ${len} cm.`,
  pt(a, 0, 0), pt(b, Number(String(len).replace(',', '.')), 0), seg(a, b)];
// Tam giác ABC "bất kì" dùng chung (nhọn, cạnh đáy BC nằm ngang).
const TRI = { A: [1.5, 4.2], B: [0, 0], C: [6, 0] };
const tri = (P = TRI, cap = 'Dùng thước vẽ tam giác ABC (nối AB, BC, CA).') =>
  [cap, pt('A', ...P.A), pt('B', ...P.B), pt('C', ...P.C), ...segs('AB', 'BC', 'CA')];

// Hình vuông cạnh 4 (lớp 6; lớp 8 "hình thoi có một góc vuông"): AB, vuông góc tại A, hai cung compa → C.
const squareStages = (last) => [
  base('A', 'B', 4),
  ['Dùng ê ke kẻ tia Ax vuông góc với AB tại A, rồi dùng thước lấy D trên tia sao cho AD = 4 cm.',
    hline('#ab', 'A', 'B'), perp('#pA', 'A', '#ab', { label: 'x' }), cut('D', '#pA', 'A', 'B', LEFT('A', 'B')), seg('A', 'D'), right('B', 'A', 'D')],
  ['Mở compa bằng 4 cm, đặt kim tại D vẽ một cung tròn.', arc('#a1', 'D', 'A', 'C')],
  ['Đặt kim compa tại B, vẽ cung tròn bán kính 4 cm cắt cung trước tại C (CD = CB = 4 cm).',
    arc('#a2', 'B', 'A', 'C'), meet('C', '#a1', '#a2', NOT('A'))],
  [last, ...segs('DC', 'BC'), ticks(['AB', 'BC', 'CD', 'DA']), right('A', 'B', 'C'), right('B', 'C', 'D'), right('C', 'D', 'A')],
];
// Hình chữ nhật 6 × 4: AB, vuông góc tại A (D), vuông góc tại B (C), nối DC.
const rectStages = (last) => [
  base('A', 'B', 6),
  ['Dùng ê ke kẻ tia vuông góc với AB tại A, rồi dùng thước lấy D trên tia sao cho AD = 4 cm (góc A = 90°).',
    hline('#ab', 'A', 'B'), perp('#pA', 'A', '#ab'), cut('D', '#pA', 'A', 4, LEFT('A', 'B')), seg('A', 'D'), right('B', 'A', 'D')],
  ['Dùng ê ke kẻ tia vuông góc với AB tại B (cùng phía với D), lấy C trên tia sao cho BC = 4 cm (góc B = 90°).',
    perp('#pB', 'B', '#ab'), cut('C', '#pB', 'B', 4, LEFT('A', 'B')), seg('B', 'C'), right('A', 'B', 'C')],
  ['Dùng thước nối D với C.', seg('D', 'C')],
  [last, right('B', 'C', 'D'), right('C', 'D', 'A'), ticks(['AB', 'DC']), ticks(['AD', 'BC'], 2)],
];
// Hình thoi cạnh 4, góc A = 60°.
const rhombusStages = (last, cap4 = 'Mở compa bằng 4 cm (bằng AB), đặt kim tại D vẽ một cung tròn.') => [
  base('A', 'B', 4),
  ['Đặt thước đo góc có tâm tại A, vạch 0° trùng AB, vẽ tia Ax tạo với AB góc 60°; trên tia lấy D sao cho AD = 4 cm.',
    aray('#t1', 'A', 'B', 60, { label: 'x' }), apt('D', 'A', 'B', 60), seg('A', 'D')],
  [cap4, arc('#a1', 'D', 'A', 'C')],
  ['Đặt kim compa tại B, vẽ cung tròn bán kính 4 cm cắt cung trước tại C.', arc('#a2', 'B', 'A', 'C'), meet('C', '#a1', '#a2', NOT('A'))],
  [last, ...segs('DC', 'BC'), ticks(['AB', 'BC', 'CD', 'DA'])],
];
// Hình bình hành: AB = 6, góc A = 60°, AD = 4 (đầu chung của các bài hình bình hành).
const bhHead = () => [
  base('A', 'B', 6),
  ['Đặt thước đo góc có tâm tại A, vạch 0° trùng AB, vẽ tia Ax tạo với AB góc 60°; dùng thước lấy D trên tia sao cho AD = 4 cm.',
    aray('#t1', 'A', 'B', 60, { label: 'x' }), apt('D', 'A', 'B', 60, 4), seg('A', 'D')],
];
const bhStages = (last) => [...bhHead(),
  ['Mở compa bằng 6 cm (bằng AB), đặt kim tại D vẽ một cung tròn.', arcSeg('#a1', 'D', 'AB', 'C')],
  ['Mở compa bằng 4 cm (bằng AD), đặt kim tại B vẽ cung tròn cắt cung trước tại C.', arcSeg('#a2', 'B', 'AD', 'C'), meet('C', '#a1', '#a2', LEFT('D', 'B'))],
  [last, ...segs('DC', 'BC'), ticks(['AB', 'DC']), ticks(['AD', 'BC'], 2)],
];
// Hình thang cân: đáy DC = 8 cm, hai góc kề đáy 65°, cạnh bên 3,3 cm.
const htcStages = () => [
  base('D', 'C', 8, 'đáy lớn'),
  ['Đặt thước đo góc có tâm tại D, vạch 0° trùng DC, vẽ tia Dx tạo với DC góc 65°; trên tia lấy A sao cho DA = 3,3 cm.',
    aray('#t1', 'D', 'C', 65, { label: 'x' }), apt('A', 'D', 'C', 65, 3.3), seg('D', 'A')],
  ['Làm tương tự tại C: vẽ tia Cy tạo với CD góc 65° (cùng phía với A), lấy B trên tia sao cho CB = 3,3 cm.',
    aray('#t2', 'C', 'D', 65, { dir: -1, label: 'y' }), apt('B', 'C', 'D', 65, 3.3, { dir: -1 }), seg('C', 'B')],
  ['Nối A với B. A và B cùng cách DC một khoảng như nhau nên AB // DC: ABCD là hình thang có hai góc kề đáy D, C bằng 65°.',
    seg('A', 'B'), angA('C', 'D', 'A'), angA('D', 'C', 'B'), pars(['AB', 'DC'])],
];
// Lục giác đều nội tiếp đường tròn (O; 3 cm): đặt liên tiếp các dây bằng bán kính.
const hexStages = () => [
  ['Dùng compa vẽ đường tròn tâm O, bán kính 3 cm; lấy một điểm A trên đường tròn.',
    pt('O', 0, 0), circle('#c', 'O', 3), on('A', '#c', [3, 0])],
  ['Giữ nguyên độ mở compa (bằng bán kính), đặt kim tại A vẽ cung cắt đường tròn tại B và F.',
    arc('#aB', 'A', 'O', 'B'), arc('#aF', 'A', 'O', 'F'), meet('B', '#aB', '#c', LEFT('O', 'A')), meet('F', '#aF', '#c', LEFT('A', 'O'))],
  ['Lần lượt đặt kim tại B và F, cùng độ mở, vẽ cung cắt đường tròn tại C và E.',
    arc('#aC', 'B', 'O', 'C'), arc('#aE', 'F', 'O', 'E'), meet('C', '#aC', '#c', NOT('A')), meet('E', '#aE', '#c', NOT('A'))],
  ['Đặt kim tại C, vẽ cung cắt đường tròn tại D (cũng chính là điểm vẽ được từ E).',
    arc('#aD', 'C', 'O', 'D'), meet('D', '#aD', '#c', NOT('B'))],
  ['Nối A, B, C, D, E, F. Sáu cạnh đều bằng bán kính 3 cm nên ABCDEF là lục giác đều.',
    ...segs('AB', 'BC', 'CD', 'DE', 'EF', 'FA'), ticks(['AB', 'BC', 'CD', 'DE', 'EF', 'FA'])],
];
// Hai tam giác ABC, DEF theo g.c.g (đáy BC = L1, EF = L2, hai góc kề aB, aC).
function gcgStages(L1, L2, aB, aC, last, equalSides) {
  const E = L1 + 2.5;
  return [
    [`Tam giác ABC: dùng thước vẽ BC = ${L1} cm.`, pt('B', 0, 0), pt('C', L1, 0), seg('B', 'C')],
    [`Đặt thước đo góc có tâm tại B, vạch 0° trùng BC, vẽ tia Bx tạo với BC góc ${aB}°.`, aray('#t1', 'B', 'C', aB, { label: 'x' })],
    [`Tại C vẽ tia Cy tạo với CB góc ${aC}° (cùng phía với Bx); hai tia cắt nhau tại A. Kẻ AB, AC.`,
      aray('#t2', 'C', 'B', aC, { dir: -1, label: 'y' }), meet('A', '#t1', '#t2'), ...segs('AB', 'AC')],
    // K-08: EF = BC thật (kéo B, C thì EF theo) khi bài ghi kí hiệu BC = EF.
    [`Tam giác DEF: vẽ EF = ${L2} cm.`, pt('E', E, 0), equalSides ? copyPt('F', 'E', 'BC') : pt('F', E + L2, 0), seg('E', 'F')],
    [`Vẽ góc E = ${aB}°, góc F = ${aC}° (cùng phía); hai tia cắt nhau tại D. Kẻ DE, DF.`,
      aray('#t3', 'E', 'F', aB, { label: 'z' }), aray('#t4', 'F', 'E', aC, { dir: -1, label: 't' }), meet('D', '#t3', '#t4'), ...segs('DE', 'DF')],
    [last, ang('C', 'B', 'A'), ang('F', 'E', 'D'), ang('B', 'C', 'A', 2), ang('E', 'F', 'D', 2),
      ...(equalSides ? [ticks(['BC', 'EF'])] : [])],
  ];
}

// ================================================================ LỚP 6
const C6A = 'Một số hình phẳng trong thực tiễn';
const C6B = 'Những hình hình học cơ bản';
add(6, C6A, 'Tam giác đều', [
  base('A', 'B', 5),
  ['Mở compa bằng 5 cm (bằng AB), đặt kim tại A vẽ một cung tròn.', arc('#a1', 'A', 'B', 'C')],
  ['Đặt kim compa tại B, vẽ cung tròn bán kính 5 cm cắt cung trước tại C (CA = CB = 5 cm).',
    arc('#a2', 'B', 'A', 'C'), meet('C', '#a1', '#a2', LEFT('A', 'B'))],
  ['Nối CA, CB. Tam giác ABC có ba cạnh bằng nhau (AB = BC = CA = 5 cm) nên là tam giác đều.',
    ...segs('AC', 'BC'), ticks(['AB', 'BC', 'CA'])],
]);
add(6, C6A, 'Hình vuông', squareStages('Nối DC, BC. Hình ABCD có bốn cạnh bằng nhau và bốn góc vuông: ABCD là hình vuông.'));
add(6, C6A, 'Hình chữ nhật', rectStages('Hình ABCD có bốn góc vuông, các cạnh đối bằng nhau (AB = CD = 6 cm, AD = BC = 4 cm): ABCD là hình chữ nhật.'));
add(6, C6A, 'Hình thoi', rhombusStages('Nối DC, BC. Tứ giác ABCD có bốn cạnh bằng nhau (AB = BC = CD = DA = 4 cm) nên là hình thoi.'));
add(6, C6A, 'Hình bình hành', bhStages('Nối DC, BC. Tứ giác ABCD có các cạnh đối bằng nhau (AB = CD, AD = BC) nên là hình bình hành.'));
add(6, C6A, 'Hình thang cân', [...htcStages(),
  ['Hình thang ABCD có hai góc kề đáy DC bằng nhau nên là hình thang cân: hai cạnh bên AD = BC.', ticks(['AD', 'BC'])]]);
add(6, C6A, 'Lục giác đều', hexStages());

add(6, C6B, 'Đoạn thẳng AB', [
  ['Chấm hai điểm A và B.', pt('A', 0, 0), pt('B', 6, 0)],
  ['Đặt thước thẳng có vạch 0 trùng điểm A, mép thước đi qua B. Kẻ theo mép thước từ A đến B: đoạn thẳng AB dài 6 cm.',
    seg('A', 'B'), lens('AB')],
]);
add(6, C6B, 'Trung điểm của đoạn thẳng', [
  base('A', 'B', 6),
  ['Đặt thước dọc AB, vạch 0 tại A; đánh dấu điểm M ở vạch 3 cm (AM = AB : 2).', ratio('M', 'A', 'B', 0.5)],
  ['Điểm M nằm giữa A, B và MA = MB = 3 cm nên M là trung điểm của đoạn thẳng AB.', ticks(['AM', 'MB']), lens('AM', 'MB')],
]);
function angleLesson(ten, deg) {
  const kind = deg < 90 ? 'nhỏ hơn 90° nên là góc nhọn' : deg > 90 ? 'lớn hơn 90° và nhỏ hơn 180° nên là góc tù' : 'bằng 90° nên là góc vuông';
  add(6, C6B, ten, [
    ['Dùng thước vẽ tia Ox.', pt('O', 0, 0), pt('x', 5, 0), ray('#Ox', 'O', 'x')],
    [`Đặt thước đo góc có tâm tại O, vạch 0° trùng tia Ox; đánh dấu điểm y ở vạch ${deg}° rồi kẻ tia Oy.`,
      apt('y', 'O', 'x', deg, 4.5), ray('#Oy', 'O', 'y')],
    [`Góc xOy có số đo ${deg}°, ${kind}.`, angA('x', 'O', 'y')],
  ]);
}
angleLesson('Vẽ góc xOy = 50°', 50);
angleLesson('Góc nhọn', 40);
angleLesson('Góc tù', 130);
add(6, C6B, 'Góc vuông', [
  ['Dùng thước vẽ tia Ox.', pt('O', 0, 0), pt('x', 5, 0), ray('#Ox', 'O', 'x')],
  ['Đặt ê ke có một cạnh góc vuông trùng tia Ox, đỉnh góc vuông tại O; kẻ theo cạnh kia được tia Oy.',
    perp('#Oy', 'O', '#Ox', { thin: false }), cut('y', '#Oy', 'O', 4, LEFT('O', 'x'))],
  ['Góc xOy vẽ bằng ê ke có số đo 90° nên là góc vuông (kí hiệu bằng ô vuông nhỏ).', right('x', 'O', 'y')],
]);
add(6, C6B, 'Hai đường thẳng vuông góc', [
  ['Dùng thước vẽ đường thẳng a đi qua hai điểm A, B; lấy điểm M trên a.',
    pt('A', 0, 0), pt('B', 6, 0), line('a', 'A', 'B', { label: 'a' }), on('M', 'a', [2.5, 0])],
  ['Đặt ê ke có một cạnh góc vuông nằm trên a, cạnh kia đi qua M; kẻ đường thẳng b theo cạnh đó.',
    perp('b', 'M', 'a', { show: undefined, thin: false, label: 'b' }), cut('N', 'b', 'M', 3.5, LEFT('A', 'B'))],
  ['Hai đường thẳng a và b cắt nhau tạo thành góc vuông nên a vuông góc với b, kí hiệu a ⊥ b.', right('B', 'M', 'N')],
]);

// ================================================================ LỚP 7
const C7A = 'Góc và đường thẳng song song';
const C7B = 'Tam giác bằng nhau';
const C7C = 'Quan hệ giữa các yếu tố trong một tam giác';
add(7, C7A, 'Tia phân giác của một góc', [
  ['Vẽ tia Ox; dùng thước đo góc vẽ tia Oy sao cho góc xOy = 70°.',
    pt('O', 0, 0), pt('x', 5, 0), ray('#Ox', 'O', 'x'), apt('y', 'O', 'x', 70, 5), ray('#Oy', 'O', 'y')],
  ['Đặt kim compa tại O, vẽ cung tròn bán kính 3 cm cắt Ox tại M, cắt Oy tại N (OM = ON).',
    arc('#a', 'O', 3, 'I', { span: 44 }), meet('M', '#Ox', '#a', { near: [3, 0] }), meet('N', '#Oy', '#a', { near: [1.03, 2.82] })],
  ['Đặt kim compa lần lượt tại M và N, cùng bán kính 2,5 cm, vẽ hai cung cắt nhau tại I (nằm trong góc xOy).',
    arc('#aM', 'M', 2.5, 'I'), arc('#aN', 'N', 2.5, 'I'), meet('I', '#aM', '#aN', LEFT('N', 'M'))],
  ['Kẻ tia OI. Hai tam giác OMI và ONI bằng nhau (c.c.c) nên góc xOI = góc IOy: OI là tia phân giác của góc xOy.',
    ray('#OI', 'O', 'I'), ang('x', 'O', 'I'), ang('I', 'O', 'y')],
]);
add(7, C7A, 'Từ vuông góc đến song song', [
  ['Vẽ đường thẳng c đi qua A, B; lấy hai điểm M, N trên c.',
    pt('A', 0, 0), pt('B', 7, 0), line('c', 'A', 'B', { label: 'c' }), on('M', 'c', [2, 0]), on('N', 'c', [5, 0])],
  ['Dùng ê ke kẻ đường thẳng a đi qua M và vuông góc với c.',
    perp('a', 'M', 'c', { show: undefined, thin: false, label: 'a' }), cut('E', 'a', 'M', 3, LEFT('A', 'B')), right('B', 'M', 'E')],
  ['Dùng ê ke kẻ đường thẳng b đi qua N và vuông góc với c.',
    perp('b', 'N', 'c', { show: undefined, thin: false, label: 'b' }), cut('F', 'b', 'N', 3, LEFT('A', 'B')), right('B', 'N', 'F')],
  ['Hai đường thẳng a và b cùng vuông góc với c nên a // b.', pars(['ME', 'NF'])],
]);
add(7, C7B, 'Tổng ba góc của tam giác', [
  tri(TRI, 'Dùng thước vẽ một tam giác ABC bất kì.'),
  ['Dùng thước đo góc đo ba góc A, B, C rồi cộng lại: góc A + góc B + góc C = 180°. (Kéo một đỉnh: các số đo đổi nhưng tổng vẫn là 180°.)',
    angA('B', 'A', 'C'), angA('A', 'B', 'C', 2), angA('B', 'C', 'A', 3)],
]);
add(7, C7B, 'Hai tam giác bằng nhau (c.c.c)', [
  ['Tam giác ABC: dùng thước vẽ BC = 6 cm.', pt('B', 0, 0), pt('C', 6, 0), seg('B', 'C')],
  ['Vẽ cung tròn tâm B bán kính 4 cm và cung tròn tâm C bán kính 5 cm; hai cung cắt nhau tại A.',
    arc('#a1', 'B', 4, 'A'), arc('#a2', 'C', 5, 'A'), meet('A', '#a1', '#a2', LEFT('B', 'C'))],
  ['Nối AB, AC.', ...segs('AB', 'AC')],
  // K-08: EF = BC, cung tâm E bán kính bằng BA, cung tâm F bán kính bằng CA (kéo đỉnh ABC thì DEF theo, kí hiệu vẫn đúng).
  ['Tam giác DEF: vẽ EF = 6 cm.', pt('E', 8, 0), copyPt('F', 'E', 'BC'), seg('E', 'F')],
  ['Vẽ cung tròn tâm E bán kính 4 cm và cung tròn tâm F bán kính 5 cm, cắt nhau tại D; nối DE, DF.',
    arcSeg('#a3', 'E', 'BA', 'D'), arcSeg('#a4', 'F', 'CA', 'D'), meet('D', '#a3', '#a4', LEFT('E', 'F')), ...segs('DE', 'DF')],
  ['Hai tam giác có AB = DE, BC = EF, CA = FD (ba cạnh tương ứng bằng nhau) nên △ABC = △DEF (c.c.c).',
    ticks(['AB', 'DE']), ticks(['BC', 'EF'], 2), ticks(['AC', 'DF'], 3)],
]);
add(7, C7B, 'Hai tam giác bằng nhau (c.g.c)', [
  base('A', 'B', 5, 'cạnh'),
  ['Dùng thước đo góc vẽ tia Ax tạo với AB góc 50°; trên tia lấy C sao cho AC = 4 cm.',
    aray('#t1', 'A', 'B', 50, { label: 'x' }), apt('C', 'A', 'B', 50, 4), seg('A', 'C')],
  ['Nối BC.', seg('B', 'C')],
  ['Tam giác DEF: vẽ DE = 5 cm.', pt('D', 8, 0), copyPt('E', 'D', 'AB'), seg('D', 'E')], // K-08: DE = AB khi kéo A, B
  ['Vẽ tia Dy tạo với DE góc 50°, lấy F trên tia sao cho DF = 4 cm, rồi nối EF.',
    aray('#t2', 'D', 'E', 50, { label: 'y' }), apt('F', 'D', 'E', 50, 4), ...segs('DF', 'EF')],
  ['Hai tam giác có AB = DE, góc A = góc D (= 50°), AC = DF nên △ABC = △DEF (c.g.c).',
    ticks(['AB', 'DE']), ticks(['AC', 'DF'], 2), ang('B', 'A', 'C'), ang('E', 'D', 'F')],
]);
add(7, C7B, 'Hai tam giác bằng nhau (g.c.g)', gcgStages(5, 5, 60, 50,
  'Hai tam giác có góc B = góc E, BC = EF, góc C = góc F nên △ABC = △DEF (g.c.g).', true));
add(7, C7B, 'Tam giác cân', [
  base('B', 'C', 6, 'cạnh đáy'),
  ['Đặt kim compa tại B, vẽ cung tròn bán kính 5 cm.', arc('#a1', 'B', 5, 'A')],
  ['Đặt kim compa tại C, vẽ cung tròn cùng bán kính 5 cm cắt cung trước tại A (AB = AC = 5 cm).',
    arc('#a2', 'C', 5, 'A'), meet('A', '#a1', '#a2', LEFT('B', 'C'))],
  ['Nối AB, AC. Tam giác ABC có AB = AC nên là tam giác cân tại A; hai góc ở đáy B và C bằng nhau.',
    ...segs('AB', 'AC'), ticks(['AB', 'AC']), ang('C', 'B', 'A'), ang('A', 'C', 'B')],
]);
add(7, C7B, 'Tam giác đều (ba góc 60°)', [
  base('B', 'C', 5, 'cạnh'),
  ['Đặt thước đo góc có tâm tại B, vạch 0° trùng BC, vẽ tia Bx tạo với BC góc 60°; lấy A trên tia sao cho BA = 5 cm.',
    aray('#t1', 'B', 'C', 60, { label: 'x' }), apt('A', 'B', 'C', 60), seg('B', 'A')],
  ['Đặt thước đo góc có tâm tại C, vạch 0° trùng CB, đánh dấu 60° (cùng phía với A): tia này đi qua A. Nối CA.',
    aray('#t2', 'C', 'B', 60, { dir: -1, label: 'y' }), seg('C', 'A')],
  ['Tam giác ABC có ba góc bằng nhau (bằng 60°) nên là tam giác đều: AB = BC = CA.',
    angA('C', 'B', 'A'), angA('A', 'C', 'B'), angA('B', 'A', 'C'), ticks(['AB', 'BC', 'CA'])],
]);
add(7, C7B, 'Tam giác vuông cân', [
  base('A', 'B', 4, 'cạnh góc vuông'),
  ['Dùng ê ke kẻ tia Ax vuông góc với AB tại A, lấy C trên tia sao cho AC = AB = 4 cm.',
    hline('#ab', 'A', 'B'), perp('#pA', 'A', '#ab', { label: 'x' }), cut('C', '#pA', 'A', 'B', LEFT('A', 'B')), seg('A', 'C'), right('B', 'A', 'C')],
  ['Nối B với C. Tam giác ABC có một góc vuông và hai cạnh góc vuông bằng nhau nên là tam giác vuông cân tại A (hai góc nhọn bằng 45°).',
    seg('B', 'C'), ticks(['AB', 'AC']), angA('A', 'B', 'C'), angA('B', 'C', 'A')],
]);
add(7, C7B, 'Đường trung trực của đoạn thẳng', [
  base('A', 'B', 6),
  ['Đặt kim compa tại A, mở bán kính 4 cm (lớn hơn nửa AB), vẽ cung tròn ở cả hai phía của AB.',
    arc('#aP', 'A', 4, 'P'), arc('#aQ', 'A', 4, 'Q')],
  ['Đặt kim compa tại B, cùng bán kính 4 cm, vẽ cung cắt hai cung trước tại P và Q.',
    arc('#bP', 'B', 4, 'P'), arc('#bQ', 'B', 4, 'Q'), meet('P', '#aP', '#bP', LEFT('A', 'B')), meet('Q', '#aQ', '#bQ', LEFT('B', 'A'))],
  ['Nối P với Q cắt AB tại O. P, Q cùng cách đều A và B nên PQ là đường trung trực của AB: PQ ⊥ AB và OA = OB.',
    seg('P', 'Q'), meet('O', 'PQ', 'AB'), right('B', 'O', 'P'), ticks(['AO', 'OB'])],
]);
add(7, C7C, 'Ba đường cao của tam giác', [
  tri(),
  ['Đường cao AD: đặt ê ke có một cạnh góc vuông nằm trên BC, cạnh kia đi qua A; kẻ AD ⊥ BC (D thuộc BC).',
    foot('D', 'A', 'BC'), seg('A', 'D'), right('C', 'D', 'A')],
  ['Tương tự kẻ đường cao BE vuông góc với AC (E thuộc AC).', foot('E', 'B', 'CA'), seg('B', 'E'), right('C', 'E', 'B')],
  ['Tương tự kẻ đường cao CF vuông góc với AB (F thuộc AB).', foot('F', 'C', 'AB'), seg('C', 'F'), right('B', 'F', 'C')],
  ['Ba đường cao AD, BE, CF cùng đi qua một điểm H: H là trực tâm của tam giác ABC.', { op: 'orthocenter', id: 'H', of: ['A', 'B', 'C'] }],
]);
add(7, C7C, 'Ba đường trung tuyến của tam giác', [
  tri(),
  ['Lấy M là trung điểm của BC (dùng thước đo, hoặc compa và thước).', mid('M', 'B', 'C'), ticks(['BM', 'MC'])],
  ['Lấy N là trung điểm của CA.', mid('N', 'C', 'A'), ticks(['CN', 'NA'], 2)],
  ['Lấy P là trung điểm của AB.', mid('P', 'A', 'B'), ticks(['AP', 'PB'], 3)],
  ['Dùng thước nối mỗi đỉnh với trung điểm cạnh đối diện: AM, BN, CP là ba đường trung tuyến.', ...segs('AM', 'BN', 'CP')],
  ['Ba đường trung tuyến cùng đi qua một điểm G: G là trọng tâm của tam giác ABC (AG = 2/3 AM).', { op: 'centroid', id: 'G', of: ['A', 'B', 'C'] }],
]);
const TRI2 = { A: [1, 4], B: [0, 0], C: [6, 0] }; // tam giác nhọn có tâm ngoại tiếp nằm gọn bên trong
add(7, C7C, 'Ba đường trung trực của tam giác', [
  tri(TRI2),
  ['Dựng đường trung trực d₁ của BC: hai cung tròn cùng bán kính tâm B và tâm C cắt nhau tại hai điểm, nối hai điểm đó. d₁ cắt BC tại trung điểm M.',
    pbis('#d1', 'B', 'C', { label: 'd₁' }), meet('M', '#d1', 'BC'), ticks(['BM', 'MC'])],
  ['Tương tự dựng đường trung trực d₂ của CA, cắt CA tại trung điểm N.',
    pbis('#d2', 'C', 'A', { label: 'd₂' }), meet('N', '#d2', 'CA'), ticks(['CN', 'NA'], 2)],
  ['Tương tự dựng đường trung trực d₃ của AB, cắt AB tại trung điểm K.',
    pbis('#d3', 'A', 'B', { label: 'd₃' }), meet('K', '#d3', 'AB'), ticks(['AK', 'KB'], 3)],
  ['Ba đường trung trực cùng đi qua một điểm O, và O cách đều ba đỉnh: OA = OB = OC.',
    meet('O', '#d1', '#d2'), dseg('O', 'A'), dseg('O', 'B'), dseg('O', 'C'), right('C', 'M', 'O')],
]);

// ================================================================ LỚP 8
const C8A = 'Tứ giác';
const C8B = 'Định lí Thalès';
const C8C = 'Tam giác đồng dạng';
const QP = { A: [1, 5], B: [0, 0], C: [7, 1], D: [8, 4.5] };
const quadHead = () => [
  ['Lấy bốn điểm A, B, C, D sao cho không có ba điểm nào thẳng hàng.', ...['A', 'B', 'C', 'D'].map((n) => pt(n, ...QP[n]))],
  ['Dùng thước lần lượt nối AB, BC, CD, DA (các đoạn thẳng không cắt nhau ngoài các đầu mút).', ...segs('AB', 'BC', 'CD', 'DA')],
];
add(8, C8A, 'Tứ giác lồi ABCD', [...quadHead(),
  ['Tứ giác luôn nằm về một phía của đường thẳng chứa bất kì cạnh nào nên ABCD là tứ giác lồi. Vẽ hai đường chéo AC, BD (nét đứt).',
    dseg('A', 'C'), dseg('B', 'D')],
  ['Đo bốn góc A, B, C, D của tứ giác: tổng bốn góc bằng 360°.',
    angA('D', 'A', 'B'), angA('A', 'B', 'C'), angA('B', 'C', 'D'), angA('C', 'D', 'A')],
]);
add(8, C8A, 'Tứ giác không lồi', [
  ['Lấy bốn điểm A, B, C và D sao cho D nằm trong tam giác ABC.', pt('A', 0, 0), pt('B', 5, 5), pt('C', 10, 0), pt('D', 5, 2)],
  ['Dùng thước lần lượt nối AB, BC, CD, DA.', ...segs('AB', 'BC', 'CD', 'DA')],
  ['Kẻ đường thẳng chứa cạnh CD (nét đứt): A và B nằm về hai phía của đường thẳng này nên ABCD là tứ giác không lồi.',
    line('#cd', 'C', 'D', { dashed: true, thin: true })],
]);
add(8, C8A, 'Tổng các góc của tứ giác', [...quadHead(),
  ['Kẻ đường chéo AC: đường chéo chia tứ giác ABCD thành hai tam giác ABC và ACD.', seg('A', 'C')],
  ['Tổng ba góc của mỗi tam giác bằng 180° nên tổng bốn góc của tứ giác bằng 180° + 180° = 360°. Đo lại để kiểm tra.',
    angA('D', 'A', 'B'), angA('A', 'B', 'C'), angA('B', 'C', 'D'), angA('C', 'D', 'A')],
]);
add(8, C8A, 'Hình thang (định nghĩa: hai cạnh đối song song)', [
  base('D', 'C', 9, 'đáy lớn'),
  ['Trên DC lấy hai điểm H, K sao cho DH = 2 cm, DK = 6 cm.', ratio('H', 'D', 'C', 2 / 9), ratio('K', 'D', 'C', 6 / 9)],
  ['Đặt ê ke có một cạnh góc vuông trùng DC, cạnh kia đi qua H; kẻ đường vuông góc với DC tại H, lấy A trên đó sao cho HA = 4 cm.',
    hline('#dc', 'D', 'C'), perp('#pH', 'H', '#dc'), cut('A', '#pH', 'H', 4, LEFT('D', 'C')), dseg('H', 'A'), right('C', 'H', 'A')],
  ['Tương tự kẻ đường vuông góc với DC tại K (cùng phía với A), lấy B trên đó sao cho KB = 4 cm.',
    perp('#pK', 'K', '#dc'), cut('B', '#pK', 'K', 4, LEFT('D', 'C')), dseg('K', 'B'), right('C', 'K', 'B')],
  ['Nối A với B. AH và BK cùng vuông góc với DC và AH = BK = 4 cm nên AB // DC.', seg('A', 'B'), pars(['AB', 'DC'])],
  ['Nối AD, BC. Tứ giác ABCD có hai cạnh đối AB, CD song song nên là hình thang.', ...segs('DA', 'CB')],
]);
add(8, C8A, 'Hình thang cân (định nghĩa: hai góc kề một đáy bằng nhau)', [...htcStages(),
  ['Hình thang ABCD có hai góc kề đáy DC bằng nhau nên là hình thang cân; dùng thước đo kiểm tra: AD = BC.', ticks(['AD', 'BC'])]]);
add(8, C8A, 'Hình thang cân (dấu hiệu: hai đường chéo bằng nhau)', [...htcStages(),
  ['Nối hai đường chéo AC, BD và đo: AC = BD. Hình thang có hai đường chéo bằng nhau là hình thang cân.',
    ...segs('AC', 'BD'), lens('AC', 'BD'), ticks(['AD', 'BC'])]]);
add(8, C8A, 'Hình thang vuông', [
  base('D', 'C', 7, 'đáy lớn'),
  ['Dùng ê ke kẻ đường vuông góc với DC tại D, rồi dùng thước lấy A trên đó sao cho DA = 4 cm.',
    hline('#dc', 'D', 'C'), perp('#pD', 'D', '#dc'), cut('A', '#pD', 'D', 4, LEFT('D', 'C')), seg('D', 'A'), right('C', 'D', 'A')],
  ['Dùng ê ke kẻ tại A đường vuông góc với DA (đường này song song với DC), lấy B trên đó sao cho AB = 3 cm.',
    hline('#ad', 'A', 'D'), perp('#pA', 'A', '#ad'), cut('B', '#pA', 'A', 3, LEFT('A', 'D')), seg('A', 'B'), right('D', 'A', 'B')],
  ['Nối B với C. ABCD là hình thang (AB // DC) có một góc vuông: hình thang vuông.', seg('B', 'C'), pars(['AB', 'DC'])],
]);
add(8, C8A, 'Hình bình hành (định nghĩa: các cạnh đối song song)', [...bhHead(),
  ['Qua D kẻ đường thẳng song song với AB: đặt ê ke có một cạnh góc vuông trùng AB, trượt dọc thước tới D (nét đứt).',
    par('#pD', 'D', 'AB', { dashed: true })],
  ['Tương tự, qua B kẻ đường thẳng song song với AD (nét đứt).', par('#pB', 'B', 'AD', { dashed: true })],
  ['Hai đường thẳng vừa kẻ cắt nhau tại C. Nối DC, BC.', meet('C', '#pD', '#pB'), ...segs('DC', 'BC')],
  ['Tứ giác ABCD có AB // CD và AD // BC nên theo định nghĩa là hình bình hành. Đo kiểm tra: AB = CD = 6 cm, AD = BC = 4 cm.',
    pars(['AB', 'DC']), pars(['AD', 'BC'], 2)],
]);
add(8, C8A, 'Hình bình hành (dấu hiệu 1: các cạnh đối bằng nhau)',
  bhStages('Nối DC, BC. Tứ giác ABCD có các cạnh đối bằng nhau (AB = CD, AD = BC) nên là hình bình hành.'));
add(8, C8A, 'Hình bình hành (dấu hiệu 2: hai cạnh đối song song và bằng nhau)', [...bhHead(),
  ['Qua D kẻ đường thẳng song song với AB bằng ê ke và thước (nét đứt).', par('#pD', 'D', 'AB', { dashed: true })],
  ['Mở compa bằng 6 cm (bằng AB), đặt kim tại D vẽ cung cắt đường thẳng vừa kẻ tại C.',
    arcSeg('#a1', 'D', 'AB', 'C'), meet('C', '#pD', '#a1', LEFT('D', 'A'))],
  ['Nối DC, BC. Tứ giác ABCD có AB // CD và AB = CD nên là hình bình hành.', ...segs('DC', 'BC'), ticks(['AB', 'DC']), pars(['AB', 'DC'])],
]);
add(8, C8A, 'Hình bình hành (dấu hiệu 3: các góc đối bằng nhau)', [...bhHead(),
  ['Tại B, đặt thước đo góc có tâm B, vạch 0° trùng BA, vẽ tia By tạo với BA góc 120° (cùng phía với D).',
    aray('#tB', 'B', 'A', 120, { dir: -1, label: 'y' })],
  ['Tại D, đặt thước đo góc có tâm D, vạch 0° trùng DA, vẽ tia Dz tạo với DA góc 120°.', aray('#tD', 'D', 'A', 120, { label: 'z' })],
  ['Hai tia cắt nhau tại C. Nối DC, BC.', meet('C', '#tB', '#tD'), ...segs('DC', 'BC')],
  ['Đo kiểm tra: góc A = góc C = 60°, góc B = góc D = 120°. Tứ giác có các góc đối bằng nhau nên là hình bình hành.',
    angA('B', 'A', 'D'), angA('D', 'C', 'B'), angA('C', 'B', 'A', 2), angA('A', 'D', 'C', 2)],
]);
add(8, C8A, 'Hình bình hành (dấu hiệu 4: hai đường chéo cắt nhau tại trung điểm mỗi đường)', [
  base('A', 'C', 7),
  ['Lấy O là trung điểm của AC (OA = OC = 3,5 cm).', mid('O', 'A', 'C'), ticks(['AO', 'OC'])],
  ['Qua O vẽ một đoạn thẳng BD khác AC sao cho O là trung điểm của BD (OB = OD).',
    pt('B', 2.2, 2), { op: 'reflect', id: 'D', of: 'B', over: 'O' }, seg('B', 'D'), ticks(['BO', 'OD'], 2)],
  ['Nối AB, BC, CD, DA. Tứ giác ABCD có hai đường chéo cắt nhau tại trung điểm mỗi đường nên là hình bình hành.',
    ...segs('AB', 'BC', 'CD', 'DA')],
]);
add(8, C8A, 'Hình chữ nhật (định nghĩa: bốn góc vuông)', [
  base('A', 'B', 6, 'cạnh'),
  ['Đặt ê ke tại A, một cạnh góc vuông trùng AB, kẻ tia vuông góc với AB tại A; dùng thước lấy D trên đó sao cho AD = 4 cm.',
    hline('#ab', 'A', 'B'), perp('#pA', 'A', '#ab'), cut('D', '#pA', 'A', 4, LEFT('A', 'B')), seg('A', 'D'), right('B', 'A', 'D')],
  ['Đặt ê ke tại B, kẻ đường thẳng vuông góc với AB tại B (cùng phía với D, nét đứt).',
    perp('#pB', 'B', '#ab', { dashed: true })],
  ['Đặt ê ke tại D, một cạnh góc vuông trùng DA, kẻ đường vuông góc với DA tại D; đường này cắt đường thẳng ở bước trước tại C.',
    perp('#pD', 'D', 'DA'), meet('C', '#pD', '#pB'), seg('D', 'C'), right('A', 'D', 'C')],
  ['Nối BC. Dùng ê ke kiểm tra góc C = 90°: tứ giác ABCD có bốn góc vuông nên theo định nghĩa là hình chữ nhật.',
    seg('B', 'C'), right('A', 'B', 'C'), right('B', 'C', 'D')],
  ['Dùng thước đo kiểm tra tính chất: AB = CD = 6 cm, AD = BC = 4 cm.', ticks(['AB', 'DC']), ticks(['AD', 'BC'], 2)],
]);
add(8, C8A, 'Hình chữ nhật (dấu hiệu: tứ giác có ba góc vuông)',
  rectStages('Tứ giác ABCD có ba góc vuông (A, B, D) nên là hình chữ nhật; kiểm tra: góc C = 90°, AB = CD, AD = BC.'));
add(8, C8A, 'Hình chữ nhật (dấu hiệu: hình bình hành có hai đường chéo bằng nhau)', [
  base('A', 'C', 7),
  ['Lấy O là trung điểm của AC.', mid('O', 'A', 'C')],
  ['Đặt kim compa tại O, bán kính OA, vẽ đường tròn (nét đứt mảnh).', circle('#c', 'O', 'A', { dashed: true, thin: true })],
  ['Kẻ một đường thẳng bất kì qua O, cắt đường tròn tại B và D: BD là đường kính, BD = AC và O là trung điểm của BD.',
    on('B', '#c', [2.3, 3.29]), meet('D', 'BO', '#c', NOT('B')), seg('B', 'D')],
  ['Nối AB, BC, CD, DA. Hình bình hành ABCD có hai đường chéo bằng nhau (AC = BD) nên là hình chữ nhật.',
    ...segs('AB', 'BC', 'CD', 'DA'), ticks(['OA', 'OB', 'OC', 'OD']), right('D', 'A', 'B'), right('A', 'B', 'C'), right('B', 'C', 'D'), right('C', 'D', 'A')],
]);
add(8, C8A, 'Tam giác vuông: trung tuyến ứng với cạnh huyền', [
  base('A', 'C', 8, 'cạnh góc vuông'),
  ['Dùng ê ke kẻ tia vuông góc với AC tại A, rồi dùng thước lấy B trên đó sao cho AB = 6 cm.',
    hline('#ac', 'A', 'C'), perp('#pA', 'A', '#ac'), cut('B', '#pA', 'A', 6, LEFT('A', 'C')), seg('A', 'B'), right('C', 'A', 'B')],
  ['Dùng thước nối B với C (cạnh huyền BC = 10 cm).', seg('B', 'C')],
  ['Lấy M là trung điểm của BC (BM = MC = 5 cm).', mid('M', 'B', 'C')],
  ['Nối A với M. Đường trung tuyến ứng với cạnh huyền bằng nửa cạnh huyền: AM = BM = MC = BC : 2.',
    seg('A', 'M'), ticks(['AM', 'BM', 'MC'])],
]);
add(8, C8A, 'Hình thoi (định nghĩa: bốn cạnh bằng nhau)',
  rhombusStages('Nối DC, BC. Tứ giác ABCD có AB = BC = CD = DA = 4 cm nên theo định nghĩa là hình thoi.',
    'Định nghĩa: hình thoi là tứ giác có bốn cạnh bằng nhau. Mở compa bằng 4 cm (DC = AB), đặt kim tại D vẽ một cung tròn.'));
add(8, C8A, 'Hình thoi (dấu hiệu: hai đường chéo vuông góc, cắt nhau tại trung điểm mỗi đường)', [
  base('A', 'C', 6, 'đường chéo'),
  ['Đặt kim compa tại A, bán kính 4 cm (lớn hơn nửa AC), vẽ cung tròn ở cả hai phía của AC.', arc('#aP', 'A', 4, 'P'), arc('#aQ', 'A', 4, 'Q')],
  ['Đặt kim compa tại C, cùng bán kính 4 cm, vẽ cung cắt hai cung trước tại P và Q.',
    arc('#cP', 'C', 4, 'P'), arc('#cQ', 'C', 4, 'Q'), meet('P', '#aP', '#cP', LEFT('A', 'C')), meet('Q', '#aQ', '#cQ', LEFT('C', 'A'))],
  ['Nối P với Q (đường trung trực của AC, nét đứt) cắt AC tại O: O là trung điểm của AC và PQ ⊥ AC.',
    line('#pq', 'P', 'Q', { dashed: true }), meet('O', '#pq', 'AC'), right('C', 'O', 'P'), ticks(['AO', 'OC'])],
  ['Đặt kim compa tại O, bán kính 2 cm, vẽ cung cắt PQ tại B và D (OB = OD = 2 cm).',
    arc('#oD', 'O', 2, 'D'), arc('#oB', 'O', 2, 'B'), meet('D', '#pq', '#oD', LEFT('A', 'C')), meet('B', '#pq', '#oB', LEFT('C', 'A')),
    ticks(['BO', 'OD'], 2)],
  ['Nối AB, BC, CD, DA. Tứ giác ABCD có hai đường chéo vuông góc và cắt nhau tại trung điểm mỗi đường nên là hình thoi.',
    ...segs('AB', 'BC', 'CD', 'DA')],
]);
add(8, C8A, 'Hình vuông (định nghĩa: bốn góc vuông, bốn cạnh bằng nhau)', [
  base('A', 'B', 4, 'cạnh'),
  ['Dùng ê ke kẻ tia vuông góc với AB tại A, lấy D trên đó sao cho AD = 4 cm (góc A = 90°).',
    hline('#ab', 'A', 'B'), perp('#pA', 'A', '#ab'), cut('D', '#pA', 'A', 'B', LEFT('A', 'B')), seg('A', 'D'), right('B', 'A', 'D')],
  ['Dùng ê ke kẻ tia vuông góc với AB tại B (cùng phía với D), lấy C trên đó sao cho BC = 4 cm (góc B = 90°).',
    perp('#pB', 'B', '#ab'), cut('C', '#pB', 'B', 'A', LEFT('A', 'B')), seg('B', 'C'), right('A', 'B', 'C')],
  ['Nối DC. Dùng ê ke kiểm tra góc D = góc C = 90° và dùng thước đo DC = 4 cm.',
    seg('D', 'C'), right('B', 'C', 'D'), right('C', 'D', 'A')],
  ['Tứ giác ABCD có bốn góc vuông và bốn cạnh bằng nhau nên theo định nghĩa là hình vuông.', ticks(['AB', 'BC', 'CD', 'DA'])],
]);
add(8, C8A, 'Hình vuông (dấu hiệu: hình thoi có một góc vuông)',
  squareStages('Nối DC, BC. ABCD có bốn cạnh bằng nhau nên là hình thoi, lại có góc A vuông nên là hình vuông.'));

add(8, C8B, 'Đường trung bình của tam giác', [
  tri(),
  ['Lấy M là trung điểm của AB.', mid('M', 'A', 'B'), ticks(['AM', 'MB'])],
  ['Lấy N là trung điểm của AC.', mid('N', 'A', 'C'), ticks(['AN', 'NC'], 2)],
  ['Nối M với N. MN là đường trung bình của tam giác ABC: MN // BC và MN = BC : 2 (đo kiểm tra).',
    seg('M', 'N'), pars(['MN', 'BC']), lens('MN', 'BC')],
]);
add(8, C8B, 'Định lí Thalès (DE // BC)', [
  tri(),
  ['Lấy một điểm D trên cạnh AB.', on('D', 'AB', [0.6, 1.68])],
  ['Qua D kẻ đường thẳng song song với BC (ê ke và thước), cắt AC tại E.', par('#d', 'D', 'BC'), meet('E', '#d', 'AC')],
  ['Nối DE. Theo định lí Thalès: AD/DB = AE/EC (đo để kiểm tra; kéo D trên AB, hai tỉ số luôn bằng nhau).',
    seg('D', 'E'), pars(['DE', 'BC']), lens('AD', 'DB', 'AE', 'EC')],
]);
add(8, C8C, 'Hai tam giác đồng dạng (g.g)', gcgStages(6, 3, 50, 60,
  'Hai tam giác có góc B = góc E (= 50°) và góc C = góc F (= 60°) nên △ABC ∽ △DEF (g.g), tỉ số đồng dạng 2 : 1.', false));
add(8, C8C, 'Định lí Pythagore', [
  base('A', 'B', 4, 'cạnh góc vuông'),
  ['Dùng ê ke kẻ tia vuông góc với AB tại A, lấy C trên đó sao cho AC = 3 cm (tam giác ABC vuông tại A).',
    hline('#ab', 'A', 'B'), perp('#pA', 'A', '#ab'), cut('C', '#pA', 'A', 3, LEFT('A', 'B')), seg('A', 'C'), right('B', 'A', 'C')],
  ['Nối B với C rồi đo cạnh huyền: BC = 5 cm. Kiểm tra: AB² + AC² = 4² + 3² = 25 = 5² = BC² (định lí Pythagore).',
    seg('B', 'C'), lens('AB', 'AC', 'BC')],
]);

// ================================================================ LỚP 9
const C9A = 'Đường tròn';
const C9B = 'Đường tròn ngoại tiếp và đường tròn nội tiếp';
const deg = (d, r = 3) => [+(r * Math.cos(d * Math.PI / 180)).toFixed(4), +(r * Math.sin(d * Math.PI / 180)).toFixed(4)];
const circ0 = (cap = 'Dùng compa vẽ đường tròn tâm O, bán kính 3 cm.') => [cap, pt('O', 0, 0), circle('#c', 'O', 3)];
add(9, C9A, 'Đường tròn (O; R)', [
  ['Chấm điểm O làm tâm. Mở compa sao cho hai đầu compa cách nhau R = 3 cm (đo trên thước).', pt('O', 0, 0)],
  ['Đặt đầu kim compa tại O, quay compa một vòng: được đường tròn tâm O bán kính 3 cm, kí hiệu (O; 3 cm).', circle('#c', 'O', 3)],
  ['Mọi điểm A nằm trên đường tròn đều cách tâm O một khoảng bằng R: OA = 3 cm (kéo A trên đường tròn để kiểm tra).',
    on('A', '#c', deg(35)), seg('O', 'A'), lens('OA')],
]);
add(9, C9A, 'Đường kính của đường tròn', [
  circ0(),
  ['Lấy A trên đường tròn. Dùng thước kẻ đường thẳng AO cắt đường tròn tại B.',
    on('A', '#c', deg(160)), meet('B', 'AO', '#c', NOT('A')), seg('A', 'B')],
  ['Dây AB đi qua tâm O nên AB là đường kính: AB = 2R = 6 cm.', ticks(['OA', 'OB']), lens('AB')],
]);
add(9, C9A, 'Góc ở tâm', [
  ['Dùng compa vẽ đường tròn tâm O, bán kính 3 cm; lấy A trên đường tròn, nối OA.',
    pt('O', 0, 0), circle('#c', 'O', 3), on('A', '#c', [3, 0]), seg('O', 'A')],
  ['Đặt thước đo góc có tâm tại O, vạch 0° trùng OA, đánh dấu 100°; kẻ tia OB cắt đường tròn tại B.',
    apt('B', 'O', 'A', 100), seg('O', 'B')],
  ['Góc AOB có đỉnh là tâm đường tròn nên là góc ở tâm; số đo cung nhỏ AB bằng số đo góc ở tâm.', angA('A', 'O', 'B')],
]);
add(9, C9A, 'Tiếp tuyến của đường tròn', [
  ['Dùng compa vẽ đường tròn tâm O, bán kính 3 cm; lấy A trên đường tròn và nối OA.',
    pt('O', 0, 0), circle('#c', 'O', 3), on('A', '#c', deg(50)), seg('O', 'A')],
  ['Đặt ê ke có một cạnh góc vuông trùng OA, đỉnh góc vuông tại A; kẻ đường thẳng d qua A vuông góc với OA.',
    perp('d', 'A', 'OA', { show: undefined, thin: false, label: 'd' }), cut('T', 'd', 'A', 2.5, LEFT('O', 'A'))],
  ['Đường thẳng d đi qua điểm A của đường tròn và vuông góc với bán kính OA tại A nên d là tiếp tuyến của (O) tại A.',
    right('O', 'A', 'T')],
]);
function twoCircles(ten, d, r1, r2, kind, last) {
  const end = kind === 'cut' ? [meet('A', '#c1', '#c2', LEFT('O', 'P')), meet('B', '#c1', '#c2', LEFT('P', 'O'))]
    : kind === 'touch' ? [meet('T', '#c1', '#c2')] : [];
  add(9, C9A, ten, [
    [`Chấm hai điểm O và P; nối OP (nét đứt) và dùng thước đo khoảng cách OP = ${String(d).replace('.', ',')} cm.`,
      pt('O', 0, 0), pt('P', d, 0), dseg('O', 'P')],
    [`Dùng compa vẽ đường tròn tâm O, bán kính ${String(r1).replace('.', ',')} cm.`, circle('#c1', 'O', r1)],
    [`Dùng compa vẽ đường tròn tâm P, bán kính ${String(r2).replace('.', ',')} cm.`, circle('#c2', 'P', r2)],
    [last, lens('OP'), ...end],
  ]);
}
twoCircles('Hai đường tròn ngoài nhau', 6, 2, 2, 'none',
  'Khoảng cách OP = 6 cm lớn hơn tổng hai bán kính (2 + 2 = 4 cm) nên hai đường tròn không có điểm chung: ngoài nhau.');
twoCircles('Hai đường tròn tiếp xúc ngoài', 5, 2, 3, 'touch',
  'Khoảng cách OP = 5 cm bằng tổng hai bán kính (2 + 3) nên hai đường tròn có đúng một điểm chung T nằm trên đoạn OP: tiếp xúc ngoài.');
twoCircles('Hai đường tròn cắt nhau', 4, 3, 2.5, 'cut',
  'Khoảng cách OP = 4 cm nhỏ hơn tổng (5,5 cm) và lớn hơn hiệu (0,5 cm) hai bán kính nên hai đường tròn có hai điểm chung A, B: cắt nhau.');
twoCircles('Hai đường tròn tiếp xúc trong', 1, 3, 2, 'touch',
  'Khoảng cách OP = 1 cm bằng hiệu hai bán kính (3 − 2) nên hai đường tròn có đúng một điểm chung T nằm trên đường thẳng OP: tiếp xúc trong.');

add(9, C9B, 'Góc nội tiếp chắn nửa đường tròn', [
  ['Dùng compa vẽ đường tròn tâm O, bán kính 3 cm; kẻ đường kính AB.',
    pt('O', 0, 0), circle('#c', 'O', 3), on('A', '#c', [-3, 0]), meet('B', 'AO', '#c', NOT('A')), seg('A', 'B')],
  ['Lấy điểm C bất kì trên đường tròn (khác A, B); nối CA và CB.', on('C', '#c', deg(65)), ...segs('CA', 'CB')],
  ['Góc ACB là góc nội tiếp chắn nửa đường tròn. Dùng ê ke kiểm tra: góc ACB = 90° (kéo C trên đường tròn, góc vẫn vuông).',
    right('A', 'C', 'B')],
]);
add(9, C9B, 'Đường tròn ngoại tiếp tam giác', [
  tri(TRI2),
  ['Dựng đường trung trực d₁ của BC (hai cung compa cùng bán kính tâm B và tâm C, nối hai giao điểm).',
    pbis('#d1', 'B', 'C', { label: 'd₁' }), meet('M', '#d1', 'BC'), ticks(['BM', 'MC'])],
  ['Tương tự dựng đường trung trực d₂ của CA.', pbis('#d2', 'C', 'A', { label: 'd₂' }), meet('N', '#d2', 'CA'), ticks(['CN', 'NA'], 2)],
  ['Hai đường trung trực cắt nhau tại O. O cách đều ba đỉnh: OA = OB = OC.', meet('O', '#d1', '#d2'), dseg('O', 'A'), dseg('O', 'B'), dseg('O', 'C')],
  ['Đặt kim compa tại O, bán kính OA, vẽ đường tròn đi qua A, B, C: đường tròn ngoại tiếp tam giác ABC.', circle('#c', 'O', 'A')],
]);
add(9, C9B, 'Hình vuông nội tiếp đường tròn', [
  ['Dùng compa vẽ đường tròn tâm O, bán kính 3 cm; kẻ đường kính AC bằng thước.',
    pt('O', 0, 0), circle('#c', 'O', 3), on('A', '#c', [3, 0]), meet('C', 'AO', '#c', NOT('A')), seg('A', 'C')],
  ['Dùng ê ke kẻ đường thẳng qua O vuông góc với AC, cắt đường tròn tại B và D: BD là đường kính vuông góc với AC.',
    perp('#bd', 'O', 'AC', { show: undefined }), meet('B', '#bd', '#c', LEFT('C', 'A')), meet('D', '#bd', '#c', LEFT('A', 'C')), seg('B', 'D')],
  ['Nối AB, BC, CD, DA.', ...segs('AB', 'BC', 'CD', 'DA')],
  ['Tứ giác ABCD có hai đường chéo bằng nhau, vuông góc và cắt nhau tại trung điểm O nên là hình vuông nội tiếp (O).',
    ticks(['OA', 'OB', 'OC', 'OD']), right('A', 'O', 'B')],
]);
add(9, C9B, 'Tam giác đều nội tiếp đường tròn', [
  ['Dùng compa vẽ đường tròn tâm O, bán kính 3 cm; lấy A trên đường tròn.', pt('O', 0, 0), circle('#c', 'O', 3), on('A', '#c', [0, 3])],
  ['Giữ độ mở compa bằng bán kính, đặt kim tại A vẽ cung cắt đường tròn tại M và N.',
    arc('#aM', 'A', 'O', 'M'), arc('#aN', 'A', 'O', 'N'), meet('M', '#aM', '#c', LEFT('A', 'O')), meet('N', '#aN', '#c', LEFT('O', 'A'))],
  ['Đặt kim tại M vẽ cung cắt đường tròn tại C; đặt kim tại N vẽ cung cắt đường tròn tại B.',
    arc('#aC', 'M', 'O', 'C'), arc('#aB', 'N', 'O', 'B'), meet('C', '#aC', '#c', NOT('A')), meet('B', '#aB', '#c', NOT('A'))],
  ['Nối AB, BC, CA. A, B, C chia đường tròn thành ba cung bằng nhau (mỗi cung 120°) nên ABC là tam giác đều nội tiếp (O).',
    ...segs('AB', 'BC', 'CA'), ticks(['AB', 'BC', 'CA'])],
]);
add(9, C9B, 'Ngũ giác đều nội tiếp đường tròn', [
  ['Dùng compa vẽ đường tròn tâm O, bán kính 3 cm; lấy A trên đường tròn và nối OA.',
    pt('O', 0, 0), circle('#c', 'O', 3), on('A', '#c', [0, 3]), seg('O', 'A')],
  ...[['A', 'B'], ['B', 'C'], ['C', 'D'], ['D', 'E']].map(([p, q]) => [
    `Đặt thước đo góc có tâm O, vạch 0° trùng O${p}, đánh dấu 72° (360° : 5); kẻ tia O${q} cắt đường tròn tại ${q}.`,
    apt(q, 'O', p, 72), dseg('O', q)]),
  ['Nối AB, BC, CD, DE, EA. Năm điểm chia đường tròn thành năm cung bằng nhau (72°) nên ABCDE là ngũ giác đều nội tiếp (O).',
    ...segs('AB', 'BC', 'CD', 'DE', 'EA'), ticks(['AB', 'BC', 'CD', 'DE', 'EA'])],
]);
add(9, C9B, 'Lục giác đều nội tiếp đường tròn', hexStages());
add(9, C9B, 'Hình chữ nhật nội tiếp đường tròn', [
  circ0(),
  ['Lấy A trên đường tròn, kẻ đường kính AC bằng thước (đi qua O).', on('A', '#c', deg(30)), meet('C', 'AO', '#c', NOT('A')), seg('A', 'C')],
  ['Kẻ thêm một đường kính BD bất kì khác AC.', on('B', '#c', deg(130)), meet('D', 'BO', '#c', NOT('B')), seg('B', 'D')],
  ['Nối AB, BC, CD, DA.', ...segs('AB', 'BC', 'CD', 'DA')],
  ['Tứ giác ABCD có hai đường chéo bằng nhau (cùng là đường kính) và cắt nhau tại trung điểm O nên là hình chữ nhật nội tiếp (O).',
    ticks(['OA', 'OC']), ticks(['OB', 'OD'], 2), right('D', 'A', 'B')],
]);

// ---------------------------------------------------------------- tra cứu
export const LESSONS = LIST;
/** Các bài của một lớp, gom theo chương (giữ thứ tự): [{ chuong, items: [bài…] }]. */
export function lessonsOf(lop) {
  const out = [];
  for (const b of LIST) {
    if (b.lop !== Number(lop)) continue;
    let g = out.find((x) => x.chuong === b.chuong);
    if (!g) out.push(g = { chuong: b.chuong, items: [] });
    g.items.push(b);
  }
  return out;
}
export const lessonById = (id) => LIST.find((b) => b.id === id) || null;
/** Bản sao các bước của bài (đặt lên bảng rồi kéo điểm không làm hỏng thư viện). */
export function lessonSteps(id) {
  const b = lessonById(id);
  return b ? JSON.parse(JSON.stringify(b.steps)) : null;
}
