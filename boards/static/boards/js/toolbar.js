// Thanh công cụ kiểu Scrble Ink: bộ bút đặt sẵn (màu + độ dày, nhớ theo máy), popover, icon.
export const PEN_COLORS = [
  '#1f2a37', '#868e96', '#e03131', '#f08c00', '#fab005', '#2f9e44',
  '#0ca678', '#1971c2', '#4c6ef5', '#7048e8', '#c2255c', '#ffffff',
];
export const HL_COLORS = ['#ffd43b', '#69db7c', '#74c0fc', '#f783ac', '#ffa94d'];
export const WIDTHS = [2, 3, 5, 8];
export const HL_WIDTH = 18;

const DEFAULT_PENS = [
  { color: '#1f2a37', width: 3 },
  { color: '#e03131', width: 3 },
  { color: '#1971c2', width: 5 },
];
const STORE_KEY = 'bangve.pens.v1';

export function loadPens() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && Array.isArray(s.pens) && s.pens.length === 3 && s.hl) return s;
  } catch { /* trình duyệt chặn bộ nhớ — dùng mặc định */ }
  return { pens: DEFAULT_PENS.map((p) => ({ ...p })), hl: { color: HL_COLORS[0] } };
}
export function savePens(state) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* bỏ qua */ }
}

// Icon bút: thân bút nghiêng, ngòi và vạch dưới mang màu + độ dày của bút.
export function penIcon(color, width) {
  const bar = Math.max(2, Math.min(6, width * 0.75));
  return `<svg viewBox="0 0 28 28" aria-hidden="true">
    <path d="M6 19.5 8 14 18.5 3.5a2.1 2.1 0 0 1 3 3L11 17z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M6 19.5 8 14l3 3z" fill="${color}" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
    <rect x="4" y="${24 - bar / 2}" width="20" height="${bar}" rx="${bar / 2}" fill="${color}" stroke="rgba(0,0,0,.18)" stroke-width=".6"/>
  </svg>`;
}
export function highlighterIcon(color) {
  return `<svg viewBox="0 0 28 28" aria-hidden="true">
    <path d="M9 17 17.5 4.5l5 3.5L14 20.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M9 17l5 3.5-1.5 2.2-5-3.5z" fill="${color}" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
    <rect x="3" y="22" width="22" height="5" rx="1.5" fill="${color}" opacity=".55"/>
  </svg>`;
}

