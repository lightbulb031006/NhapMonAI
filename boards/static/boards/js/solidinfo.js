// Phần của khối 3D KHÔNG cần Three.js (đợt S5): tên khối, nhãn đỉnh mặc định, tên đọc kiểu SGK, giải phóng bộ nhớ.
// main.js chỉ nạp solids.js (kéo theo three.js ~1,3 MB từ CDN) khi bảng có khối 3D — các phần dưới đây dùng được ngay.

export const SOLID_NAMES = {
  cube: 'Hình lập phương',
  box: 'Hình hộp chữ nhật',
  tetrahedron: 'Tứ diện',
  tri_pyramid: 'Hình chóp tam giác',
  square_pyramid: 'Hình chóp tứ giác',
  tri_prism: 'Hình lăng trụ tam giác',
  pyramid_frustum: 'Hình chóp cụt tứ giác',
  cylinder: 'Hình trụ',
  cone: 'Hình nón',
  frustum: 'Hình nón cụt',
  sphere: 'Hình cầu',
};

export const DEFAULT_LABELS = {
  cube: ['A', 'B', 'C', 'D', "A'", "B'", "C'", "D'"],
  box: ['A', 'B', 'C', 'D', "A'", "B'", "C'", "D'"],
  tetrahedron: ['A', 'B', 'C', 'D'],
  tri_pyramid: ['S', 'A', 'B', 'C'],
  square_pyramid: ['S', 'A', 'B', 'C', 'D'],
  tri_prism: ['A', 'B', 'C', "A'", "B'", "C'"],
  pyramid_frustum: ['A', 'B', 'C', 'D', "A'", "B'", "C'", "D'"],
  cylinder: ['O', "O'"],
  cone: ['S', 'O'],
  frustum: ['O', "O'"],
  sphere: ['O'],
};

export const isSolidKind = (k) => typeof k === 'string' && Object.hasOwn(SOLID_NAMES, k);

// Tên đa giác đáy đọc theo kiểu SGK: cùng một vòng đỉnh, bắt đầu từ chữ nhỏ nhất (D,C,B,A → ABCD).
// Các vòng song song (đáy trên A'B'C'D') đi theo đúng hoán vị của đáy dưới.
function cyclicName(rings) {
  const n = rings[0].length;
  let best = null;
  for (const rev of [false, true]) {
    for (let k = 0; k < n; k++) {
      const idx = Array.from({ length: n }, (_, i) => (rev ? (k - i + n) % n : (k + i) % n));
      const names = rings.map((r) => idx.map((i) => r[i]).join(''));
      if (!best || names[0] < best[0]) best = names;
    }
  }
  return best;
}

export function solidTitle(kind, labels) {
  const L = labels || DEFAULT_LABELS[kind];
  switch (kind) {
    case 'cube': case 'box': case 'pyramid_frustum':
      return `${SOLID_NAMES[kind]} ${cyclicName([L.slice(0, 4), L.slice(4)]).join('.')}`;
    case 'tri_prism': return `${SOLID_NAMES[kind]} ${cyclicName([L.slice(0, 3), L.slice(3)]).join('.')}`;
    case 'tri_pyramid': case 'square_pyramid': return `${SOLID_NAMES[kind]} ${L[0]}.${cyclicName([L.slice(1)])[0]}`;
    case 'tetrahedron': return `Tứ diện ${L.join('')}`;
    default: return SOLID_NAMES[kind];
  }
}

// Giải phóng một cây đối tượng Three.js: geometry, material (một hoặc mảng), nhãn HTML (CSS2DObject).
export function disposeTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    [].concat(o.material || []).forEach((m) => m.dispose?.());
    if (o.element) o.element.remove();
  });
}
