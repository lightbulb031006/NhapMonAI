// "Hình của tôi" (Prompt 19) — giao diện: hộp đặt tên, thư viện (lưới ảnh nhỏ, đổi tên, xóa, xuất/nhập tệp),
// thanh "chạm lên bảng để đặt". Dữ liệu và kiểm tra ở mylib.js (thuần); ảnh nhỏ do main.js vẽ bằng chính hàm vẽ của bảng.
// Chuyển từ HinhHocTHCS (tác giả cho phép): ý tưởng giao diện "Thư viện của tôi" (myRender, 2 lần chạm để xóa, xuất/nhập).
import {
  MAX_ITEMS, MAX_OBJECTS, STORE_KEY, cleanName, exportText, isQuotaError, mergeImport, nextName, parseStore,
} from './mylib.js';

let items = null; // đọc localStorage lần đầu cần dùng
let dlg = null, nameDlg = null, placeBar = null, fileIn = null;
let deps = null; // { thumb(item) → data URL | null, onPick(item), toast(msg, opts) }
let editing = null; // id hình đang đổi tên
const thumbs = new Map(); // `${id}:${at}` → data URL

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const button = (cls, text, title, fn) => {
  const b = el('button', cls, text);
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', fn);
  return b;
};

function list() {
  if (!items) {
    let raw = '[]';
    try { raw = localStorage.getItem(STORE_KEY) || '[]'; } catch { /* trình duyệt chặn localStorage */ }
    items = parseStore(raw);
    // Kho hỏng (không đọc được): cất bản cũ sang khóa dự phòng trước khi lần lưu sau ghi đè.
    if (!items.length && raw !== '[]') { try { localStorage.setItem(`${STORE_KEY}.hong`, raw); } catch { /* bỏ qua */ } }
  }
  return items;
}
// Đọc lại kho ngay trước mỗi lần ghi: thầy cô mở hai thẻ trình duyệt thì thẻ này không ghi đè hình vừa lưu ở thẻ kia.
const fresh = () => { items = null; return list(); };
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === STORE_KEY) { items = null; if (dlg && !dlg.hidden) render(); } });
/** Ghi thư viện; đầy bộ nhớ → trả 'full', lỗi khác → 'error', được → 'ok'. */
function persist(next) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
    items = next;
    return 'ok';
  } catch (e) {
    return isQuotaError(e) ? 'full' : 'error';
  }
}
const FULL_MSG = 'Bộ nhớ "Hình của tôi" trên trình duyệt đã đầy (hình có ảnh chụp chiếm nhiều chỗ). '
  + 'Thầy cô xóa bớt hình hoặc "Xuất ra tệp" để cất đi rồi xóa nhé';

export const myItems = () => list().slice();
export const suggestName = () => nextName(list());

/** Thêm một hình (đã có id, name, at). Trả true nếu lưu được; đầy → báo và không thêm. */
export function addMyItem(item, toast) {
  const all = fresh();
  if (item.objects.length > MAX_OBJECTS) {
    toast?.(`Hình quá nhiều phần (${item.objects.length} > ${MAX_OBJECTS}) — thầy cô chọn ít hình hơn rồi lưu nhé`, { error: true });
    return false;
  }
  if (all.length >= MAX_ITEMS) {
    toast?.(`"Hình của tôi" đã đủ ${MAX_ITEMS} hình — xóa bớt hình cũ rồi lưu nhé`, { error: true });
    return false;
  }
  const r = persist([item, ...all]);
  if (r === 'ok') return true;
  toast?.(r === 'full' ? FULL_MSG : 'Không lưu được vào "Hình của tôi" (trình duyệt chặn bộ nhớ)', { error: true, sticky: r === 'full' });
  return false;
}

