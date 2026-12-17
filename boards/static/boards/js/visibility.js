// Ẩn / hiện đối tượng và Nhóm / Bỏ nhóm (Prompt 18) — phần thuần, không phụ thuộc DOM.
// Chuyển từ HinhHocTHCS (tác giả cho phép): ý tưởng các khối `hideobj` (ẩn/hiện kiểu GeoGebra, đối tượng ẩn vẫn
// tham gia dựng hình, chế độ bấm để hiện lại) và `grpw` (nhóm: bấm một thành phần là chọn cả nhóm).
//
// Dữ liệu (đều tùy chọn — bảng cũ mở bình thường):
// - đối tượng trên bảng: `o.userHidden = true` (ẩn), `o.group = 'g…'` (nhóm);
// - bước của hình dựng (figure): `step.userHidden = true` — KHÁC `hidden` (điểm/đường phụ do AI đặt, không bao giờ hiện);
// - cạnh của bước `polygon`: `step.userHiddenEdges = ['A~B', …]` (ẩn riêng một cạnh của đa giác).
// Bước bị ẩn vẫn được giải (construct.js không đọc các trường này) nên các điểm/đường phụ thuộc vẫn đúng.

export const edgeKey = (a, b) => [a, b].sort().join('~');
export const isHidden = (o) => !!o?.userHidden;

// Một nét của hình dựng (owner = bước sinh ra nét, ref = { step } | { pair: [a, b] }) có đang bị ẩn không.
export function primHidden(owner, ref) {
  if (!owner) return false;
  if (owner.userHidden) return true;
  if (ref?.pair && owner.op === 'polygon' && Array.isArray(owner.userHiddenEdges)) {
    return owner.userHiddenEdges.includes(edgeKey(ref.pair[0], ref.pair[1]));
  }
  return false;
}

// Số phần tử đang ẩn bên trong MỘT hình dựng (điểm, đường, đoạn, cạnh đa giác).
export function figureHiddenCount(steps) {
  let n = 0;
  for (const s of steps || []) {
    if (!s || s.hidden) continue; // bước phụ AI đặt: vốn không hiện, không tính
    if (s.userHidden) n++;
    else if (s.op === 'polygon' && Array.isArray(s.userHiddenEdges)) n += s.userHiddenEdges.length;
  }
  return n;
}

// Tổng số "đối tượng ẩn" trên bảng (con số trên nút "Hiện N đối tượng ẩn").
export function hiddenCount(objects) {
  let n = 0;
  for (const o of objects || []) {
    if (o.userHidden) n++;
    else if (o.type === 'figure') n += figureHiddenCount(o.steps);
  }
  return n;
}

// Bước vẽ đoạn / đa giác chứa cặp điểm a–b (theo thứ tự bất kì).
function pairOwners(steps, pair) {
  const k = edgeKey(pair[0], pair[1]);
  const out = [];
  for (const s of steps) {
    if (!s || !Array.isArray(s.of)) continue;
    if (s.op === 'segment' && s.of.length === 2 && edgeKey(s.of[0], s.of[1]) === k) out.push({ step: s });
    if (s.op === 'polygon') {
      const n = s.of.length;
      for (let i = 0; i < n; i++) if (edgeKey(s.of[i], s.of[(i + 1) % n]) === k) { out.push({ step: s, edge: k }); break; }
    }
  }
  return out;
}

/**
 * Ẩn các phần tử đã chọn trong hình dựng. items: [{kind:'point', id} | {kind:'curve', ref:{step}|{pair}}]
 * (đúng dạng `figSel.items` của main.js). Sửa `steps` tại chỗ; trả số phần tử vừa ẩn.
 */
export function hideInFigure(steps, items) {
  let n = 0;
  const byId = new Map(steps.filter((s) => s?.id).map((s) => [s.id, s]));
  const hideStep = (s) => { if (s && !s.userHidden) { s.userHidden = true; delete s.userHiddenEdges; n++; } };
  for (const it of items || []) {
    if (it.kind === 'point') hideStep(byId.get(it.id));
    else if (it.ref?.step) hideStep(byId.get(it.ref.step));
    else if (it.ref?.pair) {
      for (const own of pairOwners(steps, it.ref.pair)) {
        if (!own.edge) { hideStep(own.step); continue; }
        if (own.step.userHidden) continue;
        const list = Array.isArray(own.step.userHiddenEdges) ? own.step.userHiddenEdges : [];
        if (list.includes(own.edge)) continue;
        own.step.userHiddenEdges = [...list, own.edge];
        n++;
        // Ẩn đủ mọi cạnh = ẩn cả đa giác (gọn dữ liệu, kí hiệu trên đa giác vẫn giữ).
        if (own.step.userHiddenEdges.length >= own.step.of.length) { delete own.step.userHiddenEdges; own.step.userHidden = true; }
      }
    }
  }
  return n;
}

