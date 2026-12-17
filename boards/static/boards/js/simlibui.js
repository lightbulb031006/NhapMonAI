// Hộp thoại "Thí nghiệm có sẵn…" (menu Chèn hình): danh mục thư viện thí nghiệm viết sẵn trên khung (GET /api/ai/sim_lib,
// không tốn AI, dùng được cả khi không có khóa AI). Chạm một bài → main.js dựng thẻ thí nghiệm ngay (không chờ AI viết mã).
// Dùng lại khung hộp thoại .tri-* / thẻ .les-card của "Bài dựng hình mẫu".
let dlg = null;
let state = { items: null, error: '', loading: false };
let deps = null; // { load() → Promise<items>, onPick(item) }

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** Nhóm các bài theo môn (giữ thứ tự xuất hiện). Thuần, có test. */
export function groupBySubject(items) {
  const out = new Map();
  for (const it of items || []) {
    if (!it || typeof it.id !== 'string' || typeof it.title !== 'string') continue;
    const k = `${it.subject || 'Khác'}${it.grade ? ` ${it.grade}` : ''}`;
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(it);
  }
  return [...out].map(([name, list]) => ({ name, items: list }));
}

export function openSimLibDialog(opts) {
  deps = opts;
  if (!dlg) {
    dlg = el('div', 'tri-dlg slib-dlg');
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-label', 'Thí nghiệm có sẵn');
    dlg.addEventListener('pointerdown', (e) => { if (e.target === dlg) closeSimLibDialog(); });
    dlg.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); closeSimLibDialog(); }
    });
    document.body.appendChild(dlg);
  }
  dlg.hidden = false;
  if (!state.items && !state.loading) load();
  render();
}
export function closeSimLibDialog() { if (dlg) dlg.hidden = true; }

async function load() {
  state = { items: null, error: '', loading: true };
  try {
    state.items = await deps.load();
  } catch (err) {
    state.error = err?.message || 'Mình chưa tải được danh mục thí nghiệm, thầy cô thử lại nhé';
  }
  state.loading = false;
  if (dlg && !dlg.hidden) render();
}

function render() {
  dlg.textContent = '';
  const box = el('div', 'tri-box les-box slib-box');
  const head = el('div', 'tri-head');
  const close = el('button', 'icon-btn', '✕');
  close.type = 'button';
  close.title = 'Đóng (Esc)';
  close.setAttribute('aria-label', 'Đóng');
  close.addEventListener('click', closeSimLibDialog);
  head.append(el('b', '', 'Thí nghiệm có sẵn'), close);
  const main = el('div', 'les-main slib-main');
  main.appendChild(el('div', 'tri-note', 'Chạm vào một thí nghiệm để đặt lên bảng ngay (không phải chờ AI viết). '
    + 'Muốn thêm hay đổi gì, thầy cô nhờ Thầy Bút sửa thí nghiệm đó.'));
  if (state.loading) main.appendChild(el('div', 'tri-note', 'Đang tải danh mục…'));
  if (state.error) {
    main.appendChild(el('div', 'tri-err', state.error));
    const again = el('button', 'slib-retry', 'Thử lại');
    again.type = 'button';
    again.addEventListener('click', () => { load(); render(); });
    main.appendChild(again);
  }
  const groups = groupBySubject(state.items);
  if (state.items && !groups.length) main.appendChild(el('div', 'tri-note', 'Máy chủ chưa bật thư viện thí nghiệm.'));
  for (const g of groups) {
    main.appendChild(el('div', 'les-ch', g.name));
    const grid = el('div', 'les-grid slib-grid');
    for (const it of g.items) {
      const card = el('button', 'les-card slib-card');
      card.type = 'button';
      card.title = it.can || it.title;
      card.append(el('b', '', it.title), el('small', '', it.can || ''));
      card.addEventListener('click', () => { closeSimLibDialog(); deps?.onPick?.(it); });
      grid.appendChild(card);
    }
    main.appendChild(grid);
  }
  box.append(head, main);
  dlg.appendChild(box);
}
