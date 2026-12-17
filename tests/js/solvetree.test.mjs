import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normNode, normResult, nodeKey, groupKids, countNodes, treeDepth, toOutline, fromOutline,
  boardOutline, wrapLine, solutionLines, guessGoal, outlineTemplate,
  visibleLen, compactTree, treeTitle, treeLines, tidyLines, CONT_INDENT,
} from '../../boards/static/boards/js/solvetree.js';

const TRAP = { t: '$ABCD$ là hình thang cân', why: 'gt', from: [] };
// Ví dụ mẫu: hai nút con cùng được suy ra từ "ABCD là hình thang cân".
const SAMPLE = normNode({
  t: '$EA=EB$', from: [{
    t: '$\\triangle EAB$ cân tại $E$', from: [{
      t: '$\\triangle ABC=\\triangle BAD$', why: 'c.g.c', from: [
        { t: '$BA$ chung' },
        { t: '$\\widehat{BAD}=\\widehat{ABC}$', from: [TRAP] },
        { t: '$AD=BC$', from: [{ ...TRAP }] },
      ],
    }],
  }],
});

test('normNode: chữ trơn, tên trường khác, gt:true, bỏ nút rỗng', () => {
  const n = normNode({ text: 'A', children: ['B', { t: 'C', gt: true }, { t: '' }, null] });
  assert.equal(n.t, 'A');
  assert.deepEqual(n.from.map((c) => c.t), ['B', 'C']);
  assert.equal(n.from[1].why, 'gt');
  assert.equal(normNode(null), null);
});

test('normResult: đặt tên a), b) khi nhiều ý; một cây không có parts', () => {
  const r = normResult({ parts: [{ tree: { t: 'x' } }, { tree: { t: 'y' }, warning: 'w' }], gt: 'g' });
  assert.deepEqual(r.parts.map((p) => p.name), ['a)', 'b)']);
  assert.deepEqual(r.gt, ['g']);
  assert.equal(r.parts[1].warning, 'w');
  assert.equal(normResult({ tree: { t: 'z' } }).parts[0].tree.t, 'z');
  assert.deepEqual(normResult(null).parts, []);
});

test('groupKids: hai nút cùng suy ra từ một điều giống hệt → một nhóm, nhánh chung vẽ một lần', () => {
  const kids = SAMPLE.from[0].from[0].from;
  const groups = groupKids(kids);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].nodes.map((n) => n.t), ['$BA$ chung']);
  assert.equal(groups[0].shared, null);
  assert.deepEqual(groups[1].nodes.map((n) => n.t), ['$\\widehat{BAD}=\\widehat{ABC}$', '$AD=BC$']);
  assert.equal(groups[1].shared.t, '$ABCD$ là hình thang cân');
});

test('groupKids: nút con trùng chữ (khác dấu cách) chỉ giữ một; nhánh dưới khác nhau thì không gộp', () => {
  const g = groupKids([{ t: '$AB = AC$', why: '', from: [] }, { t: '$AB=AC$', why: '', from: [] }]);
  assert.equal(g.length, 1);
  const h = groupKids([
    { t: 'P', why: '', from: [{ t: 'X', why: '', from: [] }] },
    { t: 'Q', why: '', from: [{ t: 'Y', why: '', from: [] }] },
  ]);
  assert.equal(h.length, 2);
  assert.ok(h.every((x) => x.shared === null));
});

test('nodeKey phân biệt nhánh dưới, bỏ qua dấu cách', () => {
  assert.equal(nodeKey(normNode({ t: 'a b', from: ['c'] })), nodeKey(normNode({ t: 'ab', from: ['c'] })));
  assert.notEqual(nodeKey(normNode({ t: 'ab', from: ['c'] })), nodeKey(normNode({ t: 'ab', from: ['d'] })));
});

test('đếm nút và độ sâu', () => {
  assert.equal(countNodes(SAMPLE), 8);
  assert.equal(treeDepth(SAMPLE), 5);
});

test('dàn ý ↔ cây: đi rồi về giữ nguyên cây', () => {
  const text = toOutline(SAMPLE);
  assert.match(text, /^\$EA=EB\$\n {2}\$\\triangle EAB\$ cân tại \$E\$\n/);
  assert.match(text, /\n {4}\$\\triangle ABC=\\triangle BAD\$ \| c\.g\.c\n/);
  assert.deepEqual(fromOutline(text), SAMPLE);
});