// ---------------------------------------------------------------- hộp đặt tên
/** Hỏi tên hình. Trả Promise<string | null> (null = hủy). */
export function askName(defaultName) {
  injectCss();
  return new Promise((resolve) => {
    if (!nameDlg) {
      nameDlg = el('div', 'tri-dlg my-name-dlg');
      nameDlg.setAttribute('role', 'dialog');
      nameDlg.setAttribute('aria-modal', 'true');
      nameDlg.setAttribute('aria-label', 'Lưu vào Hình của tôi');
      document.body.appendChild(nameDlg);
    }
    nameDlg.textContent = '';
    let done = false;
    const finish = (v) => { if (done) return; done = true; nameDlg.hidden = true; resolve(v); };
    const box = el('div', 'tri-box my-name-box');
    const head = el('div', 'tri-head');
    head.append(el('b', '', 'Lưu vào Hình của tôi'), button('icon-btn', '✕', 'Đóng (Esc)', () => finish(null)));
    const body = el('div', 'my-name-body');
    const lab = el('label', 'my-name-field');
    lab.append(el('span', '', 'Tên hình'));
    const inp = el('input');
    inp.type = 'text';
    inp.maxLength = 80;
    inp.value = defaultName;
    lab.append(inp);
    const note = el('div', 'tri-note', 'Hình được lưu trên trình duyệt này (không cần đăng nhập). Mở lại: menu Chèn hình → "Hình của tôi".');
    const btns = el('div', 'tri-btns');
    btns.append(button('', 'Hủy', '', () => finish(null)), button('pri', 'Lưu', '', () => finish(cleanName(inp.value, defaultName))));
    body.append(lab, note, btns);
    box.append(head, body);
    nameDlg.append(box);
    nameDlg.onpointerdown = (e) => { if (e.target === nameDlg) finish(null); };
    nameDlg.onkeydown = (e) => {
      e.stopPropagation(); // phím trong hộp thoại không đổi công cụ của bảng
      if (e.key === 'Escape') { e.preventDefault(); finish(null); }
      if (e.key === 'Enter' && !e.isComposing && e.target === inp) { e.preventDefault(); finish(cleanName(inp.value, defaultName)); }
    };
    nameDlg.hidden = false;
    inp.focus();
    inp.select();
  });
}

// ---------------------------------------------------------------- thư viện
export function openMyLib(d) {
  deps = d;
  injectCss();
  if (!dlg) {
    dlg = el('div', 'tri-dlg my-dlg');
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-label', 'Hình của tôi');
    dlg.addEventListener('pointerdown', (e) => { if (e.target === dlg) closeMyLib(); });
    dlg.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape' && !e.target.classList?.contains('my-rename')) { e.preventDefault(); closeMyLib(); }
    });
    document.body.appendChild(dlg);
  }
  editing = null;
  items = null; // đọc lại kho (có thể vừa lưu ở thẻ khác)
  render();
  dlg.hidden = false;
  dlg.tabIndex = -1; // S4-10: nhận focus khi mở → Esc đóng được ngay
  dlg.style.outline = 'none';
  if (!dlg.contains(document.activeElement)) dlg.focus({ preventScroll: true });
}
export function closeMyLib() { if (dlg) dlg.hidden = true; editing = null; }

function thumbOf(it) {
  const k = `${it.id}:${it.at}`;
  if (!thumbs.has(k)) {
    let url = null;
    try { url = deps?.thumb?.(it) || null; } catch (err) { console.warn('Không vẽ được ảnh nhỏ:', err); }
    // Hình có ảnh chụp: lần đầu ảnh có thể chưa giải mã xong (ô xám) → không nhớ, lần mở sau vẽ lại.
    if (url && !Object.keys(it.assets || {}).length) thumbs.set(k, url);
    return url;
  }
  return thumbs.get(k);
}