export const ICONS = {
  eraser: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M11 23h12M6.5 17.5l9-9.5a2 2 0 0 1 2.8 0l3.7 3.7a2 2 0 0 1 0 2.8L14 23H10z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m11 12.5 5.5 5.5" stroke="currentColor" stroke-width="1.6"/></svg>',
  lasso: '<svg viewBox="0 0 28 28" aria-hidden="true"><ellipse cx="14" cy="11" rx="9" ry="6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2.5"/><path d="M9 16c-1 2 0 4 2 4s2.5 2 1.5 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  shapes: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M9 4 15 14H3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="19" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="11" y="15" width="12" height="9" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  text: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M7 8V6h14v2M14 6v16M11 22h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  image: '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="4" y="6" width="20" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="11.5" r="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m4.5 19.5 5.5-5 4 3.5 3.5-3 6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  undo: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M9 7 4 12l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 12H16a7 7 0 0 1 0 14h-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  redo: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="m19 7 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M23.5 12H12a7 7 0 0 0 0 14h3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  scan: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M19 4h3.5A1.5 1.5 0 0 1 24 5.5V9M24 19v3.5a1.5 1.5 0 0 1-1.5 1.5H19M9 24H5.5A1.5 1.5 0 0 1 4 22.5V19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="m14 8 1.6 4.4L20 14l-4.4 1.6L14 20l-1.6-4.4L8 14l4.4-1.6z" fill="currentColor"/></svg>',
  paper: '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="5" y="4" width="18" height="20" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 10h18M5 16h18M11 4v20M17 4v20" stroke="currentColor" stroke-width="1" opacity=".6"/></svg>',
  lab: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M11 4h6M12 4v7l-6.5 11a1.6 1.6 0 0 0 1.4 2.4h14.2a1.6 1.6 0 0 0 1.4-2.4L16 11V4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/><path d="M8.5 17h11l2.6 4.6a.8.8 0 0 1-.7 1.2H6.6a.8.8 0 0 1-.7-1.2z" fill="currentColor" opacity=".35"/></svg>',
  full: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M5 10V5h5M18 5h5v5M23 18v5h-5M10 23H5v-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

// Hình chèn sẵn (công cụ Hình): kéo trên bảng để vẽ.
export const SHAPES = [
  { id: 'line', name: 'Đoạn thẳng', svg: '<path d="M5 22 23 6"/>' },
  { id: 'arrow', name: 'Mũi tên', svg: '<path d="M5 22 23 6M15 6h8v8"/>' },
  { id: 'triangle', name: 'Tam giác', svg: '<path d="M14 5 24 22H4z"/>' },
  { id: 'right', name: 'Tam giác vuông', svg: '<path d="M6 5v17h17z"/><path d="M6 18h4v4"/>' },
  { id: 'rect', name: 'Hình chữ nhật', svg: '<rect x="4" y="8" width="20" height="13" rx="1"/>' },
  { id: 'square', name: 'Hình vuông', svg: '<rect x="6" y="6" width="16" height="16" rx="1"/>' },
  { id: 'circle', name: 'Đường tròn', svg: '<circle cx="14" cy="14" r="9"/>' },
  { id: 'ellipse', name: 'Elip', svg: '<ellipse cx="14" cy="14" rx="11" ry="7"/>' },
];
export const shapeIcon = (s) => `<svg viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${s.svg}</svg>`;

export const PAPERS = [
  { id: 'grid', name: 'Ô li' },
  { id: 'plain', name: 'Trắng trơn' },
  { id: 'lined', name: 'Kẻ dòng' },
  { id: 'notebook', name: 'Vở – không cách trang' },
  { id: 'notebook-gap', name: 'Vở – cách trang' },
  { id: 'greenboard', name: 'Bảng xanh kẻ ô' },
  { id: 'board', name: 'Bảng xanh trơn' },
];

// ---------- Popover dùng chung (một cái mở tại một thời điểm) ----------
let pop = null;
export function closePopover() {
  if (!pop) return;
  pop.el.remove();
  pop.anchor.classList.remove('open');
  pop = null;
}
export function openPopover(anchor, content) {
  const same = pop?.anchor === anchor;
  closePopover();
  if (same) return null;
  const el = document.createElement('div');
  el.className = 'popover';
  el.appendChild(content);
  document.body.appendChild(el);
  const r = anchor.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight;
  if (anchor.closest('.rail')) { // thanh công cụ dọc: mở sang phải
    el.style.left = `${r.right + 10}px`;
    el.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, r.top - 8))}px`;
  } else {
    el.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    el.style.top = `${r.top > window.innerHeight / 2 ? Math.max(8, r.top - h - 10) : r.bottom + 8}px`;
  }
  anchor.classList.add('open');
  pop = { el, anchor };
  return el;
}
document.addEventListener('pointerdown', (e) => {
  if (pop && !pop.el.contains(e.target) && !pop.anchor.contains(e.target)) closePopover();
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePopover(); });

// Bảng màu + độ dày cho một bút.
export function penPicker({ colors, color, widths, width, onChange }) {
  const box = document.createElement('div');
  box.className = 'pen-picker';
  const grid = document.createElement('div');
  grid.className = 'color-grid';
  for (const c of colors) {
    const b = document.createElement('button');
    b.className = `swatch${c === color ? ' active' : ''}`;
    b.style.background = c;
    b.title = c === '#ffffff' ? 'Trắng (dùng trên bảng xanh)' : c;
    b.setAttribute('aria-label', b.title);
    b.addEventListener('click', () => {
      grid.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('active', x === b));
      onChange({ color: c });
    });
    grid.appendChild(b);
  }
  box.appendChild(grid);
  if (widths) {
    const row = document.createElement('div');
    row.className = 'width-row';
    for (const wd of widths) {
      const b = document.createElement('button');
      b.className = `width-opt${wd === width ? ' active' : ''}`;
      b.title = `Độ dày ${wd}`;
      b.innerHTML = `<i style="height:${wd + 1}px"></i>`;
      b.addEventListener('click', () => {
        row.querySelectorAll('.width-opt').forEach((x) => x.classList.toggle('active', x === b));
        onChange({ width: wd });
      });
      row.appendChild(b);
    }
    box.appendChild(row);
  }
  return box;
}

// Danh sách lựa chọn (menu Hình, Nền, ☰).
export function optionList(items, onPick) {
  const list = document.createElement('div');
  list.className = 'opt-list';
  for (const it of items) {
    if (it.sep) { list.appendChild(document.createElement('hr')); continue; }
    if (it.header) { list.appendChild(Object.assign(document.createElement('div'), { className: 'opt-head', textContent: it.name })); continue; }
    const b = document.createElement(it.href ? 'a' : 'button');
    b.className = `opt${it.active ? ' active' : ''}${it.danger ? ' danger' : ''}`;
    if (it.href) b.href = it.href;
    // icon là SVG hằng trong mã; tên (vd. tên bảng do người dùng đặt) luôn chèn dạng chữ để chặn XSS.
    if (it.icon) b.appendChild(Object.assign(document.createElement('span'), { className: 'opt-ico', innerHTML: it.icon }));
    b.appendChild(Object.assign(document.createElement('span'), { textContent: it.name }));
    if (!it.href) b.addEventListener('click', () => { closePopover(); onPick(it); });
    list.appendChild(b);
  }
  return list;
}