/** Hiện lại một phần tử ẩn của hình dựng: { step } (bước) hoặc { step, pair } (một cạnh đa giác). Trả true nếu có đổi. */
export function showInFigure(step, pair = null) {
  if (!step) return false;
  if (step.userHidden) {
    delete step.userHidden;
    // Đa giác ẩn cả hình mà chỉ chạm một cạnh: hiện cả đa giác (đơn giản, dễ đoán).
    return true;
  }
  if (pair && Array.isArray(step.userHiddenEdges)) {
    const k = edgeKey(pair[0], pair[1]);
    const left = step.userHiddenEdges.filter((e) => e !== k);
    if (left.length === step.userHiddenEdges.length) return false;
    if (left.length) step.userHiddenEdges = left; else delete step.userHiddenEdges;
    return true;
  }
  return false;
}

/** Hiện tất cả: xóa mọi dấu ẩn của người dùng (KHÔNG đụng `hidden` của AI). Trả số phần tử đã hiện lại. */
export function showAll(objects) {
  let n = 0;
  for (const o of objects || []) {
    if (o.userHidden) { delete o.userHidden; n++; }
    if (o.type !== 'figure') continue;
    for (const s of o.steps || []) {
      if (s.userHidden) { delete s.userHidden; if (!s.hidden) n++; }
      if (Array.isArray(s.userHiddenEdges)) { n += s.userHiddenEdges.length; delete s.userHiddenEdges; }
    }
  }
  return n;
}

// ---------------------------------------------------------------- Nhóm
/** Các id cùng nhóm với đối tượng o (kể cả o), bỏ đối tượng đang ẩn (như grpw). Không thuộc nhóm → [o.id]. */
export function groupIds(objects, o) {
  if (!o) return [];
  if (!o.group) return [o.id];
  return (objects || []).filter((x) => x.group === o.group && (!x.userHidden || x === o)).map((x) => x.id);
}

/** Mở rộng danh sách id theo nhóm: chọn một thành phần = chọn cả nhóm. Giữ thứ tự, không trùng. */
export function expandGroups(objects, ids) {
  const want = new Set(ids);
  const gs = new Set();
  for (const o of objects || []) if (want.has(o.id) && o.group) gs.add(o.group);
  return (objects || []).filter((o) => want.has(o.id) || (gs.has(o.group) && !o.userHidden)).map((o) => o.id);
}

/** Tình trạng nhóm của các đối tượng đang chọn: 'none' (chưa nhóm), 'one' (đúng một nhóm trọn vẹn), 'mixed'. */
export function groupState(objects, ids) {
  const sel = (objects || []).filter((o) => ids.includes(o.id));
  if (!sel.length || sel.every((o) => !o.group)) return 'none';
  const g = sel[0].group;
  if (g && sel.every((o) => o.group === g) && groupIds(objects, sel[0]).every((id) => ids.includes(id))) return 'one';
  return 'mixed';
}

/** Nhóm các đối tượng (≥ 2). newId: id nhóm mới (main.js cấp). Sửa tại chỗ; trả id nhóm hoặc null. */
export function makeGroup(objects, ids, newId) {
  const sel = (objects || []).filter((o) => ids.includes(o.id));
  if (sel.length < 2) return null;
  for (const o of sel) o.group = newId;
  return newId;
}

/** Bỏ nhóm: mọi nhóm có thành viên trong ids bị gỡ hẳn (kể cả thành viên đang ẩn). Trả số nhóm đã gỡ. */
export function ungroup(objects, ids) {
  const gs = new Set((objects || []).filter((o) => ids.includes(o.id) && o.group).map((o) => o.group));
  for (const o of objects || []) if (gs.has(o.group)) delete o.group;
  return gs.size;
}

/** Nhóm chỉ còn một thành viên (vd. sau khi xóa bớt) thì gỡ nhóm cho gọn. Sửa tại chỗ; trả số nhóm đã gỡ. */
export function pruneGroups(objects) {
  const count = new Map();
  for (const o of objects || []) if (o.group) count.set(o.group, (count.get(o.group) || 0) + 1);
  let n = 0;
  for (const o of objects || []) if (o.group && count.get(o.group) < 2) { delete o.group; n++; }
  return n;
}