function kb(n) { return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`; }

function render() {
  dlg.textContent = '';
  const all = list();
  const box = el('div', 'tri-box my-box');
  const head = el('div', 'tri-head');
  head.append(el('b', '', 'Hình của tôi'), button('icon-btn', '✕', 'Đóng (Esc)', closeMyLib));
  const bar = el('div', 'my-bar');
  bar.append(
    button('', 'Xuất ra tệp', 'Lưu cả thư viện ra tệp .json để sao lưu hoặc gửi cho đồng nghiệp', exportLib),
    button('', 'Nhập từ tệp', 'Thêm các hình từ tệp .json (của mình hoặc đồng nghiệp gửi)', importLib),
    el('span', 'my-size', all.length ? `${all.length} hình · ${kb(JSON.stringify(all).length * 2)}` : ''),
  );
  const note = el('div', 'tri-note my-note', all.length
    ? 'Chạm một hình rồi chạm lên bảng để đặt (kéo ngón tay để xem bóng mờ trước khi thả).'
    : 'Chưa có hình nào. Dùng công cụ Chọn, chạm hoặc khoanh hình trên bảng, rồi bấm "Lưu hình" trên thanh nổi.');
  const grid = el('div', 'les-grid my-grid');
  for (const it of all) {
    const card = el('div', 'les-card my-card');
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    card.title = `Đặt "${it.name}" lên bảng`;
    const url = thumbOf(it);
    if (url) { const img = el('img'); img.alt = ''; img.src = url; card.append(img); }
    else card.append(el('div', 'my-noimg', '—'));
    const row = el('div', 'my-row');
    if (editing === it.id) {
      const inp = el('input', 'my-rename');
      inp.type = 'text';
      inp.maxLength = 80;
      inp.value = it.name;
      const commit = () => {
        if (editing !== it.id) return;
        editing = null;
        const v = cleanName(inp.value, it.name);
        if (v !== it.name && persist(fresh().map((x) => (x.id === it.id ? { ...x, name: v } : x))) !== 'ok') {
          deps?.toast?.('Không đổi tên được (bộ nhớ trình duyệt đầy hoặc bị chặn)', { error: true });
        }
        render();
      };
      inp.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); commit(); }
        if (e.key === 'Escape') { e.preventDefault(); editing = null; render(); }
      });
      inp.addEventListener('blur', commit);
      inp.addEventListener('click', (e) => e.stopPropagation());
      row.append(inp);
      setTimeout(() => { inp.focus(); inp.select(); }, 0);
    } else {
      row.append(el('span', 'my-nm', it.name));
      row.append(button('my-ic', '✎', 'Đổi tên', (e) => { e.stopPropagation(); editing = it.id; render(); }));
      const del = button('my-ic my-del', '✕', 'Xóa khỏi Hình của tôi (bấm 2 lần)', (e) => {
        e.stopPropagation();
        if (!del.dataset.ok) {
          del.dataset.ok = '1'; del.textContent = 'Xóa?'; del.classList.add('sure');
          setTimeout(() => { if (del.isConnected) { delete del.dataset.ok; del.textContent = '✕'; del.classList.remove('sure'); } }, 2500);
          return;
        }
        if (persist(fresh().filter((x) => x.id !== it.id)) === 'ok') deps?.toast?.(`Đã xóa "${it.name}" khỏi Hình của tôi`);
        else deps?.toast?.('Không xóa được (trình duyệt chặn bộ nhớ)', { error: true });
        render();
      });
      row.append(del);
    }
    card.append(row);
    const pick = () => { if (editing) return; closeMyLib(); deps?.onPick?.(it); };
    card.addEventListener('click', pick);
    card.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); pick(); } });
    grid.append(card);
  }
  box.append(head, bar, note, grid);
  dlg.append(box);
  // S4-10: vẽ lại làm mất phần tử đang focus (hoặc vừa mở, focus còn ở bảng) → đưa focus vào hộp thoại để Esc đóng được.
  if (!dlg.hidden && !dlg.contains(document.activeElement)) dlg.focus({ preventScroll: true });
}

function exportLib() {
  const all = list();
  if (!all.length) { deps?.toast?.('Hình của tôi đang trống'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([exportText(all)], { type: 'application/json' }));
  a.download = `hinh-cua-toi-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  deps?.toast?.(`Đã xuất ${all.length} hình ra tệp`);
}
function importLib() {
  if (!fileIn) {
    fileIn = el('input');
    fileIn.type = 'file';
    fileIn.accept = '.json,application/json';
    fileIn.hidden = true;
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files?.[0];
      fileIn.value = '';
      if (!f) return;
      if (f.size > 20 * 1024 * 1024) { deps?.toast?.('Tệp quá lớn (trên 20 MB)', { error: true }); return; }
      const res = mergeImport(fresh(), await f.text());
      if (res.error) {
        deps?.toast?.(res.error === 'json' ? 'Tệp bị hỏng, không đọc được' : 'Tệp này không phải thư viện "Hình của tôi"', { error: true });
        return;
      }
      if (!res.added) { deps?.toast?.('Các hình trong tệp đã có sẵn (hoặc không hợp lệ)'); return; }
      const r = persist(res.items);
      if (r !== 'ok') { deps?.toast?.(r === 'full' ? FULL_MSG : 'Không lưu được (trình duyệt chặn bộ nhớ)', { error: true, sticky: r === 'full' }); return; }
      deps?.toast?.(`Đã nhập ${res.added} hình${res.skipped ? ` (bỏ qua ${res.skipped} hình trùng / hỏng)` : ''}`);
      if (dlg && !dlg.hidden) render();
    });
    document.body.appendChild(fileIn);
  }
  fileIn.click();
}