test('fromOutline: tab, gạch đầu dòng, dấu | trong công thức, nhiều gốc, trống', () => {
  const t = fromOutline('AB = AC\n\t- ΔABC cân | gt\n\t⇑ $|x| = 2$\n');
  assert.equal(t.t, 'AB = AC');
  assert.deepEqual(t.from.map((c) => [c.t, c.why]), [['ΔABC cân', 'gt'], ['$|x| = 2$', '']]);
  const many = fromOutline('P\nQ');
  assert.equal(many.t, '?');
  assert.equal(many.from.length, 2);
  assert.equal(fromOutline('  \n\n'), null);
  // thụt không đều: dòng thụt ít hơn quay về đúng cha
  const u = fromOutline('A\n    B\n  C\n');
  assert.deepEqual(u.from.map((c) => c.t), ['B', 'C']);
});

test('boardOutline: thụt lề theo tầng, ⇑ đầu dòng, căn cứ trong ngoặc, gt không ghi, nhánh trùng ghi "như trên"', () => {
  const lines = boardOutline({ name: 'a)', goal: 'Chứng minh $EA=EB$', tree: SAMPLE });
  assert.equal(lines[0], 'Sơ đồ phân tích đi lên – a) Chứng minh $EA=EB$');
  assert.equal(lines[1], '$EA=EB$');
  assert.equal(lines[2], '\u00A0'.repeat(4) + '⇑ $\\triangle EAB$ cân tại $E$');
  assert.equal(lines[3], '\u00A0'.repeat(8) + '⇑ $\\triangle ABC=\\triangle BAD$ (c.g.c)');
  assert.ok(lines.includes('\u00A0'.repeat(16) + '⇑ $ABCD$ là hình thang cân'));
  assert.ok(!lines.some((l) => l.includes('(gt)')));
  const twice = { t: 'K', why: '', from: [{ t: 'X', why: '', from: ['Y'].map((t) => ({ t, why: '', from: [] })) }] };
  const r = boardOutline({ name: '', goal: '', tree: { t: 'R', why: '', from: [{ t: 'P', why: '', from: [twice] }, { t: 'Q', why: '', from: [twice] }] } });
  assert.equal(r.filter((l) => l.endsWith('K (như trên)')).length, 1);
  assert.equal(r.filter((l) => l.trim() === '⇑ Y').length, 1);
});

test('wrapLine: không cắt công thức, mỗi dòng ≤ max (trừ công thức dài hơn max)', () => {
  const line = 'Xét $\\triangle ABC$ và $\\triangle BAD$ có $AB$ là cạnh chung và $\\widehat{ABC}=\\widehat{BAD}$ (hai góc kề đáy)';
  const rows = wrapLine(line, 30);
  assert.ok(rows.length > 1);
  assert.equal(rows.join(' '), line);
  for (const r of rows) assert.equal((r.match(/\$/g) || []).length % 2, 0, r);
  assert.deepEqual(wrapLine('ngắn', 30), ['ngắn']);
  assert.deepEqual(wrapLine('$a + b + c + d + e + f + g$ x', 10), ['$a + b + c + d + e + f + g$', 'x']);
});

test('solutionLines: tiêu đề ý + lời giải; guessGoal; outlineTemplate là dàn ý hợp lệ', () => {
  assert.deepEqual(solutionLines({ name: 'b)', goal: 'Tính $AB$', solution: ['Ta có $AB=5$ cm.'] }), ['b) Tính $AB$', 'Ta có $AB=5$ cm.']);
  assert.deepEqual(solutionLines({ name: '', goal: '', solution: ['x'] }), ['x']);
  assert.equal(guessGoal('Cho tam giác ABC. Chứng minh AB = AC. Tính BC.'), 'Chứng minh AB = AC');
  const t = fromOutline(outlineTemplate('Chứng minh $EA=EB$'));
  assert.equal(t.t, '$EA=EB$');
  assert.equal(t.from[0].from[0].why, 'gt');
});

// ---- 09/12: đặt lời giải / sơ đồ lên bảng gọn hơn
test('visibleLen: đếm chữ nhìn thấy, không đếm mã LaTeX', () => {
  assert.equal(visibleLen('$\\widehat{ABC}$'), 3);
  assert.equal(visibleLen('$\\triangle ABC$'), 4);
  assert.equal(visibleLen('Xét $AB$'), 6);
});

test('wrapLine: ngắt theo chữ nhìn thấy; không để mẩu cụt ở dòng cuối', () => {
  // mã LaTeX dài nhưng chữ hiện ra ngắn → không ngắt
  const s = 'Do đó $\\widehat{BMF}=\\widehat{NMD}$ và $\\widehat{MBF}=\\widehat{MND}$.';
  assert.deepEqual(wrapLine(s, 40), [s]);
  const rows = wrapLine('Vì E và B đối xứng qua M, N và Q cũng đối xứng qua $M$.', 50);
  assert.equal(rows.join(' '), 'Vì E và B đối xứng qua M, N và Q cũng đối xứng qua $M$.');
  assert.ok(rows.length === 2 && visibleLen(rows[1]) >= 10, JSON.stringify(rows));
});

