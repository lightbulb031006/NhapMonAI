// Hộp thoại "Bài dựng hình mẫu" (menu Chèn hình): chọn lớp → chọn bài → main.js đặt hình lên bảng và mở phát lại.
// Dữ liệu bài ở lessons.js; ảnh nhỏ của từng bài vẽ bằng SVG từ chính các bước dựng (construct.js giải ra toạ độ).
import { GRADES, LESSON_NOTE, lessonsOf } from './lessons.js';
import { clipLine, figureBounds, solveFigure } from './construct.js';

const KEY = 'bangve.lessongrade';
let dlg = null;
let pickCb = null;
let grade = 8;
try {
  const g = Number(localStorage.getItem(KEY));
  if (GRADES.includes(g)) grade = g;
} catch { /* trình duyệt chặn localStorage */ }

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** Ảnh nhỏ (chuỗi SVG) của hình dựng xong — chỉ nét và điểm, không chữ. */
export function lessonThumb(steps, W = 150, H = 92) {
  const s = solveFigure(steps);
  const b = figureBounds(s);
  if (!b) return '';
  const k = Math.min((W - 10) / (b.maxX - b.minX || 1), (H - 10) / (b.maxY - b.minY || 1));
  const ox = (W - (b.maxX - b.minX) * k) / 2, oy = (H - (b.maxY - b.minY) * k) / 2;
  const X = (p) => (ox + (p.x - b.minX) * k).toFixed(1), Y = (p) => (oy + (b.maxY - p.y) * k).toFixed(1);
  const out = [];
  const stroke = (st, extra = '') => {
    const thin = st && st.thin;
    return `stroke="${thin ? '#9aa3b2' : '#1f2a37'}" stroke-width="${thin ? 0.8 : 1.4}"${st && st.dashed ? ' stroke-dasharray="3 2"' : ''} fill="none"${extra}`;
  };
  const segLine = (p, q, st) => out.push(`<line x1="${X(p)}" y1="${Y(p)}" x2="${X(q)}" y2="${Y(q)}" ${stroke(st)}/>`);
  for (const o of s.objs.values()) {
    if (o.step.hidden) continue;
    if (o.kind === 'line') {
      let ends = o.step.show === 'segment' ? [o.a, o.b] : clipLine(o, b);
      if (ends && o.step.show === 'ray') {
        const far = clipLine(o, b)?.find((q) => (q.x - o.a.x) * o.d.x + (q.y - o.a.y) * o.d.y > 0);
        ends = far ? [o.a, far] : null;
      }
      if (ends) segLine(ends[0], ends[1], o.step);
    } else if (o.kind === 'circle' && o.arc) {
      const p = (t) => ({ x: o.c.x + o.r * Math.cos(t), y: o.c.y + o.r * Math.sin(t) });
      const a = p(o.arc.t0), c = p(o.arc.t1), r = (o.r * k).toFixed(1);
      // Trục y lật: cung ngược chiều kim đồng hồ trong toán học → sweep 0 trên SVG.
      out.push(`<path d="M${X(a)} ${Y(a)}A${r} ${r} 0 0 0 ${X(c)} ${Y(c)}" ${stroke({ thin: true })}/>`);
    } else if (o.kind === 'circle') {
      out.push(`<circle cx="${X(o.c)}" cy="${Y(o.c)}" r="${(o.r * k).toFixed(1)}" ${stroke(o.step)}/>`);
    }
  }
  for (const d of s.draws) {
    const P = (n) => s.objs.get(n);
    if (d.op === 'segment') segLine(P(d.of[0]), P(d.of[1]), d);
    if (d.op === 'polygon') d.of.forEach((n, i) => segLine(P(n), P(d.of[(i + 1) % d.of.length]), d));
  }
  for (const o of s.objs.values()) {
    if (o.kind === 'point' && !o.step.hidden) out.push(`<circle cx="${X(o)}" cy="${Y(o)}" r="1.8" fill="#3d5afe"/>`);
  }
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${out.join('')}</svg>`;
}

/** Mở hộp thoại; `onPick(lesson)` được gọi khi giáo viên chạm một bài. */
export function openLessonDialog(onPick) {
  pickCb = onPick;
  if (!dlg) {
    dlg = el('div', 'tri-dlg les-dlg');
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-label', 'Bài dựng hình mẫu');
    dlg.addEventListener('pointerdown', (e) => { if (e.target === dlg) closeLessonDialog(); });
    dlg.addEventListener('keydown', (e) => {
      e.stopPropagation(); // phím trong hộp thoại không đổi công cụ của bảng
      if (e.key === 'Escape') { e.preventDefault(); closeLessonDialog(); }
    });
    document.body.appendChild(dlg);
  }
  render();
  dlg.hidden = false;
  dlg.querySelector('.tri-cases button.on')?.focus();
}
export function closeLessonDialog() { if (dlg) dlg.hidden = true; }

function render() {
  dlg.textContent = '';
  const box = el('div', 'tri-box les-box');
  const head = el('div', 'tri-head');
  const close = el('button', 'icon-btn', '✕');
  close.type = 'button';
  close.title = 'Đóng (Esc)';
  close.setAttribute('aria-label', 'Đóng');
  close.addEventListener('click', closeLessonDialog);
  head.append(el('b', '', 'Bài dựng hình mẫu'), close);
  const body = el('div', 'tri-body les-body');
  const left = el('div', 'tri-cases');
  left.appendChild(el('div', 'grp', 'Chọn lớp'));
  for (const g of GRADES) {
    const n = lessonsOf(g).reduce((t, c) => t + c.items.length, 0);
    const b = el('button', g === grade ? 'on' : '', `Lớp ${g} (${n} bài)`);
    b.type = 'button';
    b.setAttribute('aria-pressed', g === grade);
    b.addEventListener('click', () => {
      grade = g;
      try { localStorage.setItem(KEY, String(g)); } catch { /* bỏ qua */ }
      render();
      dlg.querySelector('.tri-cases button.on')?.focus();
    });
    left.appendChild(b);
  }
  left.appendChild(el('div', 'tri-note les-note',
    `Chạm vào một bài: hình được đặt lên bảng và phát lại từng bước dựng (có thước, compa, ê ke). ${LESSON_NOTE}`));
  const main = el('div', 'les-main');
  for (const ch of lessonsOf(grade)) {
    main.appendChild(el('div', 'les-ch', ch.chuong));
    const grid = el('div', 'les-grid');
    for (const b of ch.items) {
      const card = el('button', 'les-card');
      card.type = 'button';
      card.title = `${b.ten} — dựng từng bước`;
      card.innerHTML = lessonThumb(b.steps); // SVG sinh từ số (không có chữ người dùng)
      card.appendChild(el('span', '', b.ten));
      card.addEventListener('click', () => { closeLessonDialog(); pickCb?.(b); });
      grid.appendChild(card);
    }
    main.appendChild(grid);
  }
  body.append(left, main);
  box.append(head, body);
  dlg.appendChild(box);
}