// ---------------------------------------------------------------- thanh "chạm lên bảng để đặt"
export function showPlaceBar(name, onCancel) {
  injectCss();
  if (!placeBar) {
    placeBar = el('div', 'my-place chrome');
    placeBar.setAttribute('role', 'status');
    document.body.appendChild(placeBar);
  }
  placeBar.textContent = '';
  placeBar.append(el('span', '', `Chạm lên bảng để đặt "${name}"`), button('', 'Hủy', 'Thôi đặt hình (Esc)', onCancel));
  placeBar.hidden = false;
}
export function hidePlaceBar() { if (placeBar) placeBar.hidden = true; }

// ---------------------------------------------------------------- CSS riêng (dùng lại khung .tri-* / .les-* của board.css)
let cssDone = false;
function injectCss() {
  if (cssDone) return;
  cssDone = true;
  const st = document.createElement('style');
  st.textContent = `
.my-name-box { width: min(420px, 94vw); }
.my-name-body { display: flex; flex-direction: column; gap: 10px; padding: 14px; }
.my-name-field { display: flex; align-items: center; gap: 10px; font-size: 14px; }
.my-name-field input { flex: 1; min-height: 44px; padding: 0 10px; border: 1px solid #cfd5df; border-radius: 8px; font-size: 16px; }
.my-box { width: min(860px, 96vw); }
.my-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 14px 0; }
.my-bar button { min-height: 40px; padding: 0 14px; border: 1px solid #cfd5df; border-radius: 8px; background: #fff; font-size: 14px; cursor: pointer; }
.my-bar button:hover { border-color: var(--accent, #3d5afe); }
.my-size { margin-left: auto; font-size: 12.5px; color: #5c6675; }
.my-note { padding: 8px 14px 0; }
.my-grid { padding: 10px 14px 14px; max-height: 66vh; overflow: auto; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); }
.my-card { display: flex; flex-direction: column; gap: 4px; cursor: pointer; }
.my-card img, .my-noimg { width: 100%; height: 110px; object-fit: contain; background: #f6f8fb; border-radius: 6px; }
.my-noimg { display: grid; place-items: center; color: #9aa3b2; }
.my-row { display: flex; align-items: center; gap: 4px; min-height: 40px; }
.my-nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13.5px; text-align: left; }
.my-ic { min-width: 40px; min-height: 40px; border: none; border-radius: 8px; background: transparent; font-size: 15px; color: #5c6675; cursor: pointer; }
.my-ic:hover { background: #eef1f6; color: #1f2a37; }
.my-del.sure { background: #c92a2a; color: #fff; font-size: 13px; }
.my-rename { flex: 1; min-width: 0; min-height: 40px; padding: 0 8px; border: 1px solid var(--accent, #3d5afe); border-radius: 8px; font-size: 15px; }
.my-place {
  position: fixed; left: 50%; top: calc(60px + env(safe-area-inset-top, 0px)); transform: translateX(-50%); z-index: 25;
  display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 14px; font-size: 14px; color: #1f2a37;
  background: #fff; border: 1px solid var(--accent, #3d5afe); border-radius: 12px; box-shadow: 0 8px 24px rgba(17, 24, 39, .14);
}
.my-place[hidden] { display: none; }
.my-place button { min-height: 40px; padding: 0 14px; border: 1px solid #cfd5df; border-radius: 8px; background: #fff; font-size: 14px; cursor: pointer; }
`;
  document.head.appendChild(st);
}