test('solutionLines: phần sau của câu bị ngắt thụt vào', () => {
  const long = 'Vì $AN=AD$ và $AB=AC$ nên $ND\\parallel BC$ theo định lí Thalès đảo trong tam giác $ABC$ đã cho ở trên.';
  const r = solutionLines({ name: 'a)', goal: 'Chứng minh', solution: [long, 'Ngắn.'] }, 40);
  assert.equal(r[0], 'a) Chứng minh');
  assert.ok(!r[1].startsWith(CONT_INDENT));
  assert.ok(r[2].startsWith(CONT_INDENT));
  assert.equal(r[r.length - 1], 'Ngắn.');
});

test('compactTree: các lá cùng cha gộp một ô, lá trùng ghi một lần, nhánh có con giữ nguyên', () => {
  const t = normNode({ t: 'R', from: [
    { t: 'L1', why: 'gt' }, { t: 'K', from: [{ t: 'X', why: 'gt' }] }, { t: 'L2', why: 'đối đỉnh' }, { t: 'L1', why: 'gt' },
  ] });
  const c = compactTree(t);
  assert.equal(c.from.length, 2);
  assert.equal(c.from[0].t, 'L1; L2 (đối đỉnh)');
  assert.equal(c.from[1].t, 'K');
  assert.equal(c.from[1].from[0].t, 'X'); // một lá thì giữ nguyên
  // mẫu: BA chung là lá duy nhất của nút c.g.c → không đổi; hai nhánh chung vẫn gộp được
  const s = compactTree(SAMPLE);
  const cgc = s.from[0].from[0];
  assert.equal(cgc.from.length, 3);
  assert.equal(groupKids(cgc.from).length, 2);
  assert.equal(SAMPLE.from[0].from[0].from.length, 3); // không sửa cây gốc
});

test('treeTitle / treeLines: tiêu đề ngắn, bản chữ là dàn ý ⇑ của cây gọn', () => {
  assert.equal(treeTitle({ name: 'a)' }), 'a) Sơ đồ phân tích đi lên');
  assert.equal(treeTitle({}), 'Sơ đồ phân tích đi lên');
  const L = treeLines({ name: 'b)', tree: normNode({ t: 'R', from: [{ t: 'P', why: 'gt' }, { t: 'Q' }] }) });
  assert.deepEqual(L, ['b) Sơ đồ phân tích đi lên', 'R', ' '.repeat(4) + '⇑ P; Q']);
});

test('tidyLines: mẩu cụt nối vào dòng trên khi dòng trên chưa hết câu; bỏ dòng trống', () => {
  const r = tidyLines(['Vì E và B đối xứng qua M, N và Q cũng đối xứng qua', '$M$.', '', 'Xét tam giác:', 'a)'], 80);
  assert.deepEqual(r, ['Vì E và B đối xứng qua M, N và Q cũng đối xứng qua $M$.', 'Xét tam giác:', 'a)']);
});

test('compactTree: căn cứ dài bỏ đi, nhánh lặp ở chỗ khác ghi "(như trên)", nhánh chung của hai nút anh em vẫn gộp', () => {
  const tt = { t: '$BM$ là trung tuyến', why: 'đường cao xuất phát từ đỉnh của tam giác cân', from: [{ t: 'đều', why: 'gt' }, { t: '$BM$ là đường cao', why: 'gt' }] };
  const t = normNode({ t: 'R', from: [
    { t: '$G$ nằm giữa', why: 't/c trọng tâm', from: [{ t: '$G$ trọng tâm', from: [tt, { t: 'CN', from: [{ t: 'x', why: 'gt' }] }] }] },
    { t: 'K', from: [tt] },
  ] });
  const c = compactTree(t);
  assert.equal(c.from[0].why, 't/c trọng tâm');
  const bm = c.from[0].from[0].from[0];
  assert.equal(bm.why, ''); // căn cứ quá dài → bỏ
  assert.deepEqual(bm.from[0].items, ['đều', '$BM$ là đường cao']);
  assert.equal(c.from[1].from[0].t, '$BM$ là trung tuyến (như trên)');
  assert.equal(c.from[1].from[0].from.length, 0);
  // hai nút anh em cùng suy ra từ một nhánh có con: không ghi "như trên", groupKids vẫn gộp
  const sh = { t: 'S', from: [{ t: 'gt1', why: 'gt' }] };
  const g = compactTree(normNode({ t: 'R', from: [{ t: 'P', from: [sh] }, { t: 'Q', from: [sh] }] }));
  assert.equal(groupKids(g.from).length, 1);
});
