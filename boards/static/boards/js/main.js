// Bảng vẽ AI — bảng đen thông minh: nét phấn → hình chuẩn, chữ viết tay → đồ thị, phác khối → 3D.
import {
  analyzeQuad, analyzeTriangle, computeMarks, defaultAt, describe,
  edgeOptions, orderVertices, regularize,
} from './beautify.js';
import { DEG, add, angleOf, bbox, centroid, dist, distToSegment, lerp, norm, projectT, rotate, scale, sub } from './geom.js';
import { pretty } from './mathparse.js';
import {
  CURVE_COLORS, compiled, drawPlot, drawPlotTools, inTable, markPoints, plotBounds, plotParams, tableInfo, tableSize, zoomPlot,
} from './plot.js';
import { exprToLatex } from './plotlabel.js'; // R1: K-01 latex dựng từ expr
import {
  DEFAULT_XS, animCaption, animPlan, animState, curveKind, fitAxes, fmtNum as gtNum, parseXs, pointNames, rangeToShow, tableSide,
  valueTable, visibleRange, xsText,
} from './graphtable.js';
import {
  KINDS as CHART_KINDS, MAX_ROWS as CHART_MAX_ROWS, MAX_SERIES as CHART_MAX_SERIES, SAMPLES as CHART_SAMPLES, blankChart,
  chartFromTable, chartLayout, chartSummary, drawPrims, fmt as chFmt, normChart, parseNum as chNum, resolveChart,
} from './charts.js';
import {
  DRAGGABLE, assertUniqueIds, checkFigure, clipLine, detachBreaks, figureBounds, figureTrimContext, isParamRef, pinBranches,
  solveFigure, trimFigureLine,
} from './construct.js';
import { measureAnchored } from './aids.js'; // R2: số đo không bám đoạn nào = nét dựng
import { allocNames, usedNames } from './names.js';
import {
  IMG_COLOR, TF_KINDS, TF_NAME, TF_PICKS, buildTransform, dropSlider, parseTfNumber, renameSlider, sliderFrac, sliderStep,
  sliderText, sliderUsers, sliderValue, tfPoint, tfSource, validSliderName, placeSlider,
} from './transform.js';
import { aidSteps, canReplay, curveLong, displaySteps, indexSteps, refIds } from './replay.js';
import { canConvert, toFigure } from './tofigure.js';
import { bodyTooBig, hideSaveBlock, saveOutcome, showSaveBlock } from './savesync.js'; // R3: K-18, K-19, K-38
import { progressText, waitSolveJob } from './solvejob.js'; // NV-8: Giải bài chạy nền
import {
  DETACH_R, canAttach, curveName, dependents, directionGuide, nearlyParallel, rayHits, snapAlong, snapPoint,
} from './snap.js';
// figureGeom của marks.js dùng dưới tên markGeom (dữ liệu nhận kí hiệu); dữ liệu cho dụng cụ tools2d là toolGeom ở main.js.
import { detectMark, figureGeom as markGeom, retickAutoGroup } from './marks.js';
import { buildQuick, quickActions } from './quick.js';
import {
  MEASURE_SIZE, angleDeg, angleTextSpots, arcRadius, fmtDeg, fmtLen, lengthTextSpots, placeLabels,
} from './labels.js';
import { drawTools, frameAt, planStep } from './tools2d.js';
import { measureAngle, measureLength, parseNumber, setAngle, setLength } from './adjust.js';
import { findRegion, inFill } from './regions.js';
import { TRI_CASES, fieldLabel, parseTriNames, triangleCoords, triangleSteps } from './triangle.js';
import { LESSON_NOTE, lessonSteps } from './lessons.js';
import { openLessonDialog } from './lessonui.js';
import { openSimLibDialog } from './simlibui.js';
import { toggleCalculator } from './calcui.js';
import {
  RUN_MODES, RUN_SPEEDS, addTracePoint, ancestors, dependsOn, drivePath, driverKind, locusKey, pathParam, pathPoint, runBox,
  runParam, solveDriven, traceLocus,
} from './locus.js';
import {
  compactTree, fromOutline, groupKids, guessGoal, normResult, outlineTemplate, solutionLines, toOutline,
  tidyLines, treeLines, treeTitle,
} from './solvetree.js';
import { normalizeSpeech, pickAlternative } from './speech.js';
import {
  PNG_KEY, SIM_HTML_MAX, addText, asciiJson, boardDataOfPng, cardKind, dataUrlBytes, htmlPngUrls, packBoardData, parseBoardData, placeOffset,
  pixelPrint, pngSize, pxPerMeter, reidBoardData, setDpi, toBase64,
} from './png.js';
import { isRecording, startRecording } from './recorder.js';
import {
  expandGroups, groupIds, groupState, hiddenCount, hideInFigure, makeGroup, primHidden, pruneGroups, showAll, showInFigure, ungroup,
} from './visibility.js';
import { instantiate, instantiateAll, packItem, shiftObject } from './mylib.js';
import { addMyItem, askName, hidePlaceBar, openMyLib, showPlaceBar, suggestName } from './mylibui.js';
import { recognizeGroup } from './recognizer.js';
import { PRETTY_FONT, isMath, layoutText, prettyFont, splitVietText } from './typeset.js';
import {
  boardMenuItems, editCodeComplete, forgetBoard, formatEditCode, loadBoards, rememberBoard, saveBoards,
} from './boardaccess.js';
// solids.js (kéo theo three.js ~1,3 MB từ CDN) nạp bằng import() động khi có khối 3D — xem loadSolids() (S5).
import { DEFAULT_LABELS, SOLID_NAMES, solidTitle } from './solidinfo.js';
import { REVOLVABLE, canUnfold, dimFields, dimsError, fmtVN, normDims, revCaption, solidDims, solidFormulas } from './solidmath.js';
import { consumeChatStream, isEventStream, streamText } from './streamchat.js';
import {
  HL_COLORS, HL_WIDTH, ICONS, PAPERS, PEN_COLORS, SHAPES, WIDTHS, closePopover, highlighterIcon, loadPens,
  openPopover, optionList, penIcon, penPicker, savePens, shapeIcon,
} from './toolbar.js';

const $ = (s) => document.querySelector(s);
if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function roundRect(x, y, w, h) { this.rect(x, y, w, h); };
}
const BOARD = JSON.parse($('#board-data').textContent);
const CSRF = document.querySelector('meta[name=csrf-token]').content;
// S6: máy chủ báo máy này có quyền sửa không (cookie khóa sửa / mã sửa / quản trị). Không → chế độ chỉ xem.
const CAN_EDIT = BOARD.can_edit !== false;
const BOARD_API = BOARD.api || `/api/boards/${BOARD.id}/`;

const LETTERS = 'ABCDEFGHIKLMNPQRSTUVXY'.split(''); // chữ cái đặt tên điểm (bỏ J, O, W, Z)
const CHALK = ['#1f2a37', '#f08c00', '#e03131', '#1971c2', '#2f9e44'];
const SNAP_VERTEX = 20, SNAP_EDGE = 14;
// S4-8: ngưỡng chạm CHUNG (px) cho chọn đối tượng, kéo / chọn điểm, chọn đường, kí hiệu, hình mờ — đủ cho ngón tay.
const TOUCH_R = 16;

const app = {
  tool: 'ink', color: CHALK[0], pens: loadPens(), pen: 0, shape: 'triangle', paper: 'grid',
  objects: [], solids: [], sims: [], strokes: [],
  current: null, selected: null, selection: [], lasso: null, shapeDrag: null, scanRect: null, scanning: null,
  undo: [], redo: [], penSeen: false, z: 10, scrollY: 0,
};
const solidViews = new Map(); // solid id → { el, view, refresh }
// S5: three.js chỉ nạp khi bảng có khối 3D. Mất mạng tới CDN thì riêng thẻ khối báo lỗi, phần còn lại của bảng vẫn chạy.
let S3 = null, s3Loading = null;
const solidWait = new Map(); // solid id → { el, obj }: thẻ chờ trong lúc nạp thư viện 3D (hoặc nạp lỗi)
function loadSolids() {
  s3Loading ||= import('./solids.js').then((m) => { S3 = m; m.setSolidTheme(isDarkPaper()); return m; },
    (err) => { s3Loading = null; throw err; }); // lỗi mạng: lần dựng khối sau thử nạp lại
  return s3Loading;
}
let seq = 0;
const uid = (p = 'o') => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const byId = (id) => app.objects.find((o) => o.id === id);
// Ẩn / hiện (Prompt 18): hideView = đang bấm "Hiện N đối tượng ẩn" (vẽ mờ, chạm để hiện lại); ghostPass = đang vẽ mờ.
let hideView = false, ghostPass = false;
// Hình của tôi (Prompt 19): đang đặt một hình từ thư viện — { item, objs (bản tạm, góc trên trái = 0,0), at, down }.
let myPlace = null;

// ======================= Canvas =======================
const stage = $('#stage');
const canvas = $('#board');
const mainCtx = canvas.getContext('2d');
let ctx = mainCtx; // các hàm vẽ dùng biến này; tạm trỏ sang lớp đệm khi vẽ lại các hình đã xong
// Lớp đệm chứa mọi hình đã vẽ xong: khi đang viết chỉ chép lớp đệm + vẽ nét đang viết,
// không vẽ lại toàn bộ bảng mỗi lần di bút (bảng nhiều nét bị giật).
const layer = document.createElement('canvas');
const layerCtx = layer.getContext('2d');
let layerDirty = true;
// S4-1: đối tượng đang kéo (điểm / thanh trượt của hình dựng, kéo cả hình hay nét mực): vẽ ở lớp trên mỗi khung,
// lớp đệm chỉ vẽ lại một lần lúc bắt đầu và lúc thả tay.
const liveTop = new Set();
const LIVE_TOP_TYPES = new Set(['figure', 'ink']); // loại không có đối tượng khác bám theo (đoạn gắn cạnh đa giác…), không có lớp chữ DOM
function liveTopStart(objs) {
  if (!objs.length || !objs.every((o) => LIVE_TOP_TYPES.has(o.type))) return false;
  for (const o of objs) liveTop.add(o);
  draw(); // vẽ lại lớp đệm một lần, không còn các hình này
  return true;
}
function liveTopEnd() {
  if (!liveTop.size) return;
  liveTop.clear();
  draw();
}
const overlays = $('#overlays');
let W = 0, H = 0;

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  W = stage.clientWidth; H = stage.clientHeight;
  canvas.width = layer.width = Math.round(W * dpr);
  canvas.height = layer.height = Math.round(H * dpr);
  mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layerDirty = true;
  applyView();
  // Đang gõ số vào ô trên thanh nổi (bàn phím ảo có thể làm đổi cỡ): giữ nguyên ô nhập, không dựng lại thanh nổi.
  if (!document.activeElement?.closest?.('.num-set')) renderOverlays();
}
new ResizeObserver(resizeCanvas).observe(stage);

function evtPoint(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top + VY(), t: e.timeStamp, p: e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5 };
}

// ======================= Điểm & nhãn =======================
// Phần thuần ở names.js (có test). Tên điểm của hình Thầy Bút dựng theo đề cũng tính: hình vẽ tay mới không trùng tên.
const usedLabels = () => usedNames(app.objects);
// fig (tùy chọn): figure sắp thêm bước — tính MỌI id của nó, kể cả điểm ẩn AI đặt / giáo viên ẩn (Đợt S1, lỗi 3).
const allocLabels = (n, prefer = [], fig = null) => allocNames(usedNames(app.objects, fig), n, prefer);

// Đầu mút đoạn thẳng gắn với đỉnh/cạnh đa giác — bộ giải ràng buộc đơn giản.
function resolveEnd(seg, which, depth = 0) {
  const r = seg[which];
  if (r.ref === 'free') return r;
  const o = byId(r.obj);
  if (!o || !o.pts) return r.fallback || { x: 0, y: 0 };
  const n = o.pts.length;
  if (r.ref === 'vertex') return o.pts[r.idx % n];
  const e1 = o.pts[r.edge % n], e2 = o.pts[(r.edge + 1) % n];
  if (r.mode === 'mid') return lerp(e1, e2, 0.5);
  if (r.mode === 'perp' && depth === 0) return lerp(e1, e2, projectT(resolveEnd(seg, which === 'a' ? 'b' : 'a', 1), e1, e2));
  return lerp(e1, e2, r.t);
}
function segLabel(seg, which) {
  const r = seg[which];
  if (r.ref === 'vertex') return byId(r.obj)?.labels?.[r.idx];
  return seg.labels[which === 'a' ? 0 : 1];
}

// ======================= Vẽ phấn =======================
// Nền bảng đen: mực tối tự hiện thành phấn trắng để nội dung cũ vẫn đọc được khi đổi nền.
const DARK_INK = new Set(['#1f2a37', '#1b2436', '#1f2937', '#000000']);
const isDarkPaper = () => app.paper === 'board' || app.paper === 'greenboard';
const inkColor = (c) => (isDarkPaper() && DARK_INK.has(c) ? '#f1f3f5' : c);
function chalkStyle(color, width) {
  const c = inkColor(color);
  ctx.strokeStyle = c;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowBlur = 0; // nét sắc, không quầng sáng (bóng mờ cùng màu trông như phát sáng)
}
// exact: p đã là chỗ đặt chữ (không dời thêm). color: tô theo màu quy ước (màu điểm, số đo góc…), bỏ trống = màu chữ mặc định.
function drawLabel(text, p, from, exact = false, color = null, size = 20) {
  if (!text) return;
  const d = from ? norm(sub(p, from)) : { x: 0.7, y: -0.7 };
  const q = exact ? p : add(p, scale(d.x || d.y ? d : { x: 0.7, y: -0.7 }, 18));
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.font = `italic 600 ${size}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  const dark = isDarkPaper();
  ctx.strokeStyle = dark ? 'rgba(20,30,28,.9)' : 'rgba(255,255,255,.92)';
  ctx.strokeText(text, q.x, q.y);
  ctx.fillStyle = color ? inkColor(color) : (dark ? '#fff3bf' : '#1b2130');
  ctx.fillText(text, q.x, q.y);
  ctx.restore();
}
function dot(p, color) {
  ctx.fillStyle = inkColor(color);
  ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2); ctx.fill();
}
function rightMark(V, P1, P2, color, size = 13) {
  const u = scale(norm(sub(P1, V)), size), w = scale(norm(sub(P2, V)), size);
  chalkStyle(color, 1.6);
  ctx.beginPath();
  ctx.moveTo(V.x + u.x, V.y + u.y); ctx.lineTo(V.x + u.x + w.x, V.y + u.y + w.y); ctx.lineTo(V.x + w.x, V.y + w.y);
  ctx.stroke();
}
function ticks(a, b, count, color) {
  const m = lerp(a, b, 0.5), d = norm(sub(b, a)), n = rotate(d, Math.PI / 2);
  chalkStyle(color, 1.8);
  for (let i = 0; i < count; i++) {
    const c = add(m, scale(d, (i - (count - 1) / 2) * 5));
    ctx.beginPath(); ctx.moveTo(c.x + n.x * 6, c.y + n.y * 6); ctx.lineTo(c.x - n.x * 6, c.y - n.y * 6); ctx.stroke();
  }
}
// Kí hiệu song song: 1 hoặc 2 mũi tên ">" ở giữa đoạn, mũi nhọn hướng theo đoạn.
function arrowMarks(a, b, count, color) {
  const m = lerp(a, b, 0.5), d = norm(sub(b, a)), n = rotate(d, Math.PI / 2);
  chalkStyle(color, 1.8);
  for (let i = 0; i < count; i++) {
    const c = add(m, scale(d, (i - (count - 1) / 2) * 7));
    ctx.beginPath();
    ctx.moveTo(c.x - d.x * 4 + n.x * 5, c.y - d.y * 4 + n.y * 5);
    ctx.lineTo(c.x + d.x * 4, c.y + d.y * 4);
    ctx.lineTo(c.x - d.x * 4 - n.x * 5, c.y - d.y * 4 - n.y * 5);
    ctx.stroke();
  }
}
function drawInk(pts, color, width = 3, pen = 'pen') {
  if (pen === 'highlighter') {
    // Dạ quang: một đường duy nhất, trong suốt, độ dày đều (không chồng màu ở chỗ nối).
    ctx.save();
    chalkStyle(color, width);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.38;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (pts.length === 1) ctx.lineTo(pts[0][0] + 0.1, pts[0][1]);
    ctx.stroke();
    ctx.restore();
    return;
  }
  chalkStyle(color, width);
  if (pts.length === 1) { dot({ x: pts[0][0], y: pts[0][1] }, color); return; }
  // Nét mượt: đường cong bậc hai đi qua TRUNG ĐIỂM các đoạn, lấy điểm ghi được làm điểm điều khiển — hết gãy khúc, răng cưa
  // khi viết nhanh (điểm thưa). Dữ liệu nét giữ nguyên nên bộ nhận dạng không đổi.
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const p0 = pts[0][2] ?? 0.5, n = pts.length;
  if (pts.every((q) => (q[2] ?? 0.5) === p0)) {
    ctx.lineWidth = width * (0.5 + p0);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < n - 1; i++) { const m = mid(pts[i], pts[i + 1]); ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
    ctx.lineTo(pts[n - 1][0], pts[n - 1][1]);
    ctx.stroke();
    return;
  }
  // Bút có lực nhấn: mỗi khúc cong một độ dày (theo lực nhấn tại điểm điều khiển).
  let from = pts[0];
  for (let i = 1; i < n; i++) {
    const to = i === n - 1 ? pts[i] : mid(pts[i], pts[i + 1]);
    ctx.lineWidth = width * (0.5 + (pts[i][2] ?? 0.5));
    ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.quadraticCurveTo(pts[i][0], pts[i][1], to[0], to[1]); ctx.stroke();
    from = to;
  }
}

// ======================= Chữ đẹp =======================
// 'text' → vẽ bằng font viết tay trên canvas; 'math' → KaTeX trong #typeset; null → vẽ nét tay gốc.
function prettyOf(o) {
  if (o.type !== 'writing' || !o.pretty || o.read?.status !== 'done') return null;
  if (!(o.read.text || o.read.latex || '').trim()) return null;
  return isMath(o.read) ? 'math' : 'text';
}
// NFC: dấu tổ hợp rời (NFD) dễ rơi sang font dự phòng, lệch kiểu so với chữ gốc.
const prettyLines = (o) => (o.read.text || o.read.latex || '').normalize('NFC').split('\n').map((l) => l.trim()).filter(Boolean);
// Canvas không tự vẽ lại khi phần font còn thiếu tải xong → tải phần đó cho đúng chữ cần vẽ rồi vẽ lại.
const fontPending = new Set();
function ensureGlyphs(text) {
  const font = prettyFont(32);
  if (!document.fonts || fontPending.has(text) || document.fonts.check(font, text)) return;
  fontPending.add(text);
  document.fonts.load(font, text).then(() => draw()).catch(() => {});
}
// Bố cục chữ in của một dòng đã nắn. o.fit = { x, size }: thẳng lề và cùng cỡ với dòng đã nắn ngay phía trên (xem alignFit).
function prettyLayout(o, g = ctx) {
  const lines = prettyLines(o);
  // Đo phần MỰC thật của chữ in (gồm dấu tiếng Việt, chân chữ) để khớp đúng cỡ nét giáo viên viết.
  const measure = (t, size) => {
    g.font = prettyFont(size);
    const m = g.measureText(t);
    return { width: m.width, ascent: m.actualBoundingBoxAscent ?? size * 0.75, descent: m.actualBoundingBoxDescent ?? size * 0.2 };
  };
  return layoutText(lines, objBox(o), measure, { fit: o.fit });
}
// Chữ viết tay mỗi dòng một cỡ, lề thò thụt → nắn xong trông xô lệch. Dòng mới nắn lấy lề trái và cỡ chữ của dòng đã nắn
// ngay phía trên nếu hai dòng gần như thẳng lề và cỡ nét tương đương (cùng một đoạn viết).
function alignFit(box, lineCount) {
  const lh = box.h / Math.max(1, lineCount);
  let best = null;
  for (const p of app.objects) {
    if (prettyOf(p) !== 'text') continue;
    const pb = objBox(p), plh = pb.h / Math.max(1, prettyLines(p).length);
    const gap = box.minY - pb.maxY;
    if (pb.maxY > box.minY + 0.3 * box.h || gap > 1.6 * Math.max(lh, plh)) continue;
    if (Math.abs(pb.minX - box.minX) > Math.max(48, 0.8 * lh) || plh / lh > 1.7 || lh / plh > 1.7) continue;
    if (!best || pb.maxY > best.pb.maxY) best = { p, pb };
  }
  if (!best) return undefined;
  const lay = prettyLayout(best.p);
  return { x: +lay.x.toFixed(1), size: +lay.size.toFixed(2) };
}
function drawPrettyText(o, g) {
  const lines = prettyLines(o);
  if (!lines.length) return;
  ensureGlyphs(lines.join(' '));
  const lay = prettyLayout(o, g);
  g.save();
  g.shadowBlur = 0;
  g.font = prettyFont(lay.size);
  g.fillStyle = inkColor(o.color);
  g.textBaseline = 'alphabetic';
  lay.lines.forEach((l, i) => g.fillText(l, lay.x, lay.baselines[i]));
  g.restore();
}
// Công thức: phần tử KaTeX đặt đúng chỗ nét gốc; đo kích thước thật rồi co giãn cho khớp chiều cao/bề ngang nét.
const typesetEl = $('#typeset');
// Phần tử chữ/công thức GIỮ LẠI giữa các lần vẽ (id đối tượng → { el, key, dy }): trước đây mỗi lần vẽ (kể cả mỗi khung
// khi cuộn bảng) xóa sạch rồi dựng lại toàn bộ KaTeX, hiệu ứng hiện dần chạy lại liên tục → chữ lời giải mờ nhạt khi
// lướt và cuộn bị giật. Giờ chỉ dựng lại khi nội dung đổi; dời chỗ thì chỉ đổi left/top.
const tsEls = new Map();
const textKey = (o) => JSON.stringify([o.lines, o.tree || null, o.title || '', o.head || 0, o.size, o.lh, inkColor(o.color)]);
function renderTypeset() {
  // Đối tượng ẩn (Prompt 18): không hiện; khi đang "Hiện đối tượng ẩn" thì hiện mờ.
  const skip = (o) => o.userHidden && !hideView;
  const alive = new Set();
  for (const o of app.objects) {
    if (o.type !== 'text' || textEditing?.o === o || skip(o)) continue;
    const id = o.id ?? o, key = textKey(o);
    alive.add(id);
    let c = tsEls.get(id);
    if (!c || c.key !== key) {
      c?.el.remove();
      c = { el: renderBoardText(o), key };
      tsEls.set(id, c);
    } else Object.assign(c.el.style, { left: `${o.x}px`, top: `${o.y}px` });
    c.el.classList.toggle('is-ghost', !!o.userHidden);
  }
  for (const o of app.objects) {
    if (prettyOf(o) !== 'math' || skip(o)) continue;
    const b = objBox(o);
    const id = o.id ?? o, key = JSON.stringify(['m', o.read, Math.round(b.w), Math.round(b.h), inkColor(o.color)]);
    alive.add(id);
    let c = tsEls.get(id);
    if (!c || c.key !== key) {
      c?.el.remove();
      const el = document.createElement('div');
      el.className = 'typeset-math';
      el.style.color = inkColor(o.color);
      el.style.left = `${b.minX}px`;
      el.style.top = `${b.minY}px`;
      el.style.fontSize = '40px';
      katexRead(el, o.read); // R1/K-01
      typesetEl.appendChild(el);
      const r = (el.querySelector('.katex-html') || el).getBoundingClientRect();
      if (r.width && r.height) {
        const k = Math.min(b.h / r.height, (Math.max(b.w, 20) * 1.1) / r.width);
        el.style.fontSize = `${Math.max(12, Math.min(200, 40 * k))}px`;
      }
      c = { el, key, dy: (b.h - el.getBoundingClientRect().height) / 2 };
      tsEls.set(id, c);
    }
    Object.assign(c.el.style, { left: `${b.minX}px`, top: `${b.minY + c.dy}px` });
    c.el.classList.toggle('is-ghost', !!o.userHidden);
  }
  for (const [id, c] of tsEls) if (!alive.has(id)) { c.el.remove(); tsEls.delete(id); }
}
// Phông KaTeX / chữ viết tay tải xong sau lần dựng đầu → kích thước đã đo bị lệch: dựng lại một lần.
document.fonts?.addEventListener?.('loadingdone', () => {
  for (const c of tsEls.values()) c.el.remove();
  tsEls.clear();
  draw();
});

const KATEX_OPTS = { delimiters: [{ left: '$$', right: '$$', display: false }, { left: '$', right: '$', display: false }], throwOnError: false };
// Sơ đồ phân tích đi lên trên bảng: vị trí từng ô chữ / mũi tên / nét nối đo được khi dựng (theo nội dung) — để xuất
// PNG/PDF vẽ lại đúng hình cây bằng canvas (KaTeX không vẽ được lên canvas).
const treeGeo = new Map();
// Lời giải Thầy Bút viết lên bảng: mỗi dòng một bước, chữ viết tay + công thức KaTeX (chèn bằng textContent rồi mới
// cho auto-render dựng công thức — nội dung AI không thể chèn thẻ HTML). o.head: dòng đầu là tiêu đề ý (in đậm).
// o.tree: sơ đồ phân tích đi lên vẽ dạng cây (o.lines chỉ là bản chữ dự phòng). Trả về phần tử đã gắn vào #typeset.
function renderBoardText(o) {
  const el = document.createElement('div');
  el.className = o.tree ? 'typeset-text typeset-tree' : 'typeset-text';
  Object.assign(el.style, { left: `${o.x}px`, top: `${o.y}px`, color: inkColor(o.color), fontSize: `${o.size}px`, lineHeight: o.tree ? '1.3' : `${o.lh}px` });
  if (o.tree) {
    if (o.title) el.append(svEl('div', 'bt-title', o.title));
    el.append(treeView(compactTree(o.tree)));
  } else {
    o.lines.forEach((line, i) => el.appendChild(Object.assign(document.createElement('div'), { textContent: line, className: o.head && !i ? 'ts-head' : '' })));
  }
  typesetEl.appendChild(el);
  window.renderMathInElement?.(el, KATEX_OPTS);
  const r = el.getBoundingClientRect();
  if (r.width && r.height) { o.w = Math.ceil(r.width); o.h = Math.ceil(r.height); }
  if (o.tree && r.width) {
    const s = el.offsetWidth / r.width; // phòng khi bảng đang thu phóng bằng CSS
    const items = [];
    for (const n of el.querySelectorAll('.bt-title, .st-t, .st-a, .st-seg')) {
      const q = n.getBoundingClientRect();
      const box = { x: (q.left - r.left) * s, y: (q.top - r.top) * s, w: q.width * s, h: q.height * s };
      if (n.classList.contains('st-seg')) items.push({ k: 'line', ...box });
      else if (n.classList.contains('st-a')) items.push({ k: 'arrow', ...box });
      else {
        const text = n.classList.contains('bt-title') ? o.title : texPlain(n.dataset.t || '') + (n.dataset.why ? ` (${n.dataset.why})` : '');
        items.push({ k: n.classList.contains('bt-title') ? 'title' : 'text', text, size: parseFloat(getComputedStyle(n).fontSize) || o.size, ...box });
      }
    }
    treeGeo.set(textKey(o), items);
  }
  return el;
}
// Vẽ đối tượng chữ lên canvas khi xuất PNG/PDF / ảnh nhỏ: sơ đồ cây vẽ lại theo vị trí đã đo, chữ thường từng dòng.
function drawTextCanvas(g, o) {
  g.save();
  g.fillStyle = inkColor(o.color); g.strokeStyle = inkColor(o.color);
  const geo = o.tree ? treeGeo.get(textKey(o)) : null;
  if (geo) {
    for (const it of geo) {
      const x = o.x + it.x, y = o.y + it.y;
      if (it.k === 'line') { g.fillRect(x, y, it.w, 1.4); continue; }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (it.k === 'arrow') { g.font = `400 ${o.size}px ${PRETTY_FONT}`; g.fillText('⇑', x + it.w / 2, y + it.h / 2); continue; }
      g.font = `${it.k === 'title' ? 600 : 400} ${it.size}px ${PRETTY_FONT}`;
      // ô chữ trên bảng có thể xuống dòng (ô hẹp): ngắt lại theo bề ngang ô
      const rows = [];
      let row = '';
      for (const w of it.text.split(' ')) {
        const t = row ? `${row} ${w}` : w;
        if (row && g.measureText(t).width > it.w + 2) { rows.push(row); row = w; } else row = t;
      }
      if (row) rows.push(row);
      const lh = it.h / Math.max(1, rows.length);
      rows.forEach((t, i) => g.fillText(t, x + it.w / 2, y + lh * (i + 0.5), it.w + 4));
    }
  } else {
    g.textAlign = 'left'; g.textBaseline = 'middle';
    o.lines.forEach((l, i) => {
      g.font = `${o.head && !i ? 600 : 400} ${o.size}px ${PRETTY_FONT}`;
      g.fillText(texPlain(l), o.x, o.y + o.lh * (i + 0.5));
    });
  }
  g.restore();
}
// Bản chữ thường của một dòng (dùng khi xuất PNG/PDF và gửi mô tả bảng cho AI).
function texPlain(line) {
  return String(line).replace(/\$/g, '')
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)').replace(/\\sqrt\{([^{}]*)\}/g, '√($1)')
    .replace(/\\(?:widehat|hat)\{([^{}]*)\}/g, '∠$1').replace(/\\(?:overrightarrow|vec)\{([^{}]*)\}/g, '→$1')
    .replace(/\^\{?\\circ\}?/g, '°').replace(/\^\{?2\}?/g, '²').replace(/\^\{?3\}?/g, '³')
    .replace(/_\{?(\d)\}?/g, (m, d) => '₀₁₂₃₄₅₆₇₈₉'[d]) // A_1 → A₁ (góc đánh số)
    .replace(/\\(times)/g, '×').replace(/\\cdot/g, '·').replace(/\\Rightarrow/g, '⇒').replace(/\\Leftrightarrow/g, '⇔')
    .replace(/\\approx/g, '≈').replace(/\\triangle\s*/g, 'Δ').replace(/\\angle\s*/g, '∠').replace(/\\parallel/g, '∥')
    .replace(/\\perp/g, '⊥').replace(/\\(?:backsim|sim)/g, '∽').replace(/\\(?:neq|ne)\b/g, '≠').replace(/\\(?:leq|le)\b/g, '≤')
    .replace(/\\(?:geq|ge)\b/g, '≥').replace(/\\pi\b/g, 'π').replace(/\\alpha\b/g, 'α').replace(/\\beta\b/g, 'β')
    .replace(/\\(text|mathrm)\{([^{}]*)\}/g, '$2').replace(/\\[a-zA-Z]+/g, '').replace(/[{}]/g, '');
}

// Một đối tượng hỏng (dữ liệu cũ / ảnh nhập bị sửa) không được làm hỏng cả bảng (S5): lỗi thì vẽ khung đỏ nhỏ tại chỗ,
// ghi lỗi một lần, các đối tượng khác vẫn vẽ bình thường.
const badDrawn = new WeakSet();
function drawObject(o) {
  try { drawObjectRaw(o); } catch (err) {
    ctx.restore(); // drawObjectRaw luôn ctx.save() trước khi vẽ
    ctx.setLineDash([]);
    if (!badDrawn.has(o)) { badDrawn.add(o); console.error('Không vẽ được đối tượng', o, err); }
    let b = null;
    try { b = objBox(o); } catch { b = null; }
    const x = Number.isFinite(b?.minX) ? b.minX : Number.isFinite(o.x) ? o.x : 0;
    const y = Number.isFinite(b?.minY) ? b.minY : Number.isFinite(o.y) ? o.y : 0;
    ctx.save();
    ctx.strokeStyle = '#e03131'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
    ctx.strokeRect(x, y, 24, 24);
    ctx.restore();
  }
}
function drawObjectRaw(o) {
  if (o.userHidden && !ghostPass) return; // đối tượng ẩn (Prompt 18): không vẽ (chỉ vẽ mờ khi đang "Hiện đối tượng ẩn")
  const sel = app.selected === o.id;
  ctx.save();
  if (o.type === 'plot') { drawPlot(ctx, o, sel, isDarkPaper()); ctx.restore(); return; }
  if (o.type === 'image') { drawImageObj(o, sel); ctx.restore(); return; }
  if (o.type === 'chart') { drawChartObj(o, sel || app.selection.includes(o.id)); ctx.restore(); return; }
  if (o.type === 'text') {
    if (sel || app.selection.includes(o.id)) { ctx.setLineDash([5, 5]); chalkStyle('rgba(116,192,252,.6)', 1); ctx.strokeRect(o.x - 8, o.y - 6, o.w + 16, o.h + 12); }
    ctx.restore();
    return;
  }
  if (o.type === 'ink') { drawInk(o.pts, o.color, o.width || 3, o.pen); ctx.restore(); return; }
  if (o.type === 'figure') { drawFigure(o, sel || app.selection.includes(o.id)); ctx.restore(); return; }
  if (o.type === 'writing') {
    const pretty = prettyOf(o);
    if (pretty === 'text') drawPrettyText(o, ctx);
    else if (!pretty) for (const s of o.strokes) drawInk(s, o.color);
    // pretty === 'math': công thức do lớp #typeset (KaTeX) hiển thị
    if (sel) { const b = objBox(o); ctx.setLineDash([5, 5]); chalkStyle('rgba(116,192,252,.6)', 1); ctx.strokeRect(b.minX - 8, b.minY - 8, b.w + 16, b.h + 16); }
    ctx.restore();
    return;
  }
  chalkStyle(o.color, 3);
  if (sel) { ctx.shadowColor = '#74c0fc'; ctx.shadowBlur = 14; }
  if (o.type === 'polygon') {
    ctx.beginPath();
    o.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath(); ctx.stroke();
    if (!['scalene', 'generic'].includes(o.variant)) {
      const m = computeMarks(o.pts);
      const n = o.pts.length;
      for (const i of m.right) rightMark(o.pts[i], o.pts[(i + 1) % n], o.pts[(i + n - 1) % n], o.color);
      if (o.variant !== 'rectangle') for (const t of m.ticks) ticks(o.pts[t.edge], o.pts[(t.edge + 1) % n], t.count, o.color);
    }
    const c = centroid(o.pts);
    if (o.angleMarks) drawAngleMarks(o);
    o.pts.forEach((p, i) => { dot(p, o.color); drawLabel(o.labels[i], p, c); });
  } else if (o.type === 'circle') {
    ctx.beginPath();
    if (o.mode === 'ellipse') ctx.ellipse(o.cx, o.cy, o.rx, o.ry, o.rot, 0, Math.PI * 2);
    else ctx.arc(o.cx, o.cy, o.r, 0, Math.PI * 2);
    ctx.stroke();
    dot({ x: o.cx, y: o.cy }, o.color);
    drawLabel(o.label, { x: o.cx, y: o.cy }, { x: o.cx - 1, y: o.cy + 1 });
  } else if (o.type === 'segment') {
    const a = resolveEnd(o, 'a'), b = resolveEnd(o, 'b');
    if (o.dashed) ctx.setLineDash([11, 9]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
    if (o.arrow) {
      const d = norm(sub(b, a)), n = rotate(d, Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(b.x - d.x * 16 + n.x * 7, b.y - d.y * 16 + n.y * 7);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x - d.x * 16 - n.x * 7, b.y - d.y * 16 - n.y * 7);
      ctx.stroke();
    }
    for (const [which, p, other] of [['a', a, b], ['b', b, a]]) {
      const r = o[which];
      const poly = r.ref === 'edge' ? byId(r.obj) : null;
      if (poly) {
        const n = poly.pts.length, e1 = poly.pts[r.edge % n], e2 = poly.pts[(r.edge + 1) % n];
        if (r.mode === 'perp') {
          const t = projectT(other, e1, e2);
          if (t < 0 || t > 1) { // chân đường cao ngoài cạnh → kẻ phần kéo dài nét đứt
            ctx.save(); ctx.setLineDash([7, 6]); ctx.lineWidth = 1.6;
            const q = t < 0 ? e1 : e2;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.restore();
          }
          rightMark(p, other, t < 0.5 ? e2 : e1, o.color, 11);
        }
        if (r.mode === 'mid') {
          const used = ['scalene', 'generic'].includes(poly.variant) ? [] : computeMarks(poly.pts).ticks;
          const k = used.reduce((m, t) => Math.max(m, t.count), 0) + 1;
          ticks(e1, p, k, o.color); ticks(p, e2, k, o.color);
        }
      }
      if (r.ref !== 'vertex') { dot(p, o.color); drawLabel(segLabel(o, which), p, other); }
    }
  } else if (o.type === 'polyline') {
    ctx.beginPath();
    o.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  }
  ctx.restore();
}

let drawQueued = false;
function drawLive() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; renderNow(); });
}
function draw() {
  layerDirty = true;
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; renderNow(); });
}
function renderNow() {
  const dpr = window.devicePixelRatio || 1, vy = VY();
  if (layerDirty) {
    ctx = layerCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, -vy * dpr);
    ctx.clearRect(0, vy, W, H);
    // Ảnh nằm dưới cùng (viết, vẽ đè lên được), rồi đến đồ thị, rồi nét/hình.
    for (const o of app.objects) if (o.type === 'image') drawObject(o);
    for (const o of app.objects) if ((o.type === 'plot' && o !== gAnim?.o) || o.type === 'chart') drawObject(o); // đồ thị đang vẽ từng bước: vẽ ở lớp trên
    // Hình đang phát lại từng bước không vào lớp đệm: nó được vẽ lại mỗi khung ở lớp trên.
    // Hình có điểm đang chạy cũng vậy (dựng lại mỗi khung, không vẽ lại cả lớp đệm).
    // Hình đang kéo (điểm, thanh trượt, cả hình) cũng vậy (S4-1): mỗi pointermove chỉ vẽ lại nó, không vẽ lại cả lớp đệm.
    for (const o of app.objects) if (o.type !== 'plot' && o.type !== 'image' && o.type !== 'chart' && o !== rep?.o && o !== run?.o && !liveTop.has(o)) drawObject(o);
    if (hideView) drawHiddenGhosts(); // "Hiện N đối tượng ẩn": đối tượng / phần tử ẩn hiện mờ để chạm hiện lại
    ctx = mainCtx;
    layerDirty = false;
    renderTypeset();
  }
  {
    ctx.setTransform(dpr, 0, 0, dpr, 0, -vy * dpr);
    ctx.clearRect(0, vy, W, H);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (layer.width && layer.height) ctx.drawImage(layer, 0, 0); // bảng chưa có kích thước (tab ẩn) → bỏ qua
    ctx.restore();
    for (const o of liveTop) if (o !== rep?.o && o !== run?.o && app.objects.includes(o)) drawObject(o);
    if (rep && app.objects.includes(rep.o)) {
      ctx.save();
      drawFigure(rep.o, false, replayView());
      drawReplayTools(); // thước, compa, ê ke… chỉ là lớp phủ: không vào lớp đệm, không lưu
      ctx.restore();
    }
    if (gAnim && app.objects.includes(gAnim.o)) drawGraphAnim();
    if (run && app.objects.includes(run.o)) drawRun(); // điểm chạy + vết: lớp trên, không lưu
    if (tfAnim && app.objects.includes(tfAnim.o)) drawTfAnim(); // phép biến hình: hình chạy tới ảnh
    if (myPlace?.at) drawMyGhost(); // Hình của tôi: bóng mờ theo ngón tay trước khi đặt (không lưu)
    if (app.current) drawInk(app.current.pts.map((p) => [p.x, p.y, p.p]), app.current.color, app.current.width, app.current.pen);
    if (app.shapeDrag) drawShapePreview(app.shapeDrag);
    if (snapHint) drawSnapHint(snapHint); // chỉ báo bắt điểm: lớp phủ, không lưu vào bảng
    for (const id of app.selection) {
      const o = byId(id);
      if (!o) continue;
      const b = objBox(o);
      ctx.save();
      ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.strokeStyle = '#4c8dff';
      ctx.strokeRect(b.minX - 6, b.minY - 6, b.w + 12, b.h + 12);
      ctx.restore();
    }
    if (app.lasso) {
      ctx.save();
      ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#4c8dff'; ctx.fillStyle = 'rgba(76,141,255,.07)';
      ctx.beginPath();
      app.lasso.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    const r = app.scanRect || app.scanning;
    if (r) {
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#b197fc';
      ctx.fillStyle = 'rgba(177,151,252,.08)';
      ctx.beginPath();
      ctx.roundRect(r.minX, r.minY, r.w, r.h, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    const empty = !app.objects.length && !app.solids.length && !app.sims.length && !app.current;
    $('#empty-hint').classList.toggle('hidden', !empty);
  }
}

// ======================= Hoàn tác & lưu =======================
const snapshot = () => JSON.stringify({ objects: app.objects, solids: app.solids, sims: app.sims });
function mutate(fn) {
  app.undo.push(snapshot());
  if (app.undo.length > 60) app.undo.shift();
  app.redo = [];
  try {
    fn();
  } finally {
    changed();
  }
}
function changed() {
  replayCheck(); // hình đang phát lại vừa bị xóa → thoát phát lại
  graphAnimCheck();
  runCheck(); // hình có điểm đang chạy bị xóa / hoàn tác → dừng
  if (tfPick && !app.objects.includes(tfPick.o)) tfPickStop(true); // đang chọn tâm/trục mà hình bị hoàn tác / xóa
  if (tfBar && !tfBar.alive()) { tfBar.close(); tfBar = null; } // Ctrl+Z bỏ ảnh: đóng thanh "Phép biến hình · Xem lại…"
  applyView(); // số trang / giới hạn cuộn đổi khi viết xuống dưới
  pruneCaches(); // S4-12: bỏ bộ nhớ đệm của hình / biểu đồ đã xóa
  draw();
  renderOverlays();
  scheduleSave();
}
function restore(snap) {
  replayStop(true); // hoàn tác/làm lại thay toàn bộ danh sách đối tượng → bước đang phát lại không còn đúng
  markSel = null;
  figSel = null; // các bước dựng là object MỚI sau khi hoàn tác: lựa chọn cũ không còn trỏ đúng
  const s = JSON.parse(snap);
  app.objects = s.objects;
  app.solids = reuseSame(app.solids, s.solids);
  app.sims = reuseSame(app.sims, s.sims || []);
  if (!byId(app.selected) && ![...app.solids, ...app.sims].some((c) => c.id === app.selected)) app.selected = null;
  app.selection = app.selection.filter(itemById);
  syncCards();
  changed();
}
// Thẻ không đổi gì giữa hai trạng thái → giữ nguyên object cũ (đang gắn với khung 3D trên màn hình).
function reuseSame(oldList, newList) {
  const old = new Map(oldList.map((o) => [o.id, o]));
  return newList.map((n) => { const o = old.get(n.id); return o && JSON.stringify(o) === JSON.stringify(n) ? o : n; });
}
function syncCards() {
  dropSolidWaits((w) => !app.solids.includes(w.obj));
  for (const [views, list, mount, what] of [[solidViews, app.solids, mountSolid, 'khối 3D'], [simViews, app.sims, mountSim, 'thí nghiệm']]) {
    for (const [id, v] of views) {
      if (list.includes(v.obj)) continue;
      v.view.dispose(); v.el.remove(); views.delete(id);
    }
    mountAll(list.filter((o) => !views.has(o.id)), mount, what);
  }
}
function undo() { if (app.undo.length) { app.redo.push(snapshot()); restore(app.undo.pop()); } }
function redo() { if (app.redo.length) { app.undo.push(snapshot()); restore(app.redo.pop()); } }

// Lưu tự động: mỗi lúc chỉ một request (giữ đúng thứ tự), chỉ báo "Đã lưu" khi không còn thay đổi chờ,
// lỗi thì báo rõ + tự thử lại, rời trang khi chưa lưu thì cố lưu nốt và hỏi lại người dùng.
let saveTimer = null, saving = false, dirty = false, saveError = null;
const saveStatus = $('#save-status');
// Biểu tượng đám mây: bình thường chỉ là dấu ✓ (giờ lưu trong tooltip); chỉ hiện chữ khi đang lưu hoặc lỗi.
function setSaveState(state, detail = '') {
  saveStatus.dataset.state = state;
  saveStatus.querySelector('.save-txt').textContent = state === 'saving' ? 'Đang lưu' : state === 'error' ? 'Chưa lưu' : '';
  const time = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  saveStatus.title = state === 'saving' ? 'Đang lưu thay đổi…'
    : state === 'error' ? `Chưa lưu được: ${detail} — bấm để thử lại ngay` : `Đã lưu lúc ${time}`;
}
saveStatus.addEventListener('click', () => {
  if (saveStop && saveStop !== 'too_big') { showSaveStop(); return; } // R3: xung đột / bảng đã xóa → hiện lại lựa chọn
  if (saveError) { clearTimeout(saveTimer); save(); }
});
function scheduleSave() {
  if (!CAN_EDIT) return; // chỉ xem: không lưu (máy chủ cũng từ chối – 403)
  dirty = true;
  if (!saveError) setSaveState('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 1200);
}
// Chỉ gửi nét gốc còn được dùng (nét đã xóa không làm phình dữ liệu lưu).
function liveStrokes() {
  const used = new Set();
  for (const o of [...app.objects, ...app.solids]) (o.source || []).forEach((id) => used.add(id));
  return app.strokes.filter((k) => used.has(k.id)).slice(-2000);
}
function savePayload() {
  return JSON.stringify({
    title: $('#board-title').value,
    strokes: liveStrokes(),
    scene: { version: 2, objects: app.objects, assets: usedAssets(), solids: app.solids, sims: app.sims.map((m) => ({ ...m, html: simHtml.get(m.id) || '' })), paper: app.paper },
    // R3 K-19: phiên bản bảng máy này đang giữ — máy chủ trả 409 nếu bảng đã được lưu từ tab / máy khác sau đó.
    ...(boardVersion ? { base_version: boardVersion } : {}),
  });
}
// R3 (savesync.js): bảng quá lớn (K-18), bị sửa ở nơi khác (K-19), đã bị xóa (K-38) → NGỪNG tự lưu, báo rõ, cho chọn.
let boardVersion = typeof BOARD.updated_at === 'string' ? BOARD.updated_at : null;
let saveStop = null, saveStopInfo = null; // 'too_big' | 'conflict' | 'gone'
function showSaveStop() {
  if (!saveStop) return;
  showSaveBlock(saveStop, (id) => {
    if (id === 'reload') { dirty = false; saveStop = 'reload'; hideSaveBlock(); window.location.reload(); }
    else if (id === 'overwrite') {
      // Ghi đè: lấy phiên bản mới nhất máy chủ vừa báo, lưu lại bản đang thấy.
      boardVersion = saveStopInfo?.version || boardVersion;
      saveStop = saveStopInfo = null; // saveError giữ đến khi lưu được → báo "Lưu được rồi"
      hideSaveBlock(); dirty = true; setSaveState('saving'); save();
    } else if (id === 'home') {
      dirty = false;
      if (saveStop === 'gone') saveBoards(localStorage, forgetBoard(loadBoards(localStorage), BOARD.url));
      window.location.href = '/?chon=1'; // trang chọn bảng (trang chủ thường tự mở thẳng bảng gần nhất)
    }
  });
}
function stopSaving(out) {
  const again = saveStop === out.kind;
  saveStop = out.kind; saveStopInfo = out; saveError = out.message;
  clearTimeout(saveTimer);
  setSaveState('error', out.message);
  if (!again) showSaveStop(); // bảng quá lớn: mỗi lần sửa lại kiểm, chỉ báo một lần
}
function setSaveError(msg) {
  const was = saveError;
  saveError = msg;
  if (msg) {
    setSaveState('error', msg);
    if (!was) toast(`⚠ Mình chưa lưu được bảng (${msg}), đang thử lại đây…`, { error: true, sticky: true });
  } else if (was) {
    toast('✓ Lưu được rồi, thầy cô yên tâm nhé!');
  }
}
async function save() {
  clearTimeout(saveTimer);
  if (saving) { saveTimer = setTimeout(save, 400); return; }
  if (!dirty) return;
  if (saveStop && saveStop !== 'too_big') return; // R3: chờ giáo viên chọn (tải lại / ghi đè) hoặc bảng đã bị xóa
  const body = savePayload();
  // R3 K-18: quá giới hạn thì không gửi (trước đây gửi lại 8 MB mỗi 5 s); bảng nhỏ lại thì tự lưu tiếp.
  if (bodyTooBig(body, BOARD.max_bytes)) { stopSaving(saveOutcome(413, {})); return; }
  if (saveStop === 'too_big') { saveStop = saveStopInfo = null; hideSaveBlock(); }
  saving = true;
  dirty = false;
  try {
    const res = await fetch(BOARD_API, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': CSRF },
      body,
    });
    const isJson = (res.headers.get('content-type') || '').includes('json');
    const data = isJson ? await res.json().catch(() => ({})) : {};
    const out = saveOutcome(res.status, data, { isJson, redirected: res.redirected });
    if (out.kind === 'retry') throw new Error(out.message);
    if (out.kind === 'ok') {
      if (out.version) boardVersion = out.version;
      setSaveError(null);
    } else {
      dirty = true;
      stopSaving(out);
    }
  } catch (err) {
    dirty = true;
    setSaveError(err.message === 'Failed to fetch' ? 'mất kết nối mạng' : err.message);
    saveTimer = setTimeout(save, 5000);
  } finally {
    saving = false;
  }
  if (saveStop) return;
  if (dirty && !saveError) saveTimer = setTimeout(save, 300);
  else if (!dirty) setSaveState('saved');
}
const hasUnsaved = () => dirty || saving;
window.addEventListener('beforeunload', (e) => {
  if (!hasUnsaved()) return;
  save();
  e.preventDefault();
  e.returnValue = '';
});
// Bấm sang bảng khác trong menu ☰ khi còn thay đổi chưa lưu → lưu xong mới chuyển trang.
document.addEventListener('click', async (e) => {
  const a = e.target.closest('.popover a[href]');
  if (!a || !hasUnsaved()) return;
  e.preventDefault();
  setSaveState('saving');
  for (let i = 0; i < 50 && hasUnsaved() && !saveError; i++) { await save(); await new Promise((r) => setTimeout(r, 100)); }
  window.location.href = a.href;
}, true);

let toastTimer = null;
// S4-6: thông báo nổi nằm TRÊN các thanh đáy đang hiện (thanh phát lại / điểm chạy / đồ thị từng bước) và không đè khung
// Thầy Bút (đang mở thì canh giữa phần bảng bên trái khung).
// K-35 (R4): thông báo đè thanh nổi của hình vừa đặt (thanh nằm sát đáy) → đưa thông báo lên dưới thanh tiêu đề.
function toastAvoidBars(t) {
  if (!t.classList.contains('show') && !t.textContent) return;
  const hit = (tr) => [...document.querySelectorAll('#overlays .floatbar, .solid.selected .floatbar, .solid.sim.selected .sim-head')].some((b) => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && r.left < tr.right && r.right > tr.left && r.top < tr.bottom + 6 && r.bottom > tr.top - 6;
  });
  if (!hit(t.getBoundingClientRect())) return;
  const hb = document.querySelector('header.toolbar')?.getBoundingClientRect().bottom || 48;
  const prev = { top: t.style.top, bottom: t.style.bottom };
  t.style.top = `${Math.round(hb + 10)}px`; t.style.bottom = 'auto';
  if (hit(t.getBoundingClientRect())) Object.assign(t.style, prev); // trên cũng vướng thì giữ chỗ cũ
}
function placeToast(t) {
  t.style.bottom = '';
  t.style.top = '';
  t.style.left = '';
  t.style.maxWidth = '';
  const rb = document.getElementById('replaybar');
  if (rb && !rb.hidden) {
    const r = rb.getBoundingClientRect();
    if (r.height) t.style.bottom = `${Math.max(0, window.innerHeight - r.top + 10)}px`;
  }
  const as = document.getElementById('assistant');
  if (as && !as.hidden) {
    const r = as.getBoundingClientRect();
    if (r.width && r.left > 200) { t.style.left = `${r.left / 2}px`; t.style.maxWidth = `${r.left - 24}px`; }
  }
}
function toast(msg, { error = false, sticky = false } = {}) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('error', error);
  t.setAttribute('role', error ? 'alert' : 'status');
  placeToast(t);
  t.classList.add('show');
  toastAvoidBars(t);
  requestAnimationFrame(() => requestAnimationFrame(() => { if (t.textContent === msg) toastAvoidBars(t); })); // thanh nổi dựng sau thông báo
  clearTimeout(toastTimer);
  if (!sticky) toastTimer = setTimeout(() => t.classList.remove('show'), error ? 7000 : 3500);
}
$('#toast').addEventListener('click', () => $('#toast').classList.remove('show'));

// ======================= Nguồn AI (GPT / DeepSeek) =======================
// Máy chủ báo các nguồn đang có (BOARD.ai_sources, nguồn mặc định đứng đầu). Giáo viên chọn ở menu ☰ → "Nguồn AI"; lựa
// chọn nhớ trên máy (localStorage bangve.ai) và gửi kèm MỌI yêu cầu /api/ai/* bằng header X-AI-Source / X-AI-Level
// (ai/llm.py). Mức chỉ áp dụng cho GPT; DeepSeek giữ cấu hình cũ. Nguồn đang chọn lỗi → máy chủ tự dùng nguồn kia và
// báo lại qua header X-AI-Used.
// Máy chủ chỉ gửi các nguồn / mức người dùng này được chọn (AI_ALLOWED_SOURCES, GPT_MAX_LEVEL — ai/llm.py, và vẫn tự hạ
// mức nếu trình duyệt gửi cao hơn). Quản trị đăng nhập /admin/ được mọi mức. (Mã giáo viên đã bỏ 09/12/2026.)
const AI_PREF_KEY = 'bangve.ai';
try { localStorage.removeItem('bangve.ai.code'); } catch { /* dọn mã giáo viên bản cũ đã nhớ */ }
const AI_NAMES = { gpt: 'GPT', deepseek: 'DeepSeek' };
const AI_LEVELS = [['low', 'Thấp', 'nhanh, tiết kiệm'], ['medium', 'Trung bình', 'cân bằng'], ['high', 'Cao', 'kỹ hơn, chậm hơn']];
const aiSources = Array.isArray(BOARD.ai_sources) ? BOARD.ai_sources.filter((s) => s in AI_NAMES) : [];
const aiStoredPref = () => { try { return JSON.parse(localStorage.getItem(AI_PREF_KEY) || '{}') || {}; } catch { return {}; } };
// Nguồn đã nhớ chỉ dùng khi giáo viên TỰ chọn (picked) — bản cũ lưu cả nguồn mặc định lúc chỉ đổi mức, nên máy đã từng
// đổi mức khi mặc định còn là DeepSeek sẽ kẹt ở DeepSeek; nay theo nguồn mặc định của máy chủ (GPT).
const aiPref = (() => {
  const p = aiStoredPref();
  return {
    src: p.picked && aiSources.includes(p.src) ? p.src : (aiSources[0] || ''),
    picked: !!(p.picked && aiSources.includes(p.src)),
    level: AI_LEVELS.some(([k]) => k === p.level) ? p.level : (BOARD.ai_level || 'medium'),
  };
})();
const aiMaxLevel = AI_LEVELS.some(([k]) => k === BOARD.ai_max_level) ? BOARD.ai_max_level : 'high';
const aiLevelIdx = (k) => AI_LEVELS.findIndex(([x]) => x === k);
const aiLevelsAllowed = () => AI_LEVELS.filter(([k]) => aiLevelIdx(k) <= aiLevelIdx(aiMaxLevel));
// Mức thật sự dùng: mức đã chọn, hạ xuống mức cao nhất được phép (máy chủ cũng hạ như vậy).
const aiLevel = () => (aiLevelIdx(aiPref.level) > aiLevelIdx(aiMaxLevel) ? aiMaxLevel : aiPref.level);
const aiLevelName = (k) => AI_LEVELS.find(([x]) => x === k)?.[1] || k;
const aiLabel = () => (aiPref.src === 'gpt' ? `GPT · mức ${aiLevelName(aiLevel())}` : AI_NAMES[aiPref.src] || 'chưa có');
const aiPickable = () => aiSources.length > 1 || aiSources.includes('gpt');

function setAiPref(patch) {
  Object.assign(aiPref, patch, patch.src ? { picked: true } : {});
  try { localStorage.setItem(AI_PREF_KEY, JSON.stringify(aiPref)); } catch { /* trình duyệt chặn localStorage */ }
  if (patch.level && aiPref.src !== 'gpt') toast(`Đã chọn mức GPT ${aiLevelName(aiLevel())} — đang dùng ${AI_NAMES[aiPref.src]}, chọn GPT để áp dụng`);
  else toast(`Thầy Bút dùng ${aiLabel()}`);
}

function openAiPicker(anchor = $('#btn-menu')) {
  const items = [{ header: true, name: 'Nguồn AI' },
    ...aiSources.map((s) => ({ id: `src:${s}`, name: `${aiPref.src === s ? '✓ ' : ''}${AI_NAMES[s]}${s === aiSources[0] ? ' (mặc định)' : ''}`, active: aiPref.src === s }))];
  if (aiSources.includes('gpt')) {
    const cur = aiLevel();  // chỉ hiện các mức được phép
    items.push({ sep: true }, { header: true, name: 'Mức GPT' },
      ...aiLevelsAllowed().map(([k, n, d]) => ({ id: `lvl:${k}`, name: `${cur === k ? '✓ ' : ''}${n} — ${d}`, active: cur === k })));
  }
  openPopover(anchor, optionList(items, (it) => {
    const [kind, v] = it.id.split(':');
    setAiPref(kind === 'src' ? { src: v } : { level: v });
  }));
}

// Nguồn đã chọn lỗi, máy chủ phải dùng nguồn kia: báo nhẹ (tối đa 2 phút một lần — quét hình gọi AI liên tục), hiện sau
// thông báo kết quả của chính thao tác đó để không bị nó che mất.
let aiFallbackAt = 0;
function noteAiFallback(used) {
  if (Date.now() - aiFallbackAt < 120000) return;
  aiFallbackAt = Date.now();
  const names = used.split(',').map((s) => AI_NAMES[s] || s).join(', ');
  setTimeout(() => toast(`${AI_NAMES[aiPref.src]} đang lỗi nên mình tạm dùng ${names}`), 3800);
}

async function api(path, body) {
  let res;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': CSRF,
        ...(aiPref.src ? { 'X-AI-Source': aiPref.src, 'X-AI-Level': aiPref.level } : {}) },  // máy chủ tự hạ xuống trần
      // R3 K-42: máy chủ chỉ gắn nhật ký AI vào bảng còn sống mà máy này mở được (mã đường dẫn; bảng cũ: id số).
      body: JSON.stringify({ ...body, board_id: BOARD.id, ...(BOARD.code ? { board_code: BOARD.code } : {}) }),
    });
  } catch {
    throw new Error('Mình chưa kết nối được máy chủ, thầy cô thử lại giúp mình nhé');
  }
  const used = res.headers.get('X-AI-Used');
  if (res.ok && used && aiPref.src && !used.split(',').includes(aiPref.src)) noteAiFallback(used);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const hint = res.status === 403 ? 'phiên làm việc hết hạn — hãy tải lại trang'
      : res.status >= 500 ? 'máy chủ đang trục trặc, thầy cô thử lại sau ít phút nhé' : `lỗi ${res.status}`;
    throw new Error(data?.error || hint);
  }
  return data;
}

// AI_CHAT_STREAM: như api() nhưng xin máy chủ trả lời hiện dần (text/event-stream, ai/stream.py). handlers: onDelta(mảnh chữ
// của "reply"), onReset() (bỏ chữ đã hiện), onStatus(câu). Máy chủ trả JSON (bị chặn lượt, chế độ không AI, máy chủ cũ,
// AI_CHAT_STREAM=false) → xử lý y như api(). Tắt hẳn ở trình duyệt: localStorage bangve.chatstream = '0'.
const CHAT_STREAM = (() => { try { return localStorage.getItem('bangve.chatstream') !== '0'; } catch { return true; } })();
async function apiStream(path, body, handlers = {}) {
  if (!CHAT_STREAM) return api(path, body);
  let res;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': CSRF, Accept: 'text/event-stream, application/json',
        ...(aiPref.src ? { 'X-AI-Source': aiPref.src, 'X-AI-Level': aiPref.level } : {}) },
      body: JSON.stringify({ ...body, stream: true, board_id: BOARD.id, ...(BOARD.code ? { board_code: BOARD.code } : {}) }),
    });
  } catch {
    throw new Error('Mình chưa kết nối được máy chủ, thầy cô thử lại giúp mình nhé');
  }
  if (!res.ok || !isEventStream(res)) {
    const used = res.headers.get('X-AI-Used');
    if (res.ok && used && aiPref.src && !used.split(',').includes(aiPref.src)) noteAiFallback(used);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      const hint = res.status === 403 ? 'phiên làm việc hết hạn — hãy tải lại trang'
        : res.status >= 500 ? 'máy chủ đang trục trặc, thầy cô thử lại sau ít phút nhé' : `lỗi ${res.status}`;
      throw new Error(data?.error || hint);
    }
    return data;
  }
  const { data, used } = await consumeChatStream(res, handlers);
  if (used && aiPref.src && !used.split(',').includes(aiPref.src)) noteAiFallback(used);
  return data;
}

// NV-8: hỏi lại việc giải nền (GET, không gọi AI, không tính lượt). Trả {status, data}; lỗi mạng thì ném (solvejob.js
// tự thử lại). Kết quả xong có X-AI-Used như phản hồi đồng bộ.
async function apiPoll(url, signal) {
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  const used = res.headers.get('X-AI-Used');
  if (res.ok && used && aiPref.src && !used.split(',').includes(aiPref.src)) noteAiFallback(used);
  return { status: res.status, data: await res.json().catch(() => null) };
}

// ======================= Hình phẳng =======================
function makePolygon(rawPts, color, opts = {}) {
  const pts = rawPts.length <= 4 ? orderVertices(rawPts) : rawPts;
  const n = pts.length;
  const kind = n === 3 ? 'triangle' : n === 4 ? 'quad' : 'polygon';
  let variant = 'generic', at, detected = [];
  if (kind !== 'polygon') {
    const an = kind === 'triangle' ? analyzeTriangle(pts) : analyzeQuad(pts);
    detected = an.detected;
    variant = opts.variant ?? an.suggest.variant;
    at = opts.variant ? opts.at : an.suggest.at;
    if (opts.variant && at === undefined) at = defaultAt(pts, variant);
  }
  return {
    id: uid(), type: 'polygon', kind, color, raw: pts, variant, at, detected,
    pts: kind === 'polygon' ? pts : regularize(pts, variant, at),
    labels: opts.labels?.length === n ? opts.labels : allocLabels(n),
  };
}

function snapEnd(p, polys) {
  let best = null;
  for (const o of polys) {
    o.pts.forEach((v, idx) => {
      const d = dist(p, v);
      if (d < SNAP_VERTEX && (!best || d < best.d)) best = { d, ref: { ref: 'vertex', obj: o.id, idx } };
    });
  }
  if (best) return best.ref;
  for (const o of polys) {
    const n = o.pts.length;
    for (let e = 0; e < n; e++) {
      const e1 = o.pts[e], e2 = o.pts[(e + 1) % n];
      const d = distToSegment(p, e1, e2);
      if (d < SNAP_EDGE && (!best || d < best.d)) best = { d, ref: { ref: 'edge', obj: o.id, edge: e, t: Math.min(0.97, Math.max(0.03, projectT(p, e1, e2))), mode: 'free' } };
    }
  }
  if (best) return best.ref;
  for (const s of app.objects.filter((o) => o.type === 'segment')) {
    for (const w of ['a', 'b']) {
      const q = resolveEnd(s, w);
      if (dist(p, q) < SNAP_VERTEX) return { ref: 'free', x: q.x, y: q.y, shareLabel: segLabel(s, w) };
    }
  }
  return { ref: 'free', x: p.x, y: p.y };
}

function makeSegment(a, b, color) {
  const polys = app.objects.filter((o) => o.type === 'polygon');
  const seg = { id: uid(), type: 'segment', color, a: snapEnd(a, polys), b: snapEnd(b, polys), labels: [null, null] };
  if (seg.a.ref === 'free' && seg.b.ref === 'free') {
    const ang = angleOf(sub(seg.b, seg.a));
    const q = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(ang - q) < 5 * DEG) {
      const m = lerp(seg.a, seg.b, 0.5), h = dist(seg.a, seg.b) / 2, d = { x: Math.cos(q), y: Math.sin(q) };
      Object.assign(seg.a, sub(m, scale(d, h)));
      Object.assign(seg.b, add(m, scale(d, h)));
    }
  }
  for (const w of ['a', 'b']) {
    const r = seg[w];
    if (r.ref !== 'edge') continue;
    const other = resolveEnd(seg, w === 'a' ? 'b' : 'a');
    const poly = byId(r.obj), n = poly.pts.length;
    const { opts, suggest } = edgeOptions(other, poly.pts[r.edge], poly.pts[(r.edge + 1) % n], r.t);
    r.mode = suggest.mode;
    r.options = opts.map((o) => o.mode);
    seg.edgeEnd = w;
    break;
  }
  const need = ['a', 'b'].filter((w) => seg[w].ref !== 'vertex' && !seg[w].shareLabel);
  const prefer = need.map((w) => (seg[w].mode === 'perp' ? 'H' : seg[w].mode === 'mid' ? 'M' : null));
  const labels = allocLabels(need.length, prefer);
  need.forEach((w, i) => { seg.labels[w === 'a' ? 0 : 1] = labels[i]; });
  for (const w of ['a', 'b']) if (seg[w].shareLabel) { seg.labels[w === 'a' ? 0 : 1] = seg[w].shareLabel; delete seg[w].shareLabel; }
  if (seg.a.ref === 'vertex' && seg.b.ref === 'vertex' && seg.a.obj === seg.b.obj && seg.a.idx === seg.b.idx) return null;
  return seg;
}

function segmentSummary(seg) {
  const w = seg.edgeEnd;
  if (!w) return null;
  const r = seg[w], poly = byId(r.obj);
  if (!poly) return null;
  const n = poly.pts.length;
  return {
    edgeName: `${poly.labels[r.edge % n]}${poly.labels[(r.edge + 1) % n]}`,
    from: segLabel(seg, w === 'a' ? 'b' : 'a'), to: segLabel(seg, w), mode: r.mode,
  };
}
const segModeText = (s, mode) => ({
  free: `${s.to} tùy ý trên ${s.edgeName}`,
  perp: `${s.from}${s.to} ⊥ ${s.edgeName} (đường cao)`,
  mid: `${s.to} là trung điểm ${s.edgeName}`,
}[mode]);

function objectSummary(o) {
  if (o.type === 'polygon') {
    const atLabel = o.kind === 'triangle' && o.at !== undefined ? o.labels[o.at] : o.at;
    return describe(o.kind, o.variant, atLabel, o.labels);
  }
  if (o.type === 'circle') return o.mode === 'ellipse' ? 'Elip' : `Đường tròn tâm ${o.label}`;
  if (o.type === 'segment') {
    const s = segmentSummary(o);
    return s ? segModeText(s, s.mode) : `Đoạn thẳng ${segLabel(o, 'a')}${segLabel(o, 'b')}`;
  }
  if (o.type === 'writing' && o.read?.status === 'done') return `Chữ viết: ${o.read.latex || o.read.text || ''}`;
  if (o.type === 'image') return o.ocr ? `Ảnh giáo viên chèn vào bảng, nội dung đọc được trong ảnh: ${o.ocr}` : 'Ảnh giáo viên chèn vào bảng (chưa đọc được nội dung)';
  if (o.type === 'figure') return `Hình phẳng Thầy Bút đã dựng (id ${o.id}), các bước dựng: ${JSON.stringify(o.steps)}`;
  if (o.type === 'text') return `Lời giải đã viết trên bảng: ${o.lines.map(texPlain).join(' / ')}`;
  if (o.type === 'chart') return chartSummary(o.chart);
  if (o.type === 'plot') {
    const ti = tableInfo(o);
    const tab = ti ? `; bảng giá trị của y = ${ti.c.src}: ${ti.rows.map((r) => `(${gtNum(r.x)}; ${r.y === null ? '—' : gtNum(r.y)})`).join(', ')}` : '';
    return `Đồ thị: ${o.curves.map((c) => `y = ${c.src}`).join('; ')}${Object.keys(o.params).length ? ` (${Object.entries(o.params).map(([k, v]) => `${k} = ${v}`).join(', ')})` : ''}${tab}`;
  }
  return null;
}

function primitiveToObject(prim, color) {
  if (prim.type === 'polygon') return makePolygon(prim.pts, color);
  if (prim.type === 'ellipse') {
    const round = Math.min(prim.rx, prim.ry) / Math.max(prim.rx, prim.ry) > 0.78;
    return {
      id: uid(), type: 'circle', color, mode: round ? 'circle' : 'ellipse',
      cx: prim.cx, cy: prim.cy, r: (prim.rx + prim.ry) / 2, rx: prim.rx, ry: prim.ry, rot: prim.rot,
      label: allocLabels(1, ['O'])[0],
    };
  }
  if (prim.type === 'line') return makeSegment(prim.a, prim.b, color);
  if (prim.type === 'polyline') return { id: uid(), type: 'polyline', color, pts: prim.pts };
  return null;
}

function objBox(o) {
  if (o.type === 'polygon' || o.type === 'polyline') return bbox(o.pts);
  if (o.type === 'circle') { const r = Math.max(o.r, o.rx || 0, o.ry || 0); return bbox([{ x: o.cx - r, y: o.cy - r }, { x: o.cx + r, y: o.cy + r }]); }
  if (o.type === 'segment') return bbox([resolveEnd(o, 'a'), resolveEnd(o, 'b')]);
  if (o.type === 'plot') return plotBounds(o); // kể cả bảng giá trị đặt cạnh
  if (o.type === 'image' || o.type === 'text' || o.type === 'chart') return { minX: o.x, minY: o.y, maxX: o.x + o.w, maxY: o.y + o.h, w: o.w, h: o.h };
  if (o.type === 'writing') return bbox(o.strokes.flat().map(([x, y]) => ({ x, y })));
  if (o.type === 'figure') return figureLayout(o).box;
  return bbox(o.pts.map(([x, y]) => ({ x, y })));
}
const overlap = (a, b, pad) => a.minX - pad < b.maxX && b.minX - pad < a.maxX && a.minY - pad < b.maxY && b.minY - pad < a.maxY;

// ======================= Chữ viết tay → AI đọc =======================
function writingImage(o) {
  const b = objBox(o);
  const pad = 24;
  // Co theo chiều cao dòng chữ, nhưng không để ảnh rộng quá 1600 px (trước đây dòng dài bị CẮT mất phần bên phải).
  const k = Math.min(3, Math.max(0.6, 140 / Math.max(b.h, 30)), 1600 / (b.w + pad * 2));
  const c = document.createElement('canvas');
  c.width = Math.round((b.w + pad * 2) * k);
  c.height = Math.round((b.h + pad * 2) * k);
  const g = c.getContext('2d');
  g.fillStyle = '#2a3238';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#ffffff';
  g.lineWidth = Math.max(3, 3.2 * k);
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of o.strokes) {
    g.beginPath();
    s.forEach(([x, y], i) => {
      const px = (x - b.minX + pad) * k, py = (y - b.minY + pad) * k;
      if (i) g.lineTo(px, py); else g.moveTo(px, py);
    });
    if (s.length === 1) g.lineTo((s[0][0] - b.minX + pad) * k + 0.5, (s[0][1] - b.minY + pad) * k);
    g.stroke();
  }
  return c.toDataURL('image/png');
}

async function readWriting(id) {
  const o = byId(id);
  if (!o) return;
  const token = (o.readToken = (o.readToken || 0) + 1);
  o.read = { status: 'pending' };
  renderOverlays();
  let result;
  try {
    result = { status: 'done', ...(await api('/api/ai/read', { image: writingImage(o) })) };
  } catch (err) {
    result = { status: 'error', error: err.message };
  }
  const cur = byId(id);
  if (!cur || cur.readToken !== token) return;
  cur.read = result;
  if (result.status === 'done' && result.kind === 'function') attachCurve(cur, result.expr);
  else if (result.status === 'done') toast(result.text || result.latex ? `✦ Mình đọc được: ${result.text || result.latex}` : 'Mình chưa đọc ra chữ nào, thầy cô bấm vào nhãn để gõ giúp mình nhé', { error: !(result.text || result.latex) });
  else toast(`⚠ Mình chưa đọc được (${result.error}), thầy cô thử lại giúp mình nhé`, { error: true });
  changed();
}

function placePlotNear(b, w, h) {
  // Ưu tiên bên phải rồi bên dưới công thức (bên trái hay bị kẹp sát mép bảng và đè lên chữ).
  const cands = [
    { x: b.maxX + 30, y: b.minY + b.h / 2 - h / 2 },
    { x: b.minX, y: b.maxY + 30 },
    { x: b.minX - w - 30, y: b.minY + b.h / 2 - h / 2 },
    { x: b.minX, y: b.minY - h - 30 },
  ].map((p) => ({ x: Math.max(12, Math.min(W - w - 12, p.x)), y: Math.max(VY() + 64, Math.min(VY() + H - h - 90, p.y)) }));
  return cands.map((p) => ({ ...p, score: overlapArea({ minX: p.x, minY: p.y, maxX: p.x + w, maxY: p.y + h }) }))
    .sort((a, c) => a.score - c.score)[0];
}
function occupiedRects() {
  return [
    ...app.objects.map(objBox),
    ...[...app.solids, ...app.sims].map((s) => ({ minX: s.x, minY: s.y, maxX: s.x + s.w, maxY: s.y + s.h })),
  ];
}
function overlapArea(r, rects = occupiedRects()) {
  let area = 0;
  for (const q of rects) {
    const ox = Math.min(r.maxX, q.maxX + 16) - Math.max(r.minX, q.minX - 16);
    const oy = Math.min(r.maxY, q.maxY + 16) - Math.max(r.minY, q.minY - 16);
    if (ox > 0 && oy > 0) area += ox * oy;
  }
  return area;
}

function attachCurve(w, expr) {
  mutate(() => {
    let plot = w.curve && byId(w.curve.plot);
    if (plot) {
      const c = plot.curves.find((k) => k.writing === w.id);
      if (c) c.src = expr;
    } else {
      // Chỉ gộp đường cong vào đồ thị đã có nếu công thức được viết ngay cạnh nó;
      // nếu không, tạo đồ thị mới ngay bên cạnh công thức để giáo viên thấy nó xuất hiện liền.
      const wb = objBox(w);
      plot = [...app.objects].reverse().find((o) => o.type === 'plot' && overlap(objBox(o), wb, 60));
      if (!plot) {
        const spot = placePlotNear(wb, 460, 330);
        plot = { id: uid('p'), type: 'plot', x: spot.x, y: spot.y, w: 460, h: 330, view: { cx: 0, cy: 0, ppu: 34 }, curves: [], params: {} };
        app.objects.unshift(plot);
      }
      const color = CURVE_COLORS[plot.curves.length % CURVE_COLORS.length];
      plot.curves.push({ src: expr, color, writing: w.id });
      w.curve = { plot: plot.id, color };
    }
    for (const n of plotParams(plot)) if (plot.params[n] === undefined) plot.params[n] = 1;
  });
  const err = compiled(expr).error;
  toast(err ? `⚠ Mình chưa vẽ được "${expr}" (${err})` : `✦ Đồ thị y = ${pretty(expr)} đây ạ!`);
}

// ======================= Nhận dạng nhóm nét =======================
const strokeById = (id) => app.strokes.find((k) => k.id === id);
const strokePts = (ids) => ids.map(strokeById).filter(Boolean).map((k) => k.pts.map(([x, y]) => ({ x, y })));
const solidBox = (s3) => ({ minX: s3.x, minY: s3.y, maxX: s3.x + s3.w, maxY: s3.y + s3.h });

// Nhãn đỉnh của khối lấy theo tên điểm giáo viên đã đặt trên hình phác (nếu có).
function labelsFromSketch(kind, sketch, rs) {
  const def = DEFAULT_LABELS[kind];
  if (!sketch) return def;
  const named = [];
  for (const o of rs.objs) {
    if (o.type === 'polygon') o.pts.forEach((p, i) => named.push({ p, l: o.labels[i] }));
    if (o.type === 'segment') for (const w of ['a', 'b']) named.push({ p: resolveEnd(o, w), l: segLabel(o, w) });
  }
  const out = sketch.map((v) => {
    const hit = named.filter((n) => n.l && dist(n.p, v) < 28).sort((a, b) => dist(a.p, v) - dist(b.p, v))[0];
    return hit ? hit.l : null;
  });
  if (!out.some(Boolean)) return def;
  const removed = new Set(rs.objs.map((o) => o.id));
  const used = new Set(out.filter(Boolean));
  for (const o of app.objects) if (!removed.has(o.id)) (o.labels || []).forEach((l) => l && used.add(l));
  const pool = LETTERS.filter((l) => !used.has(l));
  return out.map((l) => l || pool.shift());
}

function convertToSolid(result, rs, strokeIds) {
  const removed = new Set(rs.objs.map((o) => o.id));
  const labels = labelsFromSketch(result.solid.kind, result.solid.sketch, rs);
  const box = bbox(strokePts(strokeIds).flat());
  mutate(() => {
    app.objects = app.objects.filter((o) => !removed.has(o.id));
    for (const old of rs.solids) {
      const v = solidViews.get(old.id);
      v?.view.dispose(); v?.el.remove(); solidViews.delete(old.id);
      dropSolidWaits((w) => w.obj === old);
    }
    app.solids = app.solids.filter((x) => !rs.solids.includes(x));
    const s3 = addSolid(result.solid.kind, { alternatives: result.alternatives, labels, source: strokeIds }, box);
    const valid = strokeIds.filter((id) => strokeById(id));
    const notes = (result.annotations || []).map((i) => valid[i]).filter(Boolean);
    if (notes.length && result.solid.sketch && BOARD.ai_enabled) setTimeout(() => readVertexLabels(s3.id, notes, result.solid.sketch), 0);
  });
}

// Gom các nét chú thích thành từng cụm chữ (A = 2–3 nét, B = 2 nét…).
function noteBlobs(ids) {
  const blobs = [];
  for (const id of ids) {
    const pts = strokeById(id).pts.map(([x, y]) => ({ x, y }));
    const b = bbox(pts);
    const hit = blobs.find((g) => overlap(g.box, b, 14));
    if (hit) { hit.strokes.push(pts); hit.box = bbox(hit.strokes.flat()); } else blobs.push({ strokes: [pts], box: b });
  }
  return blobs.filter((g) => g.box.diag < 130);
}

function strokesImage(strokes, b) {
  const pad = 14, k = Math.min(3, Math.max(0.8, 90 / Math.max(b.h, b.w, 20)));
  const c = document.createElement('canvas');
  c.width = Math.round((b.w + pad * 2) * k);
  c.height = Math.round((b.h + pad * 2) * k);
  const g = c.getContext('2d');
  g.fillStyle = '#2a3238';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#fff'; g.lineWidth = Math.max(3, 3 * k); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of strokes) {
    g.beginPath();
    s.forEach((p, i) => { const x = (p.x - b.minX + pad) * k, y = (p.y - b.minY + pad) * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke();
  }
  return c.toDataURL('image/png');
}

async function readVertexLabels(solidId, noteIds, sketch) {
  const blobs = noteBlobs(noteIds);
  if (!blobs.length) return;
  // Mỗi cụm chữ gắn với đỉnh gần nhất của hình phác.
  const reach = Math.max(70, 0.25 * bbox(sketch).diag);
  const pairs = blobs.map((g) => {
    const c = { x: g.box.minX + g.box.w / 2, y: g.box.minY + g.box.h / 2 };
    let vi = -1;
    sketch.forEach((v, i) => { if (dist(v, c) < reach && (vi < 0 || dist(v, c) < dist(sketch[vi], c))) vi = i; });
    return { g, vi, d: vi < 0 ? Infinity : dist(sketch[vi], c) };
  }).filter((p) => p.vi >= 0);
  if (!pairs.length) return;
  let res;
  try {
    res = await api('/api/ai/labels', { images: pairs.map((p) => strokesImage(p.g.strokes, p.g.box)) });
  } catch (err) {
    toast(`⚠ Mình chưa đọc được tên các đỉnh (${err.message})`);
    return;
  }
  const s3 = app.solids.find((x) => x.id === solidId);
  const v = solidViews.get(solidId);
  if (!s3 || !v) return;
  const labels = s3.state.labels.slice();
  const taken = new Map();
  pairs.forEach((p, i) => {
    const text = res.labels[i];
    if (!text || (taken.has(p.vi) && taken.get(p.vi) < p.d)) return;
    taken.set(p.vi, p.d);
    labels[p.vi] = text;
  });
  if (!taken.size) return;
  // Đỉnh chưa có tên viết tay: tránh trùng với tên vừa đọc.
  const used = new Set([...taken.keys()].map((i) => labels[i]));
  const pool = LETTERS.filter((l) => !used.has(l));
  labels.forEach((l, i) => { if (!taken.has(i) && used.has(l)) labels[i] = pool.shift(); });
  mutate(() => {
    s3.state = { ...v.view.getState(), labels };
    v.view.set(s3.state);
    v.refresh();
  });
  toast(`✦ ${solidTitle(s3.state.kind, labels)}, mình đọc xong tên các đỉnh thầy cô viết rồi`);
}

// ======================= Quét vùng bằng AI =======================
// Giáo viên vẽ tự do bằng phấn, rồi khoanh vùng: DeepSeek nhìn ảnh vùng đó và tự nhận dạng toàn bộ
// (loại hình, tọa độ đỉnh, tên điểm viết tay, công thức). Bộ nhận dạng nét trên máy chỉ dùng khi tắt AI.
const inRect = (r, pts) => pts.filter(([x, y]) => x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY).length >= 0.7 * pts.length;

// Ảnh gửi AI: cạnh dài tối đa ~768 px (ít token ảnh hơn → trả lời nhanh hơn). Trả kèm phép biến đổi
// để đổi tọa độ pixel AI trả về thành tọa độ trên bảng.
function regionImage(strokes, b, maxSide = 768) {
  const pad = 24, k = Math.min(2, maxSide / Math.max(b.w + pad * 2, b.h + pad * 2, 60));
  const c = document.createElement('canvas');
  c.width = Math.round((b.w + pad * 2) * k);
  c.height = Math.round((b.h + pad * 2) * k);
  const g = c.getContext('2d');
  g.fillStyle = '#2a3238';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#fff'; g.lineWidth = Math.max(2.5, 3 * k); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const st of strokes) {
    g.beginPath();
    st.forEach((q, i) => { const x = (q.x - b.minX + pad) * k, y = (q.y - b.minY + pad) * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (st.length === 1) g.lineTo((st[0].x - b.minX + pad) * k + 0.5, (st[0].y - b.minY + pad) * k);
    g.stroke();
  }
  return {
    url: c.toDataURL('image/png'), size: [c.width, c.height],
    toBoard: ([x, y]) => ({ x: x / k - pad + b.minX, y: y / k - pad + b.minY }),
  };
}

// Tên AI đọc được giữ nguyên; đỉnh chưa có tên ('') được cấp chữ cái chưa dùng.
function fillLabels(labels) {
  const used = usedLabels();
  labels.forEach((l) => l && used.add(l));
  const pool = LETTERS.filter((l) => !used.has(l));
  return labels.map((l) => l || pool.shift() || '?');
}

// Nét của một đối tượng nét tay: nét phấn (ink) hoặc chữ đã nắn (writing giữ nét gốc).
const inkStrokes = (o) => (o.type === 'writing' ? o.strokes : [o.pts]);
// Tên điểm ngắn (A, B', M1) đã được Nắn chữ đổi thành chữ in: khoanh vùng vẫn phải gửi nét gốc cho AI đọc cùng hình vẽ,
// rồi xóa đi khi biến hình — không thì nhãn cũ nằm lại, trùng với nhãn của khối/hình mới.
const isLabelWriting = (o) => o.type === 'writing' && /^[A-Za-z][0-9'′]{0,2}$/.test((o.read?.text || o.read?.latex || '').trim());
async function scanRegion(rect) {
  const inks = app.objects.filter((o) => !o.userHidden && ((o.type === 'ink' && o.pen !== 'highlighter' && inRect(rect, o.pts))
    || (isLabelWriting(o) && inRect(rect, o.strokes.flat())))); // nét đang ẩn (Prompt 18) không bị gom vào Biến hình
  if (!inks.some((o) => o.type === 'ink')) inks.length = 0;
  if (!inks.length) { toast('Vùng này chưa có nét nào, thầy cô khoanh quanh hình vừa vẽ giúp mình nhé'); return; }
  await runScan(inks);
}

// Các dòng chữ đã đọc ngay phía trên vùng đang đọc (gần nhất cuối cùng): AI dùng làm ngữ cảnh để chọn từ đúng chủ đề.
function textAbove(box) {
  const above = app.objects.filter((o) => {
    if (o.type !== 'writing' && o.type !== 'text') return false;
    const b = objBox(o);
    return b.maxY <= box.minY + 0.3 * box.h && b.maxY > box.minY - 260 && b.maxX > box.minX - 200 && b.minX < box.maxX + 200;
  }).sort((p, q) => objBox(p).minY - objBox(q).minY);
  return above.map((o) => (o.type === 'text' ? o.lines.map(texPlain).join(' ') : (o.read?.status === 'done' ? o.read.text || o.read.latex || '' : '')))
    .filter(Boolean).join(' / ').slice(-400);
}

// auto = chế độ "Chữ đẹp tự động": chỉ đổi khi AI đọc ra chữ/công thức; hình vẽ thì giữ nguyên nét, không báo gì.
async function runScan(inks, { auto = false } = {}) {
  const strokes = inks.flatMap(inkStrokes).map((s) => s.map(([x, y]) => ({ x, y })));
  const box = bbox(strokes.flat());
  const color = (inks.find((o) => o.type === 'ink') || inks[0]).color;
  // Bản nhập môn AI: không có LLM nhưng có model tự train (BOARD.vision_enabled) → vẫn gửi ảnh vùng khoanh lên /api/ai/scan.
  if (!BOARD.ai_enabled && !BOARD.vision_enabled) { scanLocal(inks, strokes, box, color); return; }

  const ids = inks.map((o) => o.source?.[0]).filter(Boolean);
  // Dòng chữ dài, thấp: ảnh rộng hơn để mỗi chữ còn đủ điểm ảnh (cạnh 768 px làm chữ dòng dài chỉ cao ~15 px, AI đọc sai).
  const img = regionImage(strokes, box, box.w > 3 * box.h ? 1600 : 768);
  // Pipeline lai: bộ nhận dạng nét trên máy chạy song song với AI. Nó đếm góc/cạnh chắc tay hơn AI với hình đơn giản, nên
  // dùng làm gợi ý cho AI và làm kết quả dự phòng khi AI lỗi hoặc không nhận ra hình (giáo viên dùng thử báo: tứ giác vẽ tay → "chưa nhận ra").
  let local = null;
  if (!auto) try { local = recognizeGroup(strokes); } catch { /* nét lạ: bỏ qua, chỉ dùng AI */ }
  const useLocal = () => !!local && scanLocal(inks, strokes, box, color, local);
  // CNN tự train chỉ nhận MỘT hình mỗi lần: nhiều hình phẳng ghép (tam giác + đường cao…) → để bộ nhận dạng nét dựng luôn.
  const visionOnly = !BOARD.ai_enabled;
  if (visionOnly && !auto && local?.kind === 'shapes' && local.items.length > 1
      && local.items.every((it) => it.type === 'polygon' || it.type === 'line') && useLocal()) { sparkle(box); return; }
  setMood('thinking');
  if (!auto) app.scanning = box; // "Nắn chữ": không vẽ khung vùng đang đọc
  renderOverlays();
  draw();
  let ai;
  try {
    ai = await api('/api/ai/scan', { image: img.url, size: img.size, context: textAbove(box), hint: localHint(local),
      ...(visionOnly ? { mode: visionMode(local) } : {}) });
  } catch (err) {
    if (!auto && !inks.some((o) => !app.objects.includes(o)) && useLocal()) { sparkle(box); return; }
    toast(auto ? `⚠ Mình chưa đọc ra chữ này (${err.message}), tạm giữ nét gốc nhé` : `⚠ Mình chưa biến hình được (${err.message}), thầy cô thử lại nhé`, { error: true });
    return;
  } finally {
    if (document.documentElement.dataset.sigma === 'thinking') setMood('');
    app.scanning = null;
    stage.removeAttribute('aria-busy');
    renderOverlays();
    draw();
  }
  const removeInks = () => {
    const gone = new Set(inks.map((o) => o.id));
    app.objects = app.objects.filter((o) => !gone.has(o.id));
  };
  // Giáo viên đã xóa/di chuyển nét trong lúc chờ AI → bỏ kết quả, không đè lên thao tác mới.
  if (inks.some((o) => !app.objects.includes(o))) return;
  if (auto && !['text', 'equation', 'function'].includes(ai.kind)) return;
  if (auto && !(ai.text || ai.latex || ai.expr || '').trim()) return;
  // AI bảo là "chữ" (hoặc không đọc ra gì) trong khi nét vẽ rõ ràng là một hình khép kín lớn → tin bộ nhận dạng nét.
  const aiText = (ai.text || ai.latex || '').trim();
  if (!auto && ai.kind === 'text' && (!aiText || localIsShape(local, box)) && useLocal()) { sparkle(box); setMood('happy', 1200); return; }
  // Một hình khép kín rõ ràng mà AI chấm thừa góc (cạnh run tay bị tính thành nhiều đỉnh) → lấy số góc của bộ nhận dạng nét.
  if (!auto && ai.kind === 'plane' && localIsShape(local, box) && local.items.length === 1) {
    const polys = ai.shapes.filter((s) => s.type === 'polygon');
    if (polys.length === 1 && ai.shapes.length === 1 && polys[0].points.length > local.items[0].pts.length && !polys[0].labels.some(Boolean)
        && useLocal()) { sparkle(box); setMood('happy', 1200); return; }
  }
  if (ai.kind !== 'text' || (ai.text || ai.latex || '').trim()) { if (!auto) sparkle(box); setMood('happy', 1200); }
  // Model tự train: báo nhãn CNN đã chọn (để demo / kiểm tra), vd "✦ CNN 3D: pyramid 97%".
  if (ai.cnn?.label && !auto) {
    const hit = (ai.cnn.top3 || []).find((t) => t.label === ai.cnn.label);
    toast(`✦ CNN ${String(ai.cnn.mode || '').toUpperCase()}: ${ai.cnn.label}${hit ? ` ${Math.round(hit.score * 100)}%` : ' (Analyzer chọn)'}${ai.cnn.base && ai.cnn.base !== 'round' ? `, đáy ${ai.cnn.base}` : ''}`);
  }
  if (ai.kind === 'solid') {
    reconcileSolid(ai, strokes);
    const named = ai.labels.length > 0 && ai.labels.some(Boolean);
    mutate(() => {
      removeInks();
      // alternatives: loại khối AI thấy dễ nhầm — hiện đầu danh sách "chọn lại loại khối" (✦) để giáo viên đổi nhanh.
      addSolid(ai.solid, { labels: named ? fillLabels(ai.labels) : undefined, alternatives: ai.alternatives, source: ids }, box);
    });
  } else if (ai.kind === 'function' || ai.kind === 'equation') {
    const w = { id: uid('w'), type: 'writing', color, strokes: inks.flatMap(inkStrokes), createdAt: Date.now(),
      read: { status: 'done', kind: ai.kind, expr: ai.expr, latex: ai.latex, text: ai.text }, pretty: true };
    // R1/G-01: nắn TỰ ĐỘNG chỉ ra chữ đẹp + nút "Vẽ đồ thị"; khoanh vùng (bấm tay) vẫn vẽ ngay như trước.
    if (auto && ai.kind === 'function') plotOffer().add(w.id);
    mutate(() => { removeInks(); app.objects.push(w); });
    if (ai.kind === 'function' && !auto) attachCurve(w, ai.expr);
    else if (!auto) toast(`✦ Mình đọc được: ${ai.latex || ai.text}`);
  } else if (ai.kind === 'plane') {
    buildShapesFromAI(ai.shapes, img.toBoard, strokes, color, removeInks);
  } else if ((ai.text || ai.latex || '').trim()) {
    // Chữ thường: giữ nét phấn, gắn nhãn kết quả đọc được ngay dưới (bấm để sửa) — không chỉ là thông báo thoáng qua.
    const w = { id: uid('w'), type: 'writing', color, strokes: inks.flatMap(inkStrokes), createdAt: Date.now(),
      read: { status: 'done', kind: 'text', text: ai.text, latex: ai.latex }, pretty: true };
    if (prettyOf(w) === 'text') w.fit = alignFit(box, prettyLines(w).length); // thẳng lề, đều cỡ với dòng đã nắn phía trên
    mutate(() => { removeInks(); app.objects.push(w); });
    if (!auto) toast('✦ Nắn xong rồi! Thầy cô chọn chữ để sửa hoặc xem lại nét gốc nhé');
    if (auto) syncSolidFromText(ai.text || ai.latex || '');
  } else {
    toast('Mình chưa nhận ra hình trong vùng này, thầy cô vẽ rõ nét hơn rồi khoanh lại giúp mình nhé', { error: true });
  }
}

// AI gọi tên khối hay nhầm số đỉnh (chóp tứ giác → chóp tam giác). Bộ nhận dạng nét trên máy đếm đỉnh bằng đồ thị cạnh:
// khi nó dựng được ĐỦ cạnh của một khối cùng họ (chóp với chóp, lăng trụ/hộp với nhau) mà nhiều đỉnh hơn AI → tin số đỉnh đó.
const SOLID_FAMILY = { tri_pyramid: 'pyr', tetrahedron: 'pyr', square_pyramid: 'pyr', tri_prism: 'prism', cube: 'prism', box: 'prism', pyramid_frustum: 'prism' };
const SOLID_VERTS = { tri_pyramid: 4, tetrahedron: 4, square_pyramid: 5, tri_prism: 6, cube: 8, box: 8, pyramid_frustum: 8 };
function reconcileSolid(ai, strokes) {
  let local;
  try { local = recognizeGroup(strokes); } catch { return; }
  const k = local.kind === 'solid' && local.solid.complete ? local.solid.kind : null;
  // Chỉ sửa khi bộ nhận dạng nét thấy NHIỀU đỉnh hơn AI: gộp nhầm hai đỉnh gần nhau chỉ làm nó đếm thiếu (đã gặp: chóp tứ giác
  // đúng từ AI bị đổi thành chóp tam giác), còn lỗi của AI là đếm thiếu đỉnh.
  if (!k || !SOLID_FAMILY[ai.solid] || SOLID_FAMILY[k] !== SOLID_FAMILY[ai.solid] || SOLID_VERTS[k] <= SOLID_VERTS[ai.solid]) return;
  const named = ai.labels.filter(Boolean);
  ai.alternatives = [k, ...ai.alternatives.filter((x) => x !== k)].slice(0, 3);
  ai.solid = k;
  // Thứ tự nhãn của khối cũ không còn khớp → chỉ giữ khi đủ tên cho khối mới, không thì để cấp tên tự động.
  ai.labels = named.length === SOLID_VERTS[k] ? named : [];
}

// Đỉnh AI chỉ ra được hút về đầu/cuối nét phấn gần nhất (góc giáo viên thật sự vẽ), nếu đủ gần.
function snapToInk(p, strokes) {
  let best = null, bd = 22;
  for (const s of strokes) for (const q of [s[0], s[s.length - 1]]) {
    const d = dist(p, q);
    if (d < bd) { bd = d; best = q; }
  }
  return best ? { x: best.x, y: best.y } : p;
}

function buildShapesFromAI(shapes, toBoard, strokes, color, removeInks) {
  const pt = (p) => snapToInk(toBoard(p), strokes);
  const created = [];
  mutate(() => {
    removeInks();
    // Đa giác và đường tròn trước, đoạn thẳng sau để đầu mút bám được vào đỉnh/cạnh đa giác.
    for (const sh of shapes.filter((x) => x.type !== 'segment')) {
      let o;
      if (sh.type === 'polygon') {
        // makePolygon sắp lại thứ tự đỉnh theo quy ước → nhãn AI đọc phải đi theo đúng đỉnh của nó.
        const raw = sh.points.map(pt), named = fillLabels(sh.labels);
        const tag = new Map(raw.map((p, i) => [p, named[i]]));
        const ordered = raw.length <= 4 ? orderVertices(raw) : raw;
        // Không có tên viết tay → để makePolygon tự đặt A, B, C… theo thứ tự quy ước.
        const labels = sh.labels.some(Boolean) ? ordered.map((p) => tag.get(p)) : undefined;
        // Tọa độ AI trả về rất chuẩn (sai số ~1% đường chéo) nhưng AI hay gọi sai kiểu hình: kiểu do hình học
        // quyết định (analyzeTriangle/analyzeQuad trong makePolygon); chỉ dùng kiểu AI khi hình học không thấy kiểu
        // đặc biệt nào (vd. hình vẽ lệch nhưng có ký hiệu góc vuông). Đo bằng `manage.py eval_scan`.
        const an = ordered.length === 3 ? analyzeTriangle(ordered) : ordered.length === 4 ? analyzeQuad(ordered) : null;
        const geoSpecial = an && !['scalene', 'generic'].includes(an.suggest.variant);
        const useAI = !geoSpecial && sh.variant && !['scalene', 'generic'].includes(sh.variant);
        const at = useAI && sh.at && labels ? labels.indexOf(sh.at) : -1;
        o = makePolygon(ordered, color, { labels, variant: useAI ? sh.variant : undefined, at: at >= 0 ? at : undefined });
      } else {
        const c = toBoard(sh.center), r = sh.radius * dist(toBoard([0, 0]), toBoard([1, 0]));
        o = { id: uid(), type: 'circle', color, mode: 'circle', cx: c.x, cy: c.y, r, rx: r, ry: r, rot: 0,
          label: sh.label || allocLabels(1, ['O'])[0] };
      }
      app.objects.push(o);
      created.push(o);
    }
    for (const sh of shapes.filter((x) => x.type === 'segment')) {
      const seg = makeSegment(pt(sh.points[0]), pt(sh.points[1]), color);
      if (!seg) continue;
      ['a', 'b'].forEach((w, i) => { if (sh.labels[i] && seg[w].ref !== 'vertex') seg.labels[i] = sh.labels[i]; });
      app.objects.push(seg);
      created.push(seg);
    }
    const main = created.filter((o) => o.type === 'polygon').pop() || created[created.length - 1];
    if (main) app.selected = main.id;
  });
  // Hình đã hiện ngay trên bảng nên không báo tên hình nữa (giao diện tối giản).
}

// Bộ nhận dạng nét trên máy (chế độ không có AI, và dự phòng khi AI không nhận ra hình). Trả true nếu đã biến được hình.
function scanLocal(inks, strokes, box, color, res = null) {
  const ids = inks.map((o) => o.source?.[0]).filter(Boolean);
  const rs = { objs: inks, solids: [] };
  const offline = !res;
  try { res = res || recognizeGroup(strokes); } catch { res = null; }
  if (res?.kind === 'solid' && ids.length === inks.length) { convertToSolid(res, rs, ids); return true; }
  if (res?.kind === 'shapes' && res.items.some((it) => it.type !== 'ink')) { replaceWithShapes(inks, res, color); return true; }
  if (offline) toast('Mình chưa nhận ra hình này (Thầy Bút đang ngoại tuyến)');
  return false;
}
// Gợi ý chế độ cho model tự train: bộ nhận dạng nét thấy khối → '3d'; đúng một vòng khép kín / đường tròn → '2d';
// còn lại để máy chủ tự chọn ('' = auto, đếm vùng kín + mảnh nét).
function visionMode(local) {
  if (local?.kind === 'solid') return '3d';
  if (local?.kind === 'shapes' && local.items.length === 1 && ['polygon', 'ellipse'].includes(local.items[0].type)) return '2d';
  return '';
}
// Mô tả ngắn kết quả đếm của bộ nhận dạng nét, gửi kèm ảnh cho AI. Chỉ gửi khi MỌI nét đều là hình cơ bản (có nét tự do thì
// có thể là chữ, gợi ý dễ làm AI đọc lệch).
function localHint(local) {
  if (!local) return '';
  if (local.kind === 'solid') return `các cạnh ghép lại giống một khối không gian (${SOLID_NAMES[local.solid.kind] || local.solid.kind})`;
  const name = {
    polygon: (p) => `một vòng nét khép kín có ${p.pts.length} góc`, ellipse: () => 'một đường tròn hoặc elip',
    line: () => 'một đoạn thẳng', polyline: (p) => `một đường gấp khúc ${p.pts.length} điểm`,
  };
  if (!local.items.length || local.items.some((it) => !name[it.type])) return '';
  return local.items.slice(0, 6).map((it) => name[it.type](it)).join(', ');
}
// Nét vẽ chắc chắn là hình chứ không phải chữ: có một đa giác khép kín chiếm phần lớn vùng khoanh.
function localIsShape(local, box) {
  if (local?.kind !== 'shapes') return false;
  return local.items.some((it) => it.type === 'polygon' && bbox(it.pts).diag > 0.6 * box.diag && box.diag > 120);
}

function replaceWithShapes(inks, res, color) {
  const created = [];
  mutate(() => {
    const gone = new Set(inks.map((o) => o.id));
    app.objects = app.objects.filter((o) => !gone.has(o.id));
    res.items.forEach((item, i) => {
      const o = item.type === 'ink' ? inks[item.stroke] : primitiveToObject(item, color);
      if (!o) return;
      if (item.type !== 'ink') o.source = inks.map((k) => k.source?.[0]).filter(Boolean);
      app.objects.push(o);
      created.push(o);
    });
    const main = created.filter((o) => o.type !== 'ink').pop();
    if (main) app.selected = main.id;
  });
}

// ======================= Khối 3D trên bảng =======================
// ======================= Thầy Bút: khuôn mặt trợ lý =======================
// Mắt chớp đều; 'thinking' → mắt đảo + miệng thẳng; 'happy' → cười, nảy nhẹ; 'sad' → miệng trễ (lỗi).
// Thầy Bút: thầy giáo trẻ dáng chibi — đầu tròn to, tóc mái bồng, kính tròn mảnh, má hồng nhạt, sơ mi thắt nơ.
// Các class f-eye / f-eyes / f-mouth… dùng cho cử động (chớp mắt, đảo mắt khi nghĩ, cười, buồn).
const FACE_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true">
  <circle class="f-bg" cx="16" cy="16" r="15.5"/>
  <path class="f-shirt" d="M6.2 31.5c1.2-4.6 5-6.9 9.8-6.9s8.6 2.3 9.8 6.9z"/>
  <path class="f-collar" d="M13.2 24.9 16 27.1l-2.6 1.5-1.2-2.9zM18.8 24.9 16 27.1l2.6 1.5 1.2-2.9z"/>
  <path class="f-tie" d="M16 27.2l-2.9-1.5v3l2.9-1.5 2.9 1.5v-3z"/><circle class="f-tie" cx="16" cy="27.2" r=".9"/>
  <ellipse class="f-skin" cx="6.9" cy="14.6" rx="1.3" ry="1.8"/><ellipse class="f-skin" cx="25.1" cy="14.6" rx="1.3" ry="1.8"/>
  <ellipse class="f-skin" cx="16" cy="14" rx="9.3" ry="9.4"/>
  <path class="f-hair" d="M6.7 13.6C6 7.6 10 3.6 16 3.6s10 3.9 9.3 10c-.7-1.9-1.6-3.2-2.8-4.1-.4 1.3-1.4 2-2.8 2.1.5-.7.6-1.5.4-2.3-1.3 1.3-3.4 2-6 2.1.7-.6 1.1-1.3 1.2-2.2-1.6 1.6-3.8 2.3-6.2 2.3-.8.6-1.3 1.6-1.4 2.1z"/>
  <ellipse class="f-cheek" cx="10" cy="18.2" rx="1.6" ry="1"/><ellipse class="f-cheek" cx="22" cy="18.2" rx="1.6" ry="1"/>
  <g class="f-eyes"><ellipse class="f-eye" cx="12.3" cy="15" rx="1.3" ry="1.6"/><ellipse class="f-eye" cx="19.7" cy="15" rx="1.3" ry="1.6"/></g>
  <g class="f-glass"><circle cx="12.3" cy="15" r="3.2"/><circle cx="19.7" cy="15" r="3.2"/><path d="M15.5 14.6q.5-.5 1 0"/></g>
  <path class="f-mouth f-smile" d="M14.3 19.6 Q16 21.1 17.7 19.6"/>
  <path class="f-mouth f-flat" d="M14.7 20.1 L17.3 20.1"/>
  <path class="f-mouth f-big" d="M14 19.3 Q16 22.6 18 19.3 Z"/>
  <path class="f-mouth f-sad" d="M14.5 20.7 Q16 19.4 17.5 20.7"/>
</svg>`;
let moodTimer = null;
function setMood(mood, ms) {
  clearTimeout(moodTimer);
  document.documentElement.dataset.sigma = mood || '';
  if (ms) moodTimer = setTimeout(() => { document.documentElement.dataset.sigma = ''; }, ms);
}

// Phản hồi khi AI dựng xong: viền màu nhấn mờ dần quanh vùng vừa đổi.
function sparkle(b) {
  const fx = document.createElement('div');
  fx.className = 'sparkle';
  Object.assign(fx.style, { left: `${b.minX - 14}px`, top: `${b.minY - 14}px`, width: `${b.w + 28}px`, height: `${b.h + 28}px` });
  overlays.before(fx);
  setTimeout(() => fx.remove(), 1100);
}

function addSolid(kind, opts, box) {
  const w = Math.max(280, Math.min(460, box.w + 80)), h = Math.max(260, Math.min(440, box.h + 80));
  const s = {
    id: uid('s3'), kind,
    x: Math.max(8, Math.min(W - w - 8, box.minX + box.w / 2 - w / 2)),
    y: Math.max(VY() + 60, Math.min(VY() + H - h - 120, box.minY + box.h / 2 - h / 2)),
    w, h,
    state: { kind, labels: opts.labels || DEFAULT_LABELS[kind], base: opts.base, apex_over: opts.apex_over },
    alternatives: opts.alternatives || [kind],
    source: opts.source, createdAt: Date.now(),
  };
  app.solids.push(s);
  app.selected = s.id;
  mountSolid(s);
  sparkle({ minX: s.x, minY: s.y, w: s.w, h: s.h });
  toast(`✦ ${solidTitle(kind, s.state.labels)} đây ạ! Thầy cô dùng công cụ Chọn để xoay, chạm vào mặt để tô màu nhé`);
  return s;
}

function rebuildSolids() {
  for (const [id, { el, view }] of solidViews) { view.dispose(); el.remove(); solidViews.delete(id); }
  dropSolidWaits(() => true);
  mountAll(app.solids, mountSolid, 'khối 3D');
}

function dropSolidWaits(pred) {
  for (const [id, w] of solidWait) if (pred(w)) { w.el.remove(); solidWait.delete(id); }
}
// Chưa có thư viện 3D: đặt thẻ chờ, nạp xong thì dựng khối thật; nạp lỗi thì thẻ báo lỗi (vẫn xóa được thẻ).
function mountSolidLater(s) {
  if (solidWait.has(s.id)) return;
  const el = Object.assign(document.createElement('div'), { className: 'solid s3-wait' });
  Object.assign(el.style, { left: `${s.x}px`, top: `${s.y}px`, width: `${s.w}px`, height: `${s.h}px`, zIndex: ++app.z });
  const msg = Object.assign(document.createElement('span'), { className: 's3-wait-msg', textContent: `Đang tải ${solidTitle(s.state.kind, s.state.labels) || 'khối 3D'}…` });
  const close = iconBtn('✕', 'Xóa khối', () => mutate(() => {
    app.solids = app.solids.filter((x) => x.id !== s.id);
    dropSolidWaits((w) => w.el === el);
  }));
  el.append(msg, close);
  overlays.before(el);
  solidWait.set(s.id, { el, obj: s });
  loadSolids().then(() => {
    if (solidWait.get(s.id)?.el !== el) return; // thẻ đã bị xóa / hoàn tác trong lúc chờ
    el.remove(); solidWait.delete(s.id);
    mountAll([s], mountSolid, 'khối 3D');
  }, (err) => {
    console.error('Không tải được thư viện 3D', err);
    if (solidWait.get(s.id)?.el !== el) return;
    el.classList.add('s3-fail');
    msg.textContent = 'Không tải được thư viện 3D – kiểm tra mạng';
  });
}

function mountSolid(s) {
  if (!S3) { mountSolidLater(s); return; }
  const { SolidView } = S3;
  const el = document.createElement('div');
  el.className = 'solid';
  // Không nằm dưới thanh công cụ dọc bên trái (màn rộng), không tràn khỏi bảng.
  if (W > 0) { s.x = Math.max(W > 600 ? 76 : 0, Math.min(s.x, W - s.w)); s.y = Math.max(0, Math.min(s.y, boardBottom() - 120)); }
  const place = () => Object.assign(el.style, { left: `${s.x}px`, top: `${s.y}px`, width: `${s.w}px`, height: `${s.h}px` });
  place();
  el.style.zIndex = ++app.z;
  const viewEl = document.createElement('div');
  viewEl.className = 'view';
  const bar = document.createElement('div');
  bar.className = 'floatbar';
  const resize = document.createElement('div');
  resize.className = 'resize';
  resize.title = 'Kéo để đổi kích thước';
  el.append(viewEl, bar, resize);
  overlays.before(el);
  let view;
  try {
    view = new SolidView(viewEl, s.state);
  } catch (err) {
    el.remove();
    throw err;
  }
  view.onChange = () => { s.state = view.getState(); scheduleSave(); refresh(); };
  // G-04 (R4): xoay khối xong = MỘT bước Hoàn tác, góc nhìn lưu vào s.state.cam (Ctrl+Z quay về góc cũ, không mất khối).
  const saveCam = () => {
    const cam = view.camState();
    if (JSON.stringify(cam) === JSON.stringify(s.state.cam)) return;
    view.state.cam = cam;
    mutate(() => { s.state = { ...view.getState(), cam }; });
  };
  view.onRotate = saveCam;

  const grip = iconBtn('⠿', 'Kéo để di chuyển');
  grip.classList.add('grip');
  dragHandle(grip, () => ({ x: s.x, y: s.y }), (x, y) => { const dx = clampX(x, s.w) - s.x, dy = clampY(y) - s.y; s.x += dx; s.y += dy; place(); tools.fit(); moveCardGroup(s, dx, dy); });
  dragHandle(resize, () => ({ x: s.w, y: s.h }), (w, h) => { s.w = Math.max(200, w); s.h = Math.max(180, h); place(); tools.fit(); });

  const title = Object.assign(document.createElement('span'), { className: 'title' });
  const resetBtn = iconBtn('↺', 'Đặt lại góc nhìn', () => { view.resetView(); saveCam(); });
  const closeBtn = iconBtn('✕', 'Xóa khối', () => mutate(() => {
    app.solids = app.solids.filter((x) => x.id !== s.id);
    view.dispose(); el.remove(); solidViews.delete(s.id);
  }));
  const tools = solidTools(s, view, bar);
  bar.append(grip, title, ...tools.chips, resetBtn, closeBtn, tools.panel);

  function refresh() {
    title.textContent = solidTitle(view.state.kind, view.state.labels);
    tools.refresh();
  }
  refresh();
  el.addEventListener('pointerdown', (e) => {
    if (cardRevealTap(s, e)) return; // NV-3: chế độ "Hiện đối tượng ẩn" — chạm khối mờ để hiện lại
    el.style.zIndex = ++app.z;
    // K-06 (R4): luôn gắn class `selected` (khối vừa dựng đã là app.selected nhưng chưa có class → thanh Khai triển mờ/không bấm được)
    if (!selectCard(s)) cardClasses(s, el);
    tools.fit();
  }, true);
  solidViews.set(s.id, { el, view, refresh, obj: s, bar, tools });
  el.classList.toggle('selected', app.selected === s.id); // K-06: khối vừa dựng (addSolid đặt app.selected trước) có class ngay
  cardClasses(s, el);
}

// Thanh của khối 3D (Prompt 15): Khai triển, Kích thước & công thức, Phép quay (trụ, nón, nón cụt, cầu).
// Khai triển / phép quay chỉ đổi cách hiện (không lưu); đổi kích thước đi qua mutate (hoàn tác được, tự lưu state.dims).
function solidTools(s, view, bar) {
  const chip = (text, title, onClick) => {
    const b = document.createElement('button');
    b.className = 'chip s3-chip';
    b.textContent = text;
    b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };
  const panel = Object.assign(document.createElement('div'), { className: 's3-panel' });
  const modeBox = Object.assign(document.createElement('div'), { className: 's3-sec' });
  const dimsBox = Object.assign(document.createElement('div'), { className: 's3-sec s3-dims' });
  panel.append(modeBox, dimsBox);
  let dimsOpen = false;
  const shape = () => ({ base: view.state.base, apex_over: view.state.apex_over, labels: view.state.labels });

  const netBtn = chip('Khai triển', 'Mở khối ra thành hình khai triển (lưới) và gập lại', () => {
    if (view.mode === 'net') { view.setMode('solid'); render(); return; }
    if (!canUnfold(view.state.kind)) { toast('Mặt cầu không khai triển được thành hình phẳng ạ'); return; }
    view.setMode('net');
    render();
    view.play('unfold');
    syncPlay();
  });
  const revBtn = chip('Phép quay', 'Tạo khối bằng cách quay một hình phẳng quanh trục', () => {
    view.setMode(view.mode === 'rev' ? 'solid' : 'rev');
    render();
  });
  const dimsBtn = chip('Kích thước & công thức', 'Nhập kích thước, xem diện tích và thể tích theo công thức SGK', () => {
    dimsOpen = !dimsOpen;
    render();
  });

  let range, out, playBtn;
  function syncPlay() {
    if (!playBtn) return;
    const on = view.anim != null;
    if (view.mode === 'net') playBtn.textContent = on ? '❚❚ Dừng' : view.unfold > 0.5 ? '▶ Gập lại' : '▶ Mở ra';
    else playBtn.textContent = on ? '❚❚ Dừng' : '▶ Quay';
  }
  function showValue() {
    if (!range) return;
    if (view.mode === 'net') { range.value = Math.round(view.unfold * 100); out.textContent = `${range.value}%`; }
    else { range.value = Math.round(view.revAngle); out.textContent = `${range.value}°`; }
  }
  view.onAnim = (key, v, done) => { showValue(); if (done) syncPlay(); };

  function renderMode() {
    modeBox.replaceChildren();
    range = out = playBtn = null;
    if (view.mode === 'solid') { modeBox.hidden = true; return; }
    modeBox.hidden = false;
    const net = view.mode === 'net';
    const row = Object.assign(document.createElement('div'), { className: 's3-row' });
    playBtn = Object.assign(document.createElement('button'), { className: 's3-btn pri' });
    playBtn.addEventListener('click', () => { view.play(net ? 'unfold' : 'revAngle'); syncPlay(); });
    range = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: net ? 100 : 360, step: 1 });
    range.setAttribute('aria-label', net ? 'Độ mở khai triển' : 'Góc quay');
    range.addEventListener('input', () => {
      view.anim = null;
      if (net) view.setUnfold(range.value / 100); else view.setRevAngle(+range.value);
      showValue(); syncPlay();
    });
    out = Object.assign(document.createElement('output'), { className: 's3-out' });
    const name = Object.assign(document.createElement('span'), { className: 's3-lbl', textContent: net ? 'Gập' : 'Góc' });
    const end = Object.assign(document.createElement('span'), { className: 's3-lbl', textContent: net ? 'Mở' : '' });
    row.append(playBtn, name, range, end, out);
    modeBox.append(row);
    // Prompt 24: ghi khai triển / phép quay (chạy lại từ đầu) thành GIF / video.
    const rec = Object.assign(document.createElement('div'), { className: 's3-row' });
    for (const [kind, text, title] of [['gif', 'GIF', 'Ghi hoạt cảnh từ đầu thành ảnh động GIF (tối đa 30 giây)'],
      ['video', 'Video', 'Ghi hoạt cảnh từ đầu thành video WebM (tối đa 30 giây)']]) {
      const b = Object.assign(document.createElement('button'), { className: 's3-btn', textContent: text, title, disabled: isRecording() });
      b.addEventListener('click', () => recordSolid(kind, s, view, net, () => { if (view.mode === (net ? 'net' : 'rev')) renderMode(); }));
      rec.append(b);
    }
    modeBox.append(rec);
    if (!net) {
      modeBox.append(Object.assign(document.createElement('div'), { className: 's3-cap', textContent: revCaption(view.state.kind, view.state.labels) }));
    }
    showValue();
    syncPlay();
  }

  function renderDims() {
    dimsBox.replaceChildren();
    dimsBox.hidden = !dimsOpen;
    if (!dimsOpen) return;
    const { kind, labels } = view.state;
    const cur = solidDims(kind, view.state.dims, shape());
    const grid = Object.assign(document.createElement('div'), { className: 's3-fields' });
    const inputs = dimFields(kind, shape(), labels).map((f) => {
      const lab = Object.assign(document.createElement('label'), { className: 's3-field' });
      const inp = Object.assign(document.createElement('input'), { type: 'text', inputMode: 'decimal', value: fmtVN(cur[f.key], 3) });
      inp.dataset.key = f.key;
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } });
      lab.append(Object.assign(document.createElement('span'), { textContent: f.label }), inp, Object.assign(document.createElement('em'), { textContent: 'cm' }));
      grid.append(lab);
      return inp;
    });
    const err = Object.assign(document.createElement('div'), { className: 's3-err' });
    const ok = Object.assign(document.createElement('button'), { className: 's3-btn pri', textContent: 'Đổi kích thước' });
    ok.addEventListener('click', apply);
    const list = Object.assign(document.createElement('div'), { className: 's3-formulas' });
    for (const f of solidFormulas(kind, cur, shape(), labels)) {
      const line = Object.assign(document.createElement('div'), { className: 's3-f' });
      const tex = document.createElement('span');
      if (window.katex) {
        // S4-13: chữ Việt (ổ, ử…) KaTeX không có số đo → tách ra thành chữ thường, phần còn lại vẫn là công thức.
        try {
          for (const part of splitVietText(f.tex)) {
            const el = document.createElement('span');
            if (part.text !== undefined) { el.className = 's3-ftext'; el.textContent = part.text; } else window.katex.render(part.tex, el, { throwOnError: true, strict: false });
            tex.append(el);
          }
        } catch { tex.textContent = f.tex; }
      } else tex.textContent = f.tex;
      line.append(Object.assign(document.createElement('small'), { textContent: f.name }), tex);
      list.append(line);
    }
    const btns = Object.assign(document.createElement('div'), { className: 's3-row' });
    btns.append(ok);
    dimsBox.append(grid, btns, err, list);
    // G-12 (R4): kích thước đã lưu (bảng cũ / AI tạo) không hợp lệ → nói rõ đang dùng kích thước mặc định
    const bad = dimsError(kind, view.state.dims, shape());
    if (bad) err.textContent = `Kích thước đã lưu không hợp lệ (${bad}) — đang hiện kích thước mặc định, thầy cô nhập lại rồi bấm "Đổi kích thước"`;

    function apply() {
      const raw = Object.fromEntries(inputs.map((i) => [i.dataset.key, i.value]));
      const res = normDims(kind, raw, shape(), labels);
      if (res.error) { err.textContent = res.error; return; }
      const same = Object.keys(res.dims).every((k) => Math.abs(res.dims[k] - cur[k]) < 1e-9);
      if (same && view.state.dims) { err.textContent = ''; return; }
      mutate(() => {
        s.state = { ...view.getState(), dims: res.dims };
        view.set(s.state);
      });
      renderDims();
    }
  }

  function render() {
    const { kind } = view.state;
    revBtn.hidden = !REVOLVABLE.includes(kind);
    netBtn.classList.toggle('active', view.mode === 'net');
    revBtn.classList.toggle('active', view.mode === 'rev');
    dimsBtn.classList.toggle('active', dimsOpen);
    renderMode();
    renderDims();
    panel.hidden = view.mode === 'solid' && !dimsOpen;
    fit();
  }
  // Thanh nổi canh giữa dưới khối: khối sát mép màn hình thì đẩy thanh vào trong cho khỏi tràn ra ngoài.
  function fit() {
    requestAnimationFrame(() => {
      bar.style.marginLeft = '';
      const r = bar.getBoundingClientRect(), vw = document.documentElement.clientWidth;
      if (!r.width) return;
      const shift = r.right > vw - 8 ? vw - 8 - r.right : r.left < 8 ? 8 - r.left : 0;
      if (shift) bar.style.marginLeft = `${shift}px`;
      // S4-5: bảng "Kích thước & công thức" không tràn xuống dưới thanh đáy: dưới khối không đủ chỗ thì đưa thanh lên TRÊN
      // khối (nếu trên rộng hơn), rồi giới hạn chiều cao theo chỗ còn lại — cuộn bên trong bảng.
      panel.style.maxHeight = '';
      bar.style.marginBottom = ''; bar.style.marginTop = '';
      bar.classList.remove('above');
      // K-06 (R4): đỉnh thanh không chui dưới thanh tiêu đề (top ≥ đáy header + 8, tối thiểu 56 px)
      const topLim = Math.max(56, (document.querySelector('header.toolbar')?.getBoundingClientRect().bottom || 48) + 8);
      if (!panel.hidden) {
        const lim = window.innerHeight - 96; // trên thanh đáy (dock), dưới thanh công cụ
        const pr = panel.getBoundingClientRect();
        if (pr.height && pr.bottom > lim) {
          const below = lim - pr.top;
          const br = bar.getBoundingClientRect(), card = bar.parentElement.getBoundingClientRect();
          const above = card.top - 6 - topLim - (br.height - pr.height);
          if (above > below) {
            bar.classList.add('above');
            const over = topLim - bar.getBoundingClientRect().top;
            if (over > 0) panel.style.maxHeight = `${Math.max(120, Math.floor(pr.height - over))}px`;
          } else panel.style.maxHeight = `${Math.max(120, Math.floor(below))}px`;
        }
      }
      // Thanh vẫn ló lên trên thanh tiêu đề (khối sát mép trên) → kéo thanh xuống, đè lên phần trên của khối.
      const t = bar.getBoundingClientRect().top;
      if (t < topLim) {
        if (bar.classList.contains('above')) bar.style.marginBottom = `${Math.floor(t - topLim)}px`;
        else bar.style.marginTop = `${Math.ceil(topLim - t)}px`;
      }
    });
  }
  render();
  return { chips: [netBtn, dimsBtn, revBtn], panel, refresh: render, fit };
}

// Dựng từng thẻ, thẻ nào lỗi (dữ liệu cũ/hỏng) thì bỏ qua và báo — dữ liệu vẫn được giữ trong bảng.
function mountAll(items, mount, what) {
  let failed = 0;
  for (const it of items) {
    try { mount(it); } catch (err) { failed++; console.error(`Không mở được ${what}`, it, err); }
  }
  if (failed) toast(`⚠ Có ${failed} ${what} mình chưa mở được (dữ liệu cũ hoặc bị lỗi), nhưng vẫn giữ nguyên trong bảng nhé`, { error: true });
}

const clampX = (x, w) => Math.max(60 - w, Math.min(W - 60, x));
const clampY = (y) => Math.max(0, Math.min(boardBottom() - 60, y));

function dragHandle(handle, start, apply) {
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const s0 = start(), p0 = { x: e.clientX, y: e.clientY };
    let moved = false;
    handle.setPointerCapture(e.pointerId);
    const move = (ev) => {
      if (!moved) { app.undo.push(snapshot()); app.redo = []; moved = true; }
      apply(s0.x + ev.clientX - p0.x, s0.y + ev.clientY - p0.y);
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      handle.removeEventListener('lostpointercapture', up);
      if (moved) { scheduleSave(); renderOverlays(); }
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up, { once: true });
    handle.addEventListener('lostpointercapture', up, { once: true });
  });
}

function iconBtn(text, title, onClick) {
  const b = document.createElement('button');
  b.className = 'icon-btn';
  b.textContent = text;
  b.title = title;
  b.setAttribute('aria-label', title);
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

// ======================= Thí nghiệm mô phỏng (AI viết mã HTML/JS, chạy trong iframe sandbox) =======================
// Mã HTML để riêng (không nằm trong app.sims) để hoàn tác/so sánh trạng thái không phải chép đi chép lại hàng chục KB.
const simViews = new Map(); // sim id → { el, view: {dispose}, obj, render }
const simHtml = new Map(); // sim id → mã HTML
const simState = new Map(); // sim id → { status: 'loading' | 'error', started, error, req, base }
// Lớp bảo vệ thứ hai (ngoài sandbox không có allow-same-origin): mã AI không gọi được mạng, không gửi form, không nhúng gì từ ngoài.
const SIM_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'">`;
// Chụp vùng vẽ lớn nhất (nền trắng) khi trang chính hỏi — để AI "nhìn" lại hình mình vẽ và tự sửa lỗi hiển thị.
const SIM_SNAP = `<script>addEventListener('message',function(e){var d=e.data;if(!d||d.type!=='bv-snap')return;
var cs=[].slice.call(document.querySelectorAll('canvas')).sort(function(a,b){return b.width*b.height-a.width*a.height});var u='';
try{var c=cs[0];if(c&&c.width>50){var k=Math.min(1,1100/c.width),t=document.createElement('canvas');t.width=c.width*k;t.height=c.height*k;
var g=t.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,t.width,t.height);g.drawImage(c,0,0,t.width,t.height);u=t.toDataURL('image/jpeg',.85);}}catch(x){}
parent.postMessage({type:'bv-snap',id:d.id,url:u},'*');});</script>`;
// Chỉ giữ phần trang HTML (thí nghiệm cũ có thể dính câu nói thêm / rào ``` của AI trước mã).
function cleanSimHtml(html) {
  const low = html.toLowerCase();
  const starts = [low.indexOf('<!doctype'), low.indexOf('<html')].filter((i) => i >= 0);
  const start = starts.length ? Math.min(...starts) : Math.max(low.indexOf('<'), 0);
  const end = low.lastIndexOf('</html>');
  return end > start ? html.slice(start, end + 7) : html.slice(start).replaceAll('```', '');
}
function simDoc(html) {
  const head = /<head[^>]*>/i.exec(html);
  const script = html.search(/<script/i);
  if (head && (script < 0 || head.index < script)) {
    const at = head.index + head[0].length;
    return html.slice(0, at) + SIM_CSP + SIM_SNAP + html.slice(at);
  }
  return SIM_CSP + SIM_SNAP + html; // không có <head> (hoặc script đứng trước) → đặt CSP lên đầu để chặn trước mọi script
}

function addSim(req) {
  // Thí nghiệm cần chỗ cho cả hình lẫn bảng điều khiển: mặc định lớn, nhỏ nhất 520×420.
  const w = Math.max(520, Math.min(860, W - 200)), h = Math.max(420, Math.min(620, H - 150));
  const spot = freeSpot(w, h, figurePrefer());
  const s = { id: uid('sim'), title: req.title, spec: req.spec, x: spot.x, y: spot.y, w, h, createdAt: Date.now() };
  app.sims.push(s);
  app.selected = s.id;
  mountSim(s);
  sparkle({ minX: s.x, minY: s.y, w: s.w, h: s.h });
  return s;
}

function mountSim(s) {
  const el = document.createElement('div');
  el.className = 'solid sim';
  if (W > 0) { s.x = Math.max(W > 600 ? 76 : 0, Math.min(s.x, W - s.w)); s.y = Math.max(0, Math.min(s.y, boardBottom() - 120)); }
  const place = () => Object.assign(el.style, { left: `${s.x}px`, top: `${s.y}px`, width: `${s.w}px`, height: `${s.h}px` });
  place();
  el.style.zIndex = ++app.z;
  const head = Object.assign(document.createElement('div'), { className: 'sim-head' });
  const body = Object.assign(document.createElement('div'), { className: 'sim-body' });
  const resize = Object.assign(document.createElement('div'), { className: 'resize', title: 'Kéo để đổi kích thước' });
  el.append(head, body, resize);
  overlays.before(el);

  const grip = iconBtn('⠿', 'Kéo để di chuyển');
  grip.classList.add('grip');
  dragHandle(grip, () => ({ x: s.x, y: s.y }), (x, y) => { const dx = clampX(x, s.w) - s.x, dy = clampY(y) - s.y; s.x += dx; s.y += dy; place(); moveCardGroup(s, dx, dy); });
  dragHandle(resize, () => ({ x: s.w, y: s.h }), (w, h) => { s.w = Math.max(320, w); s.h = Math.max(240, h); place(); });
  const title = Object.assign(document.createElement('span'), { className: 'title' });
  const rerun = iconBtn('↻', 'Chạy lại từ đầu', () => render(true));
  const max = iconBtn('⤢', 'Phóng to / thu nhỏ', () => {
    const on = el.classList.toggle('sim-max');
    max.textContent = on ? '⤡' : '⤢';
    // Thẻ nằm trong lớp bảng nên không nổi được lên thanh công cụ → ẩn thanh công cụ khi đang phóng to.
    document.body.classList.toggle('sim-maxed', !!document.querySelector('.sim-max'));
  });
  const close = iconBtn('✕', 'Xóa thí nghiệm', () => mutate(() => {
    app.sims = app.sims.filter((x) => x.id !== s.id);
    dispose(); el.remove(); simViews.delete(s.id);
  }));
  head.append(grip, Object.assign(document.createElement('span'), { className: 'sim-tag', textContent: 'Thí nghiệm' }), title, rerun, max, close);

  let timer = null, frame = null;
  function dispose() {
    clearInterval(timer); timer = null;
    el.classList.remove('sim-max');
    document.body.classList.toggle('sim-maxed', !!document.querySelector('.sim-max'));
  }
  function render(force = false) {
    title.textContent = s.title;
    const st = simState.get(s.id);
    const html = simHtml.get(s.id);
    rerun.hidden = !html;
    clearInterval(timer); timer = null;
    // Iframe đang chạy giữ nguyên (không nạp lại làm mất thông số vừa chỉnh), trừ khi bấm ↻ hoặc mã đổi.
    if (html && (force || !frame || frame.dataset.src !== html)) {
      frame = Object.assign(document.createElement('iframe'), { title: s.title });
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.setAttribute('referrerpolicy', 'no-referrer');
      frame.dataset.src = html;
      frame.srcdoc = simDoc(html);
      body.textContent = '';
      body.appendChild(frame);
    } else if (!html) {
      frame = null;
      body.textContent = '';
    }
    body.querySelector('.sim-cover')?.remove();
    if (!st && html) return;
    if (st?.status === 'reviewing' && html) {
      // Thí nghiệm vẫn dùng được; chỉ một nhãn nhỏ báo đang soát lại
      body.appendChild(Object.assign(document.createElement('div'), { className: 'sim-cover sim-badge', textContent: 'Thầy Bút đang soát lại hình…' }));
      return;
    }
    const cover = Object.assign(document.createElement('div'), { className: `sim-cover${html ? ' over' : ''}` });
    if (st?.status === 'loading') {
      cover.innerHTML = `<span class="face face-xl sim-face">${FACE_SVG}</span><b></b><small></small><span class="sim-bar"><i></i></span>`;
      cover.querySelector('b').textContent = html ? 'Thầy Bút đang sửa thí nghiệm…' : 'Thầy Bút đang chuẩn bị thí nghiệm…';
      const tick = () => { cover.querySelector('small').textContent = `${Math.round((Date.now() - st.started) / 1000)} giây (thường mất khoảng 20–40 giây)`; };
      tick();
      timer = setInterval(tick, 1000);
    } else {
      const msg = st?.status === 'error' ? `⚠ ${st.error}` : 'Thí nghiệm chưa dựng xong, thầy cô bấm thử lại giúp mình nhé';
      cover.append(Object.assign(document.createElement('b'), { textContent: msg }));
      const again = Object.assign(document.createElement('button'), { className: 'sim-retry', type: 'button', textContent: 'Thử lại' });
      again.addEventListener('click', () => runSim(s, st?.req || { title: s.title, spec: s.spec }, st?.base));
      cover.append(again);
      if (html) {
        const keep = Object.assign(document.createElement('button'), { className: 'sim-retry ghost', type: 'button', textContent: 'Giữ bản cũ' });
        keep.addEventListener('click', () => { simState.delete(s.id); render(); });
        cover.append(keep);
      }
    }
    body.appendChild(cover);
  }
  render();
  el.addEventListener('pointerdown', (e) => { if (!cardRevealTap(s, e)) selectSim(s, el); }, true);
  simViews.set(s.id, { el, view: { dispose }, obj: s, render, head });
  cardClasses(s, el); // NV-3 / K-06: class chọn, ẩn ngay khi dựng thẻ
}
function selectSim(s, el) {
  el.style.zIndex = ++app.z;
  if (!selectCard(s)) cardClasses(s, el); // NV-3: thí nghiệm trong nhóm → chọn cả nhóm
}
// Bấm vào bên trong iframe không phát pointerdown ra trang chính → bắt lúc trang mất focus sang iframe đó.
window.addEventListener('blur', () => setTimeout(() => {
  const f = document.activeElement;
  if (f?.tagName !== 'IFRAME') return;
  const entry = [...simViews.values()].find((v) => v.el.contains(f));
  if (entry) selectSim(entry.obj, entry.el);
}));

// A3 – tự sửa lỗi JS: thí nghiệm có khung (sim_kit) báo lỗi bằng postMessage bv-error. Chỉ với bản AI VỪA viết (trong
// ~3 s đầu) mới tự gửi lại một lần cho AI sửa; thí nghiệm nạp từ bảng đã lưu thì không gọi AI (khung tự hiện dòng báo lỗi).
const simFresh = new Map(); // sim id → { html, at, req, err, fixed }
const SIM_ERR_WINDOW = 3000;
window.addEventListener('message', (e) => {
  if (e.data?.type === 'bv-video') { saveSimVideo(e); return; }
  if (e.data?.type !== 'bv-error') return;
  for (const [id, v] of simViews) {
    if (v.el.querySelector('iframe')?.contentWindow !== e.source) continue; // đúng iframe của thẻ đó
    const f = simFresh.get(id);
    if (f && !f.err && f.html === simHtml.get(id) && Date.now() - f.at <= SIM_ERR_WINDOW + 800) {
      f.err = { message: String(e.data.message || '').slice(0, 400), line: Number(e.data.line) || 0 };
    }
    return;
  }
});

// Nút "⏺ Ghi video" của khung thí nghiệm: iframe sandbox không tải tệp được (không cấp allow-downloads) → gửi Blob lên đây,
// trang chính lưu tệp .webm (.mp4 nếu trình duyệt chỉ ghi được mp4) đặt theo tên thí nghiệm.
function saveSimVideo(e) {
  const entry = [...simViews.values()].find((v) => v.el.querySelector('iframe')?.contentWindow === e.source);
  const blob = e.data.blob;
  if (!entry || !(blob instanceof Blob) || !blob.size || !/^video\//.test(blob.type || 'video/webm')) return;
  const ext = /mp4/.test(blob.type) ? 'mp4' : 'webm';
  const name = (entry.obj.title || 'thi-nghiem').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'thi-nghiem';
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: `${name}.${ext}` });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast(`✦ Đã lưu video “${name}.${ext}” (${(blob.size / 1048576).toFixed(1).replace('.', ',')} MB)`);
}

// Gọi AI viết (hoặc sửa) mã thí nghiệm; thẻ hiện tiến trình trong lúc chờ. req.lib: bài trong thư viện có sẵn → máy chủ
// trả trang ngay (không gọi AI), không cần tự soát.
async function runSim(s, req, base) {
  simState.set(s.id, { status: 'loading', started: Date.now(), req, base });
  simFresh.delete(s.id);
  simViews.get(s.id)?.render();
  try {
    const lib = !base && req.lib ? { lib: req.lib } : {};
    const data = await api('/api/ai/simulate', { title: req.title, spec: req.spec, ...lib, ...(base ? { base_html: base } : {}) });
    simHtml.set(s.id, data.html);
    if (data.title) s.title = data.title;
    s.spec = req.spec;
    simState.delete(s.id);
    scheduleSave();
    const ready = data.model === 'library';
    toast(base ? `✦ Mình sửa xong thí nghiệm “${s.title}” rồi ạ!` : `✦ Thí nghiệm “${s.title}” ${ready ? 'có sẵn đây ạ' : 'xong rồi'}! Thầy cô kéo thử các thanh trượt xem nhé`);
    setMood('happy', 1600);
    if (!ready) {
      simFresh.set(s.id, { html: data.html, at: Date.now(), req, err: null, fixed: false });
      reviewSim(s, req);
    }
    return true;
  } catch (err) {
    simState.set(s.id, { status: 'error', error: err.message, req, base });
    setMood('sad', 1800);
    return false;
  } finally {
    simViews.get(s.id)?.render();
  }
}
// Hỏi iframe ảnh chụp vùng vẽ (trả '' nếu không có canvas hoặc quá 3 giây).
function snapSim(id) {
  const frame = simViews.get(id)?.el.querySelector('iframe');
  if (!frame?.contentWindow) return Promise.resolve('');
  const nonce = uid('snap');
  return new Promise((resolve) => {
    const done = (url) => { window.removeEventListener('message', onMsg); clearTimeout(t); resolve(url || ''); };
    const onMsg = (e) => { if (e.source === frame.contentWindow && e.data?.type === 'bv-snap' && e.data.id === nonce) done(e.data.url); };
    const t = setTimeout(() => done(''), 3000);
    window.addEventListener('message', onMsg);
    frame.contentWindow.postMessage({ type: 'bv-snap', id: nonce }, '*');
  });
}
// Bản AI vừa viết bị lỗi JS trong ~3 s đầu: gửi một lần mã + lỗi cho AI sửa (máy chủ vá phần riêng). Trả true nếu đã thay bản sửa.
async function fixSimError(s, req, f) {
  const base = f.html;
  simState.set(s.id, { status: 'reviewing', req });
  simViews.get(s.id)?.render();
  try {
    const data = await api('/api/ai/simulate', { title: s.title, spec: req.spec, base_html: base, js_error: f.err });
    if (!data.html || simHtml.get(s.id) !== base) return false;
    simHtml.set(s.id, data.html);
    scheduleSave();
    simFresh.set(s.id, { html: data.html, at: Date.now(), req, err: null, fixed: true });
    toast('✦ Thí nghiệm vừa bị lỗi khi chạy, mình đã sửa lại rồi ạ');
    return true;
  } catch { return false; } finally {
    if (simState.get(s.id)?.status === 'reviewing') simState.delete(s.id);
    simViews.get(s.id)?.render();
  }
}
// Tự soát một vòng: chụp hình đang chạy → AI nhìn ảnh tìm lỗi hiển thị → có lỗi thì thay bằng bản đã sửa. Lỗi gì cũng giữ bản đầu.
// Bản vừa viết có lỗi JS: sửa lỗi trước (một lần), hết lỗi rồi mới soát ảnh.
async function reviewSim(s, req) {
  await new Promise((r) => setTimeout(r, 2500)); // chờ thí nghiệm vẽ xong khung hình đầu (cũng là lúc lỗi JS sớm đã báo)
  const f = simFresh.get(s.id);
  if (f && f.html === simHtml.get(s.id)) {
    if (!f.err) await new Promise((r) => setTimeout(r, Math.max(0, f.at + SIM_ERR_WINDOW - Date.now())));
    if (f.err) {
      if (f.fixed || simState.has(s.id)) return; // đã sửa một lần mà vẫn lỗi: để dòng báo lỗi, không soát ảnh
      if (await fixSimError(s, req, f)) reviewSim(s, req);
      return;
    }
  }
  const base = simHtml.get(s.id);
  const url = base && await snapSim(s.id);
  if (!url || url.length < 3000 || simState.has(s.id)) return;
  simState.set(s.id, { status: 'reviewing', req });
  simViews.get(s.id)?.render();
  try {
    const data = await api('/api/ai/simulate', { title: s.title, spec: req.spec, base_html: base, review_image: url });
    if (data.html && simHtml.get(s.id) === base) { // giáo viên chưa yêu cầu sửa gì khác trong lúc chờ
      simHtml.set(s.id, data.html);
      scheduleSave();
      toast('✦ Mình vừa soát lại và chỉnh hình thí nghiệm cho gọn gàng hơn rồi ạ');
      // Bản sửa sau soát ảnh cũng là một lần AI viết: lỗi JS trong ~3 s đầu thì tự sửa một lần (không soát ảnh lại).
      const f = { html: data.html, at: Date.now(), req, err: null, fixed: false };
      simFresh.set(s.id, f);
      setTimeout(() => { if (f.err && simFresh.get(s.id) === f && f.html === simHtml.get(s.id) && !simState.has(s.id)) fixSimError(s, req, f); },
        SIM_ERR_WINDOW + 300);
    }
  } catch { /* giữ bản đầu */ } finally {
    if (simState.get(s.id)?.status === 'reviewing') simState.delete(s.id);
    simViews.get(s.id)?.render();
  }
}
// Yêu cầu từ trợ giảng: sửa thí nghiệm đang chọn (hoặc mới nhất), hoặc dựng thẻ mới.
function startSim(req) {
  const target = req.edit && (app.sims.find((x) => x.id === app.selected) || app.sims[app.sims.length - 1]);
  const base = target && simHtml.get(target.id);
  if (target && base) { runSim(target, req, base); return 'edit'; }
  let s;
  mutate(() => { s = addSim(req); });
  runSim(s, req);
  return 'new';
}
// Menu Chèn hình → "Thí nghiệm có sẵn…": danh mục lấy từ máy chủ (GET, không tốn AI).
function openSimLibrary() {
  openSimLibDialog({
    load: async () => {
      let res;
      try { res = await fetch('/api/ai/sim_lib', { headers: { Accept: 'application/json' } }); } catch { throw new Error('Mình chưa kết nối được máy chủ, thầy cô thử lại nhé'); }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || `lỗi ${res.status}`);
      return data.items || [];
    },
    onPick: (it) => startSim({ title: it.title, spec: it.can || it.title, lib: it.id, edit: false }),
  });
}

// ======================= Ảnh chèn vào bảng (dán Ctrl+V, kéo thả, nút Chèn ảnh) =======================
// Ảnh vẽ thẳng lên canvas dưới lớp mực để viết/vẽ đè lên được. Dữ liệu ảnh (data URL) để riêng theo "asset"
// để hoàn tác không phải chép lại cả ảnh mỗi bước; khi lưu chỉ gửi ảnh còn được dùng.
const imageData = new Map(); // asset id → data URL
const imageEls = new Map(); // asset id → HTMLImageElement đã giải mã
const MAX_IMG_SIDE = 1600; // đủ nét khi chiếu, giữ bảng nhẹ (giới hạn lưu 8 MB)

function imageEl(asset) {
  let el = imageEls.get(asset);
  if (!el && imageData.has(asset)) {
    el = new Image();
    el.onload = () => draw();
    el.src = imageData.get(asset);
    imageEls.set(asset, el);
  }
  return el;
}
function drawImageObj(o, sel) {
  const el = imageEl(o.asset);
  if (el?.complete && el.naturalWidth) ctx.drawImage(el, o.x, o.y, o.w, o.h);
  else { ctx.fillStyle = 'rgba(120,130,150,.15)'; ctx.fillRect(o.x, o.y, o.w, o.h); }
  if (sel || app.selection.includes(o.id)) {
    ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#4c8dff';
    ctx.strokeRect(o.x - 3, o.y - 3, o.w + 6, o.h + 6);
  }
}
const usedAssets = () => Object.fromEntries(app.objects.filter((o) => o.type === 'image' && imageData.has(o.asset)).map((o) => [o.asset, imageData.get(o.asset)]));

// Ảnh đang chọn (công cụ Chọn): kéo góc để đổi cỡ (giữ tỉ lệ), nút xóa.
function imageBars(o) {
  const bar = floatbar(o.x + o.w / 2, o.y + o.h + 10, [objBox(o)]);
  bar.append(
    Object.assign(document.createElement('span'), { className: 'title', textContent: 'Ảnh' }),
    iconBtn('↺', 'Về cỡ vừa màn hình', () => mutate(() => { Object.assign(o, fitSize(o.w, o.h)); })),
    iconBtn('✕', 'Xóa ảnh', () => mutate(() => removeObject(o.id))),
  );
  const handle = Object.assign(document.createElement('div'), { className: 'img-resize', title: 'Kéo để đổi kích thước' });
  const place = () => Object.assign(handle.style, { left: `${o.x + o.w - 9}px`, top: `${o.y + o.h - 9}px` });
  place();
  const ratio = o.h / o.w;
  dragHandle(handle, () => ({ x: o.w, y: o.h }), (w, h) => {
    o.w = Math.max(40, Math.max(w, h / ratio));
    o.h = o.w * ratio;
    place();
    bar.style.visibility = 'hidden';
    draw();
  });
  overlays.appendChild(handle);
}
// Cỡ hiển thị: vừa trong ~60% vùng bảng, không phóng to quá cỡ thật.
function fitSize(w, h) {
  // Bảng chưa đo được kích thước (tab ẩn lúc dán ảnh) → W/H = 0 làm ảnh thành 0×0, vô hình: lấy cỡ tối thiểu.
  const k = Math.min(1, (Math.max(W, 800) * 0.6) / w, (Math.max(H, 500) * 0.6) / h);
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

async function decodeImage(file) {
  try {
    return await createImageBitmap(file);
  } catch {
    // SVG và vài định dạng createImageBitmap không đọc được → đi đường <img>.
    const url = URL.createObjectURL(file);
    try {
      const el = new Image();
      el.src = url;
      await el.decode();
      return el;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}
// Thu nhỏ về tối đa MAX_IMG_SIDE; ảnh chụp màn hình (PNG) giữ PNG cho chữ sắc nét nếu không quá nặng, còn lại JPEG nền trắng.
async function fileToImage(file) {
  const src = await decodeImage(file);
  const sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight;
  if (!sw || !sh) throw new Error('ảnh rỗng');
  const k = Math.min(1, MAX_IMG_SIDE / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d');
  let url = '';
  if (/png|gif|svg|webp/.test(file.type)) {
    g.drawImage(src, 0, 0, w, h);
    url = c.toDataURL('image/png');
  }
  if (!url || url.length > 1_200_000) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    g.drawImage(src, 0, 0, w, h);
    url = c.toDataURL('image/jpeg', 0.88);
  }
  src.close?.();
  return { url, w, h };
}

async function insertImages(fileList, at) {
  const files = [...fileList].filter((f) => f.type.startsWith('image/'));
  if (!files.length) { toast('Mình chỉ chèn được ảnh thôi ạ (PNG, JPG, GIF, WebP, SVG)', { error: true }); return; }
  const added = [];
  for (const [i, f] of files.entries()) {
    let r;
    try { r = await fileToImage(f); } catch { toast(`⚠ Mình không mở được ảnh ${f.name || 'này'}`, { error: true }); continue; }
    const { w, h } = fitSize(r.w, r.h);
    const pos = at ? { x: at.x - w / 2 + i * 28, y: at.y - h / 2 + i * 28 } : freeSpot(w, h);
    const asset = uid('img');
    imageData.set(asset, r.url);
    added.push({ id: uid('im'), type: 'image', asset, x: Math.max(0, Math.min(W - 60, pos.x)), y: Math.max(VY(), Math.min(VY() + H - 60, pos.y)), w, h });
  }
  if (!added.length) return;
  mutate(() => { app.objects.push(...added); });
  setTool('select');
  app.selected = added[added.length - 1].id;
  draw(); renderOverlays();
  for (const o of added) { sparkle(objBox(o)); ocrImage(o); }
  const total = Object.values(usedAssets()).reduce((n, u) => n + u.length, 0);
  toast(total > 6_000_000
    ? '⚠ Bảng đã khá nhiều ảnh nặng, có thể sắp không lưu được nữa (tối đa 8 MB). Thầy cô xóa bớt ảnh giúp mình nhé'
    : `✓ ${added.length > 1 ? `${added.length} ảnh` : 'Ảnh'} vào bảng rồi! Thầy cô kéo để di chuyển, kéo góc để đổi cỡ, chọn bút để viết lên ảnh nhé`,
  { error: total > 6_000_000 });
}

// Thầy Bút (model trò chuyện) không nhìn được ảnh: đọc chữ trong ảnh một lần ngay khi chèn (model nhìn ảnh), lưu vào o.ocr
// để mô tả bảng gửi kèm câu hỏi có luôn đề bài trong ảnh ("vẽ hình bài 6", "giải bài trên bảng").
const ocrJobs = new Map(); // id ảnh → Promise
function ocrImage(o) {
  if (!BOARD.ai_enabled || typeof o.ocr === 'string' || !imageData.has(o.asset)) return Promise.resolve();
  if (ocrJobs.has(o.id)) return ocrJobs.get(o.id);
  const job = (async () => {
    o.ocr = await ocrElement(imageEl(o.asset), o.w, o.h);
    scheduleSave();
  })().catch((err) => console.warn('Không đọc được ảnh', err)).finally(() => ocrJobs.delete(o.id));
  ocrJobs.set(o.id, job);
  return job;
}
// Đọc nội dung một ảnh (phần tử <img>): co về tối đa 1600 px, nền trắng, gửi model nhìn ảnh. Trả chữ + mô tả hình (nếu có).
async function ocrElement(el, w0 = 1, h0 = 1) {
  if (!el.complete) await new Promise((ok) => { el.addEventListener('load', ok, { once: true }); el.addEventListener('error', ok, { once: true }); });
  const k = Math.min(1, 1600 / Math.max(el.naturalWidth || 1, el.naturalHeight || 1));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round((el.naturalWidth || w0) * k));
  c.height = Math.max(1, Math.round((el.naturalHeight || h0) * k));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(el, 0, 0, c.width, c.height);
  const res = await api('/api/ai/ocr', { image: c.toDataURL('image/jpeg', 0.9) });
  return [res.text, res.figure && `(Hình vẽ trong ảnh: ${res.figure})`].filter(Boolean).join('\n');
}

// Chữ viết tay chưa Nắn (nét phấn thô) không có trong mô tả bảng → Thầy Bút "không đọc được bảng" (giáo viên dùng thử báo: viết 4 phép tính,
// nhờ kiểm tra thì bảo bảng chưa có phép tính). Trước khi hỏi: chụp các nét viết quanh vùng đang xem, nhờ model nhìn ảnh chép lại.
// Kết quả nhớ theo đúng bộ nét đó; viết thêm/xóa bớt mới đọc lại.
const inkRead = { key: '', text: '' };
function rawInk() {
  const vy = VY();
  return app.objects.filter((o) => !o.userHidden && ((o.type === 'ink' && o.pen !== 'highlighter') || (o.type === 'writing' && o.read?.status !== 'done')))
    .filter((o) => { const b = objBox(o); return b.maxY > vy - H && b.minY < vy + 2 * H; });
}
const inkKey = (inks) => inks.map((o) => `${o.id}:${o.pts ? o.pts.length : o.strokes.length}`).join('|');
async function readBoardInk() {
  if (!BOARD.ai_enabled) return;
  const inks = rawInk(), key = inkKey(inks);
  if (!inks.length) { inkRead.key = ''; inkRead.text = ''; return; }
  if (key === inkRead.key) return;
  const strokes = inks.flatMap(inkStrokes).map((s) => s.map(([x, y]) => ({ x, y })));
  const img = regionImage(strokes, bbox(strokes.flat()), 1600);
  try {
    const res = await Promise.race([
      api('/api/ai/ocr', { image: img.url, mode: 'handwriting' }),
      new Promise((_, no) => setTimeout(() => no(new Error('quá lâu')), 25000)),
    ]);
    inkRead.key = key;
    inkRead.text = [res.text, res.figure && `(Hình vẽ tay: ${res.figure})`].filter(Boolean).join('\n');
  } catch (err) {
    console.warn('Không đọc được chữ viết tay trên bảng', err);
  }
}
// Trước khi hỏi Thầy Bút: đọc xong các ảnh chưa đọc (tối đa 3 ảnh mới nhất, chờ tối đa 25 giây).
function readBoardImages() {
  const imgs = app.objects.filter((o) => o.type === 'image' && typeof o.ocr !== 'string').slice(-3);
  if (!imgs.length) return Promise.resolve();
  return Promise.race([Promise.all(imgs.map(ocrImage)), new Promise((ok) => setTimeout(ok, 25000))]);
}

$('#btn-image').addEventListener('click', () => $('#image-input').click());
$('#image-input').addEventListener('change', (e) => {
  // Ảnh xuất từ bảng (có dữ liệu hình) → hỏi mở lại thành hình sửa được, như kéo-thả / dán (S5).
  if (e.target.files.length) reopenOrInsert([...e.target.files], '', null, false);
  e.target.value = ''; // chọn lại đúng tệp đó lần sau vẫn nhận
});
document.addEventListener('paste', (e) => {
  if (e.target.closest?.('input, textarea, [contenteditable]')) return;
  const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
  const html = e.clipboardData?.getData('text/html') || ''; // ảnh chép từ bảng: bản HTML giữ ảnh gốc có dữ liệu hình
  if (!files.length && !htmlPngUrls(html).length) return;
  e.preventDefault();
  reopenOrInsert(files, html, null, true); // ảnh xuất từ bảng → hỏi mở lại thành hình sửa được (Prompt 16)
});
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
stage.addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); stage.classList.add('drop-on'); });
stage.addEventListener('dragleave', (e) => { if (!stage.contains(e.relatedTarget)) stage.classList.remove('drop-on'); });
stage.addEventListener('drop', (e) => {
  stage.classList.remove('drop-on');
  if (!e.dataTransfer?.files.length) return;
  e.preventDefault();
  reopenOrInsert([...e.dataTransfer.files], '', evtPoint(e), false);
});

// ======================= Nền vở: nhiều trang, cuộn dọc =======================
// Trang rộng bằng bảng, cao cố định (cùng tọa độ trên mọi máy). Mọi thứ trên bảng dùng tọa độ "bảng";
// màn hình chỉ là cửa sổ nhìn vào bảng, dịch xuống app.scrollY. Cuối vở luôn có sẵn một trang trắng.
const PAGE_H = 1000, PAGE_GAP = 40;
const NB = { top: 72, line: 36, margin: 96 }; // dòng kẻ đầu tiên, khoảng cách dòng, lề đỏ
const world = $('#world'), pager = $('#pager');
function isNotebook() { return app.paper === 'notebook' || app.paper === 'notebook-gap'; }
function pageStride() { return PAGE_H + (app.paper === 'notebook-gap' ? PAGE_GAP : 0); }
// Mọi nền giấy đều cuộn dọc được (viết hết màn hình thì kéo xuống viết tiếp); chỉ nền vở mới chia trang.
function VY() { return app.scrollY; }
function contentBottom() {
  let b = 0;
  for (const o of app.objects) {
    let y = NaN;
    try { y = objBox(o).maxY; } catch { /* đối tượng hỏng (bảng cũ): bỏ qua, không làm hỏng cuộn trang (S5) */ }
    if (Number.isFinite(y)) b = Math.max(b, y);
  }
  for (const c of [...app.solids, ...app.sims]) b = Math.max(b, c.y + c.h);
  return b;
}
function contentPages() { const b = contentBottom(); return b > 0 ? Math.floor(b / pageStride()) + 1 : 1; }
function currentPage() { return Math.min(Math.floor((app.scrollY + H / 3) / pageStride()), pageCount() - 1); }
function pageCount() { return Math.max(contentPages(), Math.floor(app.scrollY / pageStride()) + 1) + 1; }
function boardBottom() { return isNotebook() ? pageCount() * pageStride() : maxScroll() + H; }
// Nền thường: dưới nội dung (và dưới chỗ đang đứng) luôn còn một màn hình trống để cuộn xuống viết tiếp, giống trang trắng cuối vở.
const maxScroll = () => (isNotebook()
  ? Math.max(0, pageCount() * pageStride() - PAGE_GAP - H)
  : H > 0 ? Math.max(Math.ceil(contentBottom() / H), Math.floor(app.scrollY / H) + 1) * H : Infinity); // H = 0: bảng chưa có kích thước

let pagesKey = '', scrollSaveTimer = null;
function applyView() {
  const nb = isNotebook();
  app.scrollY = Math.max(0, Math.min(app.scrollY, maxScroll()));
  world.style.top = `${-VY()}px`;
  stage.style.setProperty('--vy', `${-VY()}px`);
  stage.style.setProperty('--page-h', `${PAGE_H}px`);
  stage.style.setProperty('--stride', `${pageStride()}px`);
  pager.hidden = false;
  $('#page-info').hidden = !nb; // nền thường không chia trang: chỉ còn hai nút lên/xuống
  $('#page-prev').disabled = app.scrollY <= 0;
  $('#page-prev').title = nb ? 'Trang trước (PageUp)' : 'Kéo bảng lên (PageUp)';
  $('#page-next').title = nb ? 'Trang sau (PageDown)' : 'Kéo bảng xuống để viết tiếp (PageDown)';
  // Số trang (vẽ lại khi số trang / kiểu cách trang đổi)
  const n = nb ? pageCount() : 0, st = pageStride(), key = `${n}:${st}`;
  if (key !== pagesKey) {
    pagesKey = key;
    $('#pages').textContent = '';
    for (let i = 0; i < n; i++) {
      const top = app.paper === 'notebook-gap' ? i * st + PAGE_H + 12 : (i + 1) * PAGE_H - 24;
      $('#pages').append(Object.assign(document.createElement('span'), { className: 'page-no', textContent: `Trang ${i + 1}`, style: `top:${top}px` }));
    }
  }
  if (nb) {
    const cur = currentPage() + 1;
    $('#page-info').textContent = `Trang ${cur}/${Math.max(cur, contentPages())}`;
  }
  draw();
}
function scrollToY(y) {
  app.scrollY = y;
  applyView();
  renderOverlays();
  clearTimeout(scrollSaveTimer);
  scrollSaveTimer = setTimeout(() => { try { localStorage.setItem(`bangve.scroll.${BOARD.id}`, String(Math.round(app.scrollY))); } catch { /* bỏ qua */ } }, 400);
}
// Chuyển trang mượt (nút ▲▼, PageUp/PageDown).
let scrollAnim = null;
function scrollToPage(i) { scrollSmooth(Math.max(0, i) * pageStride()); }
// Nền vở: sang trang; nền thường: dịch 80% màn hình (giữ lại vài dòng vừa viết để nối mạch).
function scrollStep(dir) {
  if (isNotebook()) scrollToPage(dir > 0 ? Math.floor(app.scrollY / pageStride()) + 1 : Math.ceil(app.scrollY / pageStride()) - 1);
  else scrollSmooth(app.scrollY + dir * Math.round(H * 0.8));
}
function scrollSmooth(target) {
  const from = app.scrollY, to = Math.max(0, target), t0 = performance.now();
  cancelAnimationFrame(scrollAnim);
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 260), e = 1 - (1 - k) ** 3;
    scrollToY(from + (to - from) * e);
    if (k < 1) scrollAnim = requestAnimationFrame(step);
  };
  scrollAnim = requestAnimationFrame(step);
}
$('#page-prev').addEventListener('click', () => scrollStep(-1));
$('#page-next').addEventListener('click', () => scrollStep(1));
// Con lăn chuột / bàn di chuột: cuộn vở (trừ khi đang ở trên khối 3D, thí nghiệm, thanh nổi, hoặc đồ thị đã tự xử lý để thu phóng).
stage.addEventListener('wheel', (e) => {
  if (e.defaultPrevented || e.ctrlKey) return;
  if (e.target.closest?.('.solid, .floatbar, .pager')) return;
  e.preventDefault();
  cancelAnimationFrame(scrollAnim);
  scrollToY(app.scrollY + e.deltaY * (e.deltaMode === 1 ? 32 : 1));
}, { passive: false });
// Bảng cảm ứng: vuốt hai ngón để cuộn (một ngón vẫn là viết). Nét vừa bắt đầu bằng ngón thứ nhất bị hủy.
let pan = null;
const midY = (t) => (t[0].clientY + t[1].clientY) / 2;
canvas.addEventListener('touchstart', (e) => {
  if (e.touches.length !== 2) return;
  e.preventDefault();
  app.current = null; app.shapeDrag = null; app.lasso = null; gesture = null; activePointer = null;
  pan = { y: midY(e.touches), from: app.scrollY };
  draw();
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  if (!pan || e.touches.length !== 2) return;
  e.preventDefault();
  scrollToY(pan.from - (midY(e.touches) - pan.y));
}, { passive: false });
canvas.addEventListener('touchend', (e) => { if (e.touches.length < 2) pan = null; });

// ======================= Lớp phủ: chip quan hệ, nhãn công thức, thanh đồ thị =======================
// avoid (S4-3, tùy chọn): các khung { minY, maxY } (toạ độ bảng) của phần đang chọn, theo thứ tự ưu tiên — thanh nổi
// đặt NGAY DƯỚI hoặc NGAY TRÊN khung đầu tiên còn đủ chỗ trong màn hình, không đè lên phần đang chọn.
function floatbar(x, y, avoid = null) {
  const bar = document.createElement('div');
  bar.className = 'floatbar';
  overlays.appendChild(bar);
  bar.style.left = `${Math.max(8, Math.min(W - 20, x))}px`;
  bar.style.top = `${Math.max(VY() + 8, y)}px`; // không lên quá mép trên (bị thanh công cụ che)
  requestAnimationFrame(() => {
    const r = bar.getBoundingClientRect();
    // không chui dưới thanh công cụ dọc bên trái (~76 px) khi còn chỗ
    bar.style.left = `${Math.max(8, Math.min(76, W - r.width - 8), Math.min(W - r.width - 8, x - r.width / 2))}px`;
    const top = VY() + 8, bottom = VY() + H - 24, gap = 12;
    for (const b of avoid || []) {
      if (!b) continue;
      if (b.maxY + gap + r.height <= bottom) { bar.style.top = `${Math.max(top, b.maxY + gap)}px`; return; }
      if (b.minY - gap - r.height >= top) { bar.style.top = `${b.minY - gap - r.height}px`; return; }
    }
    if (y + r.height > bottom) bar.style.top = `${Math.max(top, y - r.height - 40)}px`;
  });
  return bar;
}
function katexInto(el, latex, fallback) {
  if (window.katex && latex) {
    try { window.katex.render(latex, el, { throwOnError: true }); return; } catch { /* hiện dạng chữ */ }
  }
  el.textContent = fallback || latex || '';
}
// R1/K-01: kết quả đọc thiếu latex (hoặc latex còn "x2" do AI đọc thiếu dấu mũ) → dựng latex từ expr / vế phải "y = …";
// KaTeX lỗi hay chưa tải thì in dạng chữ đẹp (x², không in chuỗi thô "x2").
const RAW_POW = /(?<![A-Za-z\\])[xX][0-9]/;
function readLatex(r) {
  if (!r) return '';
  const fx = r.kind === 'function' || r.kind === 'equation';
  if (r.latex && !(fx && RAW_POW.test(r.latex))) return r.latex;
  if (r.kind === 'function' && r.expr) return `y = ${exprToLatex(r.expr)}`;
  const t = String(r.text || r.latex || '');
  if (fx && /^[\x20-\x7e²³√∛π−–·×÷]+$/.test(t)) return t.split('=').map(exprToLatex).join(' = ');
  return r.latex || '';
}
function katexRead(el, r) {
  katexInto(el, readLatex(r), r.kind === 'function' && r.expr ? `y = ${pretty(r.expr)}` : r.text);
}

function renderOverlays() {
  overlays.innerHTML = '';
  for (const s of app.solids) cardClasses(s, solidViews.get(s.id)?.el); // NV-3: chọn / ẩn / hiện mờ thẻ
  for (const s of app.sims) cardClasses(s, simViews.get(s.id)?.el);
  let plotHost = null; // thanh nổi của đồ thị đang chọn (để thêm nút Ẩn)
  for (const o of app.objects) {
    if (o.userHidden) continue; // đối tượng ẩn: không có nhãn/thanh nổi
    if (o.type === 'writing' && o.read) writingBadge(o);
    if (o.type === 'writing' && plotOffer().has(o.id) && app.selected !== o.id) plotOfferBar(o); // R1/G-01
    // S4-2: thanh đồ thị (có nút ✕) chỉ hiện khi đồ thị ĐANG ĐƯỢC CHỌN — không đè hình bên cạnh, không chạm nhầm.
    if (o.type === 'plot' && o.id === app.selected) {
      const n = overlays.children.length;
      plotBars(o);
      if (o.id === app.selected) plotHost = overlays.children[n] || null;
    }
  }
  const img = byId(app.selected);
  if (markSel && (markSel.id !== app.selected || !byId(markSel.id)?.steps?.includes(markSel.step))) markSel = null;
  const n0 = overlays.children.length;
  if (img?.type === 'image' && app.tool === 'select') imageBars(img);
  if (img?.type === 'chart' && app.tool === 'select') chartBars(img);
  if (figSel && figSel.id !== app.selected) figSel = null;
  if (figSel) pruneFigSel();
  if (img?.type === 'figure' && app.tool === 'select' && !rep && !run && !tfPick) {
    (figSel ? quickBar : markSel?.id === img.id ? markBar : figureBar)(img);
  }
  if (app.tool === 'select' && !rep && !run && canConvert(img)) toFigureBar(img);
  // Ẩn / Nhóm (Prompt 18): thêm nút vào thanh nổi vừa tạo cho hình đang chọn (không có thì tạo thanh nhỏ).
  hideGroupBar([...overlays.children].slice(n0).find((el) => el.classList.contains('floatbar')) || plotHost);
  cardBarButtons(); // NV-3: Ẩn / Lưu hình cho khối 3D, thí nghiệm
  const tst = $('#toast');
  if (tst.classList.contains('show')) toastAvoidBars(tst); // K-35: thanh nổi mới hiện dưới thông báo đang hiện
  hiddenChip();
  if (app.scanning) {
    const b = app.scanning;
    const glow = document.createElement('div');
    glow.className = 'reading-glow';
    Object.assign(glow.style, { left: `${b.minX - 12}px`, top: `${b.minY - 12}px`, width: `${b.w + 24}px`, height: `${b.h + 24}px` });
    const tag = document.createElement('div');
    tag.className = 'read-badge pending scanning';
    tag.textContent = 'Thầy Bút đang biến hình…';
    stage.setAttribute('aria-busy', 'true');
    Object.assign(tag.style, { left: `${b.minX}px`, top: `${b.maxY + 16}px` });
    overlays.append(glow, tag);
  }
  // Thanh gợi ý loại hình (tam giác cân, vuông…) đã tắt theo yêu cầu: giao diện tối giản, hình giữ đúng như AI/giáo viên dựng.
}

// Thanh nổi của hình dựng đang chọn: xem lại cách dựng từng bước.
function figureBar(o) {
  const b = objBox(o);
  const bar = floatbar(b.minX + b.w / 2, b.maxY + 14, [b]);
  // Chỉ 1 bước (vd. tam giác "Vẽ ngay": ba điểm + đa giác + kí hiệu gộp làm một) thì không có gì để phát lại (lỗi S1-15).
  if (canReplay(o.steps)) {
    bar.append(Object.assign(iconBtn('Từng bước', 'Phát lại cách dựng hình này từng bước một', () => replayStart(o)),
      { className: 'icon-btn text-btn' }));
  }
  // Nét dựng phụ (cung compa, tia x, y…, số đo chỉ dùng để dựng) mặc định ẩn khi vẽ xong; bật lại được (lưu theo hình).
  if (o.showAids || figureLayout(o).hasAids) {
    const btn = Object.assign(iconBtn(o.showAids ? 'Ẩn nét dựng' : 'Hiện nét dựng',
      o.showAids ? 'Ẩn cung compa, tia phụ, số đo dùng để dựng — hình chỉ còn đỉnh, cạnh, kí hiệu'
        : 'Hiện lại cung compa, tia phụ, số đo đã dùng để dựng hình',
      () => mutate(() => { if (o.showAids) delete o.showAids; else o.showAids = true; })), { className: 'icon-btn text-btn' });
    if (o.showAids) btn.classList.add('on');
    bar.append(btn);
  }
  // Đường thẳng mặc định vẽ gọn tới các điểm trên nó (kiểu SGK); cần thấy cả đường (vd. tìm giao điểm mới) thì kéo dài ra.
  if (o.fullLines || figureLayout(o).trimmed) {
    const btn = Object.assign(iconBtn(o.fullLines ? 'Cắt gọn đường' : 'Kéo dài đường',
      o.fullLines ? 'Bỏ phần đường thẳng thừa: chỉ vẽ tới các điểm nằm trên đường (như hình SGK)'
        : 'Vẽ các đường thẳng kéo dài hết khung hình',
      () => mutate(() => { if (o.fullLines) delete o.fullLines; else o.fullLines = true; })), { className: 'icon-btn text-btn' });
    if (o.fullLines) btn.classList.add('on');
    bar.append(btn);
  }
  // Phép biến hình cả hình — Prompt 23. Thanh trượt (góc quay, tỉ số vị tự) chỉ tạo trong hộp thoại Phép biến hình
  // ("+ Thanh trượt mới") cho thanh nổi gọn (S4-3); thanh trượt đã có thì chạm vào tên của nó để sửa / xóa.
  bar.append(Object.assign(iconBtn('Phép biến hình', 'Dựng ảnh của cả hình qua phép tịnh tiến, quay, đối xứng tâm, đối xứng trục, vị tự',
    () => openTfDialog(o, [])), { className: 'icon-btn text-btn' }));
}

// Hình vẽ tay (đa giác, đoạn, đường tròn) đang chọn: đổi thành hình dựng để kéo được từng đỉnh.
function toFigureBar(o) {
  const b = objBox(o);
  const bar = floatbar(b.minX + b.w / 2, b.maxY + 14, [b]);
  bar.append(Object.assign(iconBtn('Kéo đỉnh được', 'Đổi thành hình dựng: kéo được từng đỉnh và dựng thêm (Ctrl+Z để quay lại)', () => {
    const plan = planFigure([o.id]);
    if (!plan) { toast('Hình này chưa đổi được thành hình dựng', { error: true }); return; }
    mutate(() => ensureFigure([o.id], plan));
    toast(plan.group.length > 1 ? `Đã đổi ${plan.group.length} hình thành một hình dựng — kéo thử một đỉnh xem`
      : 'Đã đổi thành hình dựng — kéo thử một đỉnh xem');
  }), { className: 'icon-btn text-btn' }));
}

function prettyBar(o) {
  const b = objBox(o);
  const bar = floatbar(b.minX + b.w / 2, b.maxY + 14, [b]);
  bar.append(
    iconBtn('✎', 'Sửa chữ mình đọc được', () => editReading(o.id)),
    Object.assign(iconBtn(o.pretty ? 'Nét gốc' : 'Chữ đẹp', o.pretty ? 'Xem lại nét viết tay gốc' : 'Đổi thành chữ in đẹp',
      () => mutate(() => { o.pretty = !o.pretty; })), { className: 'icon-btn text-btn' }),
  );
  if (o.read.kind === 'function' && o.read.expr && !o.curve) bar.append(plotOfferBtn(o)); // R1/G-01
}

// R1/G-01: Nắn chữ TỰ ĐỘNG chỉ nắn dòng "y = …" thành chữ đẹp + nút nhỏ "Vẽ đồ thị" (không tự tạo/gộp đồ thị).
// plotOffer: id các dòng vừa nắn tự động còn chờ giáo viên bấm (chỉ trong phiên; tải lại trang thì chọn dòng đó để vẽ).
// Dạng hàm (được hoist) để renderOverlays gọi sớm lúc khởi động cũng không lỗi.
function plotOffer() { return (plotOffer.s ||= new Set()); }
function plotOfferBtn(o) {
  return Object.assign(iconBtn('Vẽ đồ thị', `Vẽ đồ thị y = ${pretty(o.read.expr)}`, () => {
    plotOffer().delete(o.id);
    const cur = byId(o.id);
    if (cur?.read?.kind === 'function' && cur.read.expr) attachCurve(cur, cur.read.expr);
    else renderOverlays();
  }), { className: 'icon-btn text-btn' });
}
function plotOfferBar(o) {
  if (o.curve || o.read?.kind !== 'function' || !o.read.expr) { plotOffer().delete(o.id); return; }
  const b = objBox(o);
  const bar = document.createElement('div');
  bar.className = 'floatbar plot-offer';
  Object.assign(bar.style, { left: `${Math.max(8, Math.min(W - 130, b.maxX + 12))}px`, top: `${b.minY + b.h / 2 - 27}px`, padding: '4px' });
  bar.appendChild(plotOfferBtn(o));
  overlays.appendChild(bar);
}

function writingBadge(o) {
  if (o.read.status === 'done' && app.selected === o.id) { prettyBar(o); if (o.pretty) return; }
  if (prettyOf(o)) return; // chữ đã hiển thị đẹp tại chỗ — không lặp lại bằng nhãn
  const b = objBox(o);
  const el = document.createElement('div');
  el.className = `read-badge ${o.read.status}`;
  el.style.left = `${b.minX}px`;
  el.style.top = `${b.maxY + 4}px`;
  if (o.read.status === 'pending') {
    el.textContent = '✦ AI đang đọc…';
    const glow = document.createElement('div');
    glow.className = 'reading-glow';
    Object.assign(glow.style, { left: `${b.minX - 10}px`, top: `${b.minY - 10}px`, width: `${b.w + 20}px`, height: `${b.h + 20}px` });
    overlays.appendChild(glow);
  } else if (o.read.status === 'error') {
    el.textContent = '⚠ Chưa đọc được — nhấn để thử lại';
    el.title = o.read.error;
    el.addEventListener('click', () => readWriting(o.id));
  } else {
    if (o.curve) { const d = document.createElement('span'); d.className = 'dot'; d.style.background = o.curve.color; el.appendChild(d); }
    const tex = document.createElement('span');
    katexRead(tex, o.read); // R1/K-01
    el.appendChild(tex);
    el.title = 'Mình đọc sai thì thầy cô bấm vào để sửa nhé';
    el.addEventListener('click', () => editReading(o.id));
  }
  overlays.appendChild(el);
}

function editReading(id) {
  const o = byId(id);
  if (!o) return;
  const cur = o.read.kind === 'function' ? `y = ${o.read.expr}` : (o.read.latex || o.read.text || '');
  const v = window.prompt('Mình đọc chưa đúng ạ? Thầy cô sửa lại giúp mình (ví dụ: y = x^2 - 3):', cur);
  if (v === null || !v.trim()) return;
  const m = /^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*(.+)$/i.exec(v);
  if (m) {
    o.read = { status: 'done', kind: 'function', expr: m[1].trim(), latex: `y = ${exprToLatex(m[1].trim())}` }; // R1/K-01
    attachCurve(o, m[1].trim());
  } else {
    mutate(() => { o.read = { status: 'done', kind: 'text', text: v.trim(), latex: v.trim() }; });
  }
}

function plotBars(p) {
  const bar = floatbar(p.x + p.w - 60, p.y - 44);
  const txt = (t, title, fn) => Object.assign(iconBtn(t, title, fn), { className: 'icon-btn text-btn' });
  bar.append(txt('Bảng giá trị', 'Bảng giá trị, đỉnh parabol, giao điểm với hai trục, độ dài trục', () => openGraphDialog(p)));
  if (tableInfo(p)) bar.append(txt('▶ Từng bước', 'Vẽ đồ thị từng bước: xác định các điểm → đặt thước → vẽ (chỉ là hoạt cảnh)', () => graphAnimStart(p)));
  bar.append(
    iconBtn('−', 'Thu nhỏ', () => { zoomPlot(p, 1 / 1.3); changed(); }),
    iconBtn('+', 'Phóng to', () => { zoomPlot(p, 1.3); changed(); }),
    iconBtn('⌖', 'Về gốc toạ độ', () => { p.view = { cx: 0, cy: 0, ppu: 34 }; changed(); }),
    iconBtn('✕', 'Xóa đồ thị', () => mutate(() => removeObject(p.id))),
  );
  const names = plotParams(p);
  if (!names.length) return;
  const pb = floatbar(p.x + p.w / 2, (p.table?.show && p.table.side === 'below' ? plotBounds(p).maxY : p.y + p.h) + 8);
  for (const n of names) {
    const wrap = document.createElement('label');
    wrap.className = 'param';
    const r = document.createElement('input');
    r.type = 'range'; r.min = '-5'; r.max = '5'; r.step = '0.1'; r.value = p.params[n] ?? 1;
    const out = document.createElement('output');
    out.textContent = (+r.value).toFixed(1).replace('.', ',');
    r.addEventListener('input', () => { p.params[n] = +r.value; out.textContent = (+r.value).toFixed(1).replace('.', ','); draw(); });
    r.addEventListener('change', scheduleSave);
    wrap.append(`${n} =`, r, out);
    pb.appendChild(wrap);
  }
}

// ======================= Chọn / tẩy / di chuyển =======================
// opts.hidden: chỉ xét đối tượng ĐANG ẨN (chế độ "Hiện N đối tượng ẩn"); mặc định đối tượng ẩn không chạm được.
function hitTest(p, opts = {}) {
  const tol = TOUCH_R;
  let plotHit = null;
  for (let i = app.objects.length - 1; i >= 0; i--) {
    const o = app.objects[i];
    if (!!o.userHidden !== !!opts.hidden) continue;
    let d = Infinity;
    if (o.type === 'plot' || o.type === 'image' || o.type === 'chart') {
      // Khung đồ thị/biểu đồ/ảnh: chỉ trúng khi không có nét/hình nào nằm trên đó; đồ thị, biểu đồ ưu tiên hơn ảnh (vẽ đè lên ảnh).
      const inside = (p.x >= o.x && p.x <= o.x + o.w && p.y >= o.y && p.y <= o.y + o.h) || (o.type === 'plot' && inTable(o, p));
      if (inside && (!plotHit || (plotHit.type === 'image' && o.type !== 'image'))) plotHit = o;
      continue;
    } else if (o.type === 'polygon') {
      const n = o.pts.length;
      for (let k = 0; k < n; k++) d = Math.min(d, distToSegment(p, o.pts[k], o.pts[(k + 1) % n]));
    } else if (o.type === 'polyline') {
      for (let k = 1; k < o.pts.length; k++) d = Math.min(d, distToSegment(p, o.pts[k - 1], o.pts[k]));
    } else if (o.type === 'circle') {
      if (o.mode === 'ellipse') {
        const q = rotate(sub(p, { x: o.cx, y: o.cy }), -o.rot);
        d = Math.abs(Math.hypot(q.x / o.rx, q.y / o.ry) - 1) * Math.min(o.rx, o.ry);
      } else d = Math.abs(dist(p, { x: o.cx, y: o.cy }) - o.r);
      d = Math.min(d, dist(p, { x: o.cx, y: o.cy }));
    } else if (o.type === 'segment') {
      d = distToSegment(p, resolveEnd(o, 'a'), resolveEnd(o, 'b'));
    } else if (o.type === 'figure') {
      // Miền tô chỉ "bắt" chạm khi không có đồ thị/ảnh nằm trên nó (plotHit = đồ thị/ảnh ở lớp trên đã gặp).
      d = figureDistance(o, p, { fills: app.tool === 'select' && !plotHit });
    } else if (o.type === 'writing' || o.type === 'text') {
      const b = objBox(o);
      if (p.x > b.minX - 8 && p.x < b.maxX + 8 && p.y > b.minY - 8 && p.y < b.maxY + 8) d = 0;
    } else if (o.type === 'ink') {
      for (let k = 1; k < o.pts.length; k++) d = Math.min(d, distToSegment(p, { x: o.pts[k - 1][0], y: o.pts[k - 1][1] }, { x: o.pts[k][0], y: o.pts[k][1] }));
      if (o.pts.length === 1) d = dist(p, { x: o.pts[0][0], y: o.pts[0][1] });
    }
    if (d < tol) return o;
  }
  return plotHit;
}

function removeObject(id) {
  const o = byId(id);
  if (!o) return;
  for (const s of app.objects) {
    if (s.type !== 'segment') continue;
    for (const w of ['a', 'b']) {
      if (s[w].obj !== id) continue;
      const p = resolveEnd(s, w);
      const lbl = segLabel(s, w);
      s[w] = { ref: 'free', x: p.x, y: p.y };
      s.labels[w === 'a' ? 0 : 1] = lbl;
      if (s.edgeEnd === w) delete s.edgeEnd;
    }
  }
  if (o.type === 'writing' && o.curve) {
    const plot = byId(o.curve.plot);
    if (plot) plot.curves = plot.curves.filter((c) => c.writing !== id);
    if (plot && !plot.curves.length) app.objects = app.objects.filter((x) => x.id !== plot.id);
  }
  if (o.type === 'plot') for (const w of app.objects) if (w.curve?.plot === id) delete w.curve;
  app.objects = app.objects.filter((x) => x.id !== id);
  if (app.selected === id) app.selected = null;
}

// Dời một đối tượng — dùng chung mylib.shiftObject (có dời lề chữ in `fit.x` của dòng đã nắn, S5).
function translate(o, d) {
  shiftObject(o, d.x, d.y);
}

// ======================= Chèn hình (công cụ Hình) =======================
// Kéo từ a đến b: hình nằm trong khung a–b (đường tròn: tâm a, bán kính |ab|).
function shapePoints(kind, a, b) {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  if (kind === 'triangle') return [{ x: (x0 + x1) / 2, y: y0 }, { x: x0, y: y1 }, { x: x1, y: y1 }];
  if (kind === 'right') return [{ x: x0, y: y0 }, { x: x0, y: y1 }, { x: x1, y: y1 }];
  if (kind === 'rect') return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  if (kind === 'square') {
    const d = Math.max(x1 - x0, y1 - y0), sx = b.x < a.x ? -1 : 1, sy = b.y < a.y ? -1 : 1;
    return shapePoints('rect', a, { x: a.x + sx * d, y: a.y + sy * d });
  }
  return null;
}
function drawShapePreview({ kind, a, b }) {
  ctx.save();
  chalkStyle(app.color, 2);
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  if (kind === 'line' || kind === 'arrow') { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
  else if (kind === 'circle') ctx.arc(a.x, a.y, dist(a, b), 0, Math.PI * 2);
  else if (kind === 'ellipse') ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
  else { shapePoints(kind, a, b).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); }
  ctx.stroke();
  ctx.restore();
}
// Đang kéo công cụ Đoạn thẳng: tìm chỗ sẽ bắt cho đầu mút thứ hai và hướng gợi ý (vuông góc / song song / phân giác).
function updateShapeSnap(sd, raw) {
  const skipA = sd.snapA.point ? [sd.snapA.point.key] : [];
  sd.snapB = snapPoint(raw, sd.scene, { exclude: skipA });
  sd.guide = null;
  if (sd.snapB.kind !== 'point' && sd.snapB.kind !== 'intersect') {
    const g = directionGuide(sd.a, raw, sd.scene, { vertexName: sd.snapA.point?.name || '' });
    if (g) {
      sd.guide = g;
      // Vẫn giữ việc bắt vào đường (đầu mút nằm trên đường đó) nhưng toạ độ lấy theo hướng gợi ý.
      if (sd.snapB.kind === 'on') {
        // Theo hướng gợi ý, đầu mút có thể rơi đúng vào một đỉnh hoặc giao điểm: giữ nguyên để không tạo điểm trùng.
        const n = snapPoint(g.at, sd.scene, { exclude: skipA, r: 12, grid: false });
        sd.snapB = n.kind === 'free' ? { kind: 'free', at: g.at } : n;
      } else sd.snapB = { kind: 'free', at: g.at };
    }
  }
  sd.b = { ...sd.snapB.at };
  snapHint = (sd.snapB.kind === 'free' && !sd.guide) ? null : { snap: sd.snapB.kind === 'free' ? null : sd.snapB, guide: sd.guide, from: sd.a };
}

const SHAPE_VARIANT = { triangle: 'isosceles', right: 'right', rect: 'rectangle', square: 'square' };
function finishShape({ kind, a, b, scene, snapA, snapB, guide }) {
  if (dist(a, b) < 12) return;
  // Đoạn thẳng bắt vào hình dựng / hình vẽ tay → thêm bước vào chính hình đó, không tạo đoạn rời.
  if (kind === 'line' && scene && finishSnapSegment({ a, b, snapA, snapB, guide })) return;
  const color = app.color;
  let o;
  if (kind === 'line' || kind === 'arrow') {
    o = makeSegment(a, b, color);
    if (o && kind === 'arrow') { o.arrow = true; o.labels = [null, null]; }
  } else if (kind === 'circle') {
    const r = dist(a, b);
    o = { id: uid(), type: 'circle', color, mode: 'circle', cx: a.x, cy: a.y, r, rx: r, ry: r, rot: 0, label: allocLabels(1, ['O'])[0] };
  } else if (kind === 'ellipse') {
    const rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2;
    if (Math.min(rx, ry) < 4) return;
    o = { id: uid(), type: 'circle', color, mode: 'ellipse', cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2,
      rx, ry, r: (rx + ry) / 2, rot: 0, label: allocLabels(1, ['O'])[0] };
  } else {
    const pts = shapePoints(kind, a, b);
    if (bbox(pts).w < 8 || bbox(pts).h < 8) return;
    o = makePolygon(pts, color, { variant: SHAPE_VARIANT[kind] });
  }
  if (!o) return;
  mutate(() => { app.objects.push(o); app.selected = o.id; });
}

// ======================= Chọn nhiều bằng vòng lasso =======================
function pointInPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function finishLasso(path) {
  if (path.length < 3 || bbox(path).diag < 20) { app.selection = []; return; }
  // Đối tượng ẩn không chọn được; khoanh trúng một thành phần của nhóm = chọn cả nhóm (Prompt 18).
  // NV-3 (R4): khoanh gom được cả khối 3D / thí nghiệm (tâm thẻ nằm trong vòng).
  const ids = expandGroups(allItems(), allItems().filter((o) => {
    if (o.userHidden) return false;
    const b = itemBox(o);
    return pointInPolygon({ x: b.minX + b.w / 2, y: b.minY + b.h / 2 }, path);
  }).map((o) => o.id));
  if (ids.length === 1) { app.selected = ids[0]; app.selection = []; }
  else { app.selected = null; app.selection = ids; }
  if (ids.length > 1) toast(`Đã chọn ${ids.length} hình. Thầy cô kéo để di chuyển, bấm Delete để xóa, chọn bút để đổi màu nhé`);
}

// ======================= Sự kiện bút =======================
let gesture = null;
let activePointer = null; // chỉ theo dõi con trỏ đã bắt đầu thao tác (ngón thứ hai, lòng bàn tay… bị bỏ qua)
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'pen') app.penSeen = true;
  if (e.pointerType === 'touch' && app.penSeen) return; // chống chạm lòng bàn tay khi dùng bút
  if (e.button !== 0) return; // chuột phải, nút trên thân bút
  if (activePointer !== null) {
    if (e.pointerType === 'touch') return;
    endPointer(); // thao tác trước bị kẹt (mất pointerup) → kết thúc nó
  }
  activePointer = e.pointerId;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer đã kết thúc */ }
  closePopover();
  const p = evtPoint(e);
  // Đang chọn tâm / trục / vectơ cho phép biến hình: cú chạm này để chọn, không vẽ / không kéo.
  if (tfPick) { activePointer = null; tfPickTap(p); return; }
  // Đang "Hiện N đối tượng ẩn": chạm vào hình mờ để hiện lại (không vẽ / không kéo cho tới khi bấm Xong).
  if (hideView && !rep && !run) { activePointer = null; revealTap(p); return; }
  // Đang đặt hình từ "Hình của tôi": bóng mờ theo ngón tay, nhấc tay là đặt (endPointer).
  if (myPlace) { myPlace.at = p; myPlace.down = true; drawLive(); return; }
  // Thanh trượt của hình dựng (công cụ Chọn): kéo núm → đổi giá trị; kéo tên → dời thanh trượt; chạm tên → sửa.
  const slHit = app.tool === 'select' && !rep ? sliderHit(p) : null;
  if (slHit) {
    liveFigs.add(slHit.o.id);
    gesture = { type: 'slider', ...slHit, moved: false, start: p };
    gesture.top = liveTopStart([slHit.o]); // S4-1: kéo thanh trượt chỉ vẽ lại hình này ở lớp trên
    if (slHit.k === 'val') sliderDrag(gesture, p);
    return;
  }
  if (app.tool === 'ink') {
    clearTimeout(autoTimer); // đang viết tiếp → chờ viết xong cả cụm
    const hl = app.pen === 'hl';
    app.current = { id: uid('k'), pts: [p], color: app.color, tool: app.tool,
      pen: hl ? 'highlighter' : 'pen', width: hl ? HL_WIDTH : app.pens.pens[app.pen].width };
    if (app.selected || app.selection.length) { app.selected = null; app.selection = []; renderOverlays(); draw(); }
  } else if (app.tool === 'text') {
    activePointer = null;
    if (textEditing) { closeTextEditor(true); return; } // chạm ra ngoài = gõ xong
    const hit = hitTest(p);
    // Mở hộp chữ sau khi trình duyệt xử lý xong cú chạm (không thì cú chạm lấy mất focus, hộp chữ đóng ngay).
    setTimeout(() => (hit?.type === 'text' ? openTextEditor(hit) : newTextAt(p)), 0);
  } else if (app.tool === 'shape') {
    app.shapeDrag = { kind: app.shape, a: p, b: p };
    // Đoạn thẳng: bắt điểm thông minh (điểm có sẵn, giao điểm, điểm trên đường, giao ô lưới).
    if (app.shape === 'line' && !rep) {
      const sd = app.shapeDrag;
      sd.scene = snapScene();
      sd.snapA = snapPoint(p, sd.scene);
      sd.a = { ...sd.snapA.at };
      sd.b = { ...sd.a };
      snapHint = sd.snapA.kind === 'free' ? null : { snap: sd.snapA };
    }
  } else if (app.tool === 'fill') {
    activePointer = null;
    fillAt(p);
  } else if (app.tool === 'scan') {
    if (app.scanning) { activePointer = null; return; }
    gesture = { type: 'scan', from: p };
    app.scanRect = bbox([p, p]);
  } else if (app.tool === 'select') {
    const hit = hitTest(p);
    if (rep && hit === rep.o) { // đang phát lại: không sửa hình đó (Thoát rồi mới kéo được)
      activePointer = null;
      toast('Đang phát lại cách dựng. Thầy cô bấm Thoát trên thanh phát lại rồi mới sửa hình nhé');
      return;
    }
    const handle = figureHandle(hit, p);
    // Kí hiệu chỉ chọn được khi hình ĐANG chọn (chạm lần nữa): chạm lần đầu vẫn là chọn / kéo cả hình.
    // Cung góc nằm hơi xa nét vẽ nên hitTest có thể không trả về hình: khi đó xét hình đang chọn.
    const owner = byId(app.selected);
    const figForMark = !handle && owner?.type === 'figure' && (!hit || hit === owner) ? owner : null;
    const mark = figForMark ? markHitTest(figForMark, p) : null;
    markSel = null;
    // Dựng nhanh: chọn điểm / đường BÊN TRONG hình đang chọn (chạm lần nữa). Cú chạm đầu vẫn là chọn / kéo cả hình.
    // Chọn chỉ xảy ra khi chạm mà không kéo (endPointer xử lý), nên kéo điểm và kéo hình vẫn như trước.
    let elemTap = null;
    if (hit && hit === owner && hit.type === 'figure') {
      const item = handle ? { kind: 'point', id: handle.id } : figElemAt(hit, p);
      if (item) elemTap = { figId: hit.id, item };
    } else if (hit && hit === owner && canConvert(hit)) {
      const raw = rawVertexAt(hit, p);
      if (raw) elemTap = { obj: hit, raw };
    }
    if (hit !== owner) figSel = null;
    if (mark) {
      app.selection = [];
      app.selected = figForMark.id;
      markSel = { id: figForMark.id, step: mark.step, pair: mark.pair, at: p };
      activePointer = null;
      draw();
      renderOverlays();
      return;
    }
    // Chạm đúp vào biểu đồ (ngón tay không phát sinh dblclick ở mọi trình duyệt) → mở hộp thoại sửa.
    if (hit?.type === 'chart' && e.pointerType !== 'mouse') {
      const now = performance.now();
      if (lastChartTap && lastChartTap.id === hit.id && now - lastChartTap.t < 420 && dist(p, lastChartTap.p) < 30) {
        lastChartTap = null;
        activePointer = null;
        openChartDialog(hit);
        return;
      }
      lastChartTap = { id: hit.id, t: now, p };
    }
    // Nhóm (Prompt 18; G-06 chốt một cách, giống hình dựng "chạm lần đầu chọn cả hình, chạm lần nữa sửa điểm"):
    // - nhóm CHƯA chọn: chạm một thành phần là chọn cả nhóm, kéo là kéo cả nhóm (kể cả khi chạm trúng đỉnh);
    // - nhóm ĐANG chọn: chạm trúng đỉnh kéo được của một hình trong nhóm thì kéo đỉnh đó (đổi hình), chạm chỗ khác
    //   vẫn kéo cả nhóm (nhánh app.selection.includes bên dưới).
    const grp = hit && !app.selection.includes(hit.id) ? groupIds(allItems(), hit) : []; // NV-3: nhóm có thể gồm khối 3D
    if (grp.length > 1) {
      figSel = null;
      app.selected = null;
      app.selection = grp;
      gesture = { type: 'move', objs: grp.map(byId).filter(Boolean), cards: grp.map(cardById).filter(Boolean), last: p, moved: false };
    } else if (handle) {
      app.selection = [];
      app.selected = hit.id;
      liveFigs.add(hit.id); // giải liên tục khi kéo: giao điểm giữ đúng nhánh
      gesture = { type: 'figpoint', fig: hit, step: handle, moved: false, tap: elemTap, ...figDragStart(hit, handle) };
      gesture.top = liveTopStart([hit]); // S4-1: kéo điểm chỉ vẽ lại hình này ở lớp trên
    } else if (hit && app.selection.includes(hit.id)) {
      gesture = { type: 'move', objs: app.selection.map(byId).filter(Boolean), cards: app.selection.map(cardById).filter(Boolean), last: p, moved: false };
    } else if (hit) {
      app.selection = [];
      app.selected = hit.id;
      gesture = { type: 'move', objs: [hit], last: p, moved: false, tap: elemTap };
    } else {
      app.selected = null;
      app.selection = [];
      app.lasso = [p];
      gesture = { type: 'lasso' };
    }
    draw();
    renderOverlays();
  } else if (app.tool === 'eraser') {
    gesture = { type: 'erase', snap: snapshot(), changed: false, start: p, moved: false };
    eraseAt(p, true);
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (activePointer !== null && e.pointerId !== activePointer) return;
  if (activePointer !== null && e.pointerType === 'mouse' && e.buttons === 0) { endPointer(); return; } // nhả chuột ngoài cửa sổ
  if (myPlace) { myPlace.at = evtPoint(e); drawLive(); return; } // Hình của tôi: bóng mờ theo chuột / ngón tay
  if (app.current) {
    const co = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of co.length ? co : [e]) app.current.pts.push(evtPoint(ev));
    drawLive();
  } else if (app.shapeDrag) {
    const sd = app.shapeDrag;
    const raw = evtPoint(e);
    sd.b = raw;
    if (sd.scene) updateShapeSnap(sd, raw);
    drawLive();
  } else if (gesture?.type === 'move') {
    const p = evtPoint(e);
    if (!gesture.moved) {
      app.undo.push(snapshot()); app.redo = []; gesture.moved = true; overlays.innerHTML = '';
      gesture.top = liveTopStart(gesture.objs); // S4-1: kéo hình dựng / nét mực → chỉ vẽ lại chúng ở lớp trên
    }
    const d = sub(p, gesture.last);
    for (const o of gesture.objs) translate(o, d);
    for (const c of gesture.cards || []) moveCard(c, d); // NV-3: khối 3D / thí nghiệm trong vùng chọn đi theo
    gesture.last = p;
    if (gesture.top) drawLive(); else draw();
  } else if (gesture?.type === 'figpoint') {
    if (!gesture.moved) { app.undo.push(snapshot()); app.redo = []; gesture.moved = true; }
    // Kéo tay chính điểm chạy: bỏ vị trí tạm để điểm theo ngón tay (vị trí kéo tới mới là dữ liệu thật).
    if (run && gesture.fig === run.o && gesture.step.id === run.driver) run.pos = null;
    if (gesture.scene) figDragMove(gesture, evtPoint(e));
    else dragFigurePoint(gesture.fig, gesture.step, evtPoint(e));
    if (run && gesture.fig === run.o) runDragged(); // kéo tay khi đang bật vết: cũng để lại vết
    if (gesture.top) drawLive(); else draw();
  } else if (gesture?.type === 'slider') {
    sliderDrag(gesture, evtPoint(e));
  } else if (gesture?.type === 'lasso') {
    app.lasso.push(evtPoint(e));
    drawLive();
  } else if (gesture?.type === 'erase') {
    const p = evtPoint(e);
    if (dist(p, gesture.start) > 6) gesture.moved = true;
    eraseAt(p, false);
  } else if (gesture?.type === 'scan') {
    app.scanRect = bbox([gesture.from, evtPoint(e)]);
    drawLive();
  }
});

canvas.addEventListener('wheel', (e) => {
  const p = evtPoint(e);
  const plot = app.objects.find((o) => o.type === 'plot' && p.x >= o.x && p.x <= o.x + o.w && p.y >= o.y && p.y <= o.y + o.h);
  if (!plot) return;
  e.preventDefault();
  zoomPlot(plot, Math.exp(-e.deltaY * 0.0015), p);
  draw();
  scheduleSave();
}, { passive: false });

function eraseAt(p, first) {
  const hit = hitTest(p);
  if (!hit || hit === rep?.o) return; // hình đang phát lại: không tẩy
  // Đồ thị chiếm cả khung: chỉ xóa khi CHẠM hẳn vào nó (không xóa khi tẩy lướt qua vùng trống của đồ thị).
  if (hit.type === 'plot' || hit.type === 'image' || hit.type === 'chart') { if (first) gesture.plotCandidate = hit; return; }
  removeObject(hit.id);
  gesture.changed = true;
  draw();
}

function endPointer() {
  activePointer = null;
  liveTopEnd(); // S4-1: thả tay → hình đang kéo về lại lớp đệm
  if (myPlace?.down) { finishMyPlace(); return; } // Hình của tôi: nhấc tay → đặt hình
  if (app.current) {
    const s = app.current;
    app.current = null;
    const t0 = s.pts[0].t;
    app.strokes.push({ id: s.id, tool: s.tool, pen: s.pen, width: s.width,
      pts: s.pts.map((p) => [Math.round(p.x), Math.round(p.y), Math.round(p.t - t0), +p.p.toFixed(2)]) });
    const ink = {
      id: uid(), type: 'ink', color: s.color, width: s.width, pen: s.pen, source: [s.id], createdAt: Date.now(),
      pts: s.pts.map((p) => [Math.round(p.x), Math.round(p.y), +p.p.toFixed(2)]),
    };
    // Trước hàng đợi Nắn chữ: nét nhỏ cạnh hình dựng có thể là kí hiệu (cung góc, góc vuông, gạch, dấu ">").
    let mk = null;
    if (autoMarks && !rep && s.pen !== 'highlighter') { // đang phát lại thì không sửa hình
      try { mk = findMark(ink.pts.map(([x, y]) => ({ x, y }))); } catch (err) { console.warn('Nhận kí hiệu lỗi:', err); }
    }
    if (mk && applyMark(mk)) {
      // pointerdown đã hủy hẹn giờ Nắn chữ: nét này thành kí hiệu thì hẹn lại cho chữ viết trước đó (lỗi S1-6).
      if (autoQueue.length) { clearTimeout(autoTimer); autoTimer = setTimeout(flushAutoPretty, 1200); }
      return;
    }
    mutate(() => app.objects.push(ink));
    if (autoPretty && s.pen !== 'highlighter') queueAutoPretty(ink);
  } else if (app.shapeDrag) {
    const sd = app.shapeDrag;
    app.shapeDrag = null;
    snapHint = null;
    draw();
    finishShape(sd);
  } else if (gesture?.type === 'scan') {
    const r = app.scanRect;
    app.scanRect = null;
    gesture = null;
    draw();
    if (r && r.w > 12 && r.h > 12) scanRegion(r);
  } else if (gesture?.type === 'slider') {
    const g = gesture;
    gesture = null;
    settleLive(g.o, g.moved);
    if (g.moved) changed();
    else if (g.k === 'move') openSliderDialog(g.o, g.step); // chạm vào tên thanh trượt: sửa / xóa
  } else if (gesture?.type === 'lasso') {
    finishLasso(app.lasso);
    app.lasso = null;
    gesture = null;
    draw();
    renderOverlays();
  } else if (gesture?.type === 'move' || gesture?.type === 'figpoint') {
    if (gesture.type === 'figpoint') {
      if (gesture.moved && gesture.scene) figDragEnd(gesture);
      if (gesture.moved && run && gesture.fig === run.o) runDragEnd(gesture.step);
      settleLive(gesture.fig, gesture.moved); // ghi nhánh giao điểm đang thấy vào bước (trước khi lưu)
      snapHint = null;
      draw();
    }
    if (gesture.moved) changed();
    // Chạm mà không kéo: chọn / bỏ chọn phần tử bên trong hình dựng (để dựng nhanh).
    else if (gesture.tap) { applyElemTap(gesture.tap); draw(); renderOverlays(); }
    gesture = null;
  } else if (gesture?.type === 'erase') {
    if (gesture.plotCandidate && !gesture.moved && !gesture.changed) { removeObject(gesture.plotCandidate.id); gesture.changed = true; }
    if (gesture.changed) { app.undo.push(gesture.snap); app.redo = []; changed(); }
    gesture = null;
  }
}
canvas.addEventListener('pointerup', (e) => {
  if (activePointer !== null && e.pointerId !== activePointer) return;
  if (gesture?.type === 'scan') app.scanRect = bbox([gesture.from, evtPoint(e)]);
  endPointer();
});
for (const t of ['pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(t, (e) => { if (e.pointerId === activePointer) endPointer(); });
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ======================= Chữ đẹp tự động =======================
// Bật: viết xong (dừng bút ~1,2 giây) thì các nét vừa viết được gom theo cụm (dòng/từ) và gửi AI đọc;
// chữ/công thức → thay bằng chữ in đẹp; hình vẽ → giữ nguyên nét.
const AUTO_KEY = 'bangve.autopretty';
let autoPretty = false, autoTimer = null, autoBusy = false;
const autoQueue = [];
try { autoPretty = localStorage.getItem(AUTO_KEY) === '1'; } catch { /* bộ nhớ trình duyệt bị chặn */ }

function queueAutoPretty(ink) {
  autoQueue.push(ink);
  clearTimeout(autoTimer);
  autoTimer = setTimeout(flushAutoPretty, 1200);
}
// Cùng một dòng (chồng nhau theo chiều dọc) và cách nhau ít hơn ~1,5 lần chiều cao chữ → cùng một cụm
// (khoảng trắng giữa "y =" và "x² − 3" không được tách công thức làm hai).
function sameLine(a, b) {
  const h = Math.max(a.h, b.h, 20);
  const vOverlap = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  const gap = Math.max(a.minX, b.minX) - Math.min(a.maxX, b.maxX);
  return (vOverlap > -0.3 * h && gap < 1.5 * h) || overlap(a, b, 12);
}
function clusterInks(inks) {
  const groups = [];
  for (const o of inks) {
    const b = objBox(o);
    const hits = groups.filter((g) => sameLine(g.box, b));
    const merged = { inks: [o, ...hits.flatMap((g) => g.inks)], box: b };
    merged.box = bbox(merged.inks.flatMap((k) => k.pts.map(([x, y]) => ({ x, y }))));
    for (const h of hits) groups.splice(groups.indexOf(h), 1);
    groups.push(merged);
  }
  // Gộp tiếp các cụm cùng dòng cho tới khi ổn định (cụm lớn dần sau mỗi lần gộp).
  for (let changedAny = true; changedAny;) {
    changedAny = false;
    outer: for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        if (!sameLine(groups[i].box, groups[j].box)) continue;
        const inksIJ = [...groups[i].inks, ...groups[j].inks];
        groups.splice(j, 1);
        groups[i] = { inks: inksIJ, box: bbox(inksIJ.flatMap((k) => k.pts.map(([x, y]) => ({ x, y })))) };
        changedAny = true;
        break outer;
      }
    }
  }
  return groups;
}
// Cụm nét nhỏ (một chữ cái) nằm sát một hình vẽ = tên đỉnh: giữ nét tay để khoanh vùng biến hình đọc cùng hình,
// không nắn thành chữ in (nắn rồi thì nhãn cũ nằm lại cạnh khối mới, trùng tên).
function isVertexLabel(g) {
  if (g.box.diag > 90) return false;
  const near = { minX: g.box.minX - 45, minY: g.box.minY - 45, maxX: g.box.maxX + 45, maxY: g.box.maxY + 45 };
  return app.objects.some((o) => !g.inks.includes(o) && ['ink', 'polygon', 'segment', 'circle'].includes(o.type)
    && objBox(o).diag > 2.5 * Math.max(g.box.diag, 30) && overlap(objBox(o), near, 0));
}
async function flushAutoPretty() {
  if (autoBusy || app.current || app.scanning) { autoTimer = setTimeout(flushAutoPretty, 600); return; }
  const inks = autoQueue.splice(0).filter((o) => app.objects.includes(o));
  if (!inks.length || !autoPretty || !BOARD.ai_enabled) return;
  autoBusy = true;
  try {
    for (const g of clusterInks(inks)) if (!isVertexLabel(g)) await runScan(g.inks, { auto: true });
  } finally {
    autoBusy = false;
  }
}
function setAutoPretty(on) {
  autoPretty = on;
  try { localStorage.setItem(AUTO_KEY, on ? '1' : '0'); } catch { /* bỏ qua */ }
  const b = $('#btn-autopretty');
  b.classList.toggle('active', on);
  b.setAttribute('aria-pressed', on);
}
$('#btn-autopretty').addEventListener('click', () => {
  setAutoPretty(!autoPretty);
  toast(autoPretty ? 'Đã bật Nắn chữ! Thầy cô cứ viết, dừng bút một chút là mình nắn chữ cho đẹp' : 'Đã tắt Nắn chữ, chữ sẽ giữ nguyên nét tay');
  if (autoPretty) setTool('ink', app.pen === 'hl' ? 0 : app.pen);
});

// ======================= Thanh công cụ (kiểu Scrble Ink) =======================
document.querySelectorAll('[data-icon]').forEach((b) => b.insertAdjacentHTML('afterbegin', ICONS[b.dataset.icon]));
// Số phím tắt ở góc nút (thanh dọc). Bút và Hình vẽ lại icon nên tự gắn lại số trong renderPens/renderShapeButton.
const keyBadge = (b) => (b.dataset.key ? `<span class="key-badge" aria-hidden="true">${b.dataset.key}</span>` : '');
document.querySelectorAll('.rail [data-key][data-icon]').forEach((b) => b.insertAdjacentHTML('beforeend', keyBadge(b)));
document.querySelectorAll('.chrome button[title]').forEach((b) => b.setAttribute('aria-label', b.title.split(' — ')[0]));
// Tooltip riêng thay tooltip mặc định của trình duyệt (đọc từ title, hiện sau 300 ms).
const tip = Object.assign(document.createElement('div'), { className: 'tip' });
document.body.appendChild(tip);
let tipTimer = null;
document.addEventListener('pointerover', (e) => {
  const b = e.target.closest?.('.chrome button[title], .chrome button[data-tip]');
  if (!b || e.pointerType === 'touch') return;
  if (b.title) { b.dataset.tip = b.title; b.removeAttribute('title'); }
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => {
    const [name, desc] = b.dataset.tip.split(' — ');
    tip.textContent = '';
    tip.append(Object.assign(document.createElement('b'), { textContent: name }));
    if (desc) tip.append(Object.assign(document.createElement('span'), { textContent: desc }));
    const r = b.getBoundingClientRect();
    tip.classList.add('show');
    const w = tip.offsetWidth, h = tip.offsetHeight;
    if (b.closest('.rail')) { // thanh dọc: hiện bên phải nút
      tip.style.left = `${r.right + 10}px`;
      tip.style.top = `${r.top + r.height / 2 - h / 2}px`;
    } else {
      tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
      tip.style.top = `${r.top > innerHeight / 2 ? r.top - h - 10 : r.bottom + 10}px`; // thanh dưới: hiện phía trên
    }
  }, 300);
});
document.addEventListener('pointerout', (e) => { if (e.target.closest?.('.chrome')) { clearTimeout(tipTimer); tip.classList.remove('show'); } });
document.addEventListener('pointerdown', () => { clearTimeout(tipTimer); tip.classList.remove('show'); });
document.querySelectorAll('[data-ask]').forEach((b) => b.addEventListener('click', () => ask(b.dataset.ask)));
const penButtons = [...document.querySelectorAll('.tool.pen')];

function renderPens() {
  for (const b of penButtons) {
    const k = b.dataset.pen;
    b.innerHTML = (k === 'hl' ? highlighterIcon(app.pens.hl.color) : penIcon(app.pens.pens[k].color, app.pens.pens[k].width)) + keyBadge(b);
  }
}
// Dạ quang chỉ dùng khi viết; hình chèn, nhóm đang chọn… lấy màu của bút thường dùng gần nhất.
let lastPen = 0;
const currentPenColor = () => (app.tool === 'ink' && app.pen === 'hl' ? app.pens.hl.color : app.pens.pens[lastPen].color);
function setTool(t, pen) {
  if (pen !== undefined) app.pen = pen;
  if (typeof app.pen === 'number') lastPen = app.pen;
  if (textEditing && t !== 'text') closeTextEditor(true);
  app.tool = t;
  app.color = currentPenColor();
  stage.dataset.tool = t;
  document.querySelectorAll('.tool[data-tool]').forEach((b) => {
    const on = b.dataset.tool === t && (t !== 'ink' || b.dataset.pen === String(app.pen));
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  });
  // bỏ chọn kí hiệu / phần tử trong hình dựng khi đổi công cụ
  if (markSel || figSel) { markSel = null; figSel = null; draw(); renderOverlays(); }
  if (t !== 'select' && app.selection.length) { app.selection = []; draw(); }
}

// Chọn màu bút khi đang chọn hình/nhóm → đổi màu luôn những thứ đang chọn.
function recolorSelection(color) {
  const objs = [...app.selection, app.selected].map(byId).filter((o) => o && o.type !== 'plot');
  if (objs.length) mutate(() => objs.forEach((o) => { o.color = color; }));
}

function openPenPopover(b) {
  const k = b.dataset.pen;
  const hl = k === 'hl';
  const cur = hl ? app.pens.hl : app.pens.pens[k];
  const box = penPicker({
    colors: hl ? HL_COLORS : PEN_COLORS, color: cur.color, widths: hl ? null : WIDTHS, width: cur.width,
    onChange: (ch) => {
      Object.assign(cur, ch);
      savePens(app.pens);
      renderPens();
      app.color = currentPenColor();
      if (ch.color) recolorSelection(ch.color);
    },
  });
  if (!hl) { // bút dạ quang không nhận kí hiệu
    const t = document.createElement('button');
    t.className = 'mark-toggle';
    t.title = 'Vẽ cung ở góc, chữ L ở góc vuông, gạch ngang trên đoạn, dấu ">" dọc đoạn — máy tự đổi thành kí hiệu chuẩn';
    const label = () => {
      t.textContent = `${autoMarks ? '☑' : '☐'} Tự nhận kí hiệu`;
      t.classList.toggle('active', autoMarks);
      t.setAttribute('aria-pressed', autoMarks);
    };
    t.addEventListener('click', () => {
      setAutoMarks(!autoMarks);
      label();
      toast(autoMarks ? 'Đã bật: vẽ cung ở góc, chữ L ở góc vuông, gạch trên đoạn là mình đổi thành kí hiệu chuẩn'
        : 'Đã tắt: nét vẽ cạnh hình sẽ giữ nguyên nét tay');
    });
    label();
    box.appendChild(t);
  }
  openPopover(b, box);
}

penButtons.forEach((b) => b.addEventListener('click', () => {
  const pen = b.dataset.pen === 'hl' ? 'hl' : Number(b.dataset.pen);
  if (app.tool === 'ink' && app.pen === pen) { openPenPopover(b); return; }
  closePopover();
  const hadSelection = app.tool === 'select' && (app.selection.length || app.selected);
  setTool('ink', pen);
  if (hadSelection && pen !== 'hl') recolorSelection(app.color);
}));
document.querySelectorAll('.tool[data-tool]:not(.pen):not(#btn-shape):not(#btn-fill)').forEach((b) => b.addEventListener('click', () => {
  closePopover();
  setTool(b.dataset.tool);
}));

// Tô màu: bấm lần đầu chọn công cụ, bấm lần nữa mở bảng màu (màu nhạt, độ đậm, Bỏ tô).
const fillBtn = $('#btn-fill');
function renderFillButton() {
  if (!fillBtn) return;
  const c = fillPrefs.erase ? '#ffffff' : fillPrefs.color;
  fillBtn.innerHTML = `<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M6 13.5 13.5 6l8 8-7.5 7.5a2 2 0 0 1-2.8 0L6 16.3a2 2 0 0 1 0-2.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M6.6 15h14.2l-6.3 6.3a2 2 0 0 1-2.8 0z" fill="${c}" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/><path d="M10 4.5 13.5 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M23.5 17.5c1.2 1.8 1.8 2.9 1.8 3.6a1.8 1.8 0 0 1-3.6 0c0-.7.6-1.8 1.8-3.6z" fill="${c}" stroke="currentColor" stroke-width="1"/>${fillPrefs.erase ? '<path d="M4 24 24 4" stroke="#e03131" stroke-width="2"/>' : ''}</svg>${keyBadge(fillBtn)}`;
}
fillBtn?.addEventListener('click', () => {
  if (app.tool !== 'fill') { closePopover(); setTool('fill'); return; }
  openPopover(fillBtn, fillPicker());
});

const shapeBtn = $('#btn-shape');
function renderShapeButton() {
  const sh = SHAPES.find((x) => x.id === app.shape);
  shapeBtn.innerHTML = shapeIcon(sh) + keyBadge(shapeBtn);
  shapeBtn.title = `Chèn hình: ${sh.name} (phím 7 hoặc S) — bấm lần nữa để chọn hình khác`;
}
shapeBtn.addEventListener('click', () => {
  if (app.tool !== 'shape') { closePopover(); setTool('shape'); return; }
  openPopover(shapeBtn, optionList([
    ...SHAPES.map((sh) => ({ ...sh, icon: shapeIcon(sh), active: sh.id === app.shape })),
    { sep: true },
    // Tam giác biết 3 yếu tố: mở hộp thoại nhập số đo (không đổi hình đang chọn của công cụ Hình).
    { id: '#tri3', name: 'Tam giác theo số đo…', icon: shapeIcon({ svg: '<path d="M4 22 11 6l13 16z"/><path d="M8 15.5l2 .8M16.5 15l-1.8 1M13 22v-1.6"/>' }) },
    { id: '#chart', name: 'Biểu đồ thống kê…', icon: shapeIcon({ svg: '<path d="M4 4v20h20"/><path d="M8 20v-6M13 20V9M18 20v-9"/>' }) },
    // Bài dựng hình mẫu lớp 6–9 (lessons.js): chọn lớp → chọn bài → đặt hình và phát lại từng bước.
    { id: '#lesson', name: 'Bài dựng hình mẫu…', icon: shapeIcon({ svg: '<path d="M5 22h18M8 22 14 6l6 16"/><circle cx="14" cy="6" r="1.6"/><path d="M10.5 15.5h7"/>' }) },
    // Hình của tôi (Prompt 19): thư viện hình giáo viên tự lưu (localStorage), chạm hình rồi chạm lên bảng để đặt.
    { id: '#mylib', name: 'Hình của tôi…', icon: shapeIcon({ svg: '<path d="M6 5h16v19l-8-5-8 5z"/><path d="M11 12l3-4 3 4z"/>' }) },
    // Thí nghiệm có sẵn (ai/sim_lib) cần máy chủ có thư viện thí nghiệm — bản model tự train đã bỏ phần này.
    ...(BOARD.ai_enabled ? [
      { id: '#simlib', name: 'Thí nghiệm có sẵn…', icon: shapeIcon({ svg: '<path d="M11 4h6M12 4v7l-6 11a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2l-6-11V4"/><path d="M8.5 17h11"/>' }) },
    ] : []),
  ], (sh) => {
    if (sh.id === '#tri3') { openTriDialog(); return; }
    if (sh.id === '#chart') { openChartDialog(null); return; }
    if (sh.id === '#lesson') { openLessonDialog(placeLesson); return; }
    if (sh.id === '#mylib') { openMyLibrary(); return; }
    if (sh.id === '#simlib') { openSimLibrary(); return; }
    app.shape = sh.id; renderShapeButton(); setTool('shape');
  }));
});

function setPaper(id, persist = true) {
  app.paper = id;
  stage.dataset.paper = id;
  $('#paper-ind').className = `paper-swatch paper-${id}`;
  $('#btn-paper').title = `Nền giấy: ${PAPERS.find((pp) => pp.id === id)?.name || id} — bấm để đổi`;
  applyView();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', isDarkPaper() ? '#2c5547' : '#f4f6fb');
  S3?.setSolidTheme(isDarkPaper());
  draw();
  for (const v of solidViews.values()) v.view.retheme();
  if (persist) scheduleSave();
}
$('#btn-paper').addEventListener('click', (e) => openPopover(e.currentTarget, optionList([
  ...PAPERS.map((pp) => ({ ...pp, icon: `<i class="paper-swatch paper-${pp.id}"></i>`, active: pp.id === app.paper })),
  { sep: true },
  // Bắt điểm theo ô lưới chỉ có tác dụng với nền Ô li và Bảng xanh kẻ ô (hai nền có lưới).
  { id: '#gridsnap', name: `${gridSnapOn ? '✓ ' : ''}Bắt điểm theo ô lưới`, active: gridSnapOn },
], (pp) => (pp.id === '#gridsnap' ? setGridSnap(!gridSnapOn) : setPaper(pp.id)))));

$('#btn-menu').addEventListener('click', (e) => {
  // S6: web công khai không liệt kê bảng của người khác → "Bảng của tôi" do trình duyệt nhớ. Chạy một người
  // (BOARD_EDIT_LOCK=false) thì máy chủ gửi danh sách như trước.
  const serverBoards = [...$('#board-links').content.querySelectorAll('a')].map((a) => ({
    name: `${a.dataset.current ? '● ' : ''}${a.textContent}`, href: a.getAttribute('href'),
  }));
  const boards = serverBoards.length ? serverBoards : boardMenuItems(loadBoards(localStorage), BOARD.url);
  openPopover(e.currentTarget, optionList([
    { id: 'new', name: '＋ Bảng mới' },
    { sep: true },
    ...boards.slice(0, 12),
    { sep: true },
    { id: 'png', name: 'Xuất ảnh PNG' },
    { id: 'pdf', name: 'Xuất PDF' },
    // Prompt 16: ảnh vùng đang chọn để dán Word (không chọn gì → phần bảng đang xem); ảnh mang dữ liệu để mở lại sửa.
    ...(() => {
      const sel = exportPart().only;
      return [
        { id: 'copyimg', name: sel ? 'Chép hình đang chọn (dán vào Word)' : 'Chép ảnh phần đang xem (dán vào Word)' },
        { id: 'saveimg', name: sel ? 'Lưu ảnh hình đang chọn' : 'Lưu ảnh phần đang xem' },
        { id: 'imgbg', name: `Nền ảnh: ${IMG_BGS.find(([k]) => k === imgBg)[1]} (bấm để đổi)` },
      ];
    })(),
    { sep: true },
    { id: 'calc', name: 'Máy tính cầm tay' },
    ...(aiPickable() ? [{ id: 'ai', name: `Nguồn AI: ${aiLabel()} (bấm để đổi)` }] : []),
    // S6: mã sửa để mở khóa trên máy khác (chỉ máy đang sửa được, đường dẫn mã, khi máy chủ bật khóa sửa).
    ...(CAN_EDIT && BOARD.lock && !BOARD.legacy ? [{ id: 'editcode', name: 'Mã sửa bảng…' }] : []),
    ...(CAN_EDIT ? [
      { sep: true },
      { id: 'clear', name: 'Xóa nội dung trên bảng', danger: true },
      { id: 'delete', name: 'Xóa bảng này', danger: true },
    ] : []),
  ], (it) => {
    if (it.id === 'new') createBoard();
    else if (it.id === 'editcode') openEditCodeDialog();
    else if (it.id === 'calc') toggleCalculator(calcDeps);
    else if (it.id === 'ai') openAiPicker($('#btn-menu'));
    else if (it.id === 'png') exportBoard('png');
    else if (it.id === 'pdf') exportBoard('pdf');
    else if (it.id === 'copyimg') copyPartImage();
    else if (it.id === 'saveimg') savePartImage();
    else if (it.id === 'imgbg') {
      imgBg = IMG_BGS[(IMG_BGS.findIndex(([k]) => k === imgBg) + 1) % IMG_BGS.length][0];
      try { localStorage.setItem(IMG_BG_KEY, imgBg); } catch { /* trình duyệt chặn localStorage */ }
      toast(`Ảnh chép / lưu từ nay có nền ${IMG_BGS.find(([k]) => k === imgBg)[1]}`);
    }
    else if (it.id === 'clear') clearBoard();
    else if (it.id === 'delete') deleteBoard();
  }));
});

// Xóa bảng đang mở: máy chủ chỉ đưa vào thùng rác (khôi phục được ở /admin/), rồi chuyển sang bảng khác.
async function deleteBoard() {
  const title = $('#board-title').value.trim() || 'này';
  if (!confirm(`Xóa bảng "${title}"?\n\nBảng sẽ biến mất khỏi danh sách. Chỉ người quản trị khôi phục lại được.`)) return;
  clearTimeout(saveTimer);
  for (let i = 0; i < 50 && saving; i++) await new Promise((r) => setTimeout(r, 100)); // đợi lần lưu đang chạy xong
  clearTimeout(saveTimer);
  try {
    const res = await fetch(BOARD_API, { method: 'DELETE', headers: { 'X-CSRFToken': CSRF } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || (res.status === 403 ? 'phiên làm việc hết hạn — hãy tải lại trang' : `máy chủ trả lỗi ${res.status}`));
    dirty = false; // bảng đã xóa: không lưu nữa, không hỏi "rời trang?"
    saveBoards(localStorage, forgetBoard(loadBoards(localStorage), BOARD.url)); // bỏ khỏi "Bảng của tôi"
    window.location.href = data.next || '/';
  } catch (err) {
    toast(`⚠ Chưa xóa được bảng (${err.message === 'Failed to fetch' ? 'mất kết nối mạng' : err.message})`, { error: true });
    if (dirty) scheduleSave();
  }
}

// Tạo bảng mới bằng POST (có CSRF), lưu nốt bảng hiện tại trước khi rời đi.
async function createBoard() {
  for (let i = 0; i < 50 && hasUnsaved() && !saveError; i++) { await save(); await new Promise((r) => setTimeout(r, 100)); }
  const f = Object.assign(document.createElement('form'), { method: 'post', action: $('#new-board-link').content.querySelector('a').getAttribute('href') });
  f.appendChild(Object.assign(document.createElement('input'), { type: 'hidden', name: 'csrfmiddlewaretoken', value: CSRF }));
  document.body.appendChild(f);
  f.submit();
}

// ======================= S6: chỉ xem / mã sửa bảng =======================
// Máy không có quyền sửa (không có cookie khóa sửa của bảng, không phải quản trị): xem, cuộn, xuất ảnh được; công cụ vẽ,
// Hoàn tác, Thầy Bút, đổi tên / nền ẩn; không tự lưu. Thanh dưới màn hình: "Chỉ xem – nhập mã sửa để sửa".
// Máy chủ vẫn tự kiểm quyền ở mọi lần ghi (403) — phần này chỉ để giao diện không cho vẽ rồi mất.
const VIEW_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'Escape', 'F11']);
function rememberThisBoard() {
  if (!CAN_EDIT || BOARD.legacy) return; // bảng cũ mở bằng số: không nhớ (đường dẫn số không phải của "Bảng của tôi")
  saveBoards(localStorage, rememberBoard(loadBoards(localStorage), { url: BOARD.url, title: $('#board-title').value }));
}
const errText = (err) => (err.message === 'Failed to fetch' ? 'mất kết nối mạng' : err.message);
async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': CSRF }, body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || (res.status === 403 ? 'phiên làm việc hết hạn — hãy tải lại trang' : `máy chủ trả lỗi ${res.status}`));
  return data;
}
function setupViewOnly() {
  document.body.classList.add('readonly');
  Object.assign($('#board-title'), { readOnly: true, title: 'Chỉ xem' });
  $('#ro-bar').hidden = false;
  if (BOARD.legacy) {
    $('#ro-msg').textContent = 'Bảng cũ – chỉ xem. Muốn sửa: xin quản trị viên đường dẫn mới và mã sửa của bảng.';
    $('#ro-form').hidden = true;
  }
  const inp = $('#ro-code');
  inp.addEventListener('input', () => { inp.value = formatEditCode(inp.value); });
  $('#ro-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!editCodeComplete(inp.value)) { toast('⚠ Mã sửa gồm 8 kí tự, dạng XXXX-XXXX', { error: true }); inp.focus(); return; }
    const btn = $('#ro-form .ro-go');
    btn.disabled = true;
    try {
      await postJson(`${BOARD.url}unlock/`, { code: inp.value });
      toast('✓ Đã mở khóa — máy này sửa được bảng');
      window.location.reload(); // tải lại để máy chủ cấp đủ quyền (cookie khóa sửa vừa đặt)
    } catch (err) {
      toast(`⚠ ${errText(err)}`, { error: true });
      btn.disabled = false;
      inp.select();
    }
  });
  // Chặn thao tác ghi ở pha bắt (capture) trên window → chạy trước mọi trình xử lý của bảng.
  const stop = (e) => e.stopImmediatePropagation();
  window.addEventListener('pointerdown', (e) => { if (e.target === canvas) stop(e); }, true);
  window.addEventListener('dblclick', (e) => { if (e.target === canvas) stop(e); }, true);
  window.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || VIEW_KEYS.has(e.key)) return;
    if ((e.ctrlKey || e.metaKey) && 'cp'.includes(e.key.toLowerCase())) return; // chép, in
    stop(e);
  }, true);
  for (const t of ['paste', 'drop', 'dragover']) {
    window.addEventListener(t, (e) => {
      if (e.target.closest?.('input, textarea')) return;
      if (t !== 'paste') e.preventDefault(); // thả tệp vào trang: không để trình duyệt mở tệp thay trang bảng
      stop(e);
    }, true);
  }
}

// Menu ☰ → "Mã sửa bảng…": đường dẫn + tạo mã sửa (XXXX-XXXX) để mở khóa trên máy khác. Máy chủ chỉ lưu băm nên mã chỉ
// hiện MỘT lần lúc tạo; quên thì tạo mã mới (mã cũ hết hiệu lực, máy đã mở khóa vẫn sửa được).
let ecDlg = null;
function openEditCodeDialog() {
  if (!ecDlg) {
    ecDlg = Object.assign(document.createElement('div'), { className: 'tri-dlg ec-dlg', hidden: true });
    ecDlg.setAttribute('role', 'dialog');
    ecDlg.setAttribute('aria-modal', 'true');
    ecDlg.setAttribute('aria-label', 'Mã sửa bảng');
    ecDlg.addEventListener('pointerdown', (e) => { if (e.target === ecDlg) ecDlg.hidden = true; });
    ecDlg.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') ecDlg.hidden = true; });
    document.body.appendChild(ecDlg);
  }
  renderEditCode(null);
  ecDlg.hidden = false;
}
function renderEditCode(code) {
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text != null ? { textContent: text } : {});
  const url = `${window.location.origin}${BOARD.url}`;
  ecDlg.textContent = '';
  const box = el('div', 'tri-box ec-box');
  const head = el('div', 'tri-head');
  const close = el('button', 'icon-btn', '✕');
  Object.assign(close, { type: 'button', title: 'Đóng (Esc)' });
  close.addEventListener('click', () => { ecDlg.hidden = true; });
  head.append(el('b', '', 'Mã sửa bảng'), close);
  const body = el('div', 'ec-body');
  body.append(el('p', '', 'Sửa bảng này trên máy khác (tivi, máy lớp): mở đường dẫn dưới, gõ mã sửa vào ô "Mã sửa" ở thanh dưới màn hình rồi bấm Mở khóa. Không có mã thì máy khác chỉ xem được.'));
  const row = el('div', 'ec-link');
  const link = el('input');
  Object.assign(link, { readOnly: true, value: url });
  link.setAttribute('aria-label', 'Đường dẫn bảng');
  link.addEventListener('focus', () => link.select());
  const copy = el('button', '', 'Chép');
  copy.type = 'button';
  copy.addEventListener('click', () => {
    navigator.clipboard?.writeText(url).then(() => toast('Đã chép đường dẫn'), () => { link.select(); toast('Chọn sẵn đường dẫn — bấm Ctrl+C để chép'); });
  });
  row.append(link, copy);
  body.append(row);
  if (code) {
    body.append(el('div', 'ec-code', code), el('p', 'ec-warn', 'Mã chỉ hiện lần này — hãy ghi lại ngay. Quên thì tạo mã mới.'));
  } else {
    const at = BOARD.edit_code_at ? new Date(BOARD.edit_code_at).toLocaleString('vi-VN') : '';
    body.append(el('p', 'ec-note', at
      ? `Bảng đã có mã sửa (tạo lúc ${at}). Máy chủ không giữ mã gốc nên không xem lại được — quên thì tạo mã mới (mã cũ hết hiệu lực, máy đã mở khóa vẫn sửa được).`
      : 'Bảng chưa có mã sửa.'));
  }
  const btns = el('div', 'tri-btns');
  const make = el('button', 'pri', code ? 'Tạo mã khác' : 'Tạo mã sửa mới');
  make.type = 'button';
  make.addEventListener('click', async () => {
    if ((BOARD.edit_code_at || code) && !confirm('Tạo mã mới thì mã cũ hết hiệu lực. Tiếp tục?')) return;
    make.disabled = true;
    try {
      const data = await postJson(`${BOARD.url}edit-code/`);
      BOARD.edit_code_at = data.at;
      renderEditCode(data.code);
    } catch (err) {
      toast(`⚠ Chưa tạo được mã sửa (${errText(err)})`, { error: true });
      make.disabled = false;
    }
  });
  btns.append(make);
  body.append(btns);
  box.append(head, body);
  ecDlg.append(box);
  ecDlg.tabIndex = -1;
  ecDlg.focus(); // Esc đóng được ngay (cả sau khi tạo mã: nút vừa bấm đã bị thay)
}

function clearBoard() {
  if (!app.objects.length && !app.solids.length && !app.sims.length) return;
  if (!confirm('Xóa toàn bộ nội dung trên bảng? (Có thể hoàn tác)')) return;
  mutate(() => { app.objects = []; app.solids = []; app.sims = []; app.selected = null; app.selection = []; rebuildSolids(); syncCards(); });
}
$('#btn-undo').addEventListener('click', undo);
$('#btn-redo').addEventListener('click', redo);

// Phím Windows: Windows nuốt tổ hợp (Win+Shift+S chụp màn hình…) nên trang chỉ nhận Shift+S, không có metaKey → tưởng phím tắt
// "S" (đổi sang công cụ Hình, giáo viên tưởng bảng bị treo). Nhớ phím Windows đang giữ để bỏ qua; mất focus thì quên.
let winKeyDown = false;
document.addEventListener('keyup', (e) => { if (e.key === 'Meta' || e.key === 'OS') winKeyDown = false; });
window.addEventListener('blur', () => { winKeyDown = false; });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Meta' || e.key === 'OS') { winKeyDown = true; return; }
  if (e.target.closest?.('input, textarea, select')) return;
  const k = e.key.toLowerCase();
  if (k === 'escape' && rep) { replayStop(); return; }
  if (k === 'escape' && run) { runStop(); return; }
  if (k === 'escape' && tfPick) { tfPickStop(); return; }
  if (k === 'escape' && figSel) { figSel = null; draw(); renderOverlays(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
  else if (e.ctrlKey || e.metaKey || e.altKey || winKeyDown) return;
  else if (e.shiftKey && k.length === 1) return; // Shift + chữ/số không phải phím tắt của bảng
  else if (['pagedown', 'pageup', 'home', 'end'].includes(k)) {
    e.preventDefault();
    if (k === 'home') scrollToY(0);
    else if (k === 'end') scrollToY(isNotebook() ? pageCount() * pageStride() : Math.max(0, contentBottom() - H * 0.7));
    else if (!isNotebook()) scrollStep(k === 'pagedown' ? 1 : -1);
    else scrollToPage(currentPage() + (k === 'pagedown' ? 1 : -1));
  }
  else if (k === 'delete' || k === 'backspace') {
    if (markSel) { deleteMarkSel(); return; }
    // Đang chọn phần tử trong hình dựng: Delete chỉ bỏ chọn (không xóa cả hình cho khỏi mất của).
    if (figSel) { figSel = null; draw(); renderOverlays(); return; }
    const ids = app.selection.length ? app.selection : byId(app.selected) ? [app.selected] : [];
    const card = !ids.length && [...solidViews, ...simViews].find(([id]) => id === app.selected);
    if (ids.length) {
      mutate(() => {
        const gone = new Set(ids.filter((id) => cardById(id))); // NV-3: vùng chọn có cả khối 3D / thí nghiệm
        ids.forEach(removeObject); app.selection = [];
        if (gone.size) { app.solids = app.solids.filter((c) => !gone.has(c.id)); app.sims = app.sims.filter((c) => !gone.has(c.id)); syncCards(); }
      });
    }
    else if (card) card[1].el.querySelector('.icon-btn[title^="Xóa"]')?.click();
  }
  else if (k >= '1' && k <= '7' && k.length === 1) {
    // Phím số theo thứ tự thanh công cụ dọc: 3 bút, dạ quang, tẩy, chọn, hình.
    closePopover();
    const RAIL = [['ink', 0], ['ink', 1], ['ink', 2], ['ink', 'hl'], ['eraser'], ['select'], ['shape']];
    setTool(...RAIL[Number(k) - 1]);
  }
  else if (k === '8') $('#btn-image').click();
  else if (k === '9' || k === 't') setTool('text');
  else if (k === 'p' || k === 'b') setTool('ink', app.pen === 'hl' ? 0 : app.pen);
  else if (k === 'h') setTool('ink', 'hl');
  else if (k === 's') setTool('shape');
  else if (k === 'q') setTool('scan');
  else if (k === 'v') setTool('select');
  else if (k === 'e') setTool('eraser');
});

// ======================= Xuất PNG / PDF =======================
function paintPaper(g, w, h, y0 = 0) {
  g.fillStyle = app.paper === 'board' ? '#1f3a33' : app.paper === 'greenboard' ? '#2c5547' : '#ffffff';
  g.fillRect(0, 0, w, h);
  g.lineWidth = 1;
  g.beginPath();
  if (isNotebook()) {
    // Từng trang vở trong vùng [y0, y0 + h): dòng kẻ, lề đỏ; khe giữa các trang (kiểu cách trang) tô xám.
    const st = pageStride();
    g.strokeStyle = 'rgba(43,127,255,.22)';
    for (let top = Math.floor(y0 / st) * st; top < y0 + h; top += st) {
      for (let y = top + NB.top; y < top + PAGE_H; y += NB.line) { g.moveTo(0, y - y0 + 0.5); g.lineTo(w, y - y0 + 0.5); }
    }
    g.stroke();
    g.beginPath();
    g.strokeStyle = 'rgba(224,49,49,.45)';
    g.moveTo(NB.margin + 0.5, 0); g.lineTo(NB.margin + 0.5, h);
    g.stroke();
    g.fillStyle = '#e3e7ec';
    if (st > PAGE_H) for (let top = Math.floor(y0 / st) * st; top < y0 + h; top += st) g.fillRect(0, top + PAGE_H - y0, w, st - PAGE_H);
    return;
  } else if (app.paper === 'greenboard') {
    // Đường kẻ bám theo tọa độ bảng (vùng xuất bắt đầu ở y0 khi bảng đã cuộn xuống).
    g.strokeStyle = 'rgba(255,255,255,.14)';
    for (let x = 0; x <= w; x += 48) { g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); }
    for (let y = Math.ceil(y0 / 48) * 48 - y0; y <= h; y += 48) { g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); }
  } else if (app.paper === 'grid') {
    g.strokeStyle = 'rgba(43,127,255,.10)';
    for (let x = 0; x <= w; x += 28) { g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); }
    for (let y = Math.ceil(y0 / 28) * 28 - y0; y <= h; y += 28) { g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); }
  } else if (app.paper === 'lined') {
    g.strokeStyle = 'rgba(43,127,255,.16)';
    for (let y = Math.ceil((y0 + 1) / 36) * 36 - y0; y <= h; y += 36) { g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); }
  }
  g.stroke();
}
// Ảnh của vùng bảng [y0, y0 + h) (mặc định: phần đang nhìn thấy). Vẽ lại từ dữ liệu nên xuất được cả trang chưa cuộn tới.
function renderBoardImage(scale = 2, y0 = VY(), h = H) {
  const c = document.createElement('canvas');
  c.width = Math.round(W * scale); c.height = Math.round(h * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  paintPaper(g, W, h, y0);
  g.translate(0, -y0);
  const ui = { selected: app.selected, selection: app.selection, lasso: app.lasso, scanRect: app.scanRect };
  Object.assign(app, { selected: null, selection: [], lasso: null, scanRect: null });
  const screen = ctx;
  ctx = g;
  try {
    for (const o of app.objects) if (o.type === 'image') drawObject(o);
    for (const o of app.objects) if (o.type === 'plot' || o.type === 'chart') drawObject(o);
    for (const o of app.objects) if (o.type !== 'plot' && o.type !== 'image' && o.type !== 'chart') drawObject(o);
  } finally {
    ctx = screen;
    Object.assign(app, ui);
  }
  for (const o of app.objects) {
    if (prettyOf(o) !== 'math' || o.userHidden) continue; // đối tượng ẩn không xuất (Prompt 18)
    drawPrettyText({ ...o, read: { ...o.read, text: o.read.text || o.read.latex } }, g);
  }
  for (const o of app.objects) {
    if (o.type !== 'text' || o.userHidden) continue;
    drawTextCanvas(g, o);
  }
  draw();
  const sr = stage.getBoundingClientRect();
  for (const s of app.solids) {
    const v = solidViews.get(s.id);
    const gl = v?.el.querySelector('.view canvas');
    if (!gl) continue;
    g.drawImage(gl, s.x, s.y, s.w, s.h);
    g.font = 'italic 600 17px Georgia, "Times New Roman", serif';
    g.fillStyle = isDarkPaper() ? '#fff3bf' : '#10203a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    v.el.querySelectorAll('.lbl3d').forEach((l) => {
      if (!l.textContent || getComputedStyle(l).display === 'none') return;
      const r = l.getBoundingClientRect();
      g.fillText(l.textContent, r.left + r.width / 2 - sr.left, r.top + r.height / 2 - sr.top + VY());
    });
  }
  // Thí nghiệm chạy trong iframe cách ly nên không chụp được — ghi khung + tên.
  for (const m of app.sims) {
    g.fillStyle = '#f3f4f6'; g.strokeStyle = '#d1d5db'; g.lineWidth = 1;
    g.fillRect(m.x, m.y, m.w, m.h); g.strokeRect(m.x + 0.5, m.y + 0.5, m.w, m.h);
    g.fillStyle = '#374151'; g.font = '600 16px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`Thí nghiệm: ${m.title}`, m.x + m.w / 2, m.y + m.h / 2);
  }
  return c;
}
function loadScript(src) {
  return new Promise((ok, fail) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = ok;
    el.onerror = () => fail(new Error('Không tải được thư viện xuất PDF'));
    document.head.appendChild(el);
  });
}
async function exportBoard(kind) {
  const name = ($('#board-title').value || 'bang-ve').trim().replace(/[\\/:*?"<>|]+/g, '-');
  // Vở: PNG là trang đang xem, PDF gồm mọi trang có nội dung (mỗi trang vở một trang PDF).
  const nb = isNotebook(), st = pageStride();
  if (kind === 'png') {
    const url = (nb ? renderBoardImage(2, currentPage() * st, PAGE_H) : renderBoardImage()).toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}.png`;
    a.click();
    return;
  }
  try {
    // K-11: jsPDF để trong static/boards/vendor/ (chạy không cần mạng ngoài); CDN chỉ dự phòng.
    if (!window.jspdf) {
      await loadScript(new URL('../vendor/jspdf/jspdf.umd.min.js', import.meta.url).href)
        .catch(() => loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'));
    }
    const { jsPDF } = window.jspdf;
    // Nền thường đã cuộn xuống viết tiếp: mỗi màn hình có nội dung là một trang PDF.
    const ph = nb ? PAGE_H : H, orientation = W >= ph ? 'landscape' : 'portrait', step = nb ? st : H;
    const pdf = new jsPDF({ orientation, unit: 'px', format: [W, ph], hotfixes: ['px_scaling'] });
    const n = nb ? contentPages() : Math.max(1, Math.ceil(contentBottom() / Math.max(H, 1)));
    for (let i = 0; i < n; i++) {
      if (i) pdf.addPage([W, ph], orientation);
      // JPEG 0,85 (nền giấy luôn tô kín nên không lo nền trong suốt): ~1 MB/trang thay vì ~30 MB PNG không nén (S5).
      pdf.addImage(renderBoardImage(2, i * step, ph).toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, W, ph);
    }
    pdf.save(`${name}.pdf`);
  } catch (err) {
    toast(`⚠ Mình chưa xuất được file (${err.message})`);
  }
}

// ======================= Chép / lưu ảnh hình đang chọn — ảnh mở lại sửa được (png.js, Prompt 16) =======================
// Ảnh vùng các đối tượng đang chọn (không chọn gì → phần bảng đang xem), phóng ×4, ghi pHYs để Word chèn đúng cỡ
// (1 cm = 40 px ở 100%), nhúng JSON các đối tượng vào khối tEXt "BangDayHocAI". Dán (Ctrl+V) hoặc kéo ảnh đó vào bảng
// → hỏi "Mở lại thành hình sửa được?" → thêm lại đúng các đối tượng (id mới).
// Chuyển từ HinhHocTHCS (tác giả cho phép): xuất hình 1112–1192 (chép ảnh + HTML có cỡ cm, pHYs), khối hinhsuajs (tEXt).
const IMG_BG_KEY = 'bangve.imgbg';
const IMG_BGS = [['none', 'trong suốt'], ['white', 'trắng'], ['grid', 'trắng, kẻ ô li']];
const LAST_COPY_KEY = 'bangve.lastcopy';
let imgBg = 'none';
try { const v = localStorage.getItem(IMG_BG_KEY); if (IMG_BGS.some(([k]) => k === v)) imgBg = v; } catch { /* trình duyệt chặn localStorage */ }
// { w, h, fp, data, t } ảnh vừa chép: Chrome mã hóa lại ảnh khi chép (mất tEXt) → nhận ra theo kích thước + dấu vân ảnh.
// Giữ trong bộ nhớ + sessionStorage (S5): trước đây ghi tới 1,5 MB vào localStorage, chung hạn mức với "Hình của tôi".
let lastCopy = null;
try { localStorage.removeItem(LAST_COPY_KEY); } catch { /* bản cũ để lại; bị chặn thì thôi */ }

const boardFileName = () => ($('#board-title').value || 'bang-ve').trim().replace(/[\\/:*?"<>|]+/g, '-') || 'bang-ve';
function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
const cmText = (px) => (px / 40).toFixed(1).replace('.', ',');

// Những gì sẽ xuất: các đối tượng đang chọn; không chọn gì → mọi thứ trong phần bảng đang xem.
function exportPart() {
  const ids = new Set(app.selection.length ? app.selection : [app.selected]);
  let objs = app.objects.filter((o) => ids.has(o.id) && !o.userHidden);
  let cards = [...app.solids, ...app.sims].filter((c) => ids.has(c.id));
  const only = objs.length + cards.length > 0;
  const cardBox = (c) => ({ minX: c.x, minY: c.y, maxX: c.x + c.w, maxY: c.y + c.h });
  let box;
  if (only) {
    const bs = [...objs.map(objBox), ...cards.map(cardBox)];
    const pad = 16;
    const x0 = Math.floor(Math.min(...bs.map((b) => b.minX)) - pad), y0 = Math.floor(Math.min(...bs.map((b) => b.minY)) - pad);
    box = { x: x0, y: y0, w: Math.ceil(Math.max(...bs.map((b) => b.maxX)) + pad - x0), h: Math.ceil(Math.max(...bs.map((b) => b.maxY)) + pad - y0) };
  } else {
    box = { x: 0, y: Math.round(VY()), w: Math.round(W), h: Math.round(H) };
    const view = { minX: box.x, minY: box.y, maxX: box.x + box.w, maxY: box.y + box.h };
    objs = app.objects.filter((o) => !o.userHidden && overlap(objBox(o), view, 0));
    cards = [...app.solids, ...app.sims].filter((c) => overlap(cardBox(c), view, 0));
  }
  return { objs, cards, only, box };
}

// Vẽ riêng các đối tượng `objs` (+ thẻ 3D/thí nghiệm) trong khung `box` (tọa độ bảng) → canvas phóng `scale` lần.
function renderPartImage({ objs, cards, box }, scale, bg) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(box.w * scale)); c.height = Math.max(1, Math.round(box.h * scale));
  const g = c.getContext('2d');
  g.scale(scale, scale);
  g.translate(-box.x, -box.y);
  if (bg !== 'none') { g.fillStyle = '#ffffff'; g.fillRect(box.x, box.y, box.w, box.h); }
  if (bg === 'grid') {
    // Ô li 0,5 cm (20 px), đường đậm hơn mỗi 1 cm.
    for (let i = 0; i * 20 <= Math.max(box.w, box.h); i++) {
      g.strokeStyle = i % 2 ? 'rgba(43,127,255,.14)' : 'rgba(43,127,255,.26)';
      g.lineWidth = 1 / Math.max(1, scale / 2);
      g.beginPath();
      if (i * 20 <= box.w) { g.moveTo(box.x + i * 20, box.y); g.lineTo(box.x + i * 20, box.y + box.h); }
      if (i * 20 <= box.h) { g.moveTo(box.x, box.y + i * 20); g.lineTo(box.x + box.w, box.y + i * 20); }
      g.stroke();
    }
  }
  const ui = { selected: app.selected, selection: app.selection, lasso: app.lasso, scanRect: app.scanRect, paper: app.paper };
  Object.assign(app, { selected: null, selection: [], lasso: null, scanRect: null });
  // Ảnh dán vào Word (giấy trắng): bảng đen thì vẽ như giấy trắng để mực tối không thành phấn trắng.
  if (isDarkPaper()) app.paper = 'plain';
  const screen = ctx;
  ctx = g;
  try {
    for (const o of objs) if (o.type === 'image') drawObject(o);
    for (const o of objs) if (o.type === 'plot' || o.type === 'chart') drawObject(o);
    for (const o of objs) if (o.type !== 'plot' && o.type !== 'image' && o.type !== 'chart') drawObject(o);
    for (const o of objs) {
      if (prettyOf(o) !== 'math') continue;
      drawPrettyText({ ...o, read: { ...o.read, text: o.read.text || o.read.latex } }, g);
    }
    for (const o of objs) {
      if (o.type !== 'text') continue;
      drawTextCanvas(g, o);
    }
  } finally {
    ctx = screen;
    Object.assign(app, ui);
  }
  const sr = stage.getBoundingClientRect();
  for (const s of cards) {
    const v = solidViews.get(s.id);
    const gl = v?.el.querySelector('.view canvas');
    if (gl) {
      g.drawImage(gl, s.x, s.y, s.w, s.h);
      g.font = 'italic 600 17px Georgia, "Times New Roman", serif';
      g.fillStyle = '#10203a'; g.textAlign = 'center'; g.textBaseline = 'middle';
      v.el.querySelectorAll('.lbl3d').forEach((l) => {
        if (!l.textContent || getComputedStyle(l).display === 'none') return;
        const r = l.getBoundingClientRect();
        g.fillText(l.textContent, r.left + r.width / 2 - sr.left, r.top + r.height / 2 - sr.top + VY());
      });
    } else if (cardKind(s) === 'sim') {
      // Thí nghiệm chạy trong iframe cách ly nên không chụp được — ghi khung + tên (như khi xuất PNG cả bảng).
      g.fillStyle = '#f3f4f6'; g.strokeStyle = '#d1d5db'; g.lineWidth = 1;
      g.fillRect(s.x, s.y, s.w, s.h); g.strokeRect(s.x + 0.5, s.y + 0.5, s.w, s.h);
      g.fillStyle = '#374151'; g.font = '600 16px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`Thí nghiệm: ${s.title}`, s.x + s.w / 2, s.y + s.h / 2);
    }
  }
  draw();
  return c;
}

// PNG của phần đang chọn: ×4 (vùng lớn thì giảm để ảnh không quá ~36 triệu điểm ảnh), pHYs, dữ liệu hình trong tEXt.
async function partPng() {
  const part = exportPart();
  if (!part.objs.length && !part.cards.length) return null;
  const { box } = part;
  const scale = Math.max(1, Math.min(4, Math.floor(Math.sqrt(36e6 / Math.max(1, box.w * box.h)))));
  const cv = renderPartImage(part, scale, imgBg);
  const blob = await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('trình duyệt không tạo được ảnh'))), 'image/png'));
  let png = setDpi(new Uint8Array(await blob.arrayBuffer()), pxPerMeter(scale));
  const assets = Object.fromEntries(part.objs.filter((o) => o.type === 'image' && imageData.has(o.asset)).map((o) => [o.asset, imageData.get(o.asset)]));
  // Thí nghiệm kèm mã HTML (mở lại không phải gọi AI viết lại); mã quá lớn thì không kèm và báo (S5).
  const cards = part.cards.map((c) => (cardKind(c) === 'sim' && simHtml.get(c.id) ? { ...c, html: simHtml.get(c.id) } : c));
  const bigSims = cards.filter((c) => typeof c.html === 'string' && c.html.length > SIM_HTML_MAX).length;
  const data = packBoardData({ objects: part.objs, cards, assets, box }, { resolveEnd, segLabel });
  try { png = addText(png, PNG_KEY, asciiJson(data)); } catch (err) { console.warn('Không nhúng được dữ liệu hình vào ảnh', err); }
  if (bigSims) toast(`⚠ ${bigSims} thí nghiệm quá lớn nên ảnh không kèm mã — mở lại từ ảnh sẽ phải dựng lại thí nghiệm đó`, { error: true });
  return { png, data, box, only: part.only, px: { w: cv.width, h: cv.height }, cv };
}
const partWhat = (r) => (r.only ? 'hình đang chọn' : 'phần bảng đang xem');

async function savePartImage() {
  let r;
  try { r = await partPng(); } catch (err) { toast(`⚠ Mình chưa lưu được ảnh (${err.message})`, { error: true }); return; }
  if (!r) { toast('Phần bảng này chưa có gì để lưu ảnh'); return; }
  downloadBlob(new Blob([r.png], { type: 'image/png' }), `${boardFileName()}-hinh.png`);
  toast(`✓ Đã lưu ảnh ${partWhat(r)} (${cmText(r.box.w)} × ${cmText(r.box.h)} cm). Kéo ảnh này vào bảng là sửa tiếp được`);
}

async function copyPartImage() {
  // Bắt đầu vẽ ngay trong lúc còn "thao tác của người dùng" (trình duyệt chỉ cho chép ảnh ngay sau khi bấm).
  const job = partPng();
  try {
    if (!(navigator.clipboard?.write && window.ClipboardItem)) throw new Error('no clipboard');
    const pngP = job.then((r) => { if (!r) throw new Error('empty'); return new Blob([r.png], { type: 'image/png' }); });
    // Kèm HTML có cỡ theo cm: Word dán đúng kích thước; bản HTML giữ nguyên ảnh gốc (có dữ liệu hình) để dán lại vào bảng.
    const htmlP = job.then((r) => {
      if (!r) throw new Error('empty');
      const wcm = r.box.w / 40, hcm = r.box.h / 40;
      return new Blob([`<img src="data:image/png;base64,${toBase64(r.png)}" width="${Math.round((wcm / 2.54) * 96)}" height="${Math.round((hcm / 2.54) * 96)}" style="width:${wcm.toFixed(2)}cm;height:${hcm.toFixed(2)}cm" alt="Hình vẽ – Bảng dạy học AI">`], { type: 'text/html' });
    });
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngP, 'text/html': htmlP })]);
    const r = await job;
    rememberCopy(r);
    toast(`✓ Đã chép ${partWhat(r)} (${cmText(r.box.w)} × ${cmText(r.box.h)} cm). Mở Word / PowerPoint và bấm Ctrl+V`);
  } catch (err) {
    let r = null;
    try { r = await job; } catch (e) { toast(`⚠ Mình chưa chép được ảnh (${e.message})`, { error: true }); return; }
    if (!r) { toast('Phần bảng này chưa có gì để chép'); return; }
    downloadBlob(new Blob([r.png], { type: 'image/png' }), `${boardFileName()}-hinh.png`);
    toast('Trình duyệt không cho chép ảnh nên mình đã tải ảnh xuống. Trong Word chọn Chèn → Ảnh → chọn tệp này nhé');
  }
}
const canvasPrint = (cv) => {
  const g = cv.getContext('2d', { willReadFrequently: true });
  return pixelPrint(cv.width, cv.height, (y) => g.getImageData(0, y, cv.width, 1).data);
};
function rememberCopy(r) {
  let fp = null;
  try { fp = canvasPrint(r.cv); } catch { fp = null; }
  lastCopy = { w: r.px.w, h: r.px.h, fp, data: r.data, t: Date.now() };
  try {
    const s = JSON.stringify(lastCopy);
    if (s.length < 1.5e6) sessionStorage.setItem(LAST_COPY_KEY, s); else sessionStorage.removeItem(LAST_COPY_KEY);
  } catch { /* sessionStorage đầy hoặc bị chặn: vẫn còn bản trong bộ nhớ */ }
}
// Ảnh dán vào trùng kích thước VÀ dấu vân ảnh với ảnh vừa chép (trong 6 giờ) → coi là ảnh đó (Chrome đã xóa tEXt khi chép).
async function recentCopy(u8) {
  let lc = lastCopy;
  if (!lc) try { lc = JSON.parse(sessionStorage.getItem(LAST_COPY_KEY) || 'null'); } catch { lc = null; }
  if (!lc?.fp || !(Date.now() - lc.t < 6 * 3600e3)) return null;
  let sz = null;
  try { sz = pngSize(u8); } catch { return null; }
  if (!sz || sz.w !== lc.w || sz.h !== lc.h) return null;
  let bmp = null;
  try {
    bmp = await createImageBitmap(new Blob([u8], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const cv = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
    cv.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0);
    return canvasPrint(cv) === lc.fp ? parseBoardData(JSON.stringify(lc.data)) : null;
  } catch { return null; } finally { bmp?.close(); }
}

// Dán / kéo thả ảnh: ảnh xuất từ bảng (có dữ liệu hình) → hỏi mở lại thành hình sửa được; còn lại chèn ảnh như cũ.
async function reopenOrInsert(files, html, at, fromClipboard) {
  let data = null, htmlBytes = null;
  for (const f of files) {
    if (f.type !== 'image/png' && !/\.png$/i.test(f.name || '')) continue;
    try {
      const u = new Uint8Array(await f.arrayBuffer());
      data = boardDataOfPng(u) || (fromClipboard ? await recentCopy(u) : null);
    } catch { data = null; }
    if (data) break;
  }
  if (!data && html) {
    for (const url of htmlPngUrls(html)) {
      const u = dataUrlBytes(url);
      data = u && boardDataOfPng(u);
      if (data) { htmlBytes = u; break; }
    }
  }
  if (data && confirm('Ảnh này được xuất từ Bảng dạy học AI.\n\nMở lại thành hình sửa được?\n(OK: mở lại để sửa tiếp — Hủy: chèn như một ảnh thường)')) {
    reopenBoardData(data, at);
    return;
  }
  if (files.length) insertImages(files, at);
  else if (htmlBytes) insertImages([new File([htmlBytes], 'hinh.png', { type: 'image/png' })], at);
}

const REOPEN_PREFIX = { image: 'im', asset: 'img', solid: 's3', sim: 'sim', group: 'g' };
function reopenBoardData(data, at) {
  const d = reidBoardData(data, (kind) => uid(REOPEN_PREFIX[kind] || 'o'));
  const box = d.box || { x: 0, y: 0, w: 200, h: 200 };
  const off = placeOffset(box, at ? { at } : { corner: freeSpot(Math.min(box.w, W - 100), Math.min(box.h, H - 100)) });
  for (const [k, v] of Object.entries(d.assets)) imageData.set(k, v);
  mutate(() => {
    for (const o of d.objects) { translate(o, off); app.objects.push(o); }
    for (const c of d.cards) {
      c.x += off.x; c.y += off.y;
      if (typeof c.html === 'string') simHtml.set(c.id, cleanSimHtml(c.html)); // mã thí nghiệm kèm trong ảnh (S5)
      delete c.html;
      (cardKind(c) === 'solid' ? app.solids : app.sims).push(c);
    }
    if (d.cards.length) syncCards();
  });
  setTool('select');
  const ids = d.objects.map((o) => o.id);
  if (ids.length === 1 && !d.cards.length) { app.selected = ids[0]; app.selection = []; }
  else if (ids.length) { app.selected = null; app.selection = ids; }
  else { app.selected = d.cards[0]?.id ?? null; app.selection = []; }
  draw(); renderOverlays();
  sparkle({ minX: box.x + off.x, minY: box.y + off.y, w: box.w, h: box.h });
  const n = d.objects.length + d.cards.length;
  toast(`✓ Đã mở lại ${n > 1 ? `${n} hình` : 'hình'} — sửa tiếp như bình thường (Ctrl+Z để bỏ)`);
}

// ======================= Ghi hoạt cảnh thành GIF / video (recorder.js + gif.js, Prompt 24) =======================
// Nút "GIF" / "Video" trên các thanh hoạt cảnh (phát lại từng bước, điểm chạy, biến hình, đồ thị từng bước, khai triển
// và phép quay 3D): chạy lại hoạt cảnh từ đầu và ghi vùng hình trên màn hình (tối đa 30 giây). Chỉ ghi, không đổi bảng.
const REC_PAD = 18;
const paperFill = () => (app.paper === 'board' ? '#1f3a33' : app.paper === 'greenboard' ? '#2c5547' : '#ffffff');
// Chú thích đang hiện trên thanh dưới bảng ("Bước 2/5: Kẻ AH vuông góc với BC tại H").
const barCaption = () => {
  const c = replaybar.querySelector('.replay-cap');
  return c ? [...c.children].map((e) => e.textContent.trim()).filter(Boolean).join(': ') : '';
};
// `spec()` → { name, box (khung trên bảng), restart(), done(), alive(), caption?(), refresh?() } hoặc null.
function recButtons(spec) {
  const mk = (kind, text, title) => {
    const b = Object.assign(iconBtn(text, title, () => recordBoard(kind, spec())), { className: 'icon-btn text-btn' });
    b.disabled = isRecording();
    return b;
  };
  return [
    mk('gif', 'GIF', 'Ghi hoạt cảnh từ đầu thành ảnh động GIF (tối đa 30 giây) — chèn được vào PowerPoint, Word'),
    mk('video', 'Video', 'Ghi hoạt cảnh từ đầu thành video WebM (tối đa 30 giây)'),
  ];
}
function recordBoard(kind, s) {
  if (!s) { toast('Hoạt cảnh này không còn nữa'); return; }
  const vy = VY(), b = s.box;
  const x0 = Math.max(0, Math.floor(b.minX - REC_PAD)), x1 = Math.min(W, Math.ceil(b.maxX + REC_PAD));
  const y0 = Math.max(vy, Math.floor(b.minY - REC_PAD)), y1 = Math.min(vy + H, Math.ceil(b.maxY + REC_PAD));
  if (x1 - x0 < 40 || y1 - y0 < 40) { toast('Cuộn bảng cho thấy hình trên màn hình rồi ghi nhé'); return; }
  const box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  const maxW = kind === 'gif' ? 720 : 1280, maxH = kind === 'gif' ? 560 : 720;
  const capOut = s.caption ? 34 : 0;
  const k = Math.min(2, maxW / box.w, (maxH - capOut) / box.h);
  startRecording({
    kind, name: `${boardFileName()}-${s.name}`, size: { w: box.w * k, h: box.h * k + capOut }, toast,
    restart: s.restart, done: s.done, alive: s.alive,
    onStart: () => s.refresh?.(), onEnd: () => s.refresh?.(),
    paint(g, w, h) {
      const ih = h - capOut, sx = w / box.w, sy = ih / box.h;
      g.setTransform(sx, 0, 0, sy, 0, 0);
      g.translate(-box.x, 0);
      paintPaper(g, box.x + box.w, box.h, box.y); // nền giấy (canvas bảng trong suốt, nền là CSS)
      g.setTransform(1, 0, 0, 1, 0, 0);
      const dpr = canvas.width / Math.max(1, W);
      g.drawImage(canvas, box.x * dpr, (box.y - VY()) * dpr, box.w * dpr, box.h * dpr, 0, 0, w, ih);
      if (!capOut) return;
      g.fillStyle = '#ffffff';
      g.fillRect(0, ih, w, capOut);
      g.fillStyle = '#d6dbe4';
      g.fillRect(0, ih, w, 1);
      g.fillStyle = '#1f2a37';
      g.font = '600 16px system-ui, -apple-system, "Segoe UI", sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(s.caption(), 10, ih + capOut / 2, w - 20);
    },
  });
}
// Khối 3D (khai triển / phép quay): ghi khung hình WebGL của khối + tên đỉnh.
function recordSolid(kind, s, view, net, refresh) {
  const gl = solidViews.get(s.id)?.el.querySelector('.view canvas');
  if (!gl || !gl.clientWidth) return;
  const cw = gl.clientWidth, ch = gl.clientHeight;
  const k = Math.min(2, (kind === 'gif' ? 640 : 1280) / cw, (kind === 'gif' ? 520 : 720) / ch);
  const mode = net ? 'net' : 'rev';
  startRecording({
    kind, name: `${boardFileName()}-${net ? 'khai-trien' : 'phep-quay'}`, size: { w: cw * k, h: ch * k }, toast,
    restart() {
      view.anim = null;
      if (net) view.setUnfold(0); else view.setRevAngle(0);
      view.play(net ? 'unfold' : 'revAngle');
      refresh();
    },
    done: () => !view.anim && !view.camAnim,
    alive: () => solidViews.get(s.id)?.view === view && view.mode === mode,
    onStart: refresh, onEnd: refresh,
    paint(g, w, h) {
      g.fillStyle = paperFill();
      g.fillRect(0, 0, w, h);
      g.drawImage(gl, 0, 0, w, h);
      const r0 = gl.getBoundingClientRect(), f = w / Math.max(1, r0.width);
      g.font = `italic 600 ${Math.round(17 * f)}px Georgia, "Times New Roman", serif`;
      g.fillStyle = isDarkPaper() ? '#fff3bf' : '#10203a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      solidViews.get(s.id)?.el.querySelectorAll('.lbl3d').forEach((l) => {
        if (!l.textContent || getComputedStyle(l).display === 'none') return;
        const r = l.getBoundingClientRect();
        g.fillText(l.textContent, (r.left + r.width / 2 - r0.left) * f, (r.top + r.height / 2 - r0.top) * f);
      });
    },
  });
}

$('#btn-fullscreen').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => document.body.classList.toggle('present'));
});
document.addEventListener('fullscreenchange', () => document.body.classList.toggle('present', !!document.fullscreenElement));
$('#board-title').addEventListener('change', () => { document.title = `${$('#board-title').value} – Bảng vẽ AI`; scheduleSave(); rememberThisBoard(); });

// ======================= Hình phẳng dựng theo bước (Thầy Bút) =======================
// AI viết các bước dựng (construct.js giải ra tọa độ chính xác). o.view: phép đặt hình lên bảng
// (bảng = (x0 + k·x, y0 − k·y), trục y toán học hướng lên) — giữ cố định khi kéo điểm để hình không nhảy.
const figCache = new Map(); // id → { key, layout, pos }
// Hình đang được kéo điểm / cho chạy / kéo thanh trượt: giải "liên tục" — giao điểm lấy nghiệm gần vị trí lần trước
// (giữ đúng nhánh, không nhảy); thả tay thì ghi nhánh đang thấy vào bước (pinBranches) để mở lại vẫn y như vậy.
const liveFigs = new Set();
const SLIDER_W = 150; // chiều dài thanh trượt trên bảng (px)
// NV-5: ô chữ (đối tượng `text`) đang hiện trên bảng, theo dạng ô của labels.js; key để biết khi nào phải bố trí lại nhãn.
function labelTextBoxes(o) {
  const list = [];
  for (const t of app.objects) {
    if (t === o || t.type !== 'text' || t.userHidden || !Number.isFinite(t.x) || !Number.isFinite(t.w)) continue;
    list.push({ x0: t.x, x1: t.x + t.w, y0: t.y, y1: t.y + t.h });
  }
  return { list, key: list.map((b) => `${Math.round(b.x0)},${Math.round(b.y0)},${Math.round(b.x1)},${Math.round(b.y1)}`).join(';') };
}
function figureLayout(o) {
  // "Cho điểm chạy": vị trí tạm của điểm chạy nằm ở run.pos, KHÔNG ghi vào bước (tự lưu / Hoàn tác / thao tác khác trong
  // lúc chạy không mang vị trí tạm vào dữ liệu; Thoát là về đúng chỗ cũ) — lỗi S1-2.
  const drv = run && run.o === o && run.pos ? run : null;
  // S4-1: phần GIẢI (theo bước + vị trí tạm của điểm chạy) tách khỏi phần ĐẶT LÊN BẢNG (view): dời cả hình chỉ dựng lại
  // nét / nhãn từ lời giải cũ, không giải lại, không lấy mẫu lại quỹ tích.
  const skey = JSON.stringify([o.steps, drv ? [drv.driver, drv.pos] : null]);
  // Nét dựng phụ (cung compa, tia thước đo góc…): chỉ hiện khi đang phát lại chưa tới giai đoạn cuối, hoặc khi
  // giáo viên bật "Hiện nét dựng" (o.showAids). Vẽ xong thì hình chỉ còn các đỉnh, cạnh, kí hiệu.
  const aidsOn = !!o.showAids || (!!rep && rep.o === o && rep.k < rep.groups.length - 1);
  // NV-5: ô chữ của các đối tượng chữ khác trên bảng là vật cản của tên điểm / số đo (đổi chữ thì bố trí lại nhãn).
  const textBoxes = labelTextBoxes(o);
  const vkey = `${o.view.x0}|${o.view.y0}|${o.view.k}|${aidsOn ? 1 : 0}|${o.fullLines ? 1 : 0}|${textBoxes.key}`;
  const hit = figCache.get(o.id);
  // So cả `steps` theo tham chiếu: sau Hoàn tác, mảng bước là object MỚI (dù JSON y nguyên) nên layout cũ
  // vẫn trỏ vào các bước cũ — phát lại từng bước đối chiếu theo tham chiếu bước sẽ sai.
  const sameSteps = !!hit && hit.steps === o.steps;
  const sameSolve = sameSteps && hit.skey === skey;
  if (sameSolve && hit.vkey === vkey) return hit.layout;
  let solved, pos;
  if (sameSolve) ({ solved, pos } = hit);
  else {
    const live = liveFigs.has(o.id) && hit?.pos ? hit.pos : null;
    solved = solveDriven(o.steps, drv?.driver, drv?.pos || null, live ? { prev: live } : undefined);
    pos = new Map(live || []); // vị trí điểm lần này (điểm đang tạm biến mất giữ vị trí cũ)
    for (const [id, g] of solved.objs) if (g.kind === 'point') pos.set(id, { x: g.x, y: g.y });
  }
  // Quỹ tích đã lấy mẫu (toạ độ toán) theo từng bước `locus`: chỉ lấy mẫu lại khi các bước nó dùng đổi (locusKey).
  const lociMemo = sameSteps && hit.lociMemo ? hit.lociMemo : new Map();
  const { x0, y0, k } = o.view;
  const toB = (p) => ({ x: x0 + k * p.x, y: y0 - k * p.y });
  // R2 – ẩn nét dựng: tập nét dựng của hình (aids.js); khung hình chỉ ôm phần còn thấy khi nét dựng đang ẩn.
  const aidSet = aidSteps(o.steps);
  const aids = aidsOn ? null : aidSet;
  const mb = (aids?.size ? figureBounds(solved, aids) : null) || figureBounds(solved) || { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  const prims = []; // nét vẽ trên bảng: { seg: [a, b] } | { circle: {c, r} }, kèm nét đứt
  // Đường thẳng / tia vẽ gọn kiểu SGK (K-05, trimFigureLine); "Kéo dài đường thẳng" (o.fullLines) vẽ hết khung.
  // K-29: mốc cắt gọn bỏ điểm đã Ẩn và điểm không tên (trimAnchors trong figureTrimContext).
  const trimCtx = o.fullLines ? null : figureTrimContext(solved, aids);
  let trimmed = 0;
  for (const g of solved.objs.values()) {
    if (g.step.hidden || aids?.has(g.step)) continue;
    if (g.kind === 'line') {
      let ends = g.step.show === 'segment' ? [g.a, g.b] : clipLine(g, mb);
      if (ends && g.step.show === 'ray') {
        const far = clipLine(g, mb).find((q) => (q.x - g.a.x) * g.d.x + (q.y - g.a.y) * g.d.y > 0);
        ends = far ? [g.a, far] : null;
      }
      if (ends && trimCtx && g.step.show !== 'segment' && !g.step.thin) {
        const cut = trimFigureLine(g, trimCtx, mb);
        if (cut) { trimmed += dist(cut[0], cut[1]) < dist(ends[0], ends[1]) - 1e-6 ? 1 : 0; ends = cut; }
      }
      if (ends) {
        prims.push({ seg: ends.map(toB), dashed: g.step.dashed, thin: g.step.thin, label: g.step.label, line: true, owner: g.step,
          ref: { step: g.step.id }, name: g.step.label || (g.step.op === 'line' ? (g.step.through || []).join('') : '') });
      }
    } else if (g.kind === 'circle' && g.arc) {
      // Cung dựng hình (compa): góc trên bảng = −góc toán học (trục y lật), sắp a0 < a1. Nét mảnh, xám.
      prims.push({ circle: { c: toB(g.c), r: g.r * k }, arc: [-g.arc.t1, -g.arc.t0], thin: true, owner: g.step,
        ref: { step: g.step.id }, name: '' });
    } else if (g.kind === 'circle') {
      prims.push({ circle: { c: toB(g.c), r: g.r * k }, dashed: g.step.dashed, thin: g.step.thin, owner: g.step,
        ref: { step: g.step.id }, name: g.step.center ? `(${g.step.center})` : '' });
    }
  }
  for (const s of solved.draws) {
    const P = (n) => toB(solved.objs.get(n));
    // ref/name: dùng cho bắt điểm thông minh (snap.js) — nét này là đoạn nào, gọi tên thế nào.
    if (s.op === 'segment') prims.push({ seg: s.of.map(P), dashed: s.dashed, owner: s, ref: { pair: s.of }, name: s.of.join('') });
    if (s.op === 'polygon') {
      s.of.forEach((n, i) => {
        const m = s.of[(i + 1) % s.of.length];
        prims.push({ seg: [P(n), P(m)], dashed: s.dashed, owner: s, ref: { pair: [n, m] }, name: `${n}${m}` });
      });
    }
  }
  // owner = bước dựng sinh ra nét/điểm này (dùng cho phát lại từng bước; không ảnh hưởng cách vẽ thường).
  const allPoints = [...solved.objs.values()].filter((g) => g.kind === 'point' && !g.step.hidden)
    .map((g) => ({ id: g.step.id, label: g.step.label ?? g.step.id, at: toB(g), drag: DRAGGABLE.has(g.step.op), owner: g.step,
      color: g.step.color || null, labelColor: g.step.color && g.step.colorLabel ? g.step.color : null }));
  // Ẩn / hiện (Prompt 18): điểm, đường người dùng ẩn vẫn được giải ở trên nhưng không vẽ, không chạm, không bắt điểm;
  // chỉ hiện mờ (ghosts) khi bấm "Hiện N đối tượng ẩn".
  const ghosts = { prims: prims.filter((pr) => primHidden(pr.owner, pr.ref)), points: allPoints.filter((pt) => pt.owner.userHidden) };
  if (ghosts.prims.length) { const keep = prims.filter((pr) => !primHidden(pr.owner, pr.ref)); prims.length = 0; prims.push(...keep); }
  const points = ghosts.points.length ? allPoints.filter((pt) => !pt.owner.userHidden) : allPoints;
  // Miền tô màu (vẽ dưới mọi nét): đường bao + các phần chừa ra, theo toạ độ bảng.
  const fills = [];
  for (const s of solved.draws) {
    if (s.op !== 'fill') continue;
    const shape = (part) => {
      if (part.circle) {
        const g = solved.objs.get(part.circle);
        return g && g.kind === 'circle' ? { c: toB(g.c), r: g.r * k } : null;
      }
      const ring = (part.of || []).map((n) => solved.objs.get(n)).filter((g) => g && g.kind === 'point').map(toB);
      return ring.length >= 3 ? { ring } : null;
    };
    const main = shape(s);
    if (main) fills.push({ step: s, shape: main, holes: (s.minus || []).map(shape).filter(Boolean) });
  }
  const corners = [toB({ x: mb.minX, y: mb.minY }), toB({ x: mb.maxX, y: mb.maxY })];
  // K-05: đuôi của tiếp tuyến / trung trực / đường cắt nhau có thể vượt khung điểm một chút → khung chọn ôm cả đuôi.
  for (const pr of prims) if (pr.line && !pr.thin) corners.push(...pr.seg);
  // Quỹ tích (bước `locus`, locus.js): lấy mẫu lại khi các bước nó dùng đổi nên kéo hình thì quỹ tích vẽ lại theo.
  const loci = [], lociNext = new Map();
  const fb = bbox(corners), far = Math.max(fb.w, fb.h); // phần quỹ tích chạy ra rất xa không làm khung hình phình to
  const inReach = (q) => q.x > fb.minX - far && q.x < fb.maxX + far && q.y > fb.minY - far && q.y < fb.maxY + far;
  for (const s of solved.draws) {
    if (s.op !== 'locus') continue;
    const lkey = locusKey(o.steps, s), memo = lociMemo.get(s);
    let res = null;
    if (memo && memo.key === lkey) res = memo.res;
    else {
      try { res = traceLocus(o.steps, s, { solved }); } catch (err) { console.warn('Không vẽ được quỹ tích:', err); }
    }
    lociNext.set(s, { key: lkey, res });
    if (!res) continue;
    const lines = res.lines.map((l) => l.map(toB));
    loci.push({ step: s, lines });
    for (const l of lines) for (const q of l) if (inReach(q)) corners.push(q);
  }
  // Thanh trượt (bước `param`): vị trí `at` theo toạ độ của hình (kéo cả hình thì đi theo).
  const sliders = [];
  for (const s of o.steps) {
    if (s.op !== 'param' || s.hidden || !solved.params.has(s.id)) continue;
    const at = Array.isArray(s.at) ? toB({ x: s.at[0], y: s.at[1] })
      : { x: Math.min(...corners.map((q) => q.x)) + 30, y: Math.min(...corners.map((q) => q.y)) - 24 - 52 * sliders.length };
    sliders.push({ step: s, x: at.x, y: at.y, w: SLIDER_W, value: solved.params.get(s.id) });
  }
  for (const sl of sliders) corners.push({ x: sl.x - 34, y: sl.y - 34 }, { x: sl.x + sl.w + 14, y: sl.y + 14 });
  const layout = { solved, toB, prims, points, fills, loci, sliders, ghosts, box: bbox(corners), trimmed, aidsOn, textBoxes: textBoxes.list };
  layout.labels = planLabels(layout);
  // Có nét dựng để bật / tắt (nút "Hiện nét dựng" trên thanh nổi): bước nét dựng hoặc số đo chỉ dùng để dựng.
  layout.hasAids = aidSet.size > 0 || layout.labels.loose > 0;
  figCache.set(o.id, { skey, vkey, steps: o.steps, solved, layout, pos, lociMemo: lociNext });
  return layout;
}

// ---------------------------------------------------------------- trình bày kiểu SGK (labels.js)
// Cung kí hiệu góc / ô vuông góc vuông / gạch bằng nhau cũng là vật cản của tên điểm: băm thành đoạn nhỏ.
function markObstacles(s, A, B, C) {
  if (s.op === 'right_angle') {
    const u = scale(norm(sub(A, B)), 12), w = scale(norm(sub(C, B)), 12), k = add(B, add(u, w));
    return [[add(B, u), k], [add(B, w), k]];
  }
  const a1 = angleOf(sub(A, B));
  let sw = angleOf(sub(C, B)) - a1;
  while (sw <= -Math.PI) sw += 2 * Math.PI;
  while (sw > Math.PI) sw -= 2 * Math.PI;
  const r = arcRadius(s.arcs || 1) + 3, out = [];
  const at = (t) => ({ x: B.x + r * Math.cos(a1 + sw * t), y: B.y + r * Math.sin(a1 + sw * t) });
  for (let i = 0; i < 8; i++) out.push([at(i / 8), at((i + 1) / 8)]);
  return out;
}

// Chữ của một bước kí hiệu góc: "auto" = số đo đo lại trên hình (tự đổi khi kéo điểm), còn lại là chữ AI/giáo viên ghi.
const angleText = (s, A, B, C) => (s.text === 'auto' ? fmtDeg(angleDeg(A, B, C)) : s.text || '');

/**
 * Bố cục nhãn của một hình dựng: số đo góc và độ dài đoạn (đặt trước vì phải nằm đúng chỗ của nó),
 * rồi tên điểm, cuối cùng là tên đường — mỗi nhãn tránh nét vẽ, kí hiệu, điểm và các nhãn đã đặt.
 * Trả { spots: Map key → tâm chữ, measures: Map chỉ số bước vẽ → [{ text, spot }] }.
 */
function planLabels(L) {
  const { solved, toB, prims, points } = L;
  // NV-5: ô chữ của đối tượng chữ khác ở gần hình (labels.js trừ điểm khi nhãn đè lên).
  const near = L.box ? { x0: L.box.minX - 80, x1: L.box.maxX + 80, y0: L.box.minY - 80, y1: L.box.maxY + 80 } : null;
  const boxes = (L.textBoxes || []).filter((b) => !near || (b.x0 < near.x1 && b.x1 > near.x0 && b.y0 < near.y1 && b.y1 > near.y0));
  const obs = { segs: [], circles: [], points: points.map((p) => p.at), boxes };
  // R2: số đo độ dài chỉ ghi cạnh một đoạn / đường đang vẽ; số đo không bám nét nào (chỉ dùng để dựng) ẩn cùng nét dựng.
  const drawnSegs = prims.filter((pr) => pr.seg).map((pr) => pr.seg);
  const mid0 = points.length ? { x: points.reduce((t, p) => t + p.at.x, 0) / points.length, y: points.reduce((t, p) => t + p.at.y, 0) / points.length } : null;
  let loose = 0;
  for (const pr of prims) {
    if (pr.seg) obs.segs.push(pr.seg);
    else if (pr.arc) {
      // Cung compa: chỉ phần cung là vật cản (băm thành đoạn nhỏ), không phải cả đường tròn.
      const { c, r } = pr.circle, at = (t) => ({ x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) });
      for (let i = 0; i < 8; i++) obs.segs.push([at(pr.arc[0] + ((pr.arc[1] - pr.arc[0]) * i) / 8), at(pr.arc[0] + ((pr.arc[1] - pr.arc[0]) * (i + 1)) / 8)]);
    } else obs.circles.push(pr.circle);
  }
  // Quỹ tích cũng là vật cản của tên điểm (lấy thưa cho nhẹ).
  for (const lc of L.loci || []) {
    for (const l of lc.lines) for (let i = 4; i < l.length + 3; i += 4) obs.segs.push([l[i - 4], l[Math.min(i, l.length - 1)]]);
  }
  const at = (n) => { const g = solved.objs.get(n); return g && g.kind === 'point' ? toB(g) : null; };
  const items = [], measures = new Map();
  const addMeasure = (i, key, text, spots, pair = null) => {
    items.push({ key, text, size: MEASURE_SIZE, spots });
    if (!measures.has(i)) measures.set(i, []);
    measures.get(i).push({ key, text, pair });
  };
  solved.draws.forEach((s, i) => {
    if (s.op === 'angle_mark' || s.op === 'right_angle') {
      const [A, B, C] = s.of.map(at);
      if (!A || !B || !C) return;
      obs.segs.push(...markObstacles(s, A, B, C));
      const text = angleText(s, A, B, C);
      if (text) {
        addMeasure(i, `m:${i}`, text,
          angleTextSpots(B, A, C, { arcs: s.arcs || 1, text, size: MEASURE_SIZE, right: s.op === 'right_angle' }));
      }
    } else if (s.op === 'equal_marks' || s.op === 'parallel_marks' || s.op === 'length_mark') {
      (s.of || []).forEach(([a, b], j) => {
        const A = at(a), B = at(b);
        if (!A || !B) return;
        if (s.op === 'length_mark') {
          // Độ dài ĐO TRONG TỌA ĐỘ TOÁN của hình (1 đơn vị = 1 cm), không đo trên px: hình được co giãn cho vừa
          // chỗ trống (view.k thay đổi) nên đo trên px sẽ ra số khác đề bài.
          const text = fmtLen(dist(solved.objs.get(a), solved.objs.get(b)), ' cm', s.digits);
          if (!measureAnchored(A, B, drawnSegs)) { loose++; if (!L.aidsOn) return; }
          // Chữ đặt sát đoạn, ưu tiên phía ngoài hình (kiểu SGK).
          addMeasure(i, `d:${i}:${j}`, text, lengthTextSpots(A, B, { text, size: MEASURE_SIZE, away: mid0 }), [a, b]);
        } else {
          const m = lerp(A, B, 0.5), n = rotate(norm(sub(B, A)), Math.PI / 2);
          obs.segs.push([add(m, scale(n, 7)), add(m, scale(n, -7))]);
        }
      });
    }
  });
  for (const pt of points) if (pt.label) items.push({ key: `p:${pt.id}`, text: pt.label, at: pt.at });
  // Tên đường ("d", "d'"): dọc theo đường, gần đầu mút bên phải, thử cả hai phía.
  prims.forEach((pr, i) => {
    if (!pr.label || !pr.seg) return;
    // Tia (vd. "Bx"): tên ở đầu xa của tia; đường thẳng: gần đầu mút bên phải.
    const [a, b] = pr.owner?.show === 'ray' || pr.seg[0].x <= pr.seg[1].x ? pr.seg : [pr.seg[1], pr.seg[0]];
    const n = rotate(norm(sub(b, a)), Math.PI / 2), spots = [];
    // K-37: thử thêm chỗ xa đầu mút hơn; pad: chữ tên đường phải cách hẳn tên điểm (không "dính" chữ B).
    for (const t of [0.93, 0.85, 0.74, 0.62, 0.5]) for (const sg of [1, -1]) {
      const q = lerp(a, b, t);
      spots.push({ x: q.x + n.x * sg * 15, y: q.y + n.y * sg * 15 });
    }
    items.push({ key: `c:${i}`, text: pr.label, spots, pad: 5 });
  });
  return { ...placeLabels(items, obs), measures, loose };
}

function primDistance(q, pr) {
  if (pr.seg) return distToSegment(q, pr.seg[0], pr.seg[1]);
  if (pr.arc) {
    // Cung: trong khoảng góc thì đo tới đường tròn, ngoài khoảng thì đo tới hai đầu cung.
    const { c, r } = pr.circle;
    let t = Math.atan2(q.y - c.y, q.x - c.x);
    while (t < pr.arc[0]) t += 2 * Math.PI;
    while (t >= pr.arc[0] + 2 * Math.PI) t -= 2 * Math.PI; // a0 có thể nhỏ hơn −π
    if (t <= pr.arc[1]) return Math.abs(dist(q, c) - r);
    const end = (a) => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
    return Math.min(dist(q, end(pr.arc[0])), dist(q, end(pr.arc[1])));
  }
  return Math.abs(dist(q, pr.circle.c) - pr.circle.r);
}
function figureDistance(o, p, opts = {}) {
  const L = figureLayout(o);
  let d = Infinity;
  for (const pr of L.prims) d = Math.min(d, primDistance(p, pr));
  for (const pt of L.points) d = Math.min(d, dist(p, pt.at) - 4);
  for (const lc of L.loci) for (const l of lc.lines) for (let i = 1; i < l.length; i++) d = Math.min(d, distToSegment(p, l[i - 1], l[i]));
  // Công cụ Chọn: chạm vào miền đã tô màu cũng là chọn hình (tẩy thì không — tránh xóa nhầm cả hình).
  if (opts.fills && d >= TOUCH_R && L.fills.some((f) => inFill(p, f.shape, f.holes))) d = 0;
  return d;
}

// rep (tùy chọn, chỉ khi đang phát lại từng bước): { show: Set bước đã qua, cur: Set bước đang diễn, p: 0→1 }.
// Bước đang diễn được tô cam và vẽ dần (đoạn dài ra, đường tròn quay dần, điểm hiện chấm rồi tên, kí hiệu hiện cuối).
const REP_HL = '#f08c00';
const smooth = (t) => t * t * (3 - 2 * t); // ease-in-out
function drawFigure(o, sel, rep) {
  const L = figureLayout(o);
  // Ảnh vừa dựng qua phép biến hình: ẩn trong lúc hoạt cảnh hình chạy tới vị trí ảnh (tfAnim), hiện khi chạy xong.
  const hideNew = tfAnim && tfAnim.o === o ? tfAnim.hide : null;
  const state = (s) => (hideNew?.has(s) ? 'off' : !rep ? 'on' : rep.cur.has(s) ? 'cur' : rep.show.has(s) ? 'on' : 'off');
  // Miền tô màu: vẽ trước (dưới mọi nét), chạy theo khi kéo điểm. Khi phát lại thì hiện ở cuối bước của nó.
  for (const f of L.fills) {
    const st = state(f.step);
    if (st === 'off' || (st === 'cur' && rep.p < 0.82)) continue;
    drawFillShape(f, f.step.color || FILL_DEFAULT.color, f.step.alpha ?? FILL_DEFAULT.alpha);
  }
  // Quỹ tích (màu hồng đậm như HinhHocTHCS); khi phát lại thì vẽ dần theo nét.
  for (const lc of L.loci) {
    const st = state(lc.step);
    if (st === 'off') continue;
    const t = st === 'cur' ? smooth(Math.min(1, rep.p / 0.82)) : 1;
    const sel = markSel && markSel.id === o.id && markSel.step === lc.step;
    ctx.save();
    chalkStyle(st === 'cur' ? REP_HL : sel ? MARK_SEL : (lc.step.color || '#d6336c'), sel ? 3.4 : 2.4);
    ctx.setLineDash([]);
    ctx.lineJoin = 'round';
    for (const l of lc.lines) {
      const n = Math.max(2, Math.ceil(l.length * t));
      ctx.beginPath();
      l.slice(0, n).forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.stroke();
    }
    ctx.restore();
  }
  chalkStyle(o.color, 2.6);
  if (sel) { ctx.shadowColor = '#74c0fc'; ctx.shadowBlur = 14; }
  const thinCol = isDarkPaper() ? 'rgba(220,228,236,.7)' : 'rgba(110,118,128,.85)';
  const anyThin = L.prims.some((x) => x.thin);
  const anyColor = L.prims.some((x) => x.owner?.color); // ảnh qua phép biến hình: nét màu riêng
  for (const pr of L.prims) {
    const st = state(pr.owner);
    if (st === 'off') continue;
    const t = st === 'cur' ? smooth(Math.min(1, rep.p / 0.82)) : 1;
    if (t <= 0) continue;
    // Nét mảnh (cung compa, tia dựng hình): xám, mảnh như nét chì phác.
    if (st === 'cur') chalkStyle(REP_HL, pr.thin ? 2 : 3.2);
    else if (pr.thin) { ctx.strokeStyle = thinCol; ctx.lineWidth = 1.4; }
    else if (rep || anyThin || anyColor) chalkStyle(pr.owner?.color || o.color, 2.6);
    ctx.setLineDash(pr.dashed ? [10, 8] : []);
    ctx.beginPath();
    if (pr.seg) {
      ctx.moveTo(pr.seg[0].x, pr.seg[0].y);
      const e = t >= 1 ? pr.seg[1] : lerp(pr.seg[0], pr.seg[1], t);
      ctx.lineTo(e.x, e.y);
    } else if (pr.arc) {
      ctx.arc(pr.circle.c.x, pr.circle.c.y, pr.circle.r, pr.arc[0], pr.arc[0] + (pr.arc[1] - pr.arc[0]) * t);
    } else ctx.arc(pr.circle.c.x, pr.circle.c.y, pr.circle.r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * t);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  if (rep || anyThin || anyColor) chalkStyle(o.color, 2.6);
  const P = (n) => L.toB(L.solved.objs.get(n));
  L.solved.draws.forEach((s, si) => {
    const st = state(s);
    // Kí hiệu (góc, góc vuông, gạch bằng nhau) hiện ở cuối bước.
    if (st === 'off' || (st === 'cur' && rep.p < 0.82)) return;
    if (s.userHidden) return; // bước người dùng ẩn (Prompt 18): cả mũi tên vectơ, kí hiệu, số đo của nó
    // Kí hiệu đang chọn (công cụ Chọn chạm vào kí hiệu) tô xanh để biết sẽ xóa cái nào.
    const col = st === 'cur' ? REP_HL : (markSel && markSel.id === o.id && markSel.step === s ? MARK_SEL : o.color);
    if (s.op === 'segment' && s.arrow && s.of?.length === 2) { // vectơ (tịnh tiến): mũi tên ở điểm cuối
      const a = P(s.of[0]), b = P(s.of[1]), d = norm(sub(b, a)), n = rotate(d, Math.PI / 2);
      chalkStyle(st === 'cur' ? REP_HL : (s.color || o.color), 2.2);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(b.x - d.x * 15 + n.x * 6.5, b.y - d.y * 15 + n.y * 6.5);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x - d.x * 15 - n.x * 6.5, b.y - d.y * 15 - n.y * 6.5);
      ctx.stroke();
      chalkStyle(o.color, 2.6);
    }
    if (s.op === 'right_angle') rightMark(P(s.of[1]), P(s.of[0]), P(s.of[2]), col, 12);
    if (s.op === 'equal_marks') s.of.forEach(([a, b]) => ticks(P(a), P(b), s.count || 1, col));
    if (s.op === 'parallel_marks') s.of.forEach(([a, b]) => arrowMarks(P(a), P(b), s.count || 1, col));
    if (s.op === 'angle_mark') {
      const [A, B, C] = s.of.map(P);
      const a1 = Math.atan2(A.y - B.y, A.x - B.x);
      let sw = Math.atan2(C.y - B.y, C.x - B.x) - a1;
      while (sw <= -Math.PI) sw += 2 * Math.PI;
      while (sw > Math.PI) sw -= 2 * Math.PI;
      chalkStyle(col, 1.8);
      // arcs = 1, 2, 3 cung đồng tâm (giáo viên vẽ thêm cung ở cùng góc để đánh dấu các góc bằng nhau).
      for (let i = 0; i < Math.min(3, Math.max(1, s.arcs || 1)); i++) {
        ctx.beginPath(); ctx.arc(B.x, B.y, 22 + i * 5.5, a1, a1 + sw, sw < 0); ctx.stroke();
      }
    }
    // Số đo góc / độ dài đoạn: chữ đã được bố trí sẵn trong figureLayout (tránh nét vẽ, tự cập nhật khi kéo điểm).
    for (const m of L.labels.measures.get(si) || []) {
      const spot = L.labels.spots.get(m.key);
      if (spot) drawLabel(m.text, spot, null, true, col, MEASURE_SIZE);
    }
  });
  // Tên đường thẳng (vd. "d") ở gần đầu mút bên phải (chỗ đặt do labels.js chọn để không đè nét khác).
  L.prims.forEach((pr, i) => {
    if (!pr.label || !pr.seg) return;
    if (state(pr.owner) === 'off' || (rep && rep.cur.has(pr.owner) && rep.p < 0.82)) return;
    const spot = L.labels.spots.get(`c:${i}`);
    if (spot) drawLabel(pr.label, spot, null, true);
  });
  for (const pt of L.points) {
    const st = state(pt.owner);
    if (st === 'off') continue;
    // Điểm của bước đang diễn: hiện chấm trước, tên sau.
    if (st === 'cur' && rep.p < 0.12) continue;
    dot(pt.at, st === 'cur' ? REP_HL : (pt.color || o.color));
    if (pt.label && !(st === 'cur' && rep.p < 0.5)) {
      drawLabel(pt.label, L.labels.spots.get(`p:${pt.id}`) || pt.at, null, true, st === 'cur' ? null : pt.labelColor);
    }
    if (sel && pt.drag) {
      ctx.save(); ctx.setLineDash([3, 3]); chalkStyle('rgba(116,192,252,.9)', 1.5);
      ctx.beginPath(); ctx.arc(pt.at.x, pt.at.y, 9, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }
  if (!rep) for (const sl of L.sliders) drawSlider(sl); // thanh trượt (kéo núm → hình dựng lại)
  // Phần tử đang chọn để dựng nhanh (điểm, đường bên trong hình): viền xanh.
  if (!rep && figSel && figSel.id === o.id) {
    const keys = new Set(figSel.items.map(elemKey));
    ctx.save();
    chalkStyle(QUICK_SEL, 4);
    ctx.globalAlpha = 0.55;
    for (const pr of L.prims) {
      if (!pr.ref || !keys.has(elemKey(curveItem(pr.ref)))) continue;
      ctx.beginPath();
      if (pr.seg) { ctx.moveTo(pr.seg[0].x, pr.seg[0].y); ctx.lineTo(pr.seg[1].x, pr.seg[1].y); }
      else if (pr.arc) ctx.arc(pr.circle.c.x, pr.circle.c.y, pr.circle.r, pr.arc[0], pr.arc[1]);
      else ctx.arc(pr.circle.c.x, pr.circle.c.y, pr.circle.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    chalkStyle(QUICK_SEL, 2.4);
    for (const pt of L.points) {
      if (!keys.has(`p:${pt.id}`)) continue;
      ctx.beginPath(); ctx.arc(pt.at.x, pt.at.y, 10, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
}

// Kéo điểm tự do / điểm di động trên đường (vd. M, N "di động trên d") → hình dựng lại theo, quan hệ vẫn đúng.
function figureHandle(o, p) {
  if (o?.type !== 'figure') return null;
  const pt = figureLayout(o).points.find((q) => q.drag && dist(q.at, p) < TOUCH_R);
  return pt ? o.steps.find((s) => s.id === pt.id) : null;
}
function dragFigurePoint(o, step, p) {
  const { x0, y0, k } = o.view;
  const m = [+((p.x - x0) / k).toFixed(4), +((y0 - p.y) / k).toFixed(4)];
  if (step.op === 'point') step.at = m; else step.near = m;
}

// Đặt hình mới vào chỗ trống: co giãn cho cạnh dài nhất của khung hình ≈ 420 px.
function placeFigure(steps, replace, checks) {
  const o = { id: replace?.id || uid('f'), type: 'figure', color: replace?.color || app.color, steps, view: { x0: 0, y0: 0, k: 1 } };
  if (checks?.length) o.checks = checks; // quan hệ đề cho (AI khai) — để đo lại hình, kể cả sau khi sửa
  const solved = solveFigure(steps);
  // R2: co giãn theo phần hình còn thấy khi đã ẩn nét dựng (cung compa không làm hình nhỏ đi).
  const mb = figureBounds(solved, aidSteps(steps)) || figureBounds(solved);
  if (!mb || solved.objs.size === 0) throw new Error(solved.errors.join('; ') || 'hình rỗng');
  const k0 = Math.min(420 / (mb.maxX - mb.minX || 1), 360 / (mb.maxY - mb.minY || 1));
  const old = replace ? objBox(replace) : null;
  // Không đè lên đề bài (ảnh chụp, chữ): thu nhỏ dần tới khi vừa một chỗ trống; không vừa thì lấy chỗ chồng ít nhất.
  let k = k0, spot = old ? { x: old.minX, y: old.minY } : null;
  if (!old) {
    for (const f of [1, 0.85, 0.72, 0.6]) {
      const w = (mb.maxX - mb.minX) * k0 * f, h = (mb.maxY - mb.minY) * k0 * f;
      const s = freeSpot(w, h, figurePrefer());
      if (!spot || overlapArea({ minX: s.x, minY: s.y, maxX: s.x + w, maxY: s.y + h }) === 0) { spot = s; k = k0 * f; }
      if (overlapArea({ minX: s.x, minY: s.y, maxX: s.x + w, maxY: s.y + h }) === 0) break;
    }
  }
  o.view = { x0: spot.x - mb.minX * k, y0: spot.y + mb.maxY * k, k };
  if (solved.errors.length) console.warn('Bước dựng lỗi:', solved.errors);
  return { o, errors: solved.errors };
}

// ---------- Chuyển hình vẽ tay đã "Biến hình" thành hình dựng (kéo được từng đỉnh)
// Cả nhóm liên kết phải đi cùng nhau: đoạn thẳng gắn vào đỉnh/cạnh đa giác nào thì đa giác đó cũng vào figure.
function figureGroup(ids) {
  const want = new Set(ids.filter((id) => canConvert(byId(id))));
  for (let grow = true; grow;) {
    grow = false;
    for (const o of app.objects) {
      if (o.type !== 'segment') continue;
      const linked = ['a', 'b'].some((w) => o[w].obj && want.has(o[w].obj));
      if (linked && !want.has(o.id)) { want.add(o.id); grow = true; }
      if (!want.has(o.id)) continue;
      for (const w of ['a', 'b']) {
        const t = o[w].obj;
        if (t && !want.has(t) && canConvert(byId(t))) { want.add(t); grow = true; }
      }
    }
  }
  return app.objects.filter((o) => want.has(o.id));
}

// Phần thuần: dựng trước figure thay thế để biết có chuyển được hay không (chưa đổi gì trên bảng).
function planFigure(ids) {
  const seeds = ids.map(byId).filter(canConvert);
  if (!seeds.length) return null;
  const group = figureGroup(seeds.map((o) => o.id));
  if (!group.length) return null;
  if (group.some((o) => o.userHidden)) return null; // nhóm liên kết có hình đang ẩn: chuyển sẽ làm hiện lại → không chuyển
  let res = null;
  try {
    res = toFigure(group, { alloc: allocLabels });
    if (res) assertUniqueIds(res.steps); // hai bước trùng id → kéo nhầm điểm: không chuyển (lỗi S1-1)
  } catch (err) {
    console.warn('Không chuyển được thành hình dựng:', err);
    return null;
  }
  if (!res) return null;
  const { errors } = solveFigure(res.steps);
  if (errors.length) { console.warn('Bước dựng lỗi khi chuyển:', errors); return null; }
  return { group, steps: res.steps, view: res.view };
}

// Thay cả nhóm bằng MỘT figure ở đúng vị trí cũ, giữ màu. Gọi TRONG mutate(). Trả figure mới (hoặc null).
function ensureFigure(ids, plan = planFigure(ids)) {
  if (!plan) return null;
  const { group } = plan;
  const first = group[0];
  const o = { id: uid('f'), type: 'figure', color: first.color || app.color, steps: plan.steps, view: plan.view };
  if (first.group && group.every((g) => g.group === first.group)) o.group = first.group; // giữ nhóm (Prompt 18)
  const idx = app.objects.indexOf(first);
  const gid = new Set(group.map((g) => g.id));
  const wasSel = gid.has(app.selected); // nhớ TRƯỚC khi xóa: removeObject đặt app.selected = null (lỗi S1-8)
  for (const g of group) removeObject(g.id);
  app.objects.splice(Math.max(0, Math.min(idx, app.objects.length)), 0, o);
  if (wasSel) app.selected = o.id; // vẫn chọn hình mới → changed() vẽ lại thanh nổi của nó
  app.selection = app.selection.filter((x) => !gid.has(x)).concat(app.selection.some((x) => gid.has(x)) ? [o.id] : []);
  return o;
}

// ---------- Bắt điểm thông minh (công cụ Đoạn thẳng, kéo điểm trong hình dựng)
// Logic thuần ở snap.js; phần dưới đây chỉ trích "sân" từ bảng, vẽ chỉ báo và ghi bước vào figure.
const GRID_SNAP_KEY = 'bangve.gridsnap';
const SNAP_BLUE = '#1971c2', GUIDE_RED = '#e03131';
let gridSnapOn = true;
try { gridSnapOn = localStorage.getItem(GRID_SNAP_KEY) !== '0'; } catch { /* trình duyệt chặn localStorage */ }
function setGridSnap(on) {
  gridSnapOn = on;
  try { localStorage.setItem(GRID_SNAP_KEY, on ? '1' : '0'); } catch { /* bỏ qua */ }
  toast(on ? 'Đã bật bắt điểm theo ô lưới' : 'Đã tắt bắt điểm theo ô lưới');
}
// Cỡ ô của nền đang dùng (khớp paintPaper); nền khác không có lưới nên không bắt.
const gridPitch = () => (!gridSnapOn ? 0 : app.paper === 'grid' ? 28 : app.paper === 'greenboard' ? 48 : 0);

let snapHint = null; // chỉ báo trên lớp phủ khi đang kéo: { snap, guide, from }

// Sân bắt điểm: điểm và đường của hình dựng + hình vẽ tay chuyển được, kèm lưới nền.
// opts: figId (chỉ một hình), raw (có lấy hình vẽ tay hay không), grid, deps (tên bước không được gắn vào).
function snapScene(opts = {}) {
  const points = [], curves = [];
  for (const o of app.objects) {
    if (o.userHidden) continue; // đối tượng ẩn không bắt điểm vào được (Prompt 18)
    if (o.type === 'figure') {
      if (opts.figId && o.id !== opts.figId) continue;
      const L = figureLayout(o);
      for (const pt of L.points) {
        points.push({ key: `${o.id}|${pt.id}`, name: pt.label, at: { ...pt.at }, figId: o.id, stepId: pt.id, drag: pt.drag });
      }
      L.prims.forEach((pr, i) => {
        if (pr.arc) return; // cung dựng hình chỉ là nét phác: không bắt điểm vào phần đường tròn không vẽ
        const ids = pr.ref?.pair || (pr.ref?.step ? [pr.ref.step] : []);
        if (!ids.length) return;
        if (opts.deps && ids.some((n) => opts.deps.has(n))) return;
        const base = { key: `${o.id}|c${i}`, figId: o.id, name: pr.name || '', ref: pr.ref };
        if (pr.seg) curves.push({ ...base, kind: 'seg', a: { ...pr.seg[0] }, b: { ...pr.seg[1] } });
        else curves.push({ ...base, kind: 'circle', c: { ...pr.circle.c }, r: pr.circle.r });
      });
    } else if (opts.raw !== false && canConvert(o)) {
      if (o.type === 'polygon') {
        const n = o.pts.length;
        o.pts.forEach((v, i) => points.push({ key: `${o.id}|v${i}`, name: o.labels?.[i] || '', at: { ...v }, objId: o.id }));
        for (let e = 0; e < n; e++) {
          curves.push({ key: `${o.id}|e${e}`, objId: o.id, kind: 'seg', a: { ...o.pts[e] }, b: { ...o.pts[(e + 1) % n] },
            name: `${o.labels?.[e] || ''}${o.labels?.[(e + 1) % n] || ''}` });
        }
      } else if (o.type === 'segment') {
        const a = resolveEnd(o, 'a'), b = resolveEnd(o, 'b');
        for (const w of ['a', 'b']) {
          const q = resolveEnd(o, w);
          points.push({ key: `${o.id}|${w}`, name: segLabel(o, w) || '', at: { x: q.x, y: q.y }, objId: o.id });
        }
        curves.push({ key: `${o.id}|s`, objId: o.id, kind: 'seg', a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y },
          name: `${segLabel(o, 'a') || ''}${segLabel(o, 'b') || ''}` });
      } else if (o.type === 'circle') {
        points.push({ key: `${o.id}|c`, name: o.label || '', at: { x: o.cx, y: o.cy }, objId: o.id });
        curves.push({ key: `${o.id}|o`, objId: o.id, kind: 'circle', c: { x: o.cx, y: o.cy }, r: o.r, name: o.label ? `(${o.label})` : '' });
      }
    }
  }
  return { points, curves, grid: opts.grid === false ? 0 : gridPitch() };
}

// Toạ độ toán học của một điểm trên bảng, theo phép đặt hình của figure.
const figAt = (o, p) => {
  const { x0, y0, k } = o.view;
  return [+((p.x - x0) / k).toFixed(4), +((y0 - p.y) / k).toFixed(4)];
};
// id phụ bên trong figure (đường, đường tròn dựng thêm): có '#' nên không trùng tên điểm.
function figAuxId(o, pre) {
  let n = 1;
  while (o.steps.some((s) => s.id === `#${pre}${n}`)) n++;
  return `#${pre}${n}`;
}
/**
 * Tên dùng được trong bước dựng cho một đường của sân; cạnh đa giác / đoạn vẽ thì thêm bước `line` ẩn.
 * before ≠ null: bước mới phải nằm TRƯỚC chỉ số đó (khi gắn một điểm ở giữa hình). null nếu không ghi được.
 */
function curveRef(o, cv, before = null) {
  const idx = (n) => o.steps.findIndex((s) => s.id === n);
  if (cv.ref?.step) return before === null || idx(cv.ref.step) < before ? cv.ref.step : null;
  const pair = cv.ref?.pair;
  if (!pair) return null;
  const have = o.steps.find((s) => s.op === 'line' && Array.isArray(s.through)
    && ((s.through[0] === pair[0] && s.through[1] === pair[1]) || (s.through[0] === pair[1] && s.through[1] === pair[0])));
  if (have && (before === null || idx(have.id) < before)) return have.id;
  if (before !== null && pair.some((n) => idx(n) < 0 || idx(n) >= before)) return null;
  const st = { op: 'line', id: figAuxId(o, 'd'), through: [...pair], hidden: true, show: 'segment' };
  if (before === null) o.steps.push(st); else o.steps.splice(before, 0, st);
  return st.id;
}
// Đường gợi ý (vuông góc / song song / phân giác) thành một bước ẩn trong figure. null nếu không ghi được.
function guideStep(o, guide, fromName) {
  if (guide.kind === 'bisector') {
    // Dùng id của BƯỚC (stepId), không dùng tên hiển thị: hình do AI dựng có thể đặt `label` khác `id`.
    const nm = guide.arms.map((a) => a.pt?.stepId);
    if (!nm.every((n) => n && o.steps.some((s) => s.id === n))) return null;
    const id = figAuxId(o, 'b');
    o.steps.push({ op: 'angle_bisector', id, of: [nm[0], fromName, nm[1]], hidden: true });
    return id;
  }
  const r = guide.curve && guide.curve.kind === 'seg' ? curveRef(o, guide.curve) : null;
  if (!r) return null;
  const id = figAuxId(o, guide.kind === 'perp' ? 'p' : 's');
  o.steps.push({ op: guide.kind === 'perp' ? 'perpendicular' : 'parallel', id, through: fromName, to: r, hidden: true });
  return id;
}
// Một đầu mút của đoạn mới → tên điểm trong figure (thêm bước nếu cần).
function endStep(o, snap, guide, fromName) {
  if (snap.kind === 'point' && snap.point.figId === o.id) return snap.point.stepId;
  if (snap.kind === 'intersect') {
    const refs = snap.curves.map((c) => curveRef(o, c));
    if (refs.every(Boolean)) {
      const id = allocLabels(1, [], o)[0];
      o.steps.push({ op: 'intersect', id, of: refs, near: figAt(o, snap.at) });
      return id;
    }
  }
  if (guide && fromName) {
    const gid = guideStep(o, guide, fromName);
    if (gid) {
      const id = allocLabels(1, guide.kind === 'perp' ? ['H'] : [], o)[0];
      // Chỉ lấy giao điểm khi đường gợi ý thực sự CẮT đường kia (song song thì không có giao điểm).
      const cross = snap.kind === 'on' && !nearlyParallel(guide.dir, snap.curve);
      const other = cross ? curveRef(o, snap.curve) : null;
      if (other) o.steps.push({ op: 'intersect', id, of: [gid, other], near: figAt(o, snap.at) });
      else o.steps.push({ op: 'on', id, of: gid, near: figAt(o, snap.at) });
      return id;
    }
  }
  if (snap.kind === 'on') {
    const r = curveRef(o, snap.curve);
    if (r) {
      const id = allocLabels(1, [], o)[0];
      o.steps.push({ op: 'on', id, of: r, near: figAt(o, snap.at) });
      return id;
    }
  }
  const id = allocLabels(1, [], o)[0];
  o.steps.push({ op: 'point', id, at: figAt(o, snap.at) });
  return id;
}

// Sau khi chuyển hình vẽ tay thành figure, tìm lại đúng điểm / đường ở cùng vị trí.
function findCurve(scene, cv) {
  if (!cv) return null;
  return scene.curves.find((c) => c.kind === cv.kind && (c.kind === 'circle'
    ? dist(c.c, cv.c) < 1 && Math.abs(c.r - cv.r) < 1
    : (dist(c.a, cv.a) < 1 && dist(c.b, cv.b) < 1) || (dist(c.a, cv.b) < 1 && dist(c.b, cv.a) < 1))) || null;
}
function resnap(scene, s) {
  if (!s || s.kind === 'free' || s.kind === 'grid') return s;
  const r = snapPoint(s.at, scene, { r: 4, grid: false });
  return r.kind === 'free' ? { kind: 'free', at: s.at } : r;
}
function remapGuide(scene, g) {
  if (!g) return null;
  if (g.kind === 'bisector') {
    const arms = g.arms.map((a) => {
      const pt = scene.points.find((z) => dist(z.at, a.to) < 2.5) || null;
      return { ...a, curve: findCurve(scene, a.curve), pt, toward: pt?.name || '' };
    });
    return arms.every((a) => a.curve && a.pt) ? { ...g, arms } : null;
  }
  const c = findCurve(scene, g.curve);
  return c ? { ...g, curve: c } : null;
}
// Đầu mút trỏ vào thứ KHÔNG thuộc figure o (vd. hình vẽ tay khác) → coi như điểm tự do.
const demote = (s, o) => {
  const ok = s.kind === 'point' ? s.point.figId === o.id
    : s.kind === 'on' ? s.curve.figId === o.id
      : s.kind === 'intersect' ? s.curves.every((c) => c.figId === o.id) : true;
  return ok ? s : { kind: 'free', at: s.at };
};

/**
 * Kéo xong một đoạn bằng công cụ Đoạn thẳng: nếu có bắt vào hình dựng (hoặc hình vẽ tay chuyển được)
 * thì thêm bước vào CHÍNH hình đó. Trả false nếu không chạm hình nào (dùng cách cũ: makeSegment).
 */
function finishSnapSegment(sd) {
  if (!sd.snapA || !sd.snapB) return false;
  const touched = [];
  for (const s of [sd.snapA, sd.snapB]) {
    if (!s) continue;
    if (s.kind === 'point') touched.push(s.point);
    else if (s.kind === 'on') touched.push(s.curve);
    else if (s.kind === 'intersect') touched.push(...s.curves);
  }
  if (sd.guide) {
    if (sd.guide.curve) touched.push(sd.guide.curve);
    for (const a of sd.guide.arms || []) touched.push(a.curve);
  }
  if (!touched.length) return false;
  const figRef = touched.find((t) => t.figId);
  const rawIds = [...new Set(touched.map((t) => t.objId).filter(Boolean))];
  if (!figRef && (!rawIds.length || !planFigure(rawIds))) return false;
  mutate(() => {
    const o = figRef ? byId(figRef.figId) : ensureFigure(rawIds);
    if (!o) return;
    let { snapA: a, snapB: b, guide: g } = sd;
    if (!figRef) {
      const sc = snapScene({ figId: o.id, raw: false, grid: false });
      a = resnap(sc, a); b = resnap(sc, b); g = remapGuide(sc, g);
    } else {
      a = demote(a, o); b = demote(b, o);
      const mine = g && (g.curve ? g.curve.figId === o.id : (g.arms || []).every((x) => x.curve.figId === o.id));
      if (g && !mine) g = null;
    }
    const before = o.steps.slice(); // bỏ dở thì phải bỏ luôn các bước phụ đã thêm, không để lại rác
    const was = solveFigure(o.steps).errors.length;
    const na = endStep(o, a, null, null);
    const nb = endStep(o, b, g, na);
    if (na && nb && na !== nb) o.steps.push({ op: 'segment', of: [na, nb] });
    figCache.delete(o.id);
    const bad = solveFigure(o.steps).errors;
    if (!na || !nb || na === nb || bad.length > was) {
      console.warn('Không ghi được đoạn vào hình dựng:', bad);
      o.steps = before;
      figCache.delete(o.id);
      const seg = makeSegment(sd.a, sd.b, app.color); // vẫn vẽ đoạn cho giáo viên, chỉ là đoạn rời
      if (seg) { app.objects.push(seg); app.selected = seg.id; app.selection = []; }
      toast('Chưa gắn được đoạn này vào hình dựng — đã vẽ thành đoạn thẳng rời');
      return;
    }
    app.selected = o.id;
    app.selection = [];
  });
  return true;
}

// ---- kéo điểm trong hình dựng: hút vào đường / giao điểm, tháo khỏi đường, kéo dài đoạn
function figDragStart(o, step) {
  const deps = dependents(o.steps, step.id);
  const scene = snapScene({ figId: o.id, raw: false, deps });
  const L = figureLayout(o);
  const me = L.points.find((q) => q.id === step.id);
  let ext = null;
  if (step.op === 'point' && me) {
    const segs = L.prims.filter((pr) => pr.seg && pr.ref?.pair?.includes(step.id));
    if (segs.length === 1) {
      const other = segs[0].ref.pair.find((n) => n !== step.id);
      const q = L.points.find((z) => z.id === other);
      if (q && dist(q.at, me.at) > 10) ext = { origin: { ...q.at }, u: norm(sub(me.at, q.at)) };
    }
  }
  return { scene, deps, ext };
}
function figDragMove(g, p) {
  const o = g.fig, step = g.step;
  g.snap = null;
  snapHint = null;
  if (step.op === 'on') {
    dragFigurePoint(o, step, p);
    const cur = figureLayout(o).points.find((q) => q.id === step.id);
    if (!cur || dist(cur.at, p) <= DETACH_R) return;
    // Tháo ra làm sai kí hiệu đang có (vd. tam giác vuông chuyển từ hình vẽ tay: C nằm trên đường vuông góc phụ, tháo C
    // thì góc A hết vuông mà kí hiệu góc vuông vẫn hiện) → không tháo, báo giáo viên một lần (lỗi S1-4).
    if (g.breaks === undefined) {
      try { g.breaks = detachBreaks(o.steps, step.id, figAt(o, p)); } catch (err) { console.warn(err); g.breaks = []; }
    }
    if (g.breaks.length) {
      if (!g.warned) {
        const what = [...new Set(g.breaks.map((s) => ({ right_angle: 'góc vuông', equal_marks: 'gạch bằng nhau' }[s.op]
          || 'song song')))].join(', ');
        toast(`${step.label ?? step.id} phải nằm trên đường này để giữ kí hiệu ${what}. Muốn tháo ra, chạm chọn kí hiệu đó và xóa trước`);
        g.warned = true;
      }
      return;
    }
    step.op = 'point'; // kéo ra xa đường của nó → tháo thành điểm tự do
    step.at = figAt(o, p);
    delete step.of;
    delete step.near;
    toast(`Đã tháo ${step.label ?? step.id} ra khỏi đường. Thả vào đường khác để gắn lại`);
    g.ext = null;
  }
  if (step.op !== 'point') { dragFigurePoint(o, step, p); return; }
  if (g.ext) { // kéo gần như dọc theo đoạn → kéo dài / thu ngắn, hút vào điểm và đường gặp trên đường kéo
    const { origin, u } = g.ext;
    const t = (p.x - origin.x) * u.x + (p.y - origin.y) * u.y;
    if (dist(p, add(origin, scale(u, t))) < 14 && t > 8) {
      // Không hút vào điểm có sẵn: thả xuống sẽ thành hai điểm chồng nhau, hai nhãn đè (lỗi S1-11).
      const hits = rayHits(origin, u, g.scene, { minT: 8, exclude: [`${o.id}|${step.id}`] }).filter((h) => !h.point);
      const hit = snapAlong(hits, t);
      step.at = figAt(o, hit ? hit.at : add(origin, scale(u, t)));
      g.snap = hit ? { kind: 'on', at: hit.at, curve: hit.curve } : null;
      snapHint = g.snap ? { snap: g.snap } : null;
      return;
    }
  }
  const s = snapPoint(p, g.scene, { exclude: [`${o.id}|${step.id}`], avoidPoints: true });
  step.at = figAt(o, s.at);
  if (s.kind !== 'free') { g.snap = s; snapHint = { snap: s }; }
}
function figDragEnd(g) {
  snapHint = null;
  const s = g.snap, o = g.fig, step = g.step;
  if (!s || step.op !== 'point' || s.kind === 'point' || s.kind === 'grid') return;
  if (!o.steps.includes(step)) return;
  const cvs = s.kind === 'on' ? [s.curve] : s.kind === 'intersect' ? s.curves : [];
  if (!cvs.length) return;
  const before = o.steps.slice(); // curveRef có thể chèn bước `line` ẩn: bỏ dở thì phải bỏ luôn
  const bail = (msg) => { o.steps = before; if (msg) toast(msg); };
  const refs = [];
  for (const cv of cvs) {
    const r = curveRef(o, cv, o.steps.indexOf(step));
    if (!r) { bail(); return; } // không chèn được bước đường vào đúng thứ tự → giữ nguyên điểm tự do
    refs.push(r);
  }
  if (!canAttach(o.steps, step.id, refs)) {
    bail('Chưa gắn được điểm vào đường này (sẽ tạo vòng phụ thuộc)');
    return;
  }
  const near = figAt(o, s.at);
  const wasAt = step.at;
  const wasErr = solveFigure(o.steps).errors.length;
  delete step.at;
  if (s.kind === 'on') { step.op = 'on'; step.of = refs[0]; step.near = near; } else { step.op = 'intersect'; step.of = refs; step.near = near; }
  figCache.delete(o.id);
  if (solveFigure(o.steps).errors.length > wasErr) { // quan hệ mới làm hình hỏng → giữ điểm tự do
    step.op = 'point';
    step.at = wasAt;
    delete step.of;
    delete step.near;
    bail();
    figCache.delete(o.id);
    return;
  }
  const who = step.label ?? step.id;
  toast(s.kind === 'on' ? `Đã đặt ${who} nằm trên ${curveName(cvs[0])}` : `Đã đặt ${who} vào giao điểm`);
}

// ---- chỉ báo khi kéo: vòng tròn xanh = chỗ sẽ bắt; đường đỏ = hướng gợi ý
const snapText = (s) => (s.kind === 'point' ? `Điểm ${s.point.name || ''}`.trim()
  : s.kind === 'intersect' ? 'Giao điểm'
    : s.kind === 'on' ? `Trên ${curveName(s.curve)}` : s.kind === 'grid' ? 'Ô lưới' : '');
function snapLabel(text, at, color) {
  if (!text) return;
  ctx.save();
  ctx.font = `600 13px ${PRETTY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = isDarkPaper() ? 'rgba(20,30,28,.9)' : 'rgba(255,255,255,.92)';
  ctx.strokeText(text, at.x + 15, at.y + 21);
  ctx.fillStyle = inkColor(color);
  ctx.fillText(text, at.x + 15, at.y + 21);
  ctx.restore();
}
function drawSnapHint({ snap, guide, from }) {
  ctx.save();
  if (guide) {
    ctx.globalAlpha = 0.5;
    chalkStyle(GUIDE_RED, 5);
    for (const cv of [guide.curve, ...(guide.arms || []).map((a) => a.curve)]) {
      if (!cv) continue;
      ctx.beginPath();
      if (cv.kind === 'circle') ctx.arc(cv.c.x, cv.c.y, cv.r, 0, Math.PI * 2);
      else { ctx.moveTo(cv.a.x, cv.a.y); ctx.lineTo(cv.b.x, cv.b.y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (from) {
      chalkStyle(GUIDE_RED, 1.4);
      ctx.setLineDash([8, 6]);
      const F = 4000;
      ctx.beginPath();
      ctx.moveTo(from.x - guide.dir.x * F, from.y - guide.dir.y * F);
      ctx.lineTo(from.x + guide.dir.x * F, from.y + guide.dir.y * F);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    snapLabel(guide.label, guide.at, GUIDE_RED);
  }
  if (snap) {
    const q = snap.at;
    chalkStyle(SNAP_BLUE, 2.2);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(q.x, q.y, 11, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(25,113,194,.18)';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(q.x, q.y, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = inkColor(SNAP_BLUE);
    ctx.fill();
    if (!guide) snapLabel(snapText(snap), q, SNAP_BLUE);
  }
  ctx.restore();
}

// ---------- Vẽ tay ra kí hiệu: cung góc, góc vuông, gạch bằng nhau, mũi tên song song
// Nét bút nhỏ vẽ cạnh hình dựng (hoặc hình vẽ tay đã "Biến hình") được đổi ngay thành kí hiệu chuẩn khi nhấc bút,
// KHÔNG gọi AI. Không khớp kí hiệu nào thì giữ nguyên nét mực như trước.
const AUTO_MARKS_KEY = 'bangve.automarks';
const MARK_SEL = '#1971c2';
let autoMarks = true;
try { autoMarks = localStorage.getItem(AUTO_MARKS_KEY) !== '0'; } catch { /* trình duyệt chặn localStorage */ }
function setAutoMarks(on) {
  autoMarks = on;
  try { localStorage.setItem(AUTO_MARKS_KEY, on ? '1' : '0'); } catch { /* bỏ qua */ }
}
let markSel = null; // kí hiệu đang chọn bằng công cụ Chọn: { id (figure), step, pair (đoạn đã chạm, có thể null), at }

// Nét vừa vẽ có phải kí hiệu của hình nào gần đó không? Trả { fig, mark } | { plan, mark } | null.
function findMark(pts) {
  const b = bbox(pts);
  if (b.diag > 130) return null;
  const near = { minX: b.minX - 60, minY: b.minY - 60, maxX: b.maxX + 60, maxY: b.maxY + 60 };
  for (const o of app.objects) {
    if (o.type !== 'figure' || o.userHidden || !overlap(objBox(o), near, 0)) continue; // hình ẩn: không nhận kí hiệu
    const L = figureLayout(o);
    const mark = detectMark(pts, markGeom(L.solved, L.toB));
    if (mark) return { fig: o, mark };
  }
  // Hình vẽ tay chưa phải hình dựng: thử chuyển (chỉ thử, chưa đổi bảng) rồi nhận kí hiệu trên hình đã chuyển.
  for (const o of app.objects) {
    if (!canConvert(o) || o.userHidden || !overlap(objBox(o), near, 0)) continue;
    const plan = planFigure([o.id]);
    if (!plan) continue;
    const { x0, y0, k } = plan.view;
    const geom = markGeom(solveFigure(plan.steps), (p) => ({ x: x0 + k * p.x, y: y0 - k * p.y }));
    const mark = detectMark(pts, geom);
    if (mark) return { plan, mark };
  }
  return null;
}

const pairKey = (a, b) => [a, b].sort().join('~');
// Gỡ một cặp điểm khỏi các bước kí hiệu cùng loại: đổi số gạch/mũi tên của riêng đoạn đó, các đoạn khác giữ nguyên.
function dropPair(o, op, t) {
  for (const s of o.steps) {
    if (s.op !== op || !Array.isArray(s.of)) continue;
    s.of = s.of.filter((pr) => pairKey(pr[0], pr[1]) !== pairKey(t.a, t.b));
  }
  o.steps = o.steps.filter((s) => !(['equal_marks', 'parallel_marks', 'length_mark'].includes(s.op) && !(s.of || []).length));
}
// m.step = bước kí hiệu đã có ở đúng chỗ đó (vẽ thêm cung/gạch): sửa bước đó, không thêm bước trùng.
function addMarkStep(o, m) {
  const t = m.target;
  if (m.kind === 'right') { o.steps.push({ op: 'right_angle', of: [t.from, t.vertex, t.to] }); return; }
  if (m.kind === 'angle') {
    if (m.step && o.steps.includes(m.step)) m.step.arcs = m.count;
    else o.steps.push({ op: 'angle_mark', of: [t.from, t.vertex, t.to], arcs: m.count });
    return;
  }
  const op = m.kind === 'ticks' ? 'equal_marks' : 'parallel_marks';
  // Bước cũ chỉ ghi đúng đoạn này: đổi số gạch tại chỗ. Ghi nhiều đoạn (vd. MB = MC): tách riêng đoạn này ra.
  if (m.step && o.steps.includes(m.step) && (m.step.of || []).length === 1) { m.step.count = m.count; return; }
  // G-02: cạnh thuộc nhóm gạch TỰ ĐỘNG (Biến hình): kí hiệu vẽ tay thắng, đổi cả nhóm (marks.retickAutoGroup).
  if (op === 'equal_marks' && retickAutoGroup(o.steps, m.step, m.count)) return;
  dropPair(o, op, t);
  o.steps.push({ op, of: [[t.a, t.b]], count: m.count });
}

const MARK_SAY = { angle: 'kí hiệu góc', right: 'kí hiệu góc vuông', ticks: 'gạch bằng nhau', parallel: 'kí hiệu song song' };
// Tất cả trong MỘT mutate: chuyển thành hình dựng (nếu cần) + thêm bước kí hiệu; nét mực không được giữ lại.
function applyMark(hit) {
  let ok = false;
  mutate(() => {
    const fig = hit.fig || ensureFigure(hit.plan.group.map((g) => g.id), hit.plan);
    if (!fig) return;
    addMarkStep(fig, hit.mark);
    ok = true;
  });
  if (!ok) { app.undo.pop(); return false; } // không đổi được gì: bỏ luôn mốc hoàn tác vừa đẩy
  const n = hit.mark.count > 1 ? ` (${hit.mark.count})` : '';
  const conv = hit.plan ? ' (hình thành hình dựng, kéo được đỉnh)' : '';
  toast(`Đã đổi nét vẽ thành ${MARK_SAY[hit.mark.kind]}${n}${conv} — Ctrl+Z nếu không đúng ý`);
  return true;
}

// Chạm vào một kí hiệu trong hình dựng (công cụ Chọn) → { step, pair } của kí hiệu đó, để chọn rồi xóa.
// pair = đúng đoạn đã chạm (một bước có thể ghi kí hiệu / độ dài cho nhiều đoạn: chỉ xóa đoạn đó).
function markHitTest(o, p) {
  if (o?.type !== 'figure') return null;
  const L = figureLayout(o);
  const at = (n) => { const g = L.solved.objs.get(n); return g && g.kind === 'point' ? L.toB(g) : null; };
  let best = null;
  const take = (s, d, pair = null) => { if (d < TOUCH_R && (!best || d < best.d)) best = { step: s, d, pair }; };
  L.solved.draws.forEach((s, i) => {
    // Số đo đã ghi (góc, độ dài): chạm vào chính con số.
    for (const m of L.labels.measures.get(i) || []) {
      const spot = L.labels.spots.get(m.key);
      if (spot) take(s, dist(p, spot), m.pair || null);
    }
    if (s.op === 'angle_mark' || s.op === 'right_angle') {
      const [A, B, C] = s.of.map(at);
      if (!A || !B || !C) return;
      if (s.op === 'right_angle') {
        take(s, dist(p, add(B, add(scale(norm(sub(A, B)), 12), scale(norm(sub(C, B)), 12)))));
      } else {
        const a1 = angleOf(sub(A, B));
        let sw = angleOf(sub(C, B)) - a1;
        while (sw <= -Math.PI) sw += 2 * Math.PI;
        while (sw > Math.PI) sw -= 2 * Math.PI;
        const r = 22 + (Math.min(3, Math.max(1, s.arcs || 1)) - 1) * 2.75;
        take(s, dist(p, add(B, scale({ x: Math.cos(a1 + sw / 2), y: Math.sin(a1 + sw / 2) }, r))));
      }
    } else if (s.op === 'equal_marks' || s.op === 'parallel_marks') {
      for (const [a, b] of s.of || []) {
        const A = at(a), B = at(b);
        if (A && B) take(s, dist(p, lerp(A, B, 0.5)), [a, b]);
      }
    } else if (s.op === 'locus') {
      // Quỹ tích đã giữ thành nét: chạm vào nét để chọn rồi xóa.
      const lc = L.loci.find((x) => x.step === s);
      for (const l of lc?.lines || []) for (let k = 1; k < l.length; k++) take(s, distToSegment(p, l[k - 1], l[k]) + 3);
    }
  });
  return best ? { step: best.step, pair: best.pair } : null;
}
const PAIR_MARK_OPS = ['equal_marks', 'parallel_marks', 'length_mark'];
function deleteMarkSel() {
  const o = byId(markSel?.id), s = markSel?.step, pair = markSel?.pair;
  markSel = null;
  if (!o || !s || !o.steps.includes(s)) { renderOverlays(); return; }
  // Bước ghi nhiều đoạn (vd. MB = MC): chỉ bỏ đúng đoạn đã chạm.
  const one = pair && PAIR_MARK_OPS.includes(s.op) && (s.of || []).length > 1;
  mutate(() => {
    if (one) dropPair(o, s.op, { a: pair[0], b: pair[1] });
    else o.steps = o.steps.filter((x) => x !== s);
  });
  toast(s.op === 'length_mark' ? 'Đã xóa độ dài' : s.op === 'locus' ? 'Đã xóa quỹ tích' : 'Đã xóa kí hiệu');
}
// Bật / tắt số đo của kí hiệu góc đang chọn ("auto" = đo lại trên hình, tự đổi khi kéo điểm).
// Chữ do đề cho (vd. "60°") được giữ lại trong `textGiven` để bấm "Ẩn số đo" là hiện lại, không mất.
function toggleAngleDeg() {
  const o = byId(markSel?.id), s = markSel?.step;
  if (!o || !s || !o.steps.includes(s)) return;
  const on = s.text !== 'auto';
  mutate(() => {
    if (on) {
      if (s.text) s.textGiven = s.text;
      s.text = 'auto';
    } else if (s.textGiven) {
      s.text = s.textGiven;
      delete s.textGiven;
    } else delete s.text;
  });
  toast(on ? 'Đã hiện số đo góc — kéo đỉnh, số đo tự đổi'
    : (s.text ? `Đã trở về số đo đề cho (${s.text})` : 'Đã ẩn số đo góc'));
}
// Thanh nổi của kí hiệu đang chọn.
function markBar() {
  const o = byId(markSel.id);
  if (!o || !o.steps.includes(markSel.step)) { markSel = null; return; }
  const s = markSel.step;
  const bar = floatbar(markSel.at.x, markSel.at.y + 26, [{ minY: markSel.at.y - 26, maxY: markSel.at.y + 14 }]);
  if (s.op === 'angle_mark' || s.op === 'right_angle') {
    const on = s.text === 'auto';
    bar.append(Object.assign(iconBtn(on ? 'Ẩn số đo' : 'Hiện số đo',
      on ? 'Bỏ số đo góc' : 'Ghi số đo góc cạnh kí hiệu (tự cập nhật khi kéo điểm)', toggleAngleDeg),
    { className: `icon-btn text-btn${on ? ' on' : ''}` }));
  }
  if (s.op === 'angle_mark' && Array.isArray(s.of) && s.of.length === 3) {
    // Chỉnh theo số: gõ số đo → xoay cạnh ít neo hơn quanh đỉnh.
    const cur = measureAngle(figureLayout(o).solved, s.of);
    bar.append(numberBox('Số đo', '°', Number.isFinite(cur) ? fmtNum(cur, 1) : '',
      `Gõ số đo góc ${s.of.map((id) => stepName(o, id)).join('')} rồi nhấn Enter: máy xoay cạnh ít bị ràng buộc hơn quanh đỉnh`,
      (t) => setMarkAngle(o, s, t)));
  }
  bar.append(Object.assign(iconBtn(s.op === 'length_mark' ? 'Xóa độ dài' : s.op === 'locus' ? 'Xóa quỹ tích' : 'Xóa kí hiệu',
    'Xóa phần đang chọn (hoặc bấm Delete)', deleteMarkSel), { className: 'icon-btn text-btn' }));
}

// ======================= Dựng nhanh khi chọn điểm / đường trong hình dựng =======================
// Công cụ Chọn: hình dựng đang chọn → chạm vào điểm hoặc đường bên trong nó để chọn phần tử (viền xanh),
// chạm thêm để chọn nhiều, chạm chỗ trống để bỏ. Thanh nổi hiện các nút dựng theo đúng những gì đang chọn
// (quick.js quyết định nút nào và sinh bước dựng; mỗi nút = MỘT mutate).
const QUICK_SEL = '#1971c2';
let figSel = null; // { id: id hình dựng, items: [{kind:'point', id} | {kind:'curve', ref}] }

const elemKey = (it) => (it.kind === 'point' ? `p:${it.id}`
  : it.ref?.step ? `s:${it.ref.step}` : `e:${[...(it.ref?.pair || [])].sort().join('~')}`);
const curveItem = (ref) => ({ kind: 'curve', ref });

// Phần tử của hình dựng ở dưới ngón tay: điểm trước (dễ chạm hơn), rồi đường / đường tròn.
function figElemAt(o, p) {
  if (o?.type !== 'figure') return null;
  const L = figureLayout(o);
  let best = null;
  for (const pt of L.points) {
    const d = dist(pt.at, p);
    if (d < TOUCH_R && (!best || d < best.d)) best = { d, item: { kind: 'point', id: pt.id } };
  }
  if (best) return best.item;
  for (const pr of L.prims) {
    if (!pr.ref) continue;
    const d = primDistance(p, pr);
    if (d < TOUCH_R && (!best || d < best.d)) best = { d, item: curveItem(pr.ref) };
  }
  return best ? best.item : null;
}

// Đỉnh của hình vẽ tay đã "Biến hình" (đa giác / đoạn / đường tròn): chạm vào sẽ đổi thành hình dựng rồi chọn đỉnh đó.
function rawVertexAt(o, p) {
  if (!canConvert(o)) return null;
  const vs = o.type === 'polygon' ? o.pts
    : o.type === 'segment' ? ['a', 'b'].map((w) => resolveEnd(o, w))
      : [{ x: o.cx, y: o.cy }];
  let best = null;
  for (const v of vs) {
    const d = dist(v, p);
    if (d < TOUCH_R && (!best || d < best.d)) best = { d, at: { x: v.x, y: v.y } };
  }
  return best ? best.at : null;
}

// Bỏ các phần tử không còn trong hình (bước vừa bị xóa, hoàn tác…).
function pruneFigSel() {
  const o = byId(figSel?.id);
  if (!o || o.type !== 'figure') { figSel = null; return; }
  const L = figureLayout(o);
  const pts = new Set(L.points.map((q) => q.id));
  const curves = new Set(L.prims.filter((pr) => pr.ref).map((pr) => elemKey(curveItem(pr.ref))));
  figSel.items = figSel.items.filter((it) => (it.kind === 'point' ? pts.has(it.id) : curves.has(elemKey(it))));
  if (!figSel.items.length) figSel = null;
}

function toggleFigElem(figId, item) {
  if (!figSel || figSel.id !== figId) figSel = { id: figId, items: [] };
  const k = elemKey(item);
  const i = figSel.items.findIndex((x) => elemKey(x) === k);
  if (i >= 0) figSel.items.splice(i, 1); else figSel.items.push(item);
  if (!figSel.items.length) figSel = null;
}

// Chạm vào đỉnh hình vẽ tay: đổi thành hình dựng (một mutate) rồi chọn đúng đỉnh ở vị trí đó.
function tapRawVertex(o, at) {
  const plan = planFigure([o.id]);
  if (!plan) { toast('Hình này chưa đổi được thành hình dựng', { error: true }); return; }
  let fig = null;
  mutate(() => { fig = ensureFigure([o.id], plan); });
  if (!fig) { app.undo.pop(); return; }
  const L = figureLayout(fig);
  const pt = L.points.reduce((m, q) => (!m || dist(q.at, at) < dist(m.at, at) ? q : m), null);
  figSel = pt && dist(pt.at, at) < 20 ? { id: fig.id, items: [{ kind: 'point', id: pt.id }] } : null;
  app.selected = fig.id;
  toast('Đã đổi thành hình dựng — chọn thêm điểm/đường rồi bấm nút trên thanh nổi');
}

// Cú chạm (không kéo) vào một phần tử: chọn / bỏ chọn nó.
function applyElemTap(tap) {
  markSel = null;
  if (tap.raw) { tapRawVertex(tap.obj, tap.raw); return; }
  toggleFigElem(tap.figId, tap.item);
}

// Mốc neo thanh nổi: các phần tử đang chọn.
function quickAnchors(o, L) {
  const keys = new Set(figSel.items.map(elemKey));
  const out = [];
  for (const pt of L.points) if (keys.has(`p:${pt.id}`)) out.push(pt.at);
  for (const pr of L.prims) {
    if (!pr.ref || !keys.has(elemKey(curveItem(pr.ref)))) continue;
    if (pr.seg) out.push(pr.seg[0], pr.seg[1]);
    else out.push({ x: pr.circle.c.x, y: pr.circle.c.y + pr.circle.r }, { x: pr.circle.c.x, y: pr.circle.c.y - pr.circle.r });
  }
  return out.length ? out : [{ x: objBox(o).minX, y: objBox(o).maxY }];
}

// Một nút dựng nhanh = một mutate; bước mới làm hình lỗi thì hoàn lại nguyên như trước.
function runQuick(o, act) {
  const L = figureLayout(o);
  const sel = figSel.items.slice();
  let res = null;
  mutate(() => {
    const before = o.steps.slice(); // env.ref có thể chèn bước `line` ẩn: bỏ dở thì phải bỏ luôn
    const wasErr = solveFigure(o.steps).errors.length;
    const env = {
      alloc: (n, prefer) => allocLabels(n, prefer, o), // tên mới không trùng cả điểm ẩn của hình (lỗi S1-3)
      aux: (pre) => figAuxId(o, pre),
      ref: (cv) => curveRef(o, cv),
    };
    try {
      res = buildQuick(act.key, sel, L.solved, env);
    } catch (err) {
      console.warn('Dựng nhanh lỗi:', err);
      res = null;
    }
    if (!res) { o.steps = before; return; }
    o.steps = o.steps.concat(res.steps);
    figCache.delete(o.id);
    const bad = solveFigure(o.steps).errors;
    if (bad.length > wasErr) {
      console.warn('Bước dựng nhanh lỗi:', bad);
      o.steps = before;
      figCache.delete(o.id);
      res = null;
    }
  });
  if (!res) { app.undo.pop(); toast('Chưa dựng được phần này từ các phần tử đang chọn', { error: true }); return; }
  figSel = null;
  toast(`${res.say} — Ctrl+Z nếu không đúng ý`);
  draw();
  renderOverlays();
}

// ---------------------------------------------------------------- trình bày: màu điểm, độ dài đoạn
// Màu điểm theo quy ước dạy học (chuyển từ HinhHocTHCS, tác giả cho phép: phần màu điểm trong thanh ngữ cảnh).
const PT_COLORS = [
  ['#1f2a37', 'Đen — điểm đề đã cho'],
  ['#1971c2', 'Xanh dương — điểm dựng thêm'],
  ['#2f9e44', 'Xanh lá — trung điểm, giao điểm'],
  ['#e03131', 'Đỏ — điểm cần tìm, cần chứng minh'],
  ['#f08c00', 'Cam — điểm di động'],
  ['#9c36b5', 'Tím — tâm đường tròn'],
];
const LAB_COLOR_KEY = 'bangve.labelcolor';
let colorLabelToo = false;
try { colorLabelToo = localStorage.getItem(LAB_COLOR_KEY) === '1'; } catch { /* trình duyệt chặn localStorage */ }
function setColorLabelToo(on) {
  colorLabelToo = on;
  try { localStorage.setItem(LAB_COLOR_KEY, on ? '1' : '0'); } catch { /* bỏ qua */ }
}

const selPointSteps = (o) => (figSel?.items || []).filter((it) => it.kind === 'point')
  .map((it) => o.steps.find((s) => s.id === it.id)).filter(Boolean);

// Tô màu các điểm đang chọn; bấm lại đúng màu đang dùng thì trả về màu của hình.
function paintPoints(o, color) {
  const steps = selPointSteps(o);
  if (!steps.length) return;
  const off = steps.every((s) => s.color === color);
  mutate(() => {
    for (const s of steps) {
      if (off) { delete s.color; delete s.colorLabel; continue; }
      s.color = color;
      if (colorLabelToo) s.colorLabel = true; else delete s.colorLabel;
    }
  });
  toast(off ? 'Đã trả điểm về màu của hình' : `Đã tô ${steps.length} điểm`);
}

// Hai đầu mút của đoạn đang chọn (chỉ khi đang chọn đúng MỘT đoạn), để ghi độ dài.
function selSegPair(o) {
  const items = figSel?.items || [];
  if (items.length !== 1 || items[0].kind !== 'curve') return null;
  const ref = items[0].ref || {};
  if (ref.pair) return ref.pair.slice();
  const st = o.steps.find((s) => s.id === ref.step);
  if (st?.op === 'line' && st.show === 'segment' && (st.through || []).length === 2) return st.through.slice();
  return null;
}
function toggleLength(o, pair) {
  const has = o.steps.some((s) => s.op === 'length_mark'
    && (s.of || []).some((pr) => pairKey(pr[0], pr[1]) === pairKey(pair[0], pair[1])));
  mutate(() => {
    if (has) dropPair(o, 'length_mark', { a: pair[0], b: pair[1] });
    else o.steps.push({ op: 'length_mark', of: [pair] });
  });
  toast(has ? `Đã bỏ độ dài ${pair.join('')}` : `Đã ghi độ dài ${pair.join('')} — kéo đỉnh, số tự đổi`);
}

// Phần trình bày của thanh nổi: màu điểm (khi chọn điểm), ghi độ dài (khi chọn một đoạn).
function styleRow(o, bar) {
  const pts = selPointSteps(o);
  if (pts.length) {
    // S4-3: 6 ô màu + "Tô cả tên" gộp vào MỘT nút "Màu ▾" (bảng màu mở ra khi bấm) cho thanh nổi gọn.
    const cur = pts[0].color || null;
    const colorBtn = Object.assign(iconBtn('', 'Màu điểm theo quy ước dạy học (đen, xanh, đỏ…); tô cả tên điểm', () => {
      const box = document.createElement('div');
      box.className = 'pt-colors';
      for (const [c, name] of PT_COLORS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `swatch pt-swatch${cur && cur === c ? ' active' : ''}`;
        b.style.background = c;
        b.title = name;
        b.setAttribute('aria-label', name);
        b.addEventListener('click', () => { closePopover(); paintPoints(o, c); });
        box.appendChild(b);
      }
      box.append(Object.assign(iconBtn('Tô cả tên', 'Tô cả tên điểm theo màu đã chọn', () => {
        closePopover();
        setColorLabelToo(!colorLabelToo);
        const colored = selPointSteps(o).filter((s) => s.color);
        if (colored.length) {
          mutate(() => colored.forEach((s) => { if (colorLabelToo) s.colorLabel = true; else delete s.colorLabel; }));
        } else renderOverlays();
      }), { className: `icon-btn text-btn${colorLabelToo ? ' on' : ''}` }));
      openPopover(colorBtn, box);
    }), { className: 'icon-btn text-btn pt-color-btn' });
    const dotEl = document.createElement('i');
    dotEl.className = 'pt-dot';
    dotEl.style.background = cur || inkColor(o.color || CHALK[0]);
    colorBtn.append(dotEl, 'Màu ▾');
    colorBtn.setAttribute('aria-label', 'Màu điểm');
    bar.append(colorBtn);
  }
  const pair = selSegPair(o);
  if (pair) {
    const on = o.steps.some((s) => s.op === 'length_mark'
      && (s.of || []).some((pr) => pairKey(pr[0], pr[1]) === pairKey(pair[0], pair[1])));
    bar.append(Object.assign(iconBtn(on ? 'Bỏ độ dài' : 'Ghi độ dài',
      `Ghi độ dài đoạn ${pair.join('')} bằng cm (1 đơn vị của hình = 1 cm), tự cập nhật khi kéo điểm`, () => toggleLength(o, pair)),
    { className: `icon-btn text-btn${on ? ' on' : ''}` }));
    // Chỉnh theo số: gõ độ dài → dời đầu mút ít neo hơn.
    const cur = measureLength(figureLayout(o).solved, pair);
    bar.append(numberBox('Độ dài', 'cm', Number.isFinite(cur) ? fmtNum(cur, 2) : '',
      `Gõ độ dài đoạn ${pair.map((id) => stepName(o, id)).join('')} rồi nhấn Enter: máy dời đầu mút ít bị ràng buộc hơn, phần còn lại giữ nguyên`,
      (t) => setSegLength(o, pair, t)));
  }
}

// Thanh nổi của các phần tử đang chọn trong hình dựng.
function quickBar(o) {
  const L = figureLayout(o);
  const b = bbox(quickAnchors(o, L));
  const bar = floatbar(b.minX + b.w / 2, b.maxY + 26, [objBox(o), b]); // S4-3: tránh cả hình, không được thì tránh phần đang chọn
  const acts = quickActions(figSel.items, L.solved);
  const title = document.createElement('span');
  title.className = 'title';
  const np = figSel.items.filter((it) => it.kind === 'point').length;
  const nc = figSel.items.length - np;
  title.textContent = [np ? `${np} điểm` : '', nc ? `${nc} đường` : ''].filter(Boolean).join(' + ');
  bar.appendChild(title);
  for (const a of acts) {
    bar.append(Object.assign(iconBtn(a.label, a.title, () => runQuick(o, a)), { className: 'icon-btn text-btn' }));
  }
  runButton(o, bar); // điểm chạy, quỹ tích (Prompt 22)
  bar.append(Object.assign(iconBtn('Phép biến hình', 'Dựng ảnh của phần đang chọn qua phép tịnh tiến, quay, đối xứng, vị tự',
    () => openTfDialog(o, figSel.items.slice())), { className: 'icon-btn text-btn' }));
  styleRow(o, bar);
  if (!acts.length && !figSel.items.some((it) => it.kind === 'point') && !selSegPair(o)) {
    const hint = document.createElement('span');
    hint.className = 'title';
    hint.textContent = 'Chọn 2–4 điểm, hoặc 1 điểm + 1 đường';
    bar.appendChild(hint);
  }
  bar.append(Object.assign(iconBtn('Bỏ chọn', 'Bỏ chọn các phần tử trong hình', () => {
    figSel = null; draw(); renderOverlays();
  }), { className: 'icon-btn text-btn' }));
}

// ======================= Chỉnh theo số (độ dài đoạn, số đo góc) =======================
// Gõ số → adjust.js dời đúng MỘT điểm "ít neo nhất" cho khớp, phần còn lại của hình giữ nguyên. Một lần đặt = một mutate.
const fmtNum = (v, d) => String(+Number(v).toFixed(d)).replace('.', ',');
const stepName = (o, id) => { const s = o.steps.find((x) => x.id === id); return s ? (s.label ?? s.id) : id; };

// Ô nhập số trên thanh nổi: Enter hoặc nút "Đặt" (dùng được bằng ngón tay, không cần bàn phím cứng).
function numberBox(label, unit, value, title, onSet) {
  const wrap = document.createElement('span');
  wrap.className = 'num-set';
  wrap.title = title;
  const inp = document.createElement('input');
  Object.assign(inp, { type: 'text', inputMode: 'decimal', value, autocomplete: 'off' });
  inp.setAttribute('aria-label', `${label} (${unit})`);
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); onSet(inp.value); } else if (e.key === 'Escape') inp.blur();
  });
  inp.addEventListener('focus', () => inp.select());
  wrap.append(Object.assign(document.createElement('span'), { className: 'title', textContent: label }), inp,
    Object.assign(document.createElement('span'), { className: 'unit', textContent: unit }),
    Object.assign(iconBtn('Đặt', title, () => onSet(inp.value)), { className: 'icon-btn text-btn' }));
  return wrap;
}

// Bản sao bước mới thay cho o.steps; giữ kí hiệu đang chọn trỏ đúng bước tương ứng (cùng vị trí).
function commitAdjust(o, res) {
  const idx = markSel?.id === o.id ? o.steps.indexOf(markSel.step) : -1;
  // Đổi tham chiếu NGAY trong mutate: mutate gọi renderOverlays, ở đó kí hiệu không còn trong o.steps sẽ bị bỏ chọn.
  mutate(() => { o.steps = res.steps; if (idx >= 0 && markSel) markSel.step = o.steps[idx]; });
}
function setSegLength(o, pair, text) {
  const cm = parseNumber(text);
  const res = setLength(o.steps, pair, cm);
  const nm = `${stepName(o, pair[0])}${stepName(o, pair[1])}`;
  if (res.error) { toast(res.error, { error: true }); return; }
  if (res.same) { toast(`Đoạn ${nm} đã bằng ${fmtNum(cm, 2)} cm`); return; }
  commitAdjust(o, res);
  toast(`${nm} = ${fmtNum(cm, 2)} cm — giữ ${stepName(o, res.fixed)}, dời ${stepName(o, res.moved)}. Ctrl+Z nếu không đúng ý`);
}
function setMarkAngle(o, s, text) {
  const deg = parseNumber(text);
  const res = setAngle(o.steps, s.of, deg);
  const nm = s.of.map((id) => stepName(o, id)).join('');
  if (res.error) { toast(res.error, { error: true }); return; }
  if (res.same) { toast(`Góc ${nm} đã bằng ${fmtNum(deg, 2)}°`); return; }
  commitAdjust(o, res);
  const v = stepName(o, s.of[1]);
  toast(`Góc ${nm} = ${fmtNum(deg, 2)}° — giữ cạnh ${v}${stepName(o, res.fixed)}, dời ${stepName(o, res.moved)}. Ctrl+Z nếu không đúng ý`);
}

// ======================= Tô màu miền =======================
// Công cụ "Tô màu": chạm vào trong một miền kín của hình dựng → regions.js tìm chu trình nhỏ nhất của các đoạn bao quanh
// (hoặc cả hình tròn) → bước `fill` {of:[điểm…] | circle, color, alpha}: màu chạy theo khi kéo điểm.
const FILL_KEY = 'bangve.fill';
const FILL_COLORS = [
  ['#ffd43b', 'Vàng'], ['#69db7c', 'Xanh lá'], ['#74c0fc', 'Xanh dương'],
  ['#f783ac', 'Hồng'], ['#ffa94d', 'Cam'], ['#b197fc', 'Tím'],
];
const FILL_ALPHAS = [[0.2, 'Nhạt'], [0.35, 'Vừa'], [0.55, 'Đậm']];
const FILL_DEFAULT = { color: FILL_COLORS[0][0], alpha: 0.35 };
const fillPrefs = { ...FILL_DEFAULT, erase: false };
try {
  const v = JSON.parse(localStorage.getItem(FILL_KEY) || 'null');
  if (v && FILL_COLORS.some(([c]) => c === v.color)) fillPrefs.color = v.color;
  if (v && FILL_ALPHAS.some(([a]) => a === v.alpha)) fillPrefs.alpha = v.alpha;
} catch { /* trình duyệt chặn localStorage */ }
const saveFillPrefs = () => {
  try { localStorage.setItem(FILL_KEY, JSON.stringify({ color: fillPrefs.color, alpha: fillPrefs.alpha })); } catch { /* bỏ qua */ }
};
renderFillButton(); // nút trên thanh công cụ mang màu đang chọn (gọi ở đây: fillPrefs đã có)

function drawFillShape(f, color, alpha) {
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(0.9, alpha));
  ctx.fillStyle = color;
  ctx.beginPath();
  const part = (sh) => {
    if (sh.ring) { sh.ring.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); }
    else { ctx.moveTo(sh.c.x + sh.r, sh.c.y); ctx.arc(sh.c.x, sh.c.y, sh.r, 0, 2 * Math.PI); }
  };
  part(f.shape);
  f.holes.forEach(part);
  ctx.fill('evenodd');
  ctx.restore();
}

// Sân tìm miền theo toạ độ toán học của hình: nét thẳng đang hiện, đường tròn (không tính cung compa), điểm có tên.
function regionScene(o, L) {
  const { x0, y0, k } = o.view;
  const toM = (q) => ({ x: (q.x - x0) / k, y: (y0 - q.y) / k });
  const segs = L.prims.filter((pr) => pr.seg && pr.ref).map((pr) => ({ a: toM(pr.seg[0]), b: toM(pr.seg[1]), ref: pr.ref }));
  const circles = [];
  for (const pr of L.prims) {
    if (!pr.circle || pr.arc || !pr.ref?.step) continue;
    const g = L.solved.objs.get(pr.ref.step);
    if (g?.kind === 'circle') circles.push({ id: pr.ref.step, c: { x: g.c.x, y: g.c.y }, r: g.r });
  }
  const points = [...L.solved.objs.values()].filter((g) => g.kind === 'point').map((g) => ({ id: g.step.id, x: g.x, y: g.y }));
  return { segs, circles, points, toM };
}

// Đỉnh của miền → tên điểm trong figure; đỉnh chưa có tên (hai đường cắt nhau) → thêm giao điểm ẩn. null nếu không ghi được.
function ringIds(o, ring, scene) {
  const ids = [];
  for (const v of ring) {
    if (v.id) { ids.push(v.id); continue; }
    const ss = v.segs.map((i) => scene.segs[i]).filter(Boolean);
    let pair = null;
    for (let i = 0; i < ss.length && !pair; i++) {
      for (let j = i + 1; j < ss.length && !pair; j++) {
        const u = sub(ss[i].b, ss[i].a), w = sub(ss[j].b, ss[j].a);
        if (Math.abs(u.x * w.y - u.y * w.x) > 1e-6 * Math.hypot(u.x, u.y) * Math.hypot(w.x, w.y)) pair = [ss[i], ss[j]];
      }
    }
    if (!pair) return null;
    const refs = pair.map((sg) => curveRef(o, { ref: sg.ref }));
    if (!refs.every(Boolean)) return null;
    const id = figAuxId(o, 'x');
    o.steps.push({ op: 'intersect', id, of: refs, near: [+v.x.toFixed(4), +v.y.toFixed(4)], hidden: true });
    ids.push(id);
  }
  return ids;
}

// Thêm bước tô cho miền tìm được (gọi TRONG mutate). Trả mô tả ngắn hoặc null.
function addFillStep(o, res, scene) {
  const errBefore = solveFigure(o.steps).errors.length;
  const st = { op: 'fill', color: fillPrefs.color, alpha: fillPrefs.alpha };
  if (res.kind === 'circle') st.circle = res.id;
  else {
    const ids = ringIds(o, res.ring, scene);
    if (!ids) return null;
    st.of = ids;
  }
  const minus = [];
  for (const h of res.holes || []) {
    if (h.kind === 'circle') { minus.push({ circle: h.id }); continue; }
    const ids = ringIds(o, h.ring, scene);
    if (!ids) return null; // không ghi được phần chừa ra thì không tô (tránh tô đè lên hình bên trong)
    minus.push({ of: ids });
  }
  if (minus.length) st.minus = minus;
  o.steps.push(st);
  figCache.delete(o.id);
  if (solveFigure(o.steps).errors.length > errBefore) return null;
  return res.kind === 'circle' ? `hình tròn ${stepName(o, res.id)}` : 'miền';
}

const FILL_MIXED = 'Miền này có cung tròn cắt qua (nửa hình tròn, hình viên phân…) — chưa tô được. Chỉ tô miền bao bởi đoạn thẳng, hoặc cả hình tròn';
const FILL_OPEN = 'Miền này chưa khép kín nên chưa tô được — nối kín các cạnh bao quanh rồi tô lại nhé';

// Miền đã tô ở dưới ngón tay (hình trên cùng trước). Trả { o, f } | null.
function filledAt(p) {
  for (const o of app.objects.slice().reverse()) {
    if (o.type !== 'figure') continue;
    const L = figureLayout(o);
    for (let i = L.fills.length - 1; i >= 0; i--) if (inFill(p, L.fills[i].shape, L.fills[i].holes)) return { o, f: L.fills[i] };
  }
  return null;
}
const inBox = (b, p, pad = 0) => p.x >= b.minX - pad && p.x <= b.maxX + pad && p.y >= b.minY - pad && p.y <= b.maxY + pad;

function fillAt(p) {
  if (rep) { toast('Đang phát lại cách dựng. Thầy cô bấm Thoát trên thanh phát lại rồi mới tô màu nhé'); return; }
  if (fillPrefs.erase) {
    const hit = filledAt(p);
    if (!hit) { toast('Chạm vào một miền đã tô để bỏ tô màu'); return; }
    mutate(() => { hit.o.steps = pruneAux(hit.o.steps.filter((s) => s !== hit.f.step)); });
    toast('Đã bỏ tô màu miền này');
    return;
  }
  let sawMixed = false;
  // 1) Hình dựng (hình trên cùng trước)
  for (const o of app.objects.slice().reverse()) {
    if (o.type !== 'figure' || !inBox(objBox(o), p, 4)) continue;
    if (figureDistance(o, p) < 4) { toast('Chạm vào BÊN TRONG miền cần tô (đừng chạm đúng nét vẽ)'); return; }
    const L = figureLayout(o);
    const scene = regionScene(o, L);
    const res = findRegion(scene, scene.toM(p));
    if (res.error === 'mixed') { sawMixed = true; continue; }
    if (res.error) continue;
    // Chạm lại miền đã tô (cùng miền) → đổi sang màu đang chọn.
    const k2 = o.view.k * o.view.k;
    const same = L.fills.find((f) => inFill(p, f.shape, f.holes)
      && (res.kind === 'circle' ? f.step.circle === res.id
        : f.shape.ring && f.shape.ring.length === res.ring.length && Math.abs(Math.abs(boardArea(f.shape.ring)) / k2 - res.area) < 1e-6 * Math.max(1, res.area)));
    if (same) {
      mutate(() => { same.step.color = fillPrefs.color; same.step.alpha = fillPrefs.alpha; });
      toast('Đã đổi màu miền đã tô');
      return;
    }
    let say = null;
    const redo = app.redo.slice();
    mutate(() => { say = addFillStep(o, res, scene); });
    if (!say) { restore(app.undo.pop()); app.redo = redo; toast('Chưa tô được miền này', { error: true }); return; }
    toast(`Đã tô màu ${say} — kéo đỉnh, màu chạy theo. Chạm lại để đổi màu`);
    return;
  }
  // 2) Hình vẽ tay đã "Biến hình": đổi thành hình dựng rồi tô (cùng một mutate).
  for (const o of app.objects.slice().reverse()) {
    if (!canConvert(o) || !inBox(objBox(o), p, 4)) continue;
    const plan = planFigure([o.id]);
    if (!plan) continue;
    const tmp = { id: `#fill-${o.id}`, type: 'figure', steps: plan.steps, view: plan.view };
    const L = figureLayout(tmp);
    figCache.delete(tmp.id);
    const scene = regionScene(tmp, L);
    const res = findRegion(scene, scene.toM(p));
    if (res.error === 'mixed') { sawMixed = true; continue; }
    if (res.error) continue;
    let say = null;
    const redo = app.redo.slice();
    mutate(() => {
      const fig = ensureFigure(plan.group.map((g) => g.id), plan);
      if (fig) say = addFillStep(fig, res, scene);
    });
    if (!say) { restore(app.undo.pop()); app.redo = redo; toast('Chưa tô được miền này', { error: true }); return; }
    toast(`Đã tô màu ${say} (hình thành hình dựng, kéo được đỉnh)`);
    return;
  }
  toast(sawMixed ? FILL_MIXED : FILL_OPEN, { error: true });
}
// Bỏ các bước phụ ẩn do việc tô màu thêm vào (giao điểm '#x…', đường '#d…') khi không còn bước nào dùng tới.
function pruneAux(steps) {
  let list = steps;
  for (let changed = true; changed;) {
    changed = false;
    const used = new Set(list.flatMap((s) => refIds(s)));
    const next = list.filter((s) => !(s.hidden && /^#[xd]\d+$/.test(s.id || '') && !used.has(s.id)));
    if (next.length !== list.length) { list = next; changed = true; }
  }
  return list;
}
function boardArea(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; s += a.x * b.y - a.y * b.x; }
  return s / 2;
}

// Bảng chọn của công cụ Tô màu: màu nhạt, độ đậm, Bỏ tô.
function fillPicker() {
  const box = document.createElement('div');
  box.className = 'pen-picker fill-picker';
  const grid = document.createElement('div');
  grid.className = 'color-grid';
  const sync = () => {
    grid.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('active', !fillPrefs.erase && x.dataset.c === fillPrefs.color));
    row.querySelectorAll('.width-opt').forEach((x) => x.classList.toggle('active', Number(x.dataset.a) === fillPrefs.alpha));
    er.classList.toggle('active', fillPrefs.erase);
    er.setAttribute('aria-pressed', fillPrefs.erase);
    renderFillButton();
  };
  for (const [c, name] of FILL_COLORS) {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.dataset.c = c;
    b.style.background = c;
    b.title = name;
    b.setAttribute('aria-label', `Tô màu ${name}`);
    b.addEventListener('click', () => { fillPrefs.color = c; fillPrefs.erase = false; saveFillPrefs(); sync(); });
    grid.appendChild(b);
  }
  const row = document.createElement('div');
  row.className = 'width-row';
  for (const [a, name] of FILL_ALPHAS) {
    const b = document.createElement('button');
    b.className = 'width-opt fill-alpha';
    b.dataset.a = String(a);
    b.title = `Độ đậm: ${name}`;
    b.textContent = name;
    b.addEventListener('click', () => { fillPrefs.alpha = a; fillPrefs.erase = false; saveFillPrefs(); sync(); });
    row.appendChild(b);
  }
  const er = document.createElement('button');
  er.className = 'mark-toggle';
  er.textContent = '⌫ Bỏ tô (chạm vào miền đã tô để xóa màu)';
  er.addEventListener('click', () => { fillPrefs.erase = !fillPrefs.erase; sync(); });
  box.append(grid, row, er);
  sync();
  return box;
}

// ======================= Biểu đồ thống kê (Prompt 14) =======================
// Menu Chèn hình → "Biểu đồ thống kê…": hộp thoại nhập bảng số liệu / dãy dữ liệu / ghép nhóm, chọn loại biểu đồ, xem trước;
// "Đọc bảng từ ảnh" gọi /api/ai/ocr (mode table). Đối tượng { type: 'chart', x, y, w, h, chart } vẽ bằng canvas (charts.js),
// chọn, kéo, kéo góc đổi cỡ (giữ tỉ lệ), chạm đúp / nháy đúp để sửa; xuất PNG/PDF cùng bảng.
const CH_FONT = 'Georgia, "Times New Roman", serif';
let chMeasureCtx = null;
function chMeasure(text, size = 13, bold = false) {
  if (!chMeasureCtx) chMeasureCtx = document.createElement('canvas').getContext('2d');
  chMeasureCtx.font = `${bold ? '700 ' : ''}${size}px ${CH_FONT}`;
  return chMeasureCtx.measureText(String(text)).width;
}
const chCache = new Map(); // id → { key, lay }
// S4-12: hình dựng / biểu đồ đã xóa (hoặc mất sau Hoàn tác) thì bỏ luôn mục đệm của nó (changed() gọi).
function pruneCaches() {
  if (!figCache.size && !chCache.size) return;
  const ids = new Set(app.objects.map((o) => o.id));
  for (const m of [figCache, chCache]) for (const id of [...m.keys()]) if (!ids.has(id)) m.delete(id);
}
function chartLay(o) {
  const key = JSON.stringify(o.chart);
  const hit = chCache.get(o.id);
  if (hit && hit.key === key) return hit.lay;
  const lay = chartLayout(o.chart, chMeasure);
  chCache.set(o.id, { key, lay });
  return lay;
}
function drawChartObj(o, sel) {
  const lay = chartLay(o);
  const k = o.w / lay.w;
  ctx.save();
  ctx.translate(o.x, o.y);
  // nền trắng như một tấm thẻ (đọc rõ cả trên nền bảng đen / bảng xanh)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-8, -8, o.w + 16, o.h + 16, 8);
  ctx.fill();
  ctx.scale(k, k);
  drawPrims(ctx, lay.prims, CH_FONT);
  ctx.restore();
  if (sel) {
    ctx.save();
    ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#4c8dff';
    ctx.strokeRect(o.x - 10, o.y - 10, o.w + 20, o.h + 20);
    ctx.restore();
  }
}
// Cỡ hiển thị theo bố cục mới, giữ tỉ lệ thu phóng đang dùng (sửa biểu đồ không làm nó to / nhỏ đi).
function chartFit(o, oldLay) {
  const lay = chartLay(o);
  const k = oldLay ? o.w / oldLay.w : Math.min(1, (Math.max(W, 800) * 0.6) / lay.w, (Math.max(H, 500) * 0.7) / lay.h);
  o.w = Math.round(lay.w * k);
  o.h = Math.round(lay.h * k);
}

// Biểu đồ đang chọn (công cụ Chọn): Sửa, Xóa, kéo góc để đổi cỡ (giữ tỉ lệ).
function chartBars(o) {
  const bar = floatbar(o.x + o.w / 2, o.y + o.h + 16, [objBox(o)]);
  bar.append(
    Object.assign(document.createElement('span'), { className: 'title', textContent: 'Biểu đồ' }),
    Object.assign(iconBtn('✎ Sửa', 'Sửa số liệu, loại biểu đồ (hoặc chạm đúp vào biểu đồ)', () => openChartDialog(o)), { className: 'icon-btn text-btn' }),
    iconBtn('✕', 'Xóa biểu đồ', () => mutate(() => removeObject(o.id))),
  );
  const handle = Object.assign(document.createElement('div'), { className: 'img-resize', title: 'Kéo để đổi kích thước' });
  const place = () => Object.assign(handle.style, { left: `${o.x + o.w - 9}px`, top: `${o.y + o.h - 9}px` });
  place();
  const ratio = o.h / o.w;
  dragHandle(handle, () => ({ x: o.w, y: o.h }), (w, h) => {
    o.w = Math.max(160, Math.min(2400, Math.max(w, h / ratio)));
    o.h = o.w * ratio;
    place();
    bar.style.visibility = 'hidden';
    draw();
  });
  overlays.appendChild(handle);
}

let chDlg = null, chState = null;
const CH_EMPTY = '⚠ Chưa có số liệu để vẽ'; // chỉ hiện sau khi bấm Chèn mà bảng còn trống
function openChartDialog(o) {
  if (!chDlg) {
    chDlg = triEl('div', 'tri-dlg chart-dlg');
    chDlg.setAttribute('role', 'dialog');
    chDlg.setAttribute('aria-modal', 'true');
    chDlg.setAttribute('aria-label', 'Biểu đồ thống kê');
    // S4-11: chạm ra ngoài khi đã nhập số liệu → hỏi lại trước khi đóng (không mất số liệu vì chạm nhầm).
    chDlg.addEventListener('pointerdown', (e) => {
      if (e.target !== chDlg) return;
      if (chState && JSON.stringify(chState.C) !== chState.init
        && !window.confirm('Đóng hộp Biểu đồ? Số liệu vừa nhập sẽ mất.')) return;
      closeChartDialog();
    });
    chDlg.tabIndex = -1; // S4-10: vẽ lại hộp thoại làm mất phần tử đang focus → focus về hộp thoại, Esc vẫn đóng được
    chDlg.style.outline = 'none';
    for (const ev of ['keydown', 'keyup', 'paste', 'copy', 'cut']) chDlg.addEventListener(ev, (e) => e.stopPropagation());
    chDlg.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeChartDialog(); } });
    document.body.appendChild(chDlg);
  }
  chState = { o: o || null, C: normChart(o ? JSON.parse(JSON.stringify(o.chart)) : blankChart('bar')), busy: false, msg: '' };
  chState.init = JSON.stringify(chState.C); // S4-11: so để biết đã nhập gì chưa
  renderChartDialog();
  chDlg.hidden = false;
  if (!chDlg.contains(document.activeElement)) chDlg.focus({ preventScroll: true }); // S4-10: Esc đóng được ngay khi mở
}
function closeChartDialog() { if (chDlg) chDlg.hidden = true; chState = null; }

function renderChartDialog(focusSel) {
  const st = chState, C = st.C;
  chDlg.textContent = '';
  const box = triEl('div', 'tri-box ch-box');
  const head = triEl('div', 'tri-head');
  const smp = triEl('select', 'ch-smp');
  smp.setAttribute('aria-label', 'Lấy mẫu có sẵn');
  smp.appendChild(Object.assign(triEl('option', '', '— Mẫu có sẵn —'), { value: '' }));
  CHART_SAMPLES.forEach((x, i) => smp.appendChild(Object.assign(triEl('option', '', x.n), { value: String(i) })));
  smp.addEventListener('change', () => {
    const x = CHART_SAMPLES[Number(smp.value)];
    if (!x) return;
    st.C = normChart(JSON.parse(JSON.stringify(x.c)));
    renderChartDialog();
  });
  head.append(triEl('b', '', st.o ? 'Sửa biểu đồ thống kê' : 'Biểu đồ thống kê'), smp,
    Object.assign(iconBtn('✕', 'Đóng (Esc)', closeChartDialog), { className: 'icon-btn' }));
  const body = triEl('div', 'ch-body');
  const left = triEl('div', 'ch-left'), right = triEl('div', 'ch-right');

  // Loại biểu đồ
  const types = triEl('div', 'ch-types');
  for (const t of CHART_KINDS) {
    const b = triEl('button', C.kind === t.k ? 'on' : '', t.name);
    b.type = 'button';
    b.setAttribute('aria-pressed', C.kind === t.k);
    b.addEventListener('click', () => { setChartKind(t.k); renderChartDialog(); });
    types.appendChild(b);
  }
  left.appendChild(types);

  // Nguồn dữ liệu
  const srcRow = triEl('div', 'ch-seg');
  for (const [s, name] of [['tab', 'Bảng số liệu'], ['raw', 'Dãy dữ liệu'], ['grp', 'Ghép nhóm']]) {
    const b = triEl('button', C.src === s ? 'on' : '', name);
    b.type = 'button';
    b.title = s === 'tab' ? 'Nhập sẵn nhãn và số liệu' : s === 'raw' ? 'Dán dãy dữ liệu thô → máy đếm tần số' : 'Dãy số liệu → chia nhóm [a; b) rồi đếm';
    b.addEventListener('click', () => {
      C.src = s;
      if (s !== 'tab' && C.kind === 'bar2') C.kind = 'bar';
      if (s === 'raw' && C.kind === 'hist') C.src = 'grp';
      renderChartDialog();
    });
    srcRow.appendChild(b);
  }
  left.append(triEl('div', 'gt-sec', 'Dữ liệu'), srcRow);

  const msg = triEl('div', 'tri-err ch-msg');
  msg.setAttribute('role', 'status');
  msg.textContent = st.msg || '';
  const pv = triEl('canvas', 'ch-pv');
  const refresh = () => drawChartPreview(pv, msg);

  if (C.src === 'tab') {
    const ocrRow = triEl('div', 'ch-ocr');
    const pick = triEl('button', 'ch-btn', '📷 Đọc bảng từ ảnh…');
    pick.type = 'button';
    pick.title = 'Chụp / chọn ảnh bảng số liệu — AI chép lại vào bảng bên dưới';
    const file = Object.assign(triEl('input'), { type: 'file', accept: 'image/*', hidden: true });
    pick.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      let img = null;
      try { img = await fileToImage(f); } catch { /* ảnh hỏng */ }
      if (img) await chartOcr(img.url);
      else if (chState) { chState.msg = '⚠ Mình không mở được ảnh này'; renderChartDialog(); }
    });
    ocrRow.append(pick, file);
    const selImg = byId(app.selected);
    if (selImg?.type === 'image' && imageData.has(selImg.asset)) {
      const useSel = triEl('button', 'ch-btn', 'Ảnh đang chọn trên bảng');
      useSel.type = 'button';
      useSel.addEventListener('click', () => chartOcr(imageData.get(selImg.asset)));
      ocrRow.appendChild(useSel);
    }
    if (st.busy) ocrRow.appendChild(triEl('span', 'ch-busy', 'Thầy Bút đang đọc bảng…'));
    left.appendChild(ocrRow);
    left.appendChild(chartTableEditor(C, refresh));
  } else {
    const ta = Object.assign(triEl('textarea', 'ch-raw'), { value: C.raw, rows: 4, placeholder: 'Dán dãy dữ liệu, cách nhau bởi dấu phẩy, dấu chấm phẩy, dấu cách hoặc xuống dòng. Ví dụ: 40, 36, 37, 36, 40, 38' });
    ta.setAttribute('aria-label', 'Dãy dữ liệu');
    ta.addEventListener('input', () => { C.raw = ta.value; refresh(); });
    left.appendChild(ta);
    if (C.src === 'grp') {
      const g = triEl('div', 'gt-axes ch-grp');
      for (const [key, name] of [['a', 'Nhóm đầu từ'], ['h', 'Độ rộng nhóm'], ['k', 'Số nhóm']]) {
        const l = triEl('label', '');
        const inp = Object.assign(triEl('input'), { type: 'text', inputMode: 'decimal', value: C.grp[key] ?? '', placeholder: 'tự động' });
        inp.addEventListener('input', () => { C.grp[key] = inp.value; refresh(); });
        l.append(triEl('span', '', name), inp);
        g.appendChild(l);
      }
      left.appendChild(g);
    }
    const sname = triEl('label', '');
    const si = Object.assign(triEl('input'), { type: 'text', value: C.series[0] || '', placeholder: 'Tần số' });
    si.addEventListener('input', () => { C.series[0] = si.value; refresh(); });
    sname.append(triEl('span', '', 'Tên dòng tần số'), si);
    left.appendChild(triEl('div', 'ch-names')).appendChild(sname);
  }

  // Tiêu đề, tên trục
  const names = triEl('div', 'ch-names');
  const field = (label, key, ph) => {
    const l = triEl('label', '');
    const inp = Object.assign(triEl('input'), { type: 'text', value: C[key] || '', placeholder: ph });
    inp.addEventListener('input', () => { C[key] = inp.value; refresh(); });
    l.append(triEl('span', '', label), inp);
    names.appendChild(l);
  };
  field('Tiêu đề', 'title', 'Ví dụ: Nhiệt độ trung bình tháng ở Đà Nẵng');
  if (C.kind !== 'pie') field(C.kind === 'ftab' ? 'Tên dòng nhãn' : 'Tên trục ngang', 'xName', C.kind === 'ftab' ? 'Ví dụ: Điểm' : 'Ví dụ: Năm');
  if (!['pie', 'ftab'].includes(C.kind)) field('Tên trục đứng', 'yName', 'Ví dụ: Tỷ đồng (để trống: tự ghi)');
  left.append(triEl('div', 'gt-sec', 'Tên'), names);

  // Tùy chọn
  const opts = triEl('div', 'gt-marks ch-opts');
  const check = (label, get, set, title) => {
    const l = triEl('label', 'tri-opt');
    const cb = Object.assign(triEl('input'), { type: 'checkbox', checked: !!get() });
    cb.addEventListener('change', () => { set(cb.checked); refresh(); });
    l.append(cb, triEl('span', '', label));
    if (title) l.title = title;
    opts.appendChild(l);
  };
  const single = C.series.length === 1 || C.src !== 'tab';
  if (['bar', 'line', 'hist'].includes(C.kind) && single) check('Tần số tương đối (%)', () => C.rel, (v) => { C.rel = v; }, 'Đổi số liệu thành phần trăm của tổng');
  if (C.kind !== 'ftab') check('Ghi số liệu', () => C.opt.val, (v) => { C.opt.val = v; });
  if (['bar', 'bar2', 'line', 'hist'].includes(C.kind)) check('Đường lưới', () => C.opt.grid, (v) => { C.opt.grid = v; });
  if (C.kind !== 'ftab') check('Kèm bảng số liệu', () => C.opt.withTab, (v) => { C.opt.withTab = v; }, 'Đặt bảng số liệu ngay dưới biểu đồ (xuất PNG/PDF có cả bảng)');
  if (C.kind === 'ftab') check('Thêm cột Cộng', () => C.opt.tsum, (v) => { C.opt.tsum = v; });
  left.append(triEl('div', 'gt-sec', 'Hiển thị'), opts);
  const segOpt = (label, list, get, set) => {
    const row = triEl('div', 'ch-optrow');
    row.appendChild(triEl('span', '', label));
    const seg = triEl('div', 'ch-seg');
    for (const [v, name] of list) {
      const b = triEl('button', get() === v ? 'on' : '', name);
      b.type = 'button';
      b.addEventListener('click', () => { set(v); seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); refresh(); });
      seg.appendChild(b);
    }
    row.appendChild(seg);
    left.appendChild(row);
  };
  if (C.kind === 'pie') segOpt('Ghi trên hình', [['pct', 'Số %'], ['name', 'Tên + %'], ['out', '% ra ngoài'], ['val', 'Số liệu']], () => C.opt.plab, (v) => { C.opt.plab = v; });
  if (C.kind === 'ftab') segOpt('Các dòng', [['f', 'Tần số'], ['r', 'Tần số tương đối'], ['fr', 'Cả hai']], () => C.opt.trows, (v) => { C.opt.trows = v; });
  if (C.kind === 'pie' || C.rel || (C.kind === 'ftab' && C.opt.trows !== 'f')) {
    segOpt('Làm tròn %', [[0, 'Hàng đơn vị'], [1, '0,1'], [2, '0,01']], () => C.opt.dec, (v) => { C.opt.dec = v; });
  }

  right.append(pv, msg);
  body.append(left, right);
  const foot = triEl('div', 'tri-btns ch-foot');
  const cancel = triEl('button', '', 'Hủy');
  cancel.type = 'button';
  cancel.addEventListener('click', closeChartDialog);
  const ok = triEl('button', 'pri', st.o ? 'Cập nhật' : 'Chèn lên bảng');
  ok.type = 'button';
  ok.addEventListener('click', () => placeChart());
  foot.append(cancel, ok);
  box.append(head, body, foot);
  chDlg.appendChild(box);
  refresh();
  if (focusSel) chDlg.querySelector(focusSel)?.focus();
  // S4-10: nút vừa bấm (vd. "Chèn lên bảng" khi chưa có số liệu) đã bị thay → focus về hộp thoại, Esc vẫn đóng được.
  if (!chDlg.hidden && !chDlg.contains(document.activeElement)) chDlg.focus({ preventScroll: true });
}

// Bảng nhập số liệu: dòng đầu = tên cột nhãn + tên các dãy; mỗi dòng = nhãn + số. Enter xuống dòng (hết dòng thì thêm),
// dán từ Excel/Word (nhiều ô cách nhau bằng tab/xuống dòng) thì điền lần lượt.
function chartTableEditor(C, refresh) {
  const wrap = triEl('div', 'ch-tabwrap');
  const tb = triEl('table', 'ch-tab');
  const ns = C.series.length;
  const multi = C.kind === 'bar2' || C.kind === 'line';
  const hr = triEl('tr', '');
  const hx = Object.assign(triEl('input'), { type: 'text', value: C.xName || '', placeholder: C.kind === 'pie' ? 'Thành phần' : 'Nhãn' });
  hx.setAttribute('aria-label', 'Tên cột nhãn');
  hx.addEventListener('input', () => { C.xName = hx.value; refresh(); });
  hr.appendChild(triEl('th', '')).appendChild(hx);
  for (let j = 0; j < ns; j++) {
    const th = triEl('th', '');
    const hi = Object.assign(triEl('input'), { type: 'text', value: C.series[j] || '', placeholder: ns > 1 ? `Dãy ${j + 1}` : 'Số liệu' });
    hi.setAttribute('aria-label', `Tên dãy số liệu ${j + 1}`);
    hi.addEventListener('input', () => { C.series[j] = hi.value; refresh(); });
    th.appendChild(hi);
    if (ns > 1) {
      const del = triEl('button', 'ch-x', '✕');
      del.type = 'button';
      del.title = 'Xóa dãy này';
      del.addEventListener('click', () => {
        C.series.splice(j, 1);
        C.rows.forEach((r) => r.v.splice(j, 1));
        if (C.series.length < 2 && C.kind === 'bar2') C.kind = 'bar';
        renderChartDialog();
      });
      th.appendChild(del);
    }
    hr.appendChild(th);
  }
  hr.appendChild(triEl('th', 'ch-dcol'));
  tb.appendChild(hr);
  const cellIn = (i, j) => tb.querySelector(`input[data-r="${i}"][data-c="${j}"]`);
  C.rows.forEach((r, i) => {
    const tr = triEl('tr', '');
    for (let j = -1; j < ns; j++) {
      const td = triEl('td', j < 0 ? '' : 'n');
      const inp = Object.assign(triEl('input'), {
        type: 'text', value: j < 0 ? r.lab : (r.v[j] === null ? '' : chFmt(r.v[j], 6)), inputMode: j < 0 ? 'text' : 'decimal',
      });
      inp.dataset.r = String(i);
      inp.dataset.c = String(j);
      inp.setAttribute('aria-label', j < 0 ? `Nhãn dòng ${i + 1}` : `Số liệu dòng ${i + 1}, dãy ${j + 1}`);
      inp.addEventListener('input', () => {
        if (j < 0) r.lab = inp.value; else r.v[j] = chNum(inp.value);
        inp.classList.toggle('bad', j >= 0 && inp.value.trim() !== '' && chNum(inp.value) === null);
        refresh();
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (i === C.rows.length - 1 && C.rows.length < CHART_MAX_ROWS) {
          C.rows.push({ lab: '', v: Array(ns).fill(null) });
          renderChartDialog(`.ch-tab input[data-r="${i + 1}"][data-c="${j}"]`);
        } else cellIn(i + 1, j)?.focus();
      });
      inp.addEventListener('paste', (e) => {
        const text = e.clipboardData?.getData('text') || '';
        if (!/[\t\n]/.test(text.trim())) return; // một ô: dán bình thường
        e.preventDefault();
        const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '');
        lines.forEach((line, di) => {
          const ri = i + di;
          if (ri >= CHART_MAX_ROWS) return;
          while (C.rows.length <= ri) C.rows.push({ lab: '', v: Array(ns).fill(null) });
          line.split('\t').forEach((cell, dj) => {
            const cj = j + dj;
            if (cj >= ns) return;
            if (cj < 0) C.rows[ri].lab = cell.trim(); else C.rows[ri].v[cj] = chNum(cell);
          });
        });
        renderChartDialog();
      });
      td.appendChild(inp);
      tr.appendChild(td);
    }
    const dtd = triEl('td', 'ch-dcol');
    const del = triEl('button', 'ch-x', '✕');
    del.type = 'button';
    del.title = 'Xóa dòng này';
    del.setAttribute('aria-label', `Xóa dòng ${i + 1}`);
    del.addEventListener('click', () => { C.rows.splice(i, 1); if (!C.rows.length) C.rows.push({ lab: '', v: Array(ns).fill(null) }); renderChartDialog(); });
    dtd.appendChild(del);
    tr.appendChild(dtd);
    tb.appendChild(tr);
  });
  wrap.appendChild(tb);
  const btns = triEl('div', 'ch-tabbtns');
  const addRow = triEl('button', 'ch-btn', '+ Thêm dòng');
  addRow.type = 'button';
  addRow.disabled = C.rows.length >= CHART_MAX_ROWS;
  addRow.addEventListener('click', () => { C.rows.push({ lab: '', v: Array(ns).fill(null) }); renderChartDialog(`.ch-tab input[data-r="${C.rows.length - 1}"][data-c="-1"]`); });
  btns.appendChild(addRow);
  if (multi || C.kind === 'bar') {
    const addS = triEl('button', 'ch-btn', '+ Thêm dãy số liệu');
    addS.type = 'button';
    addS.title = 'Thêm một cột số liệu (biểu đồ cột kép / nhiều đường)';
    addS.disabled = ns >= CHART_MAX_SERIES;
    addS.addEventListener('click', () => {
      C.series.push('');
      C.rows.forEach((r) => r.v.push(null));
      if (C.kind === 'bar') C.kind = 'bar2';
      renderChartDialog();
    });
    btns.appendChild(addS);
  }
  const clr = triEl('button', 'ch-btn', 'Xóa hết');
  clr.type = 'button';
  clr.addEventListener('click', () => { C.rows = [0, 1, 2, 3].map(() => ({ lab: '', v: Array(ns).fill(null) })); renderChartDialog(); });
  btns.appendChild(clr);
  wrap.appendChild(btns);
  return wrap;
}

function setChartKind(k) {
  const C = chState.C;
  if (k === 'bar2') {
    while (C.series.length < 2) { C.series.push(''); C.rows.forEach((r) => r.v.push(null)); }
    if (C.src !== 'tab') C.src = 'tab';
  } else if (['pie', 'ftab', 'hist', 'bar'].includes(k) && C.series.length > 1) {
    C.series = C.series.slice(0, 1);
    C.rows.forEach((r) => { r.v = r.v.slice(0, 1); });
  }
  if (k === 'hist' && C.src === 'raw') C.src = 'grp';
  C.kind = k;
}

function drawChartPreview(cv, msgEl) {
  if (!chState) return;
  const lay = chartLayout(chState.C, chMeasure);
  const maxW = Math.max(260, (cv.parentElement?.clientWidth || 520) - 4);
  const k = Math.min(1.2, maxW / lay.w, 460 / lay.h);
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(lay.w * k * dpr);
  cv.height = Math.round(lay.h * k * dpr);
  cv.style.width = `${Math.round(lay.w * k)}px`;
  cv.style.height = `${Math.round(lay.h * k)}px`;
  const g = cv.getContext('2d');
  g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, lay.w, lay.h);
  drawPrims(g, lay.prims, CH_FONT);
  const E = lay.E;
  if (chState.msg === CH_EMPTY && E.rows.length) chState.msg = ''; // S4-10: đã nhập số liệu → thôi báo "chưa có số liệu"
  const info = [];
  if (E.err) info.push(E.err);
  if (E.note) info.push(E.note);
  if (E.n !== null && !E.err) info.push(`Đọc được ${E.n} giá trị, ${E.rows.length} ${E.src === 'grp' || E.kind === 'hist' ? 'nhóm' : 'giá trị khác nhau'}.`);
  if (chState.msg) info.unshift(chState.msg);
  msgEl.textContent = info.join(' ');
  msgEl.classList.toggle('ok', !E.err && !chState.msg.startsWith('⚠'));
}

async function chartOcr(dataUrl) {
  if (!chState || chState.busy) return;
  if (!BOARD.ai_enabled) { chState.msg = '⚠ Chưa bật AI nên chưa đọc được ảnh — thầy cô nhập tay giúp mình nhé'; renderChartDialog(); return; }
  const st = chState;
  st.busy = true;
  st.msg = '';
  renderChartDialog();
  try {
    const res = await api('/api/ai/ocr', { image: dataUrl, mode: 'table' });
    if (chState !== st) return; // hộp thoại đã đóng
    const r = chartFromTable(res, 'bar');
    if (r.error) { st.msg = `⚠ ${r.error}`; }
    else {
      // giữ loại biểu đồ đang chọn; bảng nhiều dãy số liệu thì cần cột kép (hoặc đoạn thẳng nhiều đường)
      const multi = r.chart.series.length > 1;
      let kind = st.C.kind;
      if (multi && !['bar2', 'line'].includes(kind)) kind = 'bar2';
      if (!multi && kind === 'bar2') kind = 'bar';
      st.C = normChart({ ...r.chart, kind, opt: st.C.opt });
      st.msg = `Đã đọc ${r.chart.rows.length} dòng — thầy cô kiểm tra lại số liệu nhé.${r.dropped ? ` (bỏ bớt ${r.dropped} cột, tối đa ${CHART_MAX_SERIES} dãy)` : ''}`;
    }
  } catch (err) {
    if (chState === st) st.msg = `⚠ ${err.message}`;
  } finally {
    st.busy = false;
    if (chState === st) renderChartDialog();
  }
}

function placeChart() {
  const st = chState;
  if (!st) return;
  const E = resolveChart(st.C);
  if (!E.rows.length) { st.msg = CH_EMPTY; renderChartDialog(); return; }
  const chart = JSON.parse(JSON.stringify(st.C));
  if (st.o && app.objects.includes(st.o)) {
    const o = st.o, old = chartLay(o);
    mutate(() => { o.chart = chart; chartFit(o, old); });
  } else {
    const o = { id: uid('ch'), type: 'chart', x: 0, y: 0, w: 600, h: 380, chart };
    chartFit(o, null);
    const spot = freeSpot(o.w, o.h);
    o.x = spot.x; o.y = spot.y;
    mutate(() => { app.objects.push(o); app.selected = o.id; app.selection = []; });
    if (app.tool !== 'select') { setTool('select'); renderOverlays(); } // thanh nổi của biểu đồ vừa chèn (lỗi S1-14)
    toast('Đã chèn biểu đồ — kéo để dời, kéo góc để đổi cỡ, chạm đúp để sửa');
  }
  closeChartDialog();
}

// ======================= Đồ thị theo bảng giá trị (Prompt 13) =======================
// Thanh của đồ thị → "Bảng giá trị": chọn hàm số, các giá trị x (mặc định −2…2), hiện bảng cạnh đồ thị + điểm A, B, C…
// + đường gióng; bật/tắt đỉnh parabol, giao điểm với Ox, Oy; độ dài trục. "▶ Từng bước": hoạt cảnh 3 bước (chỉ xem,
// không đổi dữ liệu). Phần tính toán ở graphtable.js; dữ liệu lưu tùy chọn: o.table = {curve, xs, show, side}, o.marks.
let graphDlg = null;
function openGraphDialog(p) {
  graphAnimStop(true);
  if (!graphDlg) {
    graphDlg = triEl('div', 'tri-dlg graph-dlg');
    graphDlg.setAttribute('role', 'dialog');
    graphDlg.setAttribute('aria-modal', 'true');
    graphDlg.setAttribute('aria-label', 'Bảng giá trị và hệ trục');
    graphDlg.addEventListener('pointerdown', (e) => { if (e.target === graphDlg) closeGraphDialog(); });
    graphDlg.addEventListener('keydown', (e) => {
      e.stopPropagation(); // phím số trong hộp thoại không đổi công cụ của bảng
      if (e.key === 'Escape') { e.preventDefault(); closeGraphDialog(); }
      else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') {
        e.preventDefault();
        graphDlg.querySelector('.tri-now')?.click();
      }
    });
    document.body.appendChild(graphDlg);
  }
  renderGraphDialog(p);
  graphDlg.hidden = false;
  graphDlg.querySelector('.gt-xs')?.focus();
}
function closeGraphDialog() { if (graphDlg) graphDlg.hidden = true; }

function renderGraphDialog(p) {
  const t0 = p.table || {};
  const st = {
    curve: Math.max(0, Math.min(p.curves.length - 1, t0.curve | 0)),
    xsText: xsText(Array.isArray(t0.xs) && t0.xs.length ? t0.xs : DEFAULT_XS),
    show: t0.show !== false,
    marks: { vertex: !!p.marks?.vertex, ox: !!p.marks?.ox, oy: !!p.marks?.oy },
  };
  const vr = visibleRange(p);
  // số nguyên nằm trong phần đang thấy (gõ lại số khác thì mới đổi trục)
  const axText0 = [Math.ceil(vr.x0), Math.floor(vr.x1), Math.ceil(vr.y0), Math.floor(vr.y1)].map((v) => gtNum(v, 0));
  graphDlg.textContent = '';
  const box = triEl('div', 'tri-box gt-box');
  const head = triEl('div', 'tri-head');
  head.append(triEl('b', '', 'Bảng giá trị & hệ trục'), Object.assign(iconBtn('✕', 'Đóng (Esc)', closeGraphDialog), { className: 'icon-btn' }));
  const main = triEl('div', 'gt-main');
  // Chọn hàm số (khi đồ thị có nhiều hàm)
  const chips = triEl('div', 'gt-chips');
  if (p.curves.length > 1) {
    main.appendChild(triEl('div', 'gt-sec', 'Lập bảng cho hàm số'));
    p.curves.forEach((c, i) => {
      const b = triEl('button', '', `y = ${pretty(c.src)}`);
      b.type = 'button';
      b.style.borderColor = c.color;
      b.addEventListener('click', () => { st.curve = i; sync(); });
      chips.appendChild(b);
    });
    main.appendChild(chips);
  }
  const xsRow = triEl('label', 'tri-field gt-xsrow');
  const xsIn = Object.assign(triEl('input', 'gt-xs'), { type: 'text', value: st.xsText, autocomplete: 'off', inputMode: 'text' });
  xsIn.setAttribute('aria-label', 'Các giá trị của x');
  xsRow.append(triEl('span', '', 'Giá trị của x'), xsIn);
  const hint = triEl('div', 'tri-note', 'Cách nhau bằng dấu chấm phẩy (;) hoặc dấu cách; số thập phân dùng dấu phẩy, ví dụ −1,5.');
  const pv = triEl('div', 'gt-pv');
  const err = triEl('div', 'tri-err');
  err.setAttribute('role', 'status');
  const showOpt = triEl('label', 'tri-opt');
  const showCb = Object.assign(triEl('input'), { type: 'checkbox', checked: st.show });
  showOpt.append(showCb, triEl('span', '', 'Hiện bảng giá trị cạnh đồ thị, các điểm và đường gióng'));
  main.append(xsRow, hint, pv, err, showOpt);

  main.appendChild(triEl('div', 'gt-sec', 'Đánh dấu trên đồ thị'));
  const marks = triEl('div', 'gt-marks');
  const markCb = {};
  for (const [k, label] of [['vertex', 'Đỉnh parabol'], ['ox', 'Giao điểm với Ox'], ['oy', 'Giao điểm với Oy']]) {
    const l = triEl('label', 'tri-opt');
    const cb = Object.assign(triEl('input'), { type: 'checkbox', checked: st.marks[k] });
    cb.addEventListener('change', () => { st.marks[k] = cb.checked; });
    markCb[k] = cb;
    l.append(cb, triEl('span', '', label));
    marks.appendChild(l);
  }
  const hasQuad = p.curves.some((c) => { const f = compiled(c.src).f; return f && curveKind(f, p.params) === 'quad'; });
  if (!hasQuad && !st.marks.vertex) { markCb.vertex.disabled = true; markCb.vertex.parentElement.title = 'Chưa có hàm bậc hai (parabol)'; }
  main.appendChild(marks);

  main.appendChild(triEl('div', 'gt-sec', 'Độ dài trục (hai trục cùng đơn vị)'));
  const axes = triEl('div', 'gt-axes');
  const axIns = [];
  [['Ox từ', 0], ['đến', 1], ['Oy từ', 2], ['đến', 3]].forEach(([label, i]) => {
    const l = triEl('label', '');
    // inputMode 'text': bàn phím 'decimal' của điện thoại không có dấu trừ; ô điền sẵn "−5" đọc được nhờ parseNumber (vnum.js)
    const inp = Object.assign(triEl('input'), { type: 'text', inputMode: 'text', value: axText0[i], autocomplete: 'off' });
    inp.setAttribute('aria-label', `${i < 2 ? 'Trục Ox' : 'Trục Oy'} ${i % 2 ? 'đến' : 'từ'}`);
    l.append(triEl('span', '', label), inp);
    axes.appendChild(l);
    axIns.push(inp);
  });
  main.appendChild(axes);

  const btns = triEl('div', 'tri-btns');
  const stepBtn = triEl('button', 'tri-step', '▶ Vẽ từng bước');
  stepBtn.type = 'button';
  stepBtn.title = 'Hoạt cảnh: xác định từng điểm bằng đường gióng → đặt thước → bút vẽ đồ thị qua các điểm';
  const okBtn = triEl('button', 'tri-now pri', 'Xong');
  okBtn.type = 'button';
  btns.append(stepBtn, okBtn);
  main.appendChild(btns);
  box.append(head, main);
  graphDlg.appendChild(box);

  // Bảng xem trước: x | y | Điểm (chữ do máy tính, chèn bằng textContent).
  const sync = () => {
    chips.querySelectorAll('button').forEach((b, i) => { b.classList.toggle('on', i === st.curve); b.setAttribute('aria-pressed', i === st.curve); });
    const c = p.curves[st.curve];
    const f = c && compiled(c.src).f;
    const r = parseXs(xsIn.value);
    pv.textContent = '';
    err.textContent = !f ? 'Hàm số này chưa đọc được — sửa lại công thức trên bảng trước nhé.' : r.error;
    const ok = f && r.xs.length > 0;
    stepBtn.disabled = !ok;
    if (!ok) return null;
    const rows = valueTable(f, r.xs, p.params), names = pointNames(rows);
    const tb = triEl('table', '');
    const tr = (head, cells, cls) => {
      const row = triEl('tr', cls || '');
      row.appendChild(triEl('th', '', head));
      for (const x of cells) row.appendChild(triEl('td', '', x));
      tb.appendChild(row);
    };
    tr('x', rows.map((q) => gtNum(q.x)));
    tr(`y = ${pretty(c.src)}`, rows.map((q) => (q.y === null ? '—' : gtNum(q.y))));
    tr('Điểm', names, 'nm');
    pv.appendChild(tb);
    if (rows.some((q) => q.y === null)) err.textContent = 'Có giá trị x làm hàm số không xác định (ghi "—", không có điểm).';
    return { f, xs: r.xs, rows };
  };
  xsIn.addEventListener('input', sync);
  const apply = (forceShow) => {
    const got = sync();
    const show = forceShow || showCb.checked;
    if (show && !got) { xsIn.focus(); return false; }
    // Độ dài trục: chỉ đổi khi giáo viên sửa ô; ô trống / sai báo lỗi.
    let axis = null;
    if (axIns.some((inp, i) => inp.value.trim() !== axText0[i])) {
      const v = axIns.map((inp) => parseNumber(inp.value));
      const fit = fitAxes({ x0: v[0], x1: v[1], y0: v[2], y1: v[3] });
      if (fit.error) { err.textContent = fit.error; return false; }
      axis = fit;
    }
    mutate(() => {
      if (got) p.table = { curve: st.curve, xs: got.xs, show, side: p.table?.side || 'right' };
      else if (p.table) p.table.show = false;
      p.marks = { ...st.marks };
      if (!st.marks.vertex && !st.marks.ox && !st.marks.oy) delete p.marks;
      if (axis) Object.assign(p, { w: axis.w, h: axis.h, view: axis.view });
      else if ((show && got) || p.marks) {
        // Điểm của bảng / điểm đánh dấu (đỉnh, giao điểm — R1/K-09) nằm ngoài hoặc sát mép phần đang thấy → nới khung
        // cho thấy đủ cả chấm lẫn nhãn.
        const pts = [...(show && got ? got.rows.filter((q) => q.y !== null) : []), ...(p.marks ? markPoints(p) : [])];
        const need = rangeToShow(p, pts, p.marks ? 1.6 : 1);
        const fit = need && fitAxes(need);
        if (fit && !fit.error) Object.assign(p, { w: fit.w, h: fit.h, view: fit.view });
      }
      if (p.x + p.w > W - 8) p.x = Math.max(8, W - p.w - 8);
      if (p.table?.show) {
        const lay = tableSize(p);
        p.table.side = lay ? tableSide(p, lay.w, W) : 'right';
      }
    });
    return true;
  };
  okBtn.addEventListener('click', () => { if (apply(false)) closeGraphDialog(); });
  stepBtn.addEventListener('click', () => {
    showCb.checked = true;
    if (!apply(true)) return;
    closeGraphDialog();
    graphAnimStart(p);
  });
  sync();
}

// Hoạt cảnh "Vẽ từng bước": chỉ vẽ ở lớp trên (không mutate, không lưu); dùng chung thanh dưới bảng với phát lại.
let gAnim = null;
let lastChartTap = null; // chạm đúp vào biểu đồ bằng ngón tay
function graphAnimStart(o) {
  const ti = tableInfo(o);
  if (!ti) { toast('Bật "Bảng giá trị" cho đồ thị này trước nhé'); return; }
  replayStop(true);
  runStop(true);
  graphAnimStop(true);
  gAnim = { o, plan: animPlan(ti.rows, ti.kind), t: 0, start: performance.now(), raf: 0, cap: '' };
  app.selected = null;
  app.selection = [];
  gAnim.raf = requestAnimationFrame(graphAnimTick);
  draw();
  renderOverlays();
  graphAnimBar();
}
function graphAnimStop(quiet) {
  if (!gAnim) return;
  cancelAnimationFrame(gAnim.raf);
  gAnim = null;
  replaybar.hidden = true;
  replaybar.textContent = '';
  if (!quiet) { draw(); renderOverlays(); }
}
function graphAnimCheck() { if (gAnim && !app.objects.includes(gAnim.o)) graphAnimStop(true); }
function graphAnimTick(now) {
  if (!gAnim) return;
  gAnim.t = (now - gAnim.start) / 1000;
  drawLive();
  graphAnimBar();
  if (gAnim.t < gAnim.plan.total) gAnim.raf = requestAnimationFrame(graphAnimTick);
  else { gAnim.raf = 0; draw(); }
}
function drawGraphAnim() {
  const st = animState(gAnim.plan, gAnim.t);
  ctx.save();
  const r = drawPlot(ctx, gAnim.o, false, isDarkPaper(), st.done ? null : st);
  if (!st.done) drawPlotTools(ctx, gAnim.o, r.ti, gAnim.plan, st, r.tip);
  ctx.restore();
}
function graphAnimBar() {
  if (!gAnim) return;
  const ti = tableInfo(gAnim.o);
  const st = animState(gAnim.plan, gAnim.t);
  const cap = ti ? animCaption(gAnim.plan, st, ti.rows, ti.names, ti.yLabel) : '';
  const key = `${st.done}|${st.step}|${cap}`;
  if (key === gAnim.cap && !replaybar.hidden) return; // chỉ dựng lại thanh khi chú thích đổi
  gAnim.cap = key;
  replaybar.hidden = false;
  replaybar.textContent = '';
  const row = document.createElement('div');
  row.className = 'replay-row';
  const txtBtn = (t, title, fn) => Object.assign(iconBtn(t, title, fn), { className: 'icon-btn text-btn' });
  // Prompt 24: ghi "Vẽ từng bước" của đồ thị thành GIF / video (chạy lại từ đầu).
  const po = gAnim.o;
  const recSpec = () => (gAnim && gAnim.o === po ? {
    name: 'do-thi', box: objBox(po), caption: barCaption, alive: () => !!gAnim && gAnim.o === po,
    restart: () => graphAnimStart(po),
    done: () => !gAnim || gAnim.t >= gAnim.plan.total,
    refresh: () => { if (gAnim && gAnim.o === po) { gAnim.cap = ''; graphAnimBar(); } },
  } : null);
  row.append(
    txtBtn('↺ Xem lại', 'Chạy lại hoạt cảnh từ đầu', () => graphAnimStart(gAnim.o)),
    ...recButtons(recSpec),
    Object.assign(document.createElement('span'), { className: 'sep' }),
    txtBtn('✕ Thoát', 'Thoát — về đồ thị đầy đủ', () => graphAnimStop()),
  );
  const capEl = document.createElement('div');
  capEl.className = 'replay-cap';
  capEl.append(Object.assign(document.createElement('b'), { textContent: st.done ? 'Xong' : `Bước ${st.step}/3` }),
    Object.assign(document.createElement('span'), { textContent: cap.replace(/^(Bước \d|Xong): (.)/, (m, a, c) => c.toUpperCase()) }));
  replaybar.append(row, capEl);
}

// ======================= Tam giác theo số đo (c.c.c, c.g.c, g.c.g, tam giác vuông) =======================
// Menu Chèn hình → "Tam giác theo số đo…": hộp thoại nhập số đo → "Vẽ ngay" (đúng kích thước, 1 cm = 40 px)
// hoặc "Dựng từng bước" (thước, compa, thước đo góc, ê ke theo SGK rồi mở ngay phát lại). Logic ở triangle.js.
const TRI_KEY = 'bangve.tri3';
const triState = { k: 'ccc', names: 'ABC', vals: {}, numbers: true };
try {
  const v = JSON.parse(localStorage.getItem(TRI_KEY) || 'null');
  if (v && TRI_CASES.some((c) => c.k === v.k)) triState.k = v.k;
  if (v && typeof v.names === 'string') triState.names = v.names.slice(0, 12);
  if (v && v.vals && typeof v.vals === 'object') triState.vals = v.vals;
  if (v && typeof v.numbers === 'boolean') triState.numbers = v.numbers;
} catch { /* trình duyệt chặn localStorage */ }
const saveTri = () => { try { localStorage.setItem(TRI_KEY, JSON.stringify(triState)); } catch { /* bỏ qua */ } };
const triCase = () => TRI_CASES.find((c) => c.k === triState.k) || TRI_CASES[0];
// Ô nhập lưu nguyên chữ giáo viên gõ (kể cả dấu phẩy); khi tính thì đọc bằng parseNumber.
const triTexts = () => {
  const G = triCase();
  const saved = triState.vals[G.k];
  return G.fields.map((_, i) => (Array.isArray(saved) && saved[i] !== undefined ? String(saved[i]) : String(G.def[i]).replace('.', ',')));
};

let triDlg = null;
const triEl = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

function openTriDialog() {
  if (!triDlg) {
    triDlg = triEl('div', 'tri-dlg');
    triDlg.setAttribute('role', 'dialog');
    triDlg.setAttribute('aria-modal', 'true');
    triDlg.setAttribute('aria-label', 'Tam giác theo số đo');
    triDlg.addEventListener('pointerdown', (e) => { if (e.target === triDlg) closeTriDialog(); });
    triDlg.addEventListener('keydown', (e) => {
      e.stopPropagation(); // phím số, chữ trong hộp thoại không đổi công cụ của bảng
      if (e.key === 'Escape') { e.preventDefault(); closeTriDialog(); }
      else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') {
        e.preventDefault();
        triDlg.querySelector('.tri-now')?.click();
      }
    });
    document.body.appendChild(triDlg);
  }
  renderTriDialog();
  triDlg.hidden = false;
  triDlg.querySelector('.tri-field input')?.focus();
}
function closeTriDialog() { if (triDlg) triDlg.hidden = true; }

function renderTriDialog() {
  const G = triCase();
  triDlg.textContent = '';
  const box = triEl('div', 'tri-box');
  const head = triEl('div', 'tri-head');
  head.append(triEl('b', '', 'Tam giác theo số đo'),
    Object.assign(iconBtn('✕', 'Đóng (Esc)', closeTriDialog), { className: 'icon-btn' }));
  const body = triEl('div', 'tri-body');
  const cases = triEl('div', 'tri-cases');
  let grp = '';
  for (const c of TRI_CASES) {
    if (c.group !== grp) { grp = c.group; cases.appendChild(triEl('div', 'grp', grp)); }
    const b = triEl('button', c.k === G.k ? 'on' : '', c.title);
    b.type = 'button';
    b.setAttribute('aria-pressed', c.k === G.k);
    b.addEventListener('click', () => { triState.k = c.k; saveTri(); renderTriDialog(); });
    cases.appendChild(b);
  }
  const main = triEl('div', 'tri-main');
  const nameRow = triEl('label', 'tri-field');
  const nameIn = Object.assign(triEl('input'), { type: 'text', value: triState.names, maxLength: 12, autocomplete: 'off' });
  nameIn.setAttribute('aria-label', 'Tên ba đỉnh');
  nameRow.append(triEl('span', '', 'Tên ba đỉnh'), nameIn, triEl('em', ''));
  main.appendChild(nameRow);
  const texts = triTexts();
  const valIns = [], valLabels = [];
  G.fields.forEach((f, i) => {
    const row = triEl('label', 'tri-field');
    const lab = triEl('span', '');
    const inp = Object.assign(triEl('input'), { type: 'text', inputMode: 'decimal', value: texts[i], autocomplete: 'off' });
    row.append(lab, inp, triEl('em', '', f.t === 's' ? 'cm' : '°'));
    main.appendChild(row);
    valIns.push(inp);
    valLabels.push(lab);
  });
  const svgNS = 'http://www.w3.org/2000/svg';
  const pv = document.createElementNS(svgNS, 'svg');
  pv.setAttribute('class', 'tri-pv');
  pv.setAttribute('viewBox', '0 0 260 170');
  pv.setAttribute('aria-hidden', 'true');
  const err = triEl('div', 'tri-err');
  err.setAttribute('role', 'status');
  const opt = triEl('label', 'tri-opt');
  const num = Object.assign(triEl('input'), { type: 'checkbox', checked: triState.numbers });
  opt.append(num, triEl('span', '', 'Ghi số đo đã cho lên hình (tự cập nhật khi kéo điểm)'));
  const btns = triEl('div', 'tri-btns');
  const stepBtn = triEl('button', 'tri-step', '▶ Dựng từng bước');
  stepBtn.type = 'button';
  stepBtn.title = 'Dựng bằng thước, compa, thước đo góc, ê ke theo từng bước (mở ngay phát lại)';
  const nowBtn = triEl('button', 'tri-now pri', 'Vẽ ngay');
  nowBtn.type = 'button';
  nowBtn.title = 'Đặt ngay tam giác đúng kích thước lên bảng (1 cm = 40 px)';
  btns.append(stepBtn, nowBtn);
  main.append(pv, err, opt, btns,
    triEl('div', 'tri-note', 'Số thập phân gõ dấu phẩy hoặc dấu chấm. Kéo đỉnh đáy sau khi vẽ: hình vẫn đúng quan hệ dựng.'));
  body.append(cases, main);
  box.append(head, body);
  triDlg.appendChild(box);

  // Cập nhật nhãn ô, hình xem trước, lỗi — không dựng lại ô nhập (giữ con trỏ khi đang gõ).
  const update = () => {
    const N = parseTriNames(nameIn.value);
    G.fields.forEach((f, i) => { valLabels[i].textContent = fieldLabel(f, N || { A: 'A', B: 'B', C: 'C' }); });
    const vals = valIns.map((x) => parseNumber(x.value));
    const geo = N ? triangleCoords(G.k, vals, N) : { error: 'Tên ba đỉnh phải là 3 chữ cái khác nhau, ví dụ ABC, MNP hoặc A\'B\'C\'.' };
    err.textContent = geo.error || '';
    stepBtn.disabled = nowBtn.disabled = !!geo.error;
    pv.textContent = '';
    if (geo.P) {
      const ps = ['A', 'B', 'C'].map((r) => geo.P[r]);
      const xs = ps.map((q) => q.x), ys = ps.map((q) => q.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const s = Math.min(200 / (x1 - x0 || 1), 120 / (y1 - y0 || 1));
      const X = (q) => 30 + (q.x - x0) * s + (200 - (x1 - x0) * s) / 2;
      const Y = (q) => 150 - (q.y - y0) * s - (120 - (y1 - y0) * s) / 2;
      const poly = document.createElementNS(svgNS, 'polygon');
      poly.setAttribute('points', ps.map((q) => `${X(q)},${Y(q)}`).join(' '));
      poly.setAttribute('fill', '#e7edff');
      poly.setAttribute('stroke', '#3d5afe');
      poly.setAttribute('stroke-width', '2');
      poly.setAttribute('stroke-linejoin', 'round');
      pv.appendChild(poly);
      const cx = ps.reduce((t, q) => t + X(q), 0) / 3, cy = ps.reduce((t, q) => t + Y(q), 0) / 3;
      ['A', 'B', 'C'].forEach((r, i) => {
        const px = X(ps[i]), py = Y(ps[i]), dx = px - cx, dy = py - cy, l = Math.hypot(dx, dy) || 1;
        const t = document.createElementNS(svgNS, 'text');
        t.setAttribute('x', String(px + (dx / l) * 13));
        t.setAttribute('y', String(py + (dy / l) * 13 + 5));
        t.setAttribute('text-anchor', 'middle');
        t.setAttribute('font-size', '14');
        t.setAttribute('font-weight', '700');
        t.setAttribute('fill', '#1b2440');
        t.textContent = N[r]; // chữ do giáo viên gõ: chỉ chèn dạng chữ
        pv.appendChild(t);
      });
    }
    return { N, vals, geo };
  };
  nameIn.addEventListener('input', () => { triState.names = nameIn.value; saveTri(); update(); });
  valIns.forEach((inp) => inp.addEventListener('input', () => {
    triState.vals[G.k] = valIns.map((x) => x.value);
    saveTri();
    update();
  }));
  num.addEventListener('change', () => { triState.numbers = num.checked; saveTri(); });
  const go = (construct) => {
    const { N, vals, geo } = update();
    if (!N || geo.error) return;
    placeTriangle(G.k, vals, N, construct);
  };
  stepBtn.addEventListener('click', () => go(true));
  nowBtn.addEventListener('click', () => go(false));
  update();
}

// Đặt tam giác lên bảng: tên trùng với điểm đã có trên bảng thì thêm dấu phẩy (A → A'), như HinhHocTHCS.
function placeTriangle(k, vals, N0, construct) {
  const used = usedLabels();
  const N = {}, renamed = [];
  for (const r of ['A', 'B', 'C']) {
    let nm = N0[r];
    while (used.has(nm)) nm += "'";
    if (nm !== N0[r]) renamed.push(`${N0[r]} → ${nm}`);
    used.add(nm);
    N[r] = nm;
  }
  const res = triangleSteps(k, vals, N, { construct, numbers: triState.numbers });
  if (res.error) { toast(res.error, { error: true }); return; }
  const solved = solveFigure(res.steps);
  const mb = figureBounds(solved);
  if (!mb || solved.errors.length) { toast('Chưa dựng được tam giác này', { error: true }); return; }
  const K = 40; // 1 cm = 40 px: đúng kích thước thật như vẽ trên giấy
  const w = (mb.maxX - mb.minX) * K, h = (mb.maxY - mb.minY) * K;
  const spot = freeSpot(w, h, figurePrefer(), construct ? REPLAY_RESERVE : undefined); // dựng từng bước: chừa thanh phát lại (S4-4)
  const o = {
    id: uid('f'), type: 'figure', color: currentPenColor(), steps: res.steps,
    view: { x0: spot.x - mb.minX * K, y0: spot.y + mb.maxY * K, k: K },
  };
  closeTriDialog();
  mutate(() => { app.objects.push(o); app.selection = []; app.selected = o.id; });
  if (app.tool !== 'select') { setTool('select'); renderOverlays(); } // hiện ngay thanh nổi của hình vừa vẽ (lỗi S1-14)
  const G = TRI_CASES.find((c) => c.k === k);
  const ren = renamed.length ? ` Tên đã có trên bảng nên đổi: ${renamed.join(', ')}.` : '';
  if (construct) {
    replayStart(o);
    toast(`Dựng tam giác ${N.A}${N.B}${N.C} (${G.title.toLowerCase()}) — bấm ▶ hoặc Tự chạy để xem từng bước.${ren}`);
  } else {
    toast(`Đã vẽ tam giác ${N.A}${N.B}${N.C} đúng kích thước (1 cm = 40 px).${ren}`);
  }
}

// ======================= Bài dựng hình mẫu lớp 6–9 =======================
// Menu Chèn hình → "Bài dựng hình mẫu…" (lessonui.js) → đặt hình đúng kích thước (1 cm = 40 px) vào chỗ trống
// rồi mở ngay phát lại từng bước (có dụng cụ). Một bài = một mutate; Ctrl+Z bỏ cả hình.
function placeLesson(les) {
  const steps = les && lessonSteps(les.id);
  if (!steps) return;
  const solved = solveFigure(steps);
  const mb = figureBounds(solved);
  if (!mb || solved.errors.length) { toast('Chưa dựng được hình của bài này', { error: true }); return; }
  const K = 40;
  const w = (mb.maxX - mb.minX) * K, h = (mb.maxY - mb.minY) * K;
  const spot = freeSpot(w, h, figurePrefer(), REPLAY_RESERVE); // mở ngay phát lại: chừa chỗ cho thanh phát lại (S4-4)
  const o = {
    id: uid('f'), type: 'figure', color: currentPenColor(), steps,
    view: { x0: spot.x - mb.minX * K, y0: spot.y + mb.maxY * K, k: K },
  };
  mutate(() => { app.objects.push(o); app.selection = []; app.selected = o.id; });
  if (app.tool !== 'select') setTool('select');
  replayStart(o);
  toast(`${les.ten} (lớp ${les.lop}) — bấm ▶ hoặc Tự chạy để xem từng bước. ${LESSON_NOTE}`);
}

// ======================= Máy tính cầm tay (calcui.js) =======================
// Menu ☰ → "Máy tính cầm tay". Máy tính chỉ đọc chữ đang chọn trên bảng ("⇦ Lấy đề") và chèn kết quả thành một đối tượng
// chữ (KaTeX) qua writeSolution → mutate, nên Ctrl+Z bỏ được.
const calcDeps = {
  boardText() {
    const ids = new Set([...(app.selection || []), app.selected].filter(Boolean));
    return app.objects.filter((o) => ids.has(o.id))
      .sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0))
      .map((o) => {
        if (o.type === 'text') return (o.lines || []).join('\n').replace(/\$/g, ' ');
        if (o.type === 'writing' && o.read?.status === 'done') return o.read.latex || o.read.text || '';
        return '';
      }).filter((t) => t.trim()).join('\n');
  },
  insert(tex) { writeSolution([`$${tex}$`]); },
};

// ======================= Phát lại từng bước dựng =======================
// Chỉ xem lại cách dựng: KHÔNG đi qua mutate, không lưu, không sửa o.steps. Thoát là về hình đầy đủ.
const REP_SPEED_KEY = 'bangve.replayspeed';
const REP_TOOLS_KEY = 'bangve.replaytools';
const REP_SPEEDS = [1, 1.5, 2.5];
const REP_GROW = 800; // ms vẽ xong một bước
const replaybar = $('#replaybar');
let rep = null; // { o, groups, k, p, playing, speed, dur, grow, start, raf, tools, plan, pose, fromPose }

const repSpeed = () => {
  try {
    const v = Number(localStorage.getItem(REP_SPEED_KEY));
    return REP_SPEEDS.includes(v) ? v : 1.5;
  } catch { return 1.5; }
};
const repTools = () => {
  try { return localStorage.getItem(REP_TOOLS_KEY) !== '0'; } catch { return true; } // mặc định bật
};

// Hình học đã giải của figure, theo toạ độ bảng — dữ liệu vào cho tools2d (không sửa gì).
// (S4-12: trước tên là figureGeom, trùng tên với figureGeom của marks.js nhưng khác nghĩa → đổi thành toolGeom.)
const PAIR_REF = /^([A-Z][0-9']*)([A-Z][0-9']*)$/;
function toolGeom(o) {
  const L = figureLayout(o), k = o.view.k;
  const point = (ref) => {
    const g = typeof ref === 'string' ? L.solved.objs.get(ref) : null;
    return g && g.kind === 'point' ? L.toB(g) : null;
  };
  const prims = (ref) => {
    if (!ref) return [];
    if (typeof ref === 'object') return L.prims.filter((pr) => pr.owner === ref);
    const g = L.solved.objs.get(ref);
    if (g) {
      const own = L.prims.filter((pr) => pr.owner === g.step);
      if (own.length) return own;
      // Đường/đường tròn ẩn (điểm phụ AI đặt) không có nét trên bảng: dựng tạm để biết phương.
      if (g.kind === 'circle') return [{ circle: { c: L.toB(g.c), r: g.r * k } }];
      if (g.kind === 'line') return [{ seg: [L.toB(g.a), L.toB(g.b)] }];
      return [];
    }
    const m = PAIR_REF.exec(ref); // đường cho bởi hai điểm, vd "BC"
    if (m) {
      const a = point(m[1]), b = point(m[2]);
      if (a && b) return [{ seg: [a, b] }];
    }
    return [];
  };
  return { point, prims, avoid: L.points.map((pt) => pt.at) };
}
// Dụng cụ cho bước đang phát lại (tính lại khi đổi bước hoặc bật/tắt Dụng cụ).
function replayPlan() {
  if (!rep) return;
  rep.fromPose = rep.pose || null;
  try {
    rep.plan = rep.tools ? planStep(rep.groups[rep.k], toolGeom(rep.o)) : null;
  } catch (err) {
    rep.plan = null; // bước lạ thì chỉ bỏ dụng cụ, vẫn phát lại bình thường
    console.warn('Không dựng được dụng cụ cho bước này:', err);
  }
}
// Lớp phủ dụng cụ của khung hiện tại (nhớ lại tư thế để bước sau trượt tiếp từ đó).
function drawReplayTools() {
  if (!rep || !rep.plan) return;
  const fr = frameAt(rep.plan, rep.p, rep.fromPose);
  if (fr) rep.pose = fr.pose;
  drawTools(ctx, fr);
}
function replayView() {
  const show = new Set(), cur = new Set(rep.groups[rep.k].raw);
  for (let i = 0; i < rep.k; i++) for (const s of rep.groups[i].raw) show.add(s);
  return { show, cur, p: rep.p };
}
function replayStart(o) {
  const groups = displaySteps(o.steps);
  if (!groups.length) { toast('Hình này chưa có bước dựng nào để phát lại'); return; }
  graphAnimStop(true); // dùng chung thanh dưới bảng
  runStop(true);
  replayStop(true);
  rep = {
    o, groups, k: 0, p: 0, playing: false, speed: repSpeed(), dur: REP_GROW, grow: REP_GROW, start: 0, raf: 0,
    tools: repTools(), plan: null, pose: null, fromPose: null,
  };
  app.selected = null;
  app.selection = [];
  replayGoto(0);
  replayReveal(o);
  draw();
  renderOverlays();
}
// S4-4: thanh phát lại che phần dưới của hình → cuộn bảng xuống cho hình nằm trên thanh (đỉnh hình vẫn trong màn hình).
function replayReveal(o) {
  if (replaybar.hidden || !H) return;
  const bar = replaybar.getBoundingClientRect(), top0 = canvas.getBoundingClientRect().top;
  if (!bar.height) return;
  const b = objBox(o);
  const need = (top0 + b.maxY - VY()) - (bar.top - 10); // phần hình bị thanh che (px)
  const room = b.minY - VY() - 12; // cuộn tối đa chừng này thì đỉnh hình vẫn còn thấy
  const d = Math.min(need, room);
  if (need > 0 && d > 0) scrollSmooth(VY() + d);
}
function replayStop(quiet) {
  if (!rep) return;
  cancelAnimationFrame(rep.raf);
  rep = null;
  replaybar.hidden = true;
  replaybar.textContent = '';
  if (!quiet) { draw(); renderOverlays(); }
}
function replayGoto(k) {
  if (!rep) return;
  rep.k = Math.max(0, Math.min(rep.groups.length - 1, k));
  rep.p = 0;
  replayPlan();
  rep.dur = rep.playing ? rep.speed * 1000 : REP_GROW + 80;
  rep.grow = Math.min(REP_GROW, rep.dur * 0.85);
  rep.start = performance.now();
  cancelAnimationFrame(rep.raf);
  rep.raf = requestAnimationFrame(replayTick);
  replayUI();
}
function replayTick(now) {
  if (!rep) return;
  const el = now - rep.start;
  rep.p = Math.min(1, el / rep.grow);
  if (rep.playing && el >= rep.dur) {
    if (rep.k < rep.groups.length - 1) { replayGoto(rep.k + 1); return; }
    rep.playing = false;
    rep.p = 1;
    rep.raf = 0;
    drawLive();
    replayUI();
    return;
  }
  drawLive();
  if (rep.playing || rep.p < 1) rep.raf = requestAnimationFrame(replayTick);
  else rep.raf = 0;
}
function replayPlay() {
  if (!rep) return;
  rep.playing = true;
  // Đang ở bước cuối và đã vẽ xong → chạy lại từ đầu.
  replayGoto(rep.k >= rep.groups.length - 1 && rep.p >= 1 ? 0 : rep.k);
}
function replayPause() {
  if (!rep || !rep.playing) return;
  rep.playing = false;
  rep.p = 1; // bước đang diễn hiện đủ để nhìn rõ
  cancelAnimationFrame(rep.raf);
  rep.raf = 0;
  drawLive();
  replayUI();
}
function replayUI() {
  if (!rep) return;
  const n = rep.groups.length, g = rep.groups[rep.k];
  replaybar.hidden = false;
  replaybar.textContent = '';
  const row = document.createElement('div');
  row.className = 'replay-row';
  const txtBtn = (t, title, fn) => Object.assign(iconBtn(t, title, fn), { className: 'icon-btn text-btn' });
  row.append(
    iconBtn('⏮', 'Về đầu — xem lại từ bước 1', () => { replayPause(); replayGoto(0); }),
    iconBtn('◀', 'Bước trước', () => { replayPause(); replayGoto(rep.k - 1); }),
    iconBtn('▶', 'Bước sau', () => { replayPause(); replayGoto(rep.k + 1); }),
  );
  const play = txtBtn(rep.playing ? '⏸ Tạm dừng' : '▶ Tự chạy', rep.playing ? 'Tạm dừng' : 'Tự chạy lần lượt các bước',
    () => (rep.playing ? replayPause() : replayPlay()));
  if (rep.playing) play.classList.add('on');
  row.append(play);
  const sel = document.createElement('select');
  sel.title = 'Thời gian mỗi bước khi tự chạy';
  sel.setAttribute('aria-label', 'Thời gian mỗi bước');
  for (const v of REP_SPEEDS) {
    const op = document.createElement('option');
    op.value = String(v);
    op.textContent = `${String(v).replace('.', ',')} giây`;
    op.selected = v === rep.speed;
    sel.appendChild(op);
  }
  sel.addEventListener('change', () => {
    rep.speed = Number(sel.value);
    try { localStorage.setItem(REP_SPEED_KEY, String(rep.speed)); } catch { /* trình duyệt chặn localStorage */ }
    if (rep.playing) replayGoto(rep.k);
  });
  const tools = txtBtn('📐 Dụng cụ', 'Hiện thước, compa, ê ke, thước đo góc khi vẽ', () => {
    rep.tools = !rep.tools;
    try { localStorage.setItem(REP_TOOLS_KEY, rep.tools ? '1' : '0'); } catch { /* trình duyệt chặn localStorage */ }
    rep.pose = null;
    replayPlan();
    drawLive();
    replayUI();
  });
  if (rep.tools) tools.classList.add('on');
  tools.setAttribute('aria-pressed', rep.tools ? 'true' : 'false');
  // Prompt 24: ghi phát lại (từ bước 1, tự chạy tới hết) thành GIF / video.
  const r0 = rep;
  const recSpec = () => (rep === r0 ? {
    name: 'tung-buoc', box: figureLayout(r0.o).box, caption: barCaption, alive: () => rep === r0,
    restart: () => { r0.playing = true; r0.pose = null; replayGoto(0); },
    done: () => rep !== r0 || (!r0.playing && r0.p >= 1 && r0.k === r0.groups.length - 1),
    refresh: () => { if (rep === r0) replayUI(); },
  } : null);
  row.append(sel, tools, ...recButtons(recSpec), Object.assign(document.createElement('span'), { className: 'sep' }),
    txtBtn('✕ Thoát', 'Thoát phát lại — về hình đầy đủ', () => replayStop()));
  const cap = document.createElement('div');
  cap.className = 'replay-cap';
  cap.append(Object.assign(document.createElement('b'), { textContent: `Bước ${rep.k + 1}/${n}` }),
    Object.assign(document.createElement('span'), { textContent: g.caption }));
  replaybar.append(row, cap);
}
// Hình đang phát lại bị xóa / hoàn tác → thoát phát lại.
function replayCheck() {
  if (rep && !app.objects.includes(rep.o)) replayStop(true);
}

// ======================= Điểm chạy, quỹ tích (locus.js) =======================
// Chọn MỘT điểm `on` của hình dựng (hoặc một điểm tự do + một đường đi) → "Cho điểm chạy": thanh dưới bảng ▶/⏸,
// kiểu chạy (đi rồi về, vòng tròn, một lượt), tốc độ; "Để lại vết" của một điểm khác; "Giữ vết thành nét" = bước
// `locus` (vẽ lại động khi kéo hình). Hoạt cảnh KHÔNG đi qua mutate: chỉ dời tạm điểm chạy, Thoát là trả về chỗ cũ.
// Chuyển từ HinhHocTHCS (tác giả cho phép): khối "locus" (vết, quỹ tích) và bộ cho điểm chạy (provPt, anRegion).
const RUN_KEY = 'bangve.run';
const TRACE_COLOR = '#ae3ec9';
const MAX_TRACE = 6000; // số điểm vết tối đa (chạy lâu thì bỏ phần cũ)
const runPrefs = { mode: 'bounce', speed: 5 };
try {
  const v = JSON.parse(localStorage.getItem(RUN_KEY) || 'null');
  if (v && RUN_MODES.some(([k]) => k === v.mode)) runPrefs.mode = v.mode;
  if (v && RUN_SPEEDS.some(([s]) => s === v.speed)) runPrefs.speed = v.speed;
} catch { /* trình duyệt chặn localStorage */ }
const saveRunPrefs = () => { try { localStorage.setItem(RUN_KEY, JSON.stringify(runPrefs)); } catch { /* bỏ qua */ } };
// pos: vị trí TẠM của điểm chạy ([x, y] toán học) — chỉ figureLayout dùng (solveDriven), không bao giờ ghi vào bước.
let run = null; // { o, driver, pathRef, path, box, pos, playing, u0, t0, raf, trace, tr, undoLen }

const runStep = () => (run ? run.o.steps.find((s) => s.id === run.driver) : null);

// Lựa chọn hiện tại cho chạy được không: một điểm `on`; hoặc một điểm tự do + một đường (đường không dựng từ điểm đó).
function runChoice(o) {
  const items = figSel?.items || [];
  const pts = items.filter((it) => it.kind === 'point'), cvs = items.filter((it) => it.kind === 'curve');
  if (pts.length !== 1 || cvs.length > 1) return null;
  const id = pts[0].id, kind = driverKind(o.steps, id);
  if (!kind) return null;
  if (kind === 'on') return cvs.length ? null : { driver: id };
  if (!cvs.length) return { driver: id, needPath: true };
  const ref = cvs[0].ref || {};
  const path = ref.step || (ref.pair ? [...ref.pair] : null);
  if (!path) return null;
  if (ancestors(o.steps, Array.isArray(path) ? path : [path]).has(id)) return { driver: id, bad: true };
  return { driver: id, path };
}
function runButton(o, bar) {
  const ch = runChoice(o);
  if (!ch) return;
  const name = stepName(o, ch.driver);
  bar.append(Object.assign(iconBtn('▶ Cho điểm chạy', `Cho điểm ${name} chạy trên đường của nó; bật "Để lại vết" để thấy quỹ tích`, () => {
    if (ch.needPath) { toast(`${name} là điểm tự do: chạm thêm vào đường để ${name} chạy trên đó (đoạn, đường thẳng, đường tròn)`); return; }
    if (ch.bad) { toast(`Đường đi không được dựng từ chính điểm ${name}`, { error: true }); return; }
    runStart(o, ch);
  }), { className: 'icon-btn text-btn' }));
}

function runStart(o, ch) {
  replayStop(true);
  graphAnimStop(true);
  runStop(true);
  const L = figureLayout(o);
  const box = runBox(L.solved); // đường thẳng dài: chỉ chạy trong khung hình (có lề), như anRegion của HinhHocTHCS
  const st = o.steps.find((s) => s.id === ch.driver);
  const path = st ? drivePath(L.solved, o.steps, { driver: ch.driver, path: ch.path }, box) : null;
  if (!path) { toast('Điểm này chưa chạy được: không tìm thấy đường đi', { error: true }); return; }
  run = { o, driver: ch.driver, pathRef: ch.path || null, path, box, pos: null, playing: false,
    u0: 0, t0: 0, raf: 0, trace: null, tr: [], undoLen: app.undo.length };
  liveFigs.add(o.id); // giải liên tục: giao điểm không nhảy nhánh khi điểm chạy
  figSel = null;
  markSel = null;
  app.selected = null;
  app.selection = [];
  runPlay();
  draw();
  renderOverlays();
}
function runPlay() {
  if (!run) return;
  if (!runStep()) { runStop(); return; }
  const L = figureLayout(run.o);
  // Đường đi có thể vừa đổi (thầy cô kéo hình khi đang tạm dừng): tính lại, chạy tiếp từ chỗ điểm đang đứng.
  const path = drivePath(L.solved, run.o.steps, { driver: run.driver, path: run.pathRef }, run.box);
  if (path) run.path = path;
  const g = L.solved.objs.get(run.driver);
  run.u0 = g && g.kind === 'point' ? pathParam(run.path, g) : 0;
  run.t0 = performance.now();
  run.playing = true;
  cancelAnimationFrame(run.raf);
  run.raf = requestAnimationFrame(runTick);
  runUI();
}
function runPause() {
  if (!run || !run.playing) return;
  run.playing = false;
  cancelAnimationFrame(run.raf);
  run.raf = 0;
  runUI();
}
function runTick(now) {
  if (!run || !run.playing) return;
  const st = runStep();
  if (!st) { runStop(); return; }
  const r = runParam(runPrefs.mode, run.path.closed, run.u0, (now - run.t0) / 1000, runPrefs.speed);
  const q = pathPoint(run.path, r.u);
  run.pos = [+q.x.toFixed(5), +q.y.toFixed(5)]; // không sửa bước: lưu / Hoàn tác trong lúc chạy không mang vị trí tạm
  runRecord();
  drawLive();
  if (r.done) { run.playing = false; run.raf = 0; runUI(); return; }
  run.raf = requestAnimationFrame(runTick);
}
// Ghi vị trí điểm để lại vết (toạ độ toán của hình: kéo cả hình thì vết đi theo).
function runRecord() {
  if (!run || !run.trace) return;
  const g = figureLayout(run.o).solved.objs.get(run.trace);
  const b = run.box, size = Math.max(b.maxX - b.minX, b.maxY - b.minY, 1e-6);
  addTracePoint(run.tr, g && g.kind === 'point' ? { x: g.x, y: g.y } : null, size * 0.002, size * 0.3);
  let n = run.tr.reduce((m, l) => m + l.length, 0);
  while (n > MAX_TRACE && run.tr.length) { const l = run.tr[0]; const cut = Math.min(l.length, n - MAX_TRACE); l.splice(0, cut); n -= cut; if (!l.length) run.tr.shift(); }
}
// Kéo tay một điểm của hình đang chạy: tạm dừng chạy, vẫn để lại vết.
function runDragged() {
  if (run.playing) runPause();
  runRecord();
}
// Kéo tay chính điểm chạy: vị trí kéo tới là dữ liệu thật (đã ghi vào bước, có Hoàn tác); bỏ vị trí tạm.
function runDragEnd(step) {
  if (!run || step.id !== run.driver) return;
  run.pos = null;
  if (!driverKind(run.o.steps, run.driver)) runStop();
}
// Thoát: chỉ bỏ vị trí tạm (dữ liệu chưa từng bị sửa) → điểm chạy về đúng chỗ cũ, không lưu gì.
function runStop(quiet) {
  if (!run) return;
  cancelAnimationFrame(run.raf);
  if (!(gesture && (gesture.fig === run.o || gesture.o === run.o))) liveFigs.delete(run.o.id);
  run = null;
  replaybar.hidden = true;
  replaybar.textContent = '';
  if (!quiet) { draw(); renderOverlays(); }
}
function runCheck() {
  if (!run) return;
  if (!app.objects.includes(run.o) || !runStep() || !driverKind(run.o.steps, run.driver)) { runStop(true); return; }
  if (run.trace && !run.o.steps.some((s) => s.id === run.trace)) { run.trace = null; run.tr = []; runUI(); }
}
// Giữ vết thành nét: bước `locus` của hình (quỹ tích đầy đủ, vẽ lại khi kéo hình). Một mutate.
function runKeep() {
  if (!run || !run.trace) { toast('Chọn điểm để lại vết trước nhé'); return; }
  const o = run.o;
  if (o.steps.some((s) => s.op === 'locus' && s.point === run.trace && s.driver === run.driver)) {
    toast('Quỹ tích này đã có trên hình');
    return;
  }
  runPause(); // vị trí tạm của điểm chạy nằm ngoài bước (run.pos) nên dữ liệu ghi lại không mang nó
  const step = { op: 'locus', point: run.trace, driver: run.driver, samples: run.path.closed ? 180 : 160 };
  if (run.pathRef) step.path = Array.isArray(run.pathRef) ? [...run.pathRef] : run.pathRef;
  mutate(() => { o.steps.push(step); });
  if (!run) return;
  run.undoLen = app.undo.length;
  run.tr = [];
  toast(`Đã giữ quỹ tích của ${stepName(o, step.point)} — kéo hình, quỹ tích tự vẽ lại (Ctrl+Z để bỏ)`);
  runUI();
}
function drawRun() {
  const o = run.o;
  ctx.save();
  drawFigure(o, false);
  const { x0, y0, k } = o.view;
  ctx.globalAlpha = 0.8;
  chalkStyle(TRACE_COLOR, 2.4);
  ctx.setLineDash([]);
  ctx.lineJoin = 'round';
  for (const l of run.tr) {
    if (l.length < 2) continue;
    ctx.beginPath();
    l.forEach((q, i) => (i ? ctx.lineTo(x0 + k * q.x, y0 - k * q.y) : ctx.moveTo(x0 + k * q.x, y0 - k * q.y)));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Điểm chạy: vòng cam; điểm để lại vết: vòng tím nét đứt.
  const L = figureLayout(o);
  const ring = (id, col, dash) => {
    const pt = L.points.find((q) => q.id === id);
    if (!pt) return;
    chalkStyle(col, 2);
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.arc(pt.at.x, pt.at.y, 11, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(run.driver, '#f08c00', []);
  if (run.trace) ring(run.trace, TRACE_COLOR, [3, 3]);
  ctx.restore();
}
function runPathName() {
  const map = indexSteps(run.o.steps);
  const st = map.get(run.driver);
  if (st?.op === 'on') return curveLong(st.of, map);
  if (Array.isArray(run.pathRef)) return `đoạn thẳng ${run.pathRef.map((id) => stepName(run.o, id)).join('')}`;
  return run.pathRef ? curveLong(run.pathRef, map) : 'đường của nó';
}
function runUI() {
  if (!run) return;
  const o = run.o;
  replaybar.hidden = false;
  replaybar.textContent = '';
  const row = document.createElement('div');
  row.className = 'replay-row';
  const txtBtn = (t, title, fn) => Object.assign(iconBtn(t, title, fn), { className: 'icon-btn text-btn' });
  const pick = (label, items, value, onChange) => {
    const sel = document.createElement('select');
    sel.title = label;
    sel.setAttribute('aria-label', label);
    for (const [v, text] of items) {
      const op = document.createElement('option');
      op.value = String(v);
      op.textContent = text;
      op.selected = String(v) === String(value);
      sel.appendChild(op);
    }
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  };
  const play = txtBtn(run.playing ? '⏸ Tạm dừng' : '▶ Chạy', run.playing ? 'Tạm dừng' : 'Cho điểm chạy tiếp từ chỗ đang đứng',
    () => (run.playing ? runPause() : runPlay()));
  if (run.playing) play.classList.add('on');
  const mode = pick('Kiểu chạy', RUN_MODES, runPrefs.mode, (v) => { runPrefs.mode = v; saveRunPrefs(); if (run.playing) runPlay(); });
  const speed = pick('Tốc độ (thời gian chạy hết đường)', RUN_SPEEDS, runPrefs.speed, (v) => {
    runPrefs.speed = Number(v); saveRunPrefs(); if (run.playing) runPlay();
  });
  // Để lại vết: chỉ các điểm thay đổi khi điểm chạy di chuyển (dựng từ điểm chạy).
  const cands = figureLayout(o).points.filter((pt) => pt.id !== run.driver && dependsOn(o.steps, pt.id, run.driver));
  const trace = pick('Để lại vết của điểm', [['', 'Không để vết'], ...cands.map((pt) => [pt.id, `Vết của ${pt.label || pt.id}`])],
    run.trace || '', (v) => { run.trace = v || null; run.tr = []; runRecord(); drawLive(); runUI(); });
  const keep = txtBtn('Giữ vết thành nét', 'Vẽ hẳn quỹ tích của điểm để lại vết lên hình (kéo hình, quỹ tích tự vẽ lại)', runKeep);
  keep.disabled = !run.trace;
  const clear = txtBtn('Xóa vết', 'Xóa vết đang hiện (điểm vẫn tiếp tục để lại vết)', () => { run.tr = []; drawLive(); });
  clear.disabled = !run.trace;
  // Prompt 24: ghi điểm chạy (và vết) thành GIF / video. Kiểu "một lượt" tự dừng; kiểu khác ghi tới 30 giây hoặc
  // tới khi bấm "Dừng & lưu" / Tạm dừng.
  const r0 = run;
  const recSpec = () => {
    if (run !== r0) return null;
    const { x0, y0, k } = o.view, b = r0.box, fb = figureLayout(o).box;
    return {
      name: 'diem-chay', alive: () => run === r0,
      box: { minX: Math.min(fb.minX, x0 + k * b.minX), maxX: Math.max(fb.maxX, x0 + k * b.maxX),
        minY: Math.min(fb.minY, y0 - k * b.maxY), maxY: Math.max(fb.maxY, y0 - k * b.minY) },
      restart: () => { r0.tr = []; runPlay(); },
      done: () => run !== r0 || !r0.playing,
      refresh: () => { if (run === r0) runUI(); },
    };
  };
  row.append(play, mode, speed, trace, keep, clear, ...recButtons(recSpec), Object.assign(document.createElement('span'), { className: 'sep' }),
    txtBtn('✕ Thoát', 'Thoát — điểm chạy về chỗ cũ', () => runStop()));
  const cap = document.createElement('div');
  cap.className = 'replay-cap';
  const tn = run.trace ? ` — để lại vết của ${stepName(o, run.trace)}` : cands.length ? ' — chọn "Vết của…" để thấy quỹ tích' : '';
  cap.append(Object.assign(document.createElement('b'), { textContent: 'Điểm chạy' }),
    Object.assign(document.createElement('span'), { textContent: `${stepName(o, run.driver)} chạy trên ${runPathName()}${tn}` }));
  replaybar.append(row, cap);
}

// ======================= Phép biến hình, thanh trượt, giao điểm động (transform.js) =======================
// "Phép biến hình" (thanh nổi của hình dựng = cả hình; của phần đang chọn = phần đó): hộp thoại chọn phép + góc / tỉ số
// (số hoặc thanh trượt) → chạm chọn tâm / trục / vectơ trên hình → MỘT mutate thêm các bước ảnh (A', B'… màu xanh dương,
// đường phụ nét đứt) → hoạt cảnh hình chạy từ vị trí ban đầu tới ảnh (chỉ ở lớp trên, không lưu).
// Thanh trượt = bước `param` vẽ trên bảng; kéo núm → các bước dùng {"param": tên} dựng lại.
// Chuyển từ HinhHocTHCS (tác giả cho phép): khối dyn2 (phép biến hình phụ thuộc, thanh trượt) và 4540–4588 (hoạt cảnh).
const TF_KEY = 'bangve.tf';
const tfPrefs = { kind: 'rotate', angle: '90', k: '2', names: true, aux: true };
try {
  const v = JSON.parse(localStorage.getItem(TF_KEY) || 'null');
  if (v && TF_NAME[v.kind]) tfPrefs.kind = v.kind;
  for (const f of ['angle', 'k']) if (typeof v?.[f] === 'string') tfPrefs[f] = v[f].slice(0, 12);
  for (const f of ['names', 'aux']) if (typeof v?.[f] === 'boolean') tfPrefs[f] = v[f];
} catch { /* trình duyệt chặn localStorage */ }
const saveTfPrefs = () => { try { localStorage.setItem(TF_KEY, JSON.stringify(tfPrefs)); } catch { /* bỏ qua */ } };
let tfDlg = null, slDlg = null;
let tfPick = null; // { o, sel, tf, need: ['center'…], i, el }
let tfAnim = null; // { o, hide: Set bước mới, geo, pts, segs, circles, t, t0, raf }

// Kéo xong (điểm, thanh trượt): ghi nhánh giao điểm đang thấy vào bước rồi thôi giải liên tục.
function settleLive(o, moved) {
  if (!o || !liveFigs.has(o.id)) return;
  // Đang cho điểm chạy trên hình này: điểm chạy ở vị trí tạm (Thoát sẽ trả về) → không ghi nhánh theo vị trí tạm.
  if (moved && app.objects.includes(o) && !(run && run.o === o)) {
    try { pinBranches(o.steps, figureLayout(o).solved); } catch (err) { console.warn('Không ghi được nhánh giao điểm:', err); }
  }
  if (!(run && run.o === o)) liveFigs.delete(o.id);
}

// ---- thanh trượt trên bảng
const fmtSl = (st, v) => `${String(+Number(v).toFixed(3)).replace('.', ',')}${st.unit === 'deg' ? '°' : ''}`;
function drawSlider(sl) {
  const st = sl.step, col = st.unit === 'deg' ? '#e8590c' : '#3d5afe';
  const kx = sl.x + sliderFrac({ ...st, value: sl.value }) * sl.w;
  ctx.save();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = isDarkPaper() ? 'rgba(255,255,255,.28)' : '#ced4e2';
  ctx.beginPath(); ctx.moveTo(sl.x, sl.y); ctx.lineTo(sl.x + sl.w, sl.y); ctx.stroke();
  ctx.strokeStyle = col;
  ctx.beginPath(); ctx.moveTo(sl.x, sl.y); ctx.lineTo(kx, sl.y); ctx.stroke();
  ctx.beginPath(); ctx.arc(kx, sl.y, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#fff'; ctx.fill();
  ctx.lineWidth = 2.6; ctx.stroke();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `600 16px ${PRETTY_FONT}`;
  ctx.fillStyle = inkColor('#1f2a37');
  ctx.fillText(sliderText(st, sl.value), sl.x, sl.y - 15);
  ctx.font = `12px ${PRETTY_FONT}`;
  ctx.fillStyle = isDarkPaper() ? 'rgba(230,236,240,.7)' : '#8a93ab';
  ctx.fillText(fmtSl(st, st.min ?? 0), sl.x - 4, sl.y + 22);
  ctx.textAlign = 'right';
  ctx.fillText(fmtSl(st, st.max ?? 10), sl.x + sl.w + 4, sl.y + 22);
  ctx.restore();
}
// Chạm vào thanh trượt nào? k = 'val' (núm / thanh: đổi giá trị) | 'move' (dòng tên: kéo để dời, chạm để sửa).
function sliderHit(p) {
  for (let i = app.objects.length - 1; i >= 0; i--) {
    const o = app.objects[i];
    if (o.type !== 'figure' || o.userHidden) continue; // hình đang ẩn: thanh trượt cũng ẩn
    for (const sl of figureLayout(o).sliders) {
      if (Math.abs(p.y - sl.y) <= 20 && p.x >= sl.x - 14 && p.x <= sl.x + sl.w + 14) return { o, step: sl.step, k: 'val', sl };
      if (p.y >= sl.y - 40 && p.y < sl.y - 20 && p.x >= sl.x - 8 && p.x <= sl.x + Math.max(110, sl.w * 0.8)) return { o, step: sl.step, k: 'move', sl };
    }
  }
  return null;
}
function sliderDrag(g, p) {
  const st = g.step;
  // Thanh trượt chưa có vị trí riêng (đặt theo khung hình) thì ghim lại chỗ đang thấy: kéo làm hình đổi cỡ, thanh không chạy theo.
  const pin = () => { if (!Array.isArray(st.at)) st.at = figAt(g.o, { x: g.sl.x, y: g.sl.y }); };
  if (g.k === 'val') {
    const v = sliderValue(st, (p.x - g.sl.x) / g.sl.w);
    if (v === Number(st.value)) return;
    if (!g.moved) { app.undo.push(snapshot()); app.redo = []; g.moved = true; pin(); }
    st.value = v;
  } else {
    if (!g.moved && dist(p, g.start) < 6) return; // chạm (không kéo) = mở hộp sửa
    if (!g.moved) { app.undo.push(snapshot()); app.redo = []; g.moved = true; }
    st.at = figAt(g.o, { x: g.sl.x + (p.x - g.start.x), y: g.sl.y + (p.y - g.start.y) });
  }
  if (g.top) drawLive(); else draw();
}
// Chỗ đặt thanh trượt mới: phía trên hình (trên các thanh trượt đã có), không đủ chỗ thì dưới hình.
// K-10: tránh chữ (tên điểm, số đo của hình), thanh trượt đã có và các đối tượng khác trên bảng (transform.placeSlider).
function sliderSpot(o) {
  const L = figureLayout(o);
  const obs = (L.labels?.boxes || []).map((q) => ({ minX: q.x0, maxX: q.x1, minY: q.y0, maxY: q.y1 }));
  for (const sl of L.sliders) obs.push({ minX: sl.x - 34, maxX: sl.x + sl.w + 14, minY: sl.y - 34, maxY: sl.y + 14 });
  for (const t of app.objects) {
    if (t === o || t.userHidden) continue;
    try { obs.push(objBox(t)); } catch { /* đối tượng không có khung: bỏ qua */ }
  }
  return figAt(o, placeSlider(objBox(o), obs, { w: SLIDER_W, top: VY() + 36 }));
}

function openSliderDialog(o, step = null) {
  replayStop(true);
  runStop(true);
  draw(); // hình vừa thôi phát lại / chạy: vẽ lại vào lớp đệm
  if (!slDlg) {
    slDlg = triEl('div', 'tri-dlg');
    slDlg.setAttribute('role', 'dialog');
    slDlg.setAttribute('aria-modal', 'true');
    slDlg.addEventListener('pointerdown', (e) => { if (e.target === slDlg) slDlg.hidden = true; });
    slDlg.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); slDlg.hidden = true; }
      else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); slDlg.querySelector('.pri')?.click(); }
    });
    document.body.appendChild(slDlg);
  }
  const isNew = !step;
  const st = step || sliderStep(o.steps, { angle: false });
  slDlg.setAttribute('aria-label', isNew ? 'Tạo thanh trượt' : `Thanh trượt ${st.id}`);
  slDlg.textContent = '';
  const close = () => { slDlg.hidden = true; };
  const box = triEl('div', 'tri-box gt-box');
  const head = triEl('div', 'tri-head');
  head.append(triEl('b', '', isNew ? 'Tạo thanh trượt' : `Thanh trượt ${st.id}`), Object.assign(iconBtn('✕', 'Đóng (Esc)', close), { className: 'icon-btn' }));
  const main = triEl('div', 'gt-main');
  const field = (label, value, unit = '', mode = 'decimal') => {
    const row = triEl('label', 'tri-field');
    const inp = Object.assign(triEl('input'), { type: 'text', inputMode: mode, value: String(value ?? '').replace('.', ','), autocomplete: 'off' });
    inp.setAttribute('aria-label', label);
    row.append(triEl('span', '', label), inp, triEl('em', '', unit));
    main.appendChild(row);
    return inp;
  };
  const nameIn = field('Tên (a, k, t, α…)', st.id, '', 'text');
  const degRow = triEl('label', 'tri-opt');
  const deg = Object.assign(triEl('input'), { type: 'checkbox', checked: st.unit === 'deg' });
  degRow.append(deg, triEl('span', '', 'Là góc (độ) — dùng cho góc quay'));
  main.appendChild(degRow);
  const minIn = field('Nhỏ nhất', st.min), maxIn = field('Lớn nhất', st.max), stepIn = field('Bước nhảy', st.step || 0);
  const valIn = field('Giá trị', st.value);
  deg.addEventListener('change', () => {
    if (!isNew) return; // thanh trượt mới: đổi loại thì đổi luôn khoảng mặc định
    const d = sliderStep(o.steps, { angle: deg.checked });
    nameIn.value = d.id; minIn.value = String(d.min); maxIn.value = String(d.max);
    stepIn.value = String(d.step).replace('.', ','); valIn.value = String(d.value);
  });
  const err = triEl('div', 'tri-err');
  err.setAttribute('role', 'status');
  const btns = triEl('div', 'tri-btns');
  if (!isNew) {
    const del = triEl('button', '', 'Xóa thanh trượt');
    del.type = 'button';
    del.addEventListener('click', () => {
      const users = sliderUsers(o.steps, st.id).length;
      mutate(() => { o.steps = dropSlider(o.steps, st.id); });
      close();
      toast(`Đã xóa thanh trượt ${st.id}${users ? ' — các bước dùng nó giữ giá trị hiện tại' : ''}`);
    });
    btns.appendChild(del);
  }
  const cancel = triEl('button', '', 'Hủy');
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const ok = triEl('button', 'pri', isNew ? 'Tạo' : 'Lưu');
  ok.type = 'button';
  ok.addEventListener('click', () => {
    const name = nameIn.value.trim();
    const mn = parseTfNumber(minIn.value), mx = parseTfNumber(maxIn.value);
    const sp = parseTfNumber(stepIn.value), v = parseTfNumber(valIn.value);
    if (!validSliderName(name)) { err.textContent = 'Tên là chữ thường hoặc chữ Hy Lạp (a, k, t, α…), có thể kèm số'; return; }
    if (name !== st.id && o.steps.some((s) => s.id === name)) { err.textContent = `Hình đã có tên ${name}`; return; }
    if (mn === null || mx === null || !(mx > mn)) { err.textContent = 'Số lớn nhất phải lớn hơn số nhỏ nhất'; return; }
    const val = Math.max(mn, Math.min(mx, v === null ? Number(st.value) || mn : v));
    const patch = { min: mn, max: mx, step: sp !== null && sp > 0 ? sp : 0, value: val };
    mutate(() => {
      if (isNew) {
        const s2 = { op: 'param', id: name, ...patch, at: sliderSpot(o) };
        if (deg.checked) s2.unit = 'deg';
        o.steps = o.steps.concat([s2]);
        return;
      }
      let steps = name !== st.id ? renameSlider(o.steps, st.id, name) : o.steps.slice();
      const i = steps.findIndex((s) => s.op === 'param' && s.id === name);
      if (i < 0) return;
      const s2 = { ...steps[i], ...patch };
      if (deg.checked) s2.unit = 'deg'; else delete s2.unit;
      steps[i] = s2;
      o.steps = steps;
    });
    close();
    toast(isNew ? `Đã tạo thanh trượt ${name} — kéo núm để đổi giá trị; dùng nó trong Phép biến hình (góc quay, tỉ số vị tự)`
      : `Đã lưu thanh trượt ${name}`);
  });
  btns.append(cancel, ok);
  main.append(err, btns, triEl('div', 'tri-note', 'Kéo núm tròn để đổi giá trị, kéo dòng tên để dời thanh trượt, chạm vào tên để sửa.'));
  box.append(head, main);
  slDlg.appendChild(box);
  slDlg.hidden = false;
  nameIn.focus();
}

// ---- hộp thoại phép biến hình
function openTfDialog(o, sel) {
  replayStop(true);
  runStop(true);
  graphAnimStop(true);
  tfPickStop(true);
  draw();
  if (!tfDlg) {
    tfDlg = triEl('div', 'tri-dlg tf-dlg');
    tfDlg.setAttribute('role', 'dialog');
    tfDlg.setAttribute('aria-modal', 'true');
    tfDlg.setAttribute('aria-label', 'Phép biến hình');
    tfDlg.addEventListener('pointerdown', (e) => { if (e.target === tfDlg) tfDlg.hidden = true; });
    tfDlg.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); tfDlg.hidden = true; }
      else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); tfDlg.querySelector('.pri')?.click(); }
    });
    document.body.appendChild(tfDlg);
  }
  tfDlg.ctx = { o, sel };
  renderTfDialog();
  tfDlg.hidden = false;
  (tfDlg.querySelector('.tri-field input') || tfDlg.querySelector('.pri'))?.focus();
}
function renderTfDialog() {
  const { o, sel } = tfDlg.ctx;
  const kind = tfPrefs.kind;
  const close = () => { tfDlg.hidden = true; };
  tfDlg.textContent = '';
  const box = triEl('div', 'tri-box');
  const head = triEl('div', 'tri-head');
  head.append(triEl('b', '', 'Phép biến hình'), Object.assign(iconBtn('✕', 'Đóng (Esc)', close), { className: 'icon-btn' }));
  const body = triEl('div', 'tri-body');
  const cases = triEl('div', 'tri-cases');
  for (const [k, t, hint] of TF_KINDS) {
    const b = triEl('button', k === kind ? 'on' : '', t);
    b.type = 'button';
    b.title = hint;
    b.setAttribute('aria-pressed', k === kind);
    b.addEventListener('click', () => { tfPrefs.kind = k; saveTfPrefs(); renderTfDialog(); });
    cases.appendChild(b);
  }
  const main = triEl('div', 'tri-main');
  const src = tfSource(o.steps, figureLayout(o).solved, sel);
  main.appendChild(triEl('div', 'tri-note', sel.length
    ? `Biến đổi phần đang chọn: ${src.points.length} điểm${src.curves.length ? `, ${src.curves.length} đường` : ''}`
    : `Biến đổi cả hình (${src.points.length} điểm)`));
  let valIn = null, slSel = null;
  const isA = kind === 'rotate';
  if (kind === 'rotate' || kind === 'dilate') {
    const row = triEl('label', 'tri-field');
    valIn = Object.assign(triEl('input'), { type: 'text', inputMode: 'decimal', value: tfPrefs[isA ? 'angle' : 'k'], autocomplete: 'off' });
    valIn.setAttribute('aria-label', isA ? 'Góc quay (độ)' : 'Tỉ số k');
    row.append(triEl('span', '', isA ? 'Góc quay (dương: ngược chiều kim đồng hồ)' : 'Tỉ số k (ví dụ 2; −1; 1/2)'), valIn, triEl('em', '', isA ? '°' : ''));
    const row2 = triEl('label', 'tri-field');
    slSel = triEl('select', 'tf-sel');
    slSel.setAttribute('aria-label', 'Dùng thanh trượt');
    const opt = (v, t) => { const e = triEl('option', '', t); e.value = v; slSel.appendChild(e); };
    opt('', 'Không — dùng số ở trên');
    for (const s of o.steps) if (s.op === 'param' && (s.unit === 'deg') === isA) opt(s.id, `Thanh trượt ${sliderText(s)}`);
    opt('new', '+ Thanh trượt mới (kéo để đổi)');
    row2.append(triEl('span', '', 'Hoặc dùng thanh trượt'), slSel);
    main.append(row, row2);
  }
  const optRow = (text, on) => {
    const r = triEl('label', 'tri-opt');
    const c = Object.assign(triEl('input'), { type: 'checkbox', checked: on });
    r.append(c, triEl('span', '', text));
    main.appendChild(r);
    return c;
  };
  const names = optRow("Ghi tên ảnh A', B'…", tfPrefs.names);
  const aux = optRow('Vẽ đường phụ nét đứt (vectơ, tâm, trục)', tfPrefs.aux);
  const err = triEl('div', 'tri-err');
  err.setAttribute('role', 'status');
  const pickText = { translate: 'chạm điểm đầu rồi điểm cuối của vectơ', rotate: 'chạm vào tâm quay', central: 'chạm vào tâm đối xứng',
    reflect: 'chạm vào trục đối xứng (đường thẳng / đoạn thẳng)', dilate: 'chạm vào tâm vị tự' }[kind];
  const btns = triEl('div', 'tri-btns');
  const go = triEl('button', 'pri', 'Chọn trên hình →');
  go.type = 'button';
  go.title = `Bấm rồi ${pickText}`;
  go.addEventListener('click', () => {
    const tf = { kind, names: names.checked, aux: aux.checked };
    if (valIn) {
      const key = isA ? 'angle' : 'k';
      tfPrefs[key] = valIn.value.trim().slice(0, 12);
      if (slSel.value && slSel.value !== 'new') tf[key] = { param: slSel.value };
      else {
        const v = parseTfNumber(valIn.value);
        if (v === null || (!isA && v === 0)) {
          err.textContent = isA ? 'Góc quay phải là một số (độ), ví dụ 90 hoặc −45' : 'Tỉ số k phải là số khác 0, ví dụ 2; −1; 1/2';
          return;
        }
        if (slSel.value === 'new') tf.newSlider = { angle: isA, value: v }; else tf[key] = v;
      }
    }
    tfPrefs.names = tf.names;
    tfPrefs.aux = tf.aux;
    saveTfPrefs();
    close();
    tfPickStart(o, sel, tf);
  });
  btns.appendChild(go);
  main.append(err, btns, triEl('div', 'tri-note', `Sau đó ${pickText} trên hình. Ảnh tự đi theo khi kéo hình gốc, tâm, trục hoặc thanh trượt.`));
  body.append(cases, main);
  box.append(head, body);
  tfDlg.appendChild(box);
}

// ---- chọn tâm / trục / vectơ trên hình (thanh dưới bảng hướng dẫn từng bước)
function tfPickStart(o, sel, tf) {
  tfPick = { o, sel, tf, need: TF_PICKS[tf.kind].slice(), i: 0, el: null };
  app.selected = o.id;
  tfPickUI();
  draw();
  renderOverlays();
}
function tfPickStop(quiet) {
  if (!tfPick) return;
  const mine = tfPick.el && replaybar.contains(tfPick.el);
  tfPick = null;
  if (mine) { replaybar.hidden = true; replaybar.textContent = ''; }
  if (!quiet) { draw(); renderOverlays(); }
}
function tfPickUI() {
  const { tf } = tfPick, need = tfPick.need[tfPick.i];
  const say = {
    from: 'Chạm vào ĐIỂM ĐẦU của vectơ tịnh tiến', to: `Chạm vào ĐIỂM CUỐI của vectơ (điểm đầu ${tf.from ?? ''})`,
    axis: 'Chạm vào TRỤC đối xứng (một đường thẳng hoặc đoạn thẳng của hình)',
    center: tf.kind === 'rotate' ? 'Chạm vào TÂM quay (một điểm của hình)' : tf.kind === 'central' ? 'Chạm vào TÂM đối xứng (một điểm của hình)'
      : 'Chạm vào TÂM vị tự (một điểm của hình)',
  }[need];
  replaybar.hidden = false;
  replaybar.textContent = '';
  const row = triEl('div', 'replay-row');
  row.append(Object.assign(iconBtn('✕ Hủy', 'Thôi, không dựng ảnh (Esc)', () => tfPickStop()), { className: 'icon-btn text-btn' }));
  const cap = triEl('div', 'replay-cap');
  cap.append(triEl('b', '', TF_NAME[tf.kind]), triEl('span', '', say));
  replaybar.append(row, cap);
  tfPick.el = cap;
}
function tfPickTap(p) {
  if (!tfPick.el || !replaybar.contains(tfPick.el) || !app.objects.includes(tfPick.o)) { tfPickStop(); return; } // thanh dưới đã bị thay / hình đã đổi
  const { o, tf } = tfPick, L = figureLayout(o), need = tfPick.need[tfPick.i];
  let best = null;
  if (need === 'axis') {
    for (const pr of L.prims) {
      if (!pr.seg || !pr.ref) continue;
      const d = primDistance(p, pr);
      if (d < 16 && (!best || d < best.d)) best = { d, ref: pr.ref };
    }
    if (!best) { toast('Chạm đúng vào một đường thẳng hoặc đoạn thẳng của hình'); return; }
    tf.axis = { ...best.ref };
  } else {
    for (const pt of L.points) {
      const d = dist(pt.at, p);
      if (d < 22 && (!best || d < best.d)) best = { d, id: pt.id };
    }
    if (!best) { toast('Chạm đúng vào một điểm của hình'); return; }
    if (need === 'to' && best.id === tf.from) { toast('Điểm cuối phải khác điểm đầu'); return; }
    tf[need] = best.id;
  }
  tfPick.i++;
  if (tfPick.i < tfPick.need.length) { tfPickUI(); return; }
  const { sel } = tfPick;
  tfPickStop(true);
  tfApply(o, sel, tf);
}

// Dựng ảnh: MỘT mutate (thanh trượt mới nếu có + các bước ảnh); hình lỗi thì hoàn lại nguyên như trước.
function tfApply(o, sel, tf) {
  let res = null;
  let slider = null;
  mutate(() => {
    const before = o.steps.slice();
    const wasErr = solveFigure(o.steps).errors.length;
    const t = { ...tf };
    if (t.newSlider) {
      const v = t.newSlider.value;
      slider = sliderStep(o.steps, { angle: t.newSlider.angle });
      slider.min = Math.min(slider.min, Math.floor(v));
      slider.max = Math.max(slider.max, Math.ceil(v));
      slider.value = v;
      slider.at = sliderSpot(o);
      o.steps.push(slider);
      t[t.newSlider.angle ? 'angle' : 'k'] = { param: slider.id };
      delete t.newSlider;
    }
    const taken = new Set();
    const env = {
      aux: (pre) => {
        let n = 1;
        while (taken.has(`#${pre}${n}`) || o.steps.some((s) => s.id === `#${pre}${n}`)) n++;
        taken.add(`#${pre}${n}`);
        return `#${pre}${n}`;
      },
      axisRef: (ax) => curveRef(o, { ref: ax }),
      boardNames: usedLabels(), // K-10: tên ảnh không trùng tên điểm ở hình khác trên bảng
    };
    try {
      res = buildTransform(o.steps, solveFigure(o.steps), sel, t, env);
    } catch (err) {
      console.warn('Phép biến hình lỗi:', err);
      res = { error: 'Chưa dựng được ảnh của phần hình này' };
    }
    if (res.error) { o.steps = before; figCache.delete(o.id); return; }
    o.steps = o.steps.concat(res.steps);
    figCache.delete(o.id);
    const bad = solveFigure(o.steps).errors;
    if (bad.length > wasErr) {
      console.warn('Bước ảnh lỗi:', bad);
      o.steps = before;
      figCache.delete(o.id);
      res = { error: 'Ảnh dựng ra bị lỗi nên đã bỏ — thử chọn tâm / trục khác' };
    }
  });
  if (!res || res.error) { app.undo.pop(); toast(res?.error || 'Chưa dựng được ảnh', { error: true }); draw(); renderOverlays(); return; }
  figSel = null;
  const viaSlider = slider || isParamRef(tf.angle) || isParamRef(tf.k);
  toast(`${res.say} — kéo hình gốc, tâm, trục${viaSlider ? ' hoặc thanh trượt' : ''}: ảnh đi theo. Ctrl+Z nếu không đúng ý`);
  tfAnimStart(o, res);
  tfAnimBar(o, res);
  renderOverlays();
}
// Prompt 24: sau khi dựng ảnh, thanh dưới bảng cho xem lại hoạt cảnh và ghi GIF / video. Hoàn tác / đóng thì thôi.
let tfBar = null; // { alive, close } của thanh "Phép biến hình" đang hiện: changed() đóng khi hình không còn khớp (lỗi S1-13)
function tfAnimBar(o, res) {
  if (rep || run || gAnim || tfPick) return; // thanh dưới đang dùng cho việc khác
  const alive = () => app.objects.includes(o) && res.steps.every((s) => o.steps.includes(s));
  replaybar.hidden = false;
  replaybar.textContent = '';
  const row = triEl('div', 'replay-row');
  const cap = triEl('div', 'replay-cap');
  const mine = () => replaybar.contains(cap);
  const close = () => { if (mine()) { replaybar.hidden = true; replaybar.textContent = ''; } };
  tfBar = { alive, close };
  const txtBtn = (t, title, fn) => Object.assign(iconBtn(t, title, fn), { className: 'icon-btn text-btn' });
  const recSpec = () => (alive() ? {
    name: 'bien-hinh', box: figureLayout(o).box, alive, done: () => !tfAnim,
    // bỏ chọn hình để vòng đánh dấu điểm kéo được không lọt vào tệp ghi
    restart: () => { app.selected = null; app.selection = []; figSel = null; renderOverlays(); tfAnimStart(o, res); },
    refresh: () => { if (mine()) tfAnimBar(o, res); },
  } : null);
  row.append(
    txtBtn('↺ Xem lại', 'Xem lại hình chạy tới ảnh', () => (alive() ? tfAnimStart(o, res) : close())),
    ...recButtons(recSpec),
    Object.assign(document.createElement('span'), { className: 'sep' }),
    txtBtn('✕ Đóng', 'Đóng thanh này', close),
  );
  cap.append(triEl('b', '', 'Phép biến hình'), triEl('span', '', res.say || ''));
  replaybar.append(row, cap);
}

// ---- hoạt cảnh: hình chạy từ vị trí ban đầu tới ảnh (lớp trên, không lưu); ảnh thật hiện khi chạy xong.
const TF_ANIM_MS = 1300;
function tfAnimStart(o, res) {
  const S = figureLayout(o).solved;
  const pos = (id) => { const g = S.objs.get(id); return g && g.kind === 'point' ? { x: g.x, y: g.y } : null; };
  const circles = res.ghost.circles.map((id) => S.objs.get(id)).filter((g) => g?.kind === 'circle').map((g) => ({ c: { ...g.c }, r: g.r }));
  if (tfAnim) cancelAnimationFrame(tfAnim.raf);
  tfAnim = {
    o, hide: new Set(res.steps), geo: res.geo, t: 0, t0: performance.now(), raf: 0, circles,
    pts: res.ghost.points.map(([a]) => pos(a)).filter(Boolean),
    segs: res.ghost.segs.map(([a, b]) => [pos(a), pos(b)]).filter(([a, b]) => a && b),
  };
  draw();
  tfAnim.raf = requestAnimationFrame(tfAnimTick);
}
function tfAnimTick(now) {
  if (!tfAnim) return;
  if (!app.objects.includes(tfAnim.o)) { tfAnim = null; draw(); return; }
  tfAnim.t = Math.min(1, (now - tfAnim.t0) / TF_ANIM_MS);
  if (tfAnim.t >= 1) { tfAnim = null; draw(); return; }
  drawLive();
  tfAnim.raf = requestAnimationFrame(tfAnimTick);
}
function drawTfAnim() {
  const { o, geo } = tfAnim, t = smooth(tfAnim.t), { x0, y0, k } = o.view;
  const B = (q) => { const m = tfPoint(geo, q, t); return { x: x0 + k * m.x, y: y0 - k * m.y }; };
  ctx.save();
  chalkStyle(REP_HL, 2.6);
  ctx.setLineDash([]);
  for (const [a, b] of tfAnim.segs) {
    const A = B(a), C = B(b);
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(C.x, C.y); ctx.stroke();
  }
  for (const c of tfAnim.circles) {
    const cc = B(c.c), sc = geo.kind === 'dilate' ? Math.abs(1 + (geo.k - 1) * t) : 1;
    ctx.beginPath(); ctx.arc(cc.x, cc.y, c.r * k * sc, 0, Math.PI * 2); ctx.stroke();
  }
  for (const q of tfAnim.pts) dot(B(q), REP_HL);
  ctx.restore();
}

// ======================= Dựng hình từ scene spec (AI) =======================
// Chỗ trống cho một khung w×h trong phần bảng đang thấy: không chồng lên thứ gì (chồng bị phạt rất nặng),
// gần điểm ưu tiên `prefer` nhất (mặc định giữa màn hình).
// bottom: phần đáy màn hình phải chừa (mặc định thanh dock ~84 px; hình sắp phát lại từng bước chừa cả thanh phát lại — S4-4).
const REPLAY_RESERVE = 200;
function freeSpot(w, h, prefer, bottom = 84) {
  let best = null;
  const rects = occupiedRects();
  // Chừa thanh công cụ dọc bên trái (~76 px) và thanh nổi phía dưới (~84 px).
  const vy = VY(); // chỉ tìm chỗ trong phần bảng đang nhìn thấy
  const px = prefer?.x ?? W / 2, py = prefer?.y ?? vy + H / 2;
  for (let y = vy + 12; y <= vy + Math.max(12, H - h - bottom); y += 12) {
    for (let x = 76; x <= Math.max(76, W - w - 12 - (assistantOpen() ? 420 : 0)); x += 12) {
      const score = overlapArea({ minX: x, minY: y, maxX: x + w, maxY: y + h }, rects) * 10 + Math.hypot(x + w / 2 - px, y + h / 2 - py);
      if (!best || score < best.score) best = { x, y, score };
    }
  }
  if (!best) return { x: 76, y: vy + 12 };
  // K-36 (R4): phần đang nhìn đã kín (chỗ tốt nhất vẫn đè hình cũ) → đặt xuống dưới hết nội dung và cuộn bảng tới đó.
  const over = overlapArea({ minX: best.x, minY: best.y, maxX: best.x + w, maxY: best.y + h }, rects);
  if (over > 0.02 * w * h && rects.length) {
    const y = Math.max(vy + 12, Math.ceil(contentBottom() + 28));
    scrollToY(Math.max(0, y - 60));
    return { x: best.x, y, below: true };
  }
  return best;
}
// Vùng đề bài: chữ viết (và lời giải đã viết) đang thấy trên bảng.
function problemBox() {
  const vy = VY();
  const bs = app.objects.filter((o) => o.type === 'writing' || o.type === 'text' || o.type === 'image').map(objBox).filter((b) => b.maxY > vy && b.minY < vy + H);
  if (!bs.length) return null;
  return { minX: Math.min(...bs.map((b) => b.minX)), minY: Math.min(...bs.map((b) => b.minY)), maxX: Math.max(...bs.map((b) => b.maxX)), maxY: Math.max(...bs.map((b) => b.maxY)) };
}
// Hình minh họa (khối, tam giác, đồ thị, thí nghiệm) ưu tiên bên phải khi đã có đề — cột trái dưới đề để dành cho lời giải.
function figurePrefer() {
  if (!problemBox()) return undefined;
  const right = W - (assistantOpen() ? 420 : 0);
  return { x: 76 + (right - 76) * 0.72, y: VY() + H * 0.55 };
}

// Tam giác dựng đúng theo số đo góc đề cho (vd. A = 60°, B = 80° → C = 40°): cạnh đáy là hai đỉnh sau, đỉnh đầu ở trên.
function triangleFromAngles(s, center) {
  const [la, lb, lc] = s.labels;
  const known = s.angles;
  const deg = { ...known };
  const missing = [la, lb, lc].filter((l) => deg[l] === undefined);
  if (missing.length === 1) deg[missing[0]] = 180 - Object.values(known).reduce((a, b) => a + b, 0);
  const [A, B, C] = [deg[la], deg[lb], deg[lc]].map((d) => d * DEG);
  const base = 300; // BC
  const ab = base * Math.sin(C) / Math.sin(A);
  const pB = { x: -base / 2, y: 0 }, pC = { x: base / 2, y: 0 };
  const pA = { x: pB.x + ab * Math.cos(B), y: -ab * Math.sin(B) };
  // co cho vừa khung ~340×260 rồi đặt giữa chỗ trống
  const box = bbox([pA, pB, pC]);
  const k = Math.min(1, 340 / box.w, 260 / box.h);
  const mid = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  const pts = [pA, pB, pC].map((p) => ({ x: center.x + (p.x - mid.x) * k, y: center.y + (p.y - mid.y) * k }));
  return { id: uid(), type: 'polygon', kind: 'triangle', color: app.color, raw: pts, variant: 'scalene', at: undefined, detected: [], pts, labels: [la, lb, lc] };
}

// Cung góc ở mỗi đỉnh có ghi số đo (hoặc "?") — đặt chữ theo đường phân giác, phía trong hình.
function drawAngleMarks(o) {
  const n = o.pts.length;
  o.pts.forEach((p, i) => {
    const text = o.angleMarks[i];
    if (!text) return;
    const u = norm(sub(o.pts[(i + n - 1) % n], p)), v = norm(sub(o.pts[(i + 1) % n], p));
    let a1 = Math.atan2(u.y, u.x), a2 = Math.atan2(v.y, v.x);
    let sweep = a2 - a1;
    while (sweep <= -Math.PI) sweep += 2 * Math.PI;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    const r = 24;
    ctx.save();
    ctx.lineWidth = 2; ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, a1, a1 + sweep, sweep < 0);
    ctx.stroke();
    const bis = norm(add(u, v));
    const q = { x: p.x + bis.x * (r + 22), y: p.y + bis.y * (r + 22) };
    ctx.font = `600 17px ${PRETTY_FONT}`;
    ctx.fillStyle = inkColor(o.color); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, q.x, q.y);
    ctx.restore();
  });
}

// ======================= Hộp chữ (gõ chữ, sửa lời giải Thầy Bút viết) =======================
// Công cụ Chữ: chạm chỗ trống → hộp chữ mới; chạm vào chữ đã có (hoặc nhấp đúp bằng công cụ Chọn) → sửa tại chỗ.
// Công thức gõ trong $...$ (LaTeX), hiện bằng KaTeX khi gõ xong. Ctrl+Enter hoặc chạm ra ngoài để xong, Esc để hủy.
let textEditing = null; // { o, el, isNew }
function openTextEditor(o, isNew = false) {
  if (textEditing) closeTextEditor(true);
  const el = document.createElement('textarea');
  el.className = 'text-editor';
  // Sơ đồ cây trên bảng: sửa bằng dàn ý (như "Sửa sơ đồ" trong khung chat) — thụt 2 dấu cách = điều kiện của dòng trên.
  el.value = o.tree ? toOutline(o.tree).replace(/\s+$/, '') : o.lines.join('\n');
  el.placeholder = o.tree ? 'Mỗi dòng một mệnh đề; thụt vào 2 dấu cách = điều kiện để suy ra dòng trên; căn cứ sau dấu |'
    : 'Gõ chữ… công thức trong $...$, ví dụ $x^2 + 1$';
  el.spellcheck = false;
  el.setAttribute('aria-label', o.tree ? 'Dàn ý sơ đồ' : 'Nội dung hộp chữ');
  Object.assign(el.style, { left: `${o.x - 8}px`, top: `${o.y - 6}px`, fontSize: `${o.size}px`, lineHeight: o.tree ? '1.5' : `${o.lh}px`, color: inkColor(o.color),
    background: isDarkPaper() ? 'rgba(18, 38, 32, .9)' : 'rgba(255, 255, 255, .92)' });
  const fit = () => {
    el.style.height = 'auto';
    el.style.width = '0px';
    el.style.height = `${Math.max(o.lh + 12, el.scrollHeight)}px`;
    el.style.width = `${Math.min(Math.max(300, W - o.x - 24), Math.max(300, el.scrollWidth + 28))}px`;
  };
  el.addEventListener('input', fit);
  el.addEventListener('keydown', (e) => {
    e.stopPropagation(); // phím tắt công cụ (1–9, Delete…) không chạy khi đang gõ
    if (e.key === 'Escape') { e.preventDefault(); closeTextEditor(false); }
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); closeTextEditor(true); }
    else if (e.key === 'Tab' && o.tree) { // dàn ý sơ đồ: Tab thụt vào 2 dấu cách, Shift+Tab lùi ra
      e.preventDefault();
      const { selectionStart: a, value: v } = el;
      const ls = v.lastIndexOf('\n', a - 1) + 1;
      const cut = e.shiftKey ? (v.startsWith('  ', ls) ? 2 : v.startsWith(' ', ls) ? 1 : 0) : 0;
      el.value = e.shiftKey ? v.slice(0, ls) + v.slice(ls + cut) : `${v.slice(0, ls)}  ${v.slice(ls)}`;
      el.selectionStart = el.selectionEnd = e.shiftKey ? Math.max(ls, a - cut) : a + 2;
      fit();
    }
  });
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  el.addEventListener('blur', () => { if (textEditing?.el === el) closeTextEditor(true); });
  world.appendChild(el);
  textEditing = { o, el, isNew };
  app.selected = isNew ? null : o.id;
  draw();
  fit();
  el.focus();
  el.setSelectionRange(el.value.length, el.value.length);
}
function closeTextEditor(commit) {
  const ed = textEditing;
  if (!ed) return;
  textEditing = null;
  const lines = ed.el.value.replace(/\s+$/, '').split('\n').map((l) => l.replace(/\s+$/, ''));
  ed.el.remove();
  const empty = !lines.some((l) => l.trim());
  const unchanged = !ed.isNew && lines.join('\n') === (ed.o.tree ? toOutline(ed.o.tree).replace(/\s+$/, '') : ed.o.lines.join('\n'));
  if (!commit || (empty && ed.isNew) || unchanged) { draw(); return; }
  mutate(() => {
    if (empty) app.objects = app.objects.filter((o) => o !== ed.o);
    else if (ed.o.tree) {
      const t = fromOutline(lines.join('\n'));
      if (t) {
        ed.o.tree = t;
        ed.o.lines = [ed.o.title || treeTitle({}), ...treeLines({ tree: t }).slice(1)];
        renderBoardText(ed.o).remove(); // đo lại ngay: khung chọn vẽ đúng cỡ cây mới
      }
    } else {
      ed.o.lines = lines;
      ed.o.h = lines.length * ed.o.lh;
      if (ed.isNew) app.objects.push(ed.o);
    }
  });
}
// Hộp chữ mới: chưa thêm vào bảng (và lịch sử hoàn tác) cho tới khi gõ xong có nội dung.
function newTextAt(p) {
  const nb = isNotebook();
  const size = nb ? 24 : 28, lh = nb ? NB.line : 42;
  openTextEditor({ id: uid('t'), type: 'text', x: p.x, y: p.y - lh / 2, w: 300, h: lh, lines: [''], size, lh, color: app.color }, true);
}
canvas.addEventListener('dblclick', (e) => {
  if (app.tool !== 'select') return;
  const hit = hitTest(evtPoint(e));
  if (hit?.type === 'text') openTextEditor(hit);
  else if (hit?.type === 'chart') openChartDialog(hit);
});

// Viết lời giải ngay dưới đề bài (chữ viết tay đang thấy trên bảng); nền vở thì mỗi dòng nằm đúng trên một dòng kẻ.
// below: không còn chỗ trống trong phần đang thấy → viết xuống dưới mọi nội dung rồi cuộn tới đó (thay vì đè lên chữ cũ).
// extra: trường thêm cho đối tượng chữ — { head: 1 } dòng đầu là tiêu đề; { tree, title, size } sơ đồ dạng cây.
function writeSolution(lines, { below = false, extra = null } = {}) {
  const nb = isNotebook();
  const size = nb ? 24 : 28, lh = nb ? NB.line : 42;
  const o = { id: uid('t'), type: 'text', x: 0, y: 0, w: 0, h: lines.length * lh, lines, size, lh, color: app.color, ...extra };
  // Đo đúng kích thước (công thức KaTeX rộng hẹp khác chữ thường) bằng cách dựng thử rồi gỡ ra.
  renderBoardText(o).remove();
  if (!o.w) o.w = Math.min(W - 120, Math.max(...lines.map((l) => texPlain(l).length)) * size * 0.56 + 20);
  // Ưu tiên ngay dưới đề, thẳng lề trái của đề; chỗ đó có khối/hình thì dời tới chỗ trống gần nhất.
  const pb = problemBox();
  let { x, y } = freeSpot(o.w, o.h, pb ? { x: pb.minX + o.w / 2, y: pb.maxY + 20 + o.h / 2 } : undefined);
  if (below && overlapArea({ minX: x, minY: y, maxX: x + o.w, maxY: y + o.h }) > 0) {
    x = Math.max(76, pb ? pb.minX : 76);
    y = contentBottom() + 40;
  }
  if (nb) {
    // hàng chữ đứng trên dòng kẻ: dòng kẻ ở top + NB.top + k·NB.line trong mỗi trang
    const st = pageStride(), top = Math.floor(y / st) * st;
    const k = Math.max(0, Math.ceil((y + lh - 6 - top - NB.top) / NB.line));
    y = top + NB.top + k * NB.line - lh + 6;
  }
  Object.assign(o, { x, y });
  mutate(() => { app.objects.push(o); });
  if (below && (o.y < VY() || o.y + o.h > VY() + H - 84)) scrollSmooth(Math.max(0, o.y - 80));
  sparkle({ minX: o.x, minY: o.y, w: o.w, h: o.h });
}

function buildSpec(objects) {
  const made = [], failed = [];
  buildSpec.figures = []; // hình phẳng vừa dựng trong lần gọi này: [{ o, spec }] — để đo lại quan hệ
  for (const s of objects) try {
    if (s.type === 'polygon') {
      const spot = freeSpot(360, 280, figurePrefer());
      const c = { x: spot.x + 180, y: spot.y + 140 };
      const raw = s.kind === 'triangle'
        ? [{ x: -10, y: -120 }, { x: -150, y: 90 }, { x: 160, y: 90 }]
        : [{ x: -150, y: -95 }, { x: 140, y: -95 }, { x: 175, y: 95 }, { x: -170, y: 95 }];
      const at = s.kind === 'triangle' && s.at ? s.labels.indexOf(s.at) : undefined;
      const o = s.kind === 'triangle' && s.angles && Object.keys(s.angles).length >= 2
        ? triangleFromAngles(s, c)
        : makePolygon(raw.map((p) => add(p, c)), app.color, { variant: s.variant, at: at >= 0 ? at : undefined, labels: s.labels });
      if (s.angle_marks) o.angleMarks = s.labels.map((l) => s.angle_marks[l] || '');
      app.objects.push(o);
      made.push(o.id);
    } else if (s.type === 'circle') {
      const spot = freeSpot(280, 280, figurePrefer());
      app.objects.push({ id: uid(), type: 'circle', color: app.color, mode: 'circle', cx: spot.x + 140, cy: spot.y + 140, r: 120, rx: 120, ry: 120, rot: 0, label: s.labels[0] || 'O' });
    } else if (s.type === 'solid') {
      const spot = freeSpot(380, 380, figurePrefer());
      addSolid(s.kind, { labels: s.labels, base: s.base, apex_over: s.apex_over }, { minX: spot.x + 40, minY: spot.y + 40, w: 300, h: 300 });
    } else if (s.type === 'figure') {
      // Sửa hình đã dựng (thêm điểm, đường…) → thay đúng hình cũ tại chỗ; không thì dựng hình mới.
      const old = s.replace ? (byId(s.replace) || [...app.objects].reverse().find((x) => x.type === 'figure')) : null;
      const { o } = placeFigure(s.steps, old?.type === 'figure' ? old : null, s.checks);
      if (old?.type === 'figure') app.objects[app.objects.indexOf(old)] = o; else app.objects.push(o);
      app.selected = o.id;
      made.push(o.id);
      buildSpec.figures.push({ o, spec: s });
    } else if (s.type === 'graph') {
      let plot = [...app.objects].reverse().find((o) => o.type === 'plot');
      if (!plot) {
        const spot = freeSpot(460, 330, figurePrefer());
        plot = { id: uid('p'), type: 'plot', x: spot.x, y: spot.y, w: 460, h: 330, view: { cx: 0, cy: 0, ppu: 34 }, curves: [], params: {} };
        app.objects.unshift(plot);
      }
      plot.curves.push({ src: s.expr, color: CURVE_COLORS[plot.curves.length % CURVE_COLORS.length] });
      for (const n of plotParams(plot)) if (plot.params[n] === undefined) plot.params[n] = 1;
    }
  } catch (err) {
    console.error('Không dựng được', s, err);
    s.buildError = err.message;
    failed.push(s);
  }
  return failed;
}

// Dựng xong thì ĐO LẠI: các quan hệ đề cho (AI khai trong "checks") có đúng trên hình đã giải không, có bước nào lỗi không.
// Sai → đưa đúng chỗ sai cho AI sửa một lần, chỉ thay hình khi bản sửa tốt hơn. Trả { note, latency }.
async function verifyFigures(payload, data, failed) {
  const fig = buildSpec.figures[buildSpec.figures.length - 1];
  const broken = failed.find((s) => s.type === 'figure');
  const spec = fig?.spec || broken;
  if (!spec) return { note: '', latency: 0 };
  const problems = fig ? checkFigure(figureLayout(fig.o).solved, spec.checks) : [`không dựng được hình (${broken.buildError || 'bước dựng lỗi'})`];
  if (!problems.length) return { note: spec.checks?.length ? `đã đo lại ${spec.checks.length} quan hệ của đề, hình khớp` : '', latency: 0 };
  console.warn('Hình chưa khớp đề:', problems);
  let left = problems, latency = 0;
  try {
    const again = await api('/api/ai/chat', { ...payload, repair: { reply: data.reply, steps: spec.steps, checks: spec.checks || [], problems } });
    latency = again.latency_ms || 0;
    const fixed = (again.build || []).find((b) => b.type === 'figure');
    if (fixed) {
      const after = checkFigure(solveFigure(fixed.steps), fixed.checks);
      if (after.length < problems.length || !fig) {
        let bad = [];
        mutate(() => { bad = buildSpec([{ ...fixed, replace: fig?.o.id }]); });
        if (!bad.length) left = after;
      }
    }
  } catch (err) {
    console.warn('Không sửa được hình', err);
  }
  const note = !left.length ? 'mình đã đo lại và sửa hình cho khớp đề'
    : `hình còn ${left.length} chỗ chưa khớp đề (${left.slice(0, 2).join('; ')}), thầy cô xem lại giúp mình nhé`;
  return { note, latency };
}

// Thầy Bút sửa khối 3D đang có (theo chat hoặc theo dòng đề vừa viết): đổi loại khối/đáy/tên đỉnh, thêm/bỏ điểm và đoạn.
const normName = (t) => (t || '').replace(/[^A-Z0-9']/g, '');
function applySolidEdit(e) {
  const want = normName(e.target);
  const s = (want && [...app.solids].reverse().find((x) => normName(solidTitle(x.state.kind, x.state.labels)).includes(want)))
    || app.solids.find((x) => x.id === app.selected) || app.solids[app.solids.length - 1];
  if (!s) return false;
  const st = { ...s.state };
  if (e.kind && e.kind !== st.kind) {
    Object.assign(st, { kind: e.kind, labels: DEFAULT_LABELS[e.kind], faceColors: {} });
    delete st.dims; // kích thước của loại khối cũ không còn đúng
  }
  if (e.base && e.base !== st.base) delete st.dims; // đáy vuông ↔ chữ nhật: ô kích thước khác nhau
  if (e.labels?.length === DEFAULT_LABELS[st.kind].length) st.labels = e.labels;
  if (e.base) st.base = e.base;
  if (e.apex_over !== undefined) st.apex_over = e.apex_over;
  let pts = [...(st.points || [])], segs = [...(st.segments || [])];
  for (const r of e.remove || []) {
    pts = pts.filter((p) => p.name !== r);
    segs = segs.filter((g) => ![g.from + g.to, g.to + g.from, g.from, g.to].includes(r));
  }
  for (const p of e.points || []) pts = [...pts.filter((q) => q.name !== p.name), p];
  for (const g of e.segments || []) {
    if (!segs.some((h) => (h.from === g.from && h.to === g.to) || (h.from === g.to && h.to === g.from))) segs.push(g);
  }
  st.points = pts;
  st.segments = segs;
  mutate(() => {
    s.state = st;
    s.kind = st.kind;
    const v = solidViews.get(s.id);
    v?.view.set(st);
    v?.refresh();
  });
  sparkle({ minX: s.x, minY: s.y, w: s.w, h: s.h });
  return true;
}
// Mô tả điểm/đoạn đã dựng trên khối (để AI biết hình đang có gì mà sửa tiếp cho đúng).
function solidExtrasText(st) {
  const P = { midpoint: (p) => `${p.name} là trung điểm ${p.of.join('')}`, ratio: (p) => `${p.name} thuộc ${p.from}${p.to} (tỉ số ${p.t})`,
    center: (p) => `${p.name} là tâm/trọng tâm ${p.of.join('')}`, intersect: (p) => `${p.name} = ${p.of[0].join('')} ∩ ${p.of[1].join('')}` };
  const parts = [];
  if (st.points?.length) parts.push(`điểm dựng thêm: ${st.points.map((p) => P[p.type]?.(p) || p.name).join('; ')}`);
  if (st.segments?.length) parts.push(`đoạn đã kẻ: ${st.segments.map((g) => g.from + g.to).join(', ')}`);
  return parts.length ? ` (${parts.join('; ')})` : '';
}
// Đang bật Nắn chữ mà giáo viên viết thêm một dòng đề có dựng hình ("Gọi M là trung điểm SB", "nối AM"…)
// khi trên bảng có khối 3D → Thầy Bút tự cập nhật khối cho khớp đề, không cần nhắn.
const CONSTRUCT_WORDS = /gọi|lấy|nối|kẻ|dựng|trung điểm|giao điểm|thuộc|vuông góc|song song|tâm|đường chéo|đường cao|hình chiếu|cạnh bên/i;
let syncBusy = false;
async function syncSolidFromText(text) {
  if (syncBusy || !BOARD.ai_enabled || !app.solids.length || !CONSTRUCT_WORDS.test(text)) return;
  syncBusy = true;
  setMood('thinking');
  try {
    const data = await api('/api/ai/chat', {
      message: `Đề bài vừa viết thêm trên bảng: "${text}". Cập nhật khối 3D đang có cho đúng đề, chỉ dùng "edit_solid" (không viết lời giải, không dựng hình mới, reply thật ngắn). Dòng này không liên quan tới hình thì "edit_solid": null.`,
      history: [], context: boardContext(),
    });
    if (data.edit_solid && applySolidEdit(data.edit_solid)) { toast('✦ Mình cập nhật hình theo đề rồi ạ'); setMood('happy', 1600); } else setMood('');
  } catch { setMood(''); } finally { syncBusy = false; }
}

function boardContext() {
  const parts = app.objects.map(objectSummary).filter(Boolean);
  for (const s of app.solids) parts.push(solidTitle(s.state.kind, s.state.labels) + solidExtrasText(s.state));
  // Nét viết tay chưa nắn (đã chép lại bằng readBoardInk) — chỉ dùng khi bộ nét trên bảng vẫn đúng như lúc đọc.
  if (inkRead.text && inkRead.key === inkKey(rawInk())) parts.unshift(`Chữ viết tay trên bảng (máy đọc từ nét viết, mỗi dòng một dòng):\n${inkRead.text}`);
  return parts.join('; ');
}
// Mô tả gửi kèm câu hỏi: ảnh đính kèm trong khung chat đứng trước (đề bài giáo viên vừa đưa), rồi tới các thứ trên bảng.
function chatContext() {
  const sent = chatSeen.length ? `Ảnh thầy cô gửi kèm trong khung chat (nội dung máy đọc từ ảnh, ảnh mới nhất ở cuối):\n${chatSeen.join('\n---\n')}` : '';
  return [sent, boardContext()].filter(Boolean).join('; ');
}

// ======================= Trợ giảng AI =======================
const assistant = $('#assistant');
const chatLog = $('#chat-log');
const history = [];
const assistantOpen = () => !assistant.hidden;
let solveJobCtl = null; // NV-8: đang chờ việc giải nền — đóng khung chat / bấm Hủy thì ngừng hỏi lại
function toggleAssistant(open = !assistantOpen()) {
  if (!BOARD.ai_enabled) open = false; // không có LLM: không mở khung trò chuyện / giải bài
  if (open && assistant.hidden) greet();
  if (!open) solveJobCtl?.abort();
  assistant.hidden = !open;
  $('#btn-assistant').classList.toggle('active', open);
  if (open) $('#chat-input').focus();
}
// Lời chào bằng phấn theo buổi trong ngày (mỗi lần mở khung lại "viết" lại).
function greet() {
  const h = new Date().getHours();
  const buoi = h < 11 ? 'buổi sáng' : h < 13 ? 'buổi trưa' : h < 18 ? 'buổi chiều' : 'buổi tối';
  const el = $('#chalk-greet');
  el.textContent = `Chào ${buoi}, thầy cô!`;
  for (const t of [el, $('#chalk-sub')]) { t.classList.remove('write'); void t.offsetWidth; t.classList.add('write'); }
}
$('#btn-assistant').addEventListener('click', () => toggleAssistant());
$('#btn-assistant-close').addEventListener('click', () => toggleAssistant(false));

function addMsg(role, text, meta, images = []) {
  $('#chat-welcome').hidden = true;
  assistant.classList.add('chatting'); // đầu khung thu gọn, nhường chỗ cho cuộc trò chuyện
  const row = document.createElement('div');
  row.className = `msg-row ${role.split(' ')[0]}`;
  const el = document.createElement('div');
  el.className = `msg ${role}`;
  if (role.includes('thinking')) {
    // Nét phấn nguệch ngoạc tự vẽ lặp lại: Thầy Bút "đang chuẩn bị" câu trả lời.
    el.innerHTML = '<span class="chalk-writing" aria-label="Thầy Bút đang suy nghĩ"><svg viewBox="0 0 64 16" aria-hidden="true"><path d="M2 11c4-7 6-7 8-2s4 5 7-1 5-6 7 0 4 6 7 0 5-5 7 1 4 5 7-1 5-5 7 0 4 4 6 0"/></svg><small>Thầy Bút đang chuẩn bị…</small></span>';
  } else if (role.startsWith('ai')) {
    // Escape HTML trước, rồi mới định dạng **đậm** — nội dung AI không được chèn thẻ HTML.
    const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    el.innerHTML = esc.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>');
  } else {
    el.textContent = text;
    if (images.length) {
      const strip = Object.assign(document.createElement('span'), { className: 'msg-images' });
      for (const im of images) strip.append(Object.assign(document.createElement('img'), { src: im.url, alt: 'Ảnh gửi kèm' }));
      el.prepend(strip);
    }
  }
  if (meta) { const m = document.createElement('span'); m.className = 'meta'; m.textContent = meta; el.appendChild(m); }
  if (role.startsWith('ai')) row.appendChild(Object.assign(document.createElement('span'), { className: 'face msg-face', innerHTML: FACE_SVG }));
  row.appendChild(el);
  chatLog.appendChild(row);
  if (role.startsWith('ai') && window.renderMathInElement) {
    window.renderMathInElement(el, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false });
  }
  chatLog.scrollTop = chatLog.scrollHeight;
  return row;
}

// AI_CHAT_STREAM: bóng trả lời hiện chữ dần, thay ĐÚNG chỗ bóng "đang chuẩn bị". Chữ gán bằng textContent (đã escape, chưa
// chạy KaTeX), có dấu nháy nhỏ báo đang viết; note() ghi câu trạng thái ở dòng nhỏ bên dưới. Khi xong, ask() thay cả hàng
// bằng bản cuối (addMsg: KaTeX, chữ đậm).
function streamBubble(placeholder) {
  const row = Object.assign(document.createElement('div'), { className: 'msg-row ai' });
  row.appendChild(Object.assign(document.createElement('span'), { className: 'face msg-face', innerHTML: FACE_SVG }));
  const el = Object.assign(document.createElement('div'), { className: 'msg ai streaming' });
  const txt = Object.assign(document.createElement('span'), { className: 'stream-text' });
  const caret = Object.assign(document.createElement('span'), { className: 'stream-caret' });
  caret.setAttribute('aria-hidden', 'true');
  const note = Object.assign(document.createElement('span'), { className: 'meta', hidden: true });
  el.append(txt, caret, note);
  row.appendChild(el);
  if (placeholder?.isConnected) placeholder.replaceWith(row); else chatLog.appendChild(row);
  const box = streamText();
  const show = (s) => { txt.textContent = s; chatLog.scrollTop = chatLog.scrollHeight; };
  return {
    row,
    add: (t) => show(box.add(t)),
    reset: () => show(box.reset()),
    note: (t) => { note.textContent = t; note.hidden = !t; chatLog.scrollTop = chatLog.scrollHeight; },
    finish: () => caret.remove(),
  };
}

// Cuộc trò chuyện mới: xóa lịch sử, hiện lại màn chào.
$('#btn-chat-new').addEventListener('click', () => {
  if ($('#chat-form .send').disabled) return;
  history.length = 0;
  chatSeen.length = 0;
  chatPending = [];
  renderChatAttach();
  chatLog.querySelectorAll('.msg-row').forEach((r) => r.remove());
  $('#chat-welcome').hidden = false;
  assistant.classList.remove('chatting');
  greet();
  $('#chat-input').focus();
});

async function ask(message, fromVoice = false, images = [], opts = {}) {
  if (!BOARD.ai_enabled) return; // bản model tự train: không có LLM để trò chuyện / giải bài
  const send = $('#chat-form .send');
  if ((!message.trim() && !images.length) || send.disabled) return; // đang chờ câu trả lời trước
  if (!message.trim()) message = 'Thầy Bút xem giúp mình ảnh này nhé';
  toggleAssistant(true);
  addMsg('user', message, null, images);
  const thinking = addMsg('ai thinking', '');
  let live = null; // AI_CHAT_STREAM: bóng trả lời đang hiện chữ dần (thay chỗ bóng "đang chuẩn bị")
  const status = (t) => {
    if (live) { live.note(t); return; } // chữ đã hiện: câu trạng thái ghi ở dòng nhỏ bên dưới, không đè lên chữ
    const s = thinking.querySelector('small'); if (s) s.textContent = t; chatLog.scrollTop = chatLog.scrollHeight;
  };
  // Bài hình theo đề được dựng kỹ (AI suy luận rồi máy đo lại) nên lâu hơn câu hỏi thường: nói trước để thầy cô yên tâm chờ.
  const slow = setTimeout(() => { if (!live) status('Bài này mình dựng kỹ cho đúng, thầy cô đợi mình khoảng nửa phút nhé…'); }, 7000);
  setMood('thinking');
  send.disabled = true;
  try {
    if (images.length) {
      status('Thầy Bút đang xem ảnh…');
      await Promise.race([Promise.all(images.map((im) => im.job)), new Promise((ok) => setTimeout(ok, 30000))]);
      for (const im of images) chatSeen.push((im.text || '(mình chưa đọc được nội dung ảnh này)').slice(0, 3000));
      chatSeen.splice(0, Math.max(0, chatSeen.length - 3)); // giữ 3 ảnh gần nhất của cuộc trò chuyện
      status('Thầy Bút đang chuẩn bị…');
    }
    await Promise.all([readBoardImages(), readBoardInk()]);
    const payload = { message, history: history.slice(-8), context: chatContext(), voice: !!fromVoice, ...solveScope() };
    const data = await apiStream('/api/ai/chat', payload, {
      onDelta: (t) => { if (!live) { clearTimeout(slow); live = streamBubble(thinking); } live.add(t); },
      onReset: () => live?.reset(),
      onStatus: (t) => status(t),
    });
    live?.finish();
    history.push({ role: 'user', content: images.length ? `${message} [gửi kèm ${images.length} ảnh]` : message }, { role: 'assistant', content: data.reply });
    const notes = [];
    let failed = [];
    if (data.build?.length) {
      mutate(() => { failed = buildSpec(data.build); });
      const ok = data.build.length - failed.length;
      if (ok) notes.push(`đã dựng ${ok} hình`);
      clearTimeout(slow);
      status('Thầy Bút đang đo lại hình cho khớp đề…');
      const checked = await verifyFigures(payload, data, failed);
      if (checked.note) notes.push(checked.note);
      data.latency_ms = (data.latency_ms || 0) + checked.latency;
      failed = failed.filter((s) => s.type !== 'figure' || !buildSpec.figures.length); // hình hỏng đã được dựng lại
    }
    thinking.remove();
    const skipped = failed.length + (data.dropped || 0);
    if (skipped) notes.push(`bỏ qua ${skipped} hình AI đề nghị nhưng không dựng được`);
    if (data.edit_solid) notes.push(applySolidEdit(data.edit_solid) ? 'đã sửa hình trên bảng' : 'chưa có khối nào trên bảng để sửa');
    if (data.board?.lines?.length) { writeSolution(tidyLines(data.board.lines)); notes.push('đã viết lời giải lên bảng'); }
    // Thẻ gợi ý thí nghiệm có bài viết sẵn: luôn mở đúng bài đó (thẻ mới), dù AI có đề nghị thí nghiệm hay không.
    if (opts.lib) data.simulate = { title: opts.title || message, spec: message, ...(data.simulate || {}), lib: opts.lib, edit: false };
    if (data.simulate) notes.push(startSim(data.simulate) === 'edit' ? 'đang sửa thí nghiệm trên bảng…' : 'đang dựng thí nghiệm trên bảng…');
    // Máy chủ đã nhắc AI một lần mà vẫn không có gì để dựng → nói thật, không để câu "mình dựng ngay" mà bảng trống.
    if (data.unfulfilled) notes.push('lần này mình chưa dựng được, thầy cô bấm gửi lại giúp mình nhé');
    setMood('happy', 1600);
    // Dòng chú thích dưới câu trả lời: viết thành câu, không dùng dấu chấm giữa (·) làm vạch ngăn.
    const took = data.latency_ms ? `Trả lời trong ${(data.latency_ms / 1000).toFixed(1).replace('.', ',')} giây` : '';
    const meta = [took, ...notes].filter(Boolean).join(', ');
    const row = addMsg('ai', data.reply || '(đã dựng hình)', meta);
    if (live) live.row.replaceWith(row); // bản cuối (KaTeX, chữ đậm) thay ĐÚNG chỗ bóng đang hiện dần: không nhảy, không trùng
    if (data.suggest) suggestSim(row.querySelector('.msg'), data.suggest);
  } catch (err) {
    thinking.remove();
    live?.row.remove();
    addMsg('ai err', `⚠ ${err.message}`);
    setMood('sad', 1800);
  } finally {
    clearTimeout(slow);
    send.disabled = false;
  }
}

// ======================= Ảnh gửi kèm trong khung chat =======================
// Giáo viên chụp đề rồi dán / kéo thả / bấm kẹp giấy ngay trong khung chat. Model trò chuyện không nhìn được ảnh, nên ảnh
// được model nhìn ảnh đọc thành chữ (như ảnh chèn vào bảng) rồi gửi kèm câu hỏi; nội dung giữ cho cả cuộc trò chuyện.
const chatSeen = []; // nội dung các ảnh đã gửi trong cuộc trò chuyện này
let chatPending = []; // ảnh đang chờ gửi: { id, url, text, job }
const attachBox = $('#chat-attach');
function renderChatAttach() {
  attachBox.textContent = '';
  attachBox.hidden = !chatPending.length;
  for (const im of chatPending) {
    const cell = Object.assign(document.createElement('span'), { className: 'attach-thumb' });
    cell.append(Object.assign(document.createElement('img'), { src: im.url, alt: 'Ảnh gửi kèm' }));
    const x = Object.assign(document.createElement('button'), { type: 'button', textContent: '×', title: 'Bỏ ảnh này' });
    x.setAttribute('aria-label', 'Bỏ ảnh này');
    x.addEventListener('click', () => { chatPending = chatPending.filter((q) => q !== im); renderChatAttach(); });
    cell.append(x);
    attachBox.append(cell);
  }
}
async function attachChatImages(fileList) {
  const files = [...fileList].filter((f) => f.type.startsWith('image/'));
  if (!files.length) { toast('Mình chỉ nhận được ảnh thôi ạ (PNG, JPG, WebP…)', { error: true }); return; }
  for (const f of files) {
    if (chatPending.length >= 3) { toast('Mỗi lần mình xem tối đa 3 ảnh thôi ạ'); break; }
    let r;
    try { r = await fileToImage(f); } catch { toast(`⚠ Mình không mở được ảnh ${f.name || 'này'}`, { error: true }); continue; }
    const im = { id: uid('ci'), url: r.url, text: '' };
    const el = Object.assign(new Image(), { src: r.url });
    // Đọc ngay khi đính kèm (trong lúc thầy cô gõ câu hỏi) để bấm gửi là có nội dung.
    im.job = BOARD.ai_enabled ? ocrElement(el, r.w, r.h).then((t) => { im.text = t; }).catch((err) => console.warn('Không đọc được ảnh gửi kèm', err)) : Promise.resolve();
    chatPending.push(im);
  }
  renderChatAttach();
  $('#chat-input').focus();
}
$('#btn-attach').addEventListener('click', () => $('#chat-file').click());
$('#chat-file').addEventListener('change', (e) => {
  if (e.target.files.length) attachChatImages(e.target.files);
  e.target.value = '';
});
$('#chat-input').addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
  if (!files.length) return; // dán chữ: để trình duyệt xử lý như thường
  e.preventDefault();
  attachChatImages(files);
});
assistant.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.stopPropagation(); assistant.classList.add('drop-on'); } });
assistant.addEventListener('dragleave', (e) => { if (!assistant.contains(e.relatedTarget)) assistant.classList.remove('drop-on'); });
assistant.addEventListener('drop', (e) => {
  assistant.classList.remove('drop-on');
  if (!e.dataTransfer?.files.length) return;
  e.preventDefault(); e.stopPropagation();
  attachChatImages(e.dataTransfer.files);
});

// Thầy Bút gợi ý một thí nghiệm minh họa (giáo viên chỉ hỏi kiến thức): nút bấm dưới câu trả lời, bấm mới dựng.
function suggestSim(msgEl, req) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sim-suggest';
  b.innerHTML = `<span class="sug-ico"><svg viewBox="0 0 24 24" aria-hidden="true">${SUG_ICONS.lab}</svg></span>`;
  b.append(Object.assign(document.createElement('span'), { textContent: `Dựng thí nghiệm: ${req.title}` }));
  b.addEventListener('click', () => {
    b.disabled = true;
    b.lastChild.textContent = `Đang dựng: ${req.title}`;
    startSim({ ...req, edit: false });
  }, { once: true });
  msgEl.appendChild(b);
  chatLog.scrollTop = chatLog.scrollHeight;
}

// ======================= Giải bài: phân tích đi lên + lời giải kiểu vở =======================
// Chuyển từ HinhHocTHCS (tác giả cho phép): khối giaibaijs — thẻ kết quả, vẽ cây (treeHtml), dàn ý, chế độ tự lập.
// Bật bằng gợi ý "Giải bài" hoặc nút cây trên ô nhập: câu gửi đi (gõ hoặc dán ảnh đề) gọi /api/ai/solve thay vì trò chuyện.
let solveMode = false;
function setSolveMode(on) {
  solveMode = on;
  $('#solve-bar').hidden = !on;
  $('#btn-solve').classList.toggle('on', on);
  $('#btn-solve').setAttribute('aria-pressed', on);
  chatInput.placeholder = on ? 'Gõ hoặc dán ảnh đề bài cần giải (để trống = bài đang có trên bảng)…'
    : 'Hỏi, mô tả hình cần dựng hoặc dán ảnh đề bài…';
  if (on) { toggleAssistant(true); if (!scopeData) { renderScope(); loadScopeData(); } }
  chatInput.focus();
}

const svEl = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const mathIn = (node) => window.renderMathInElement?.(node, {
  delimiters: [{ left: '$$', right: '$$', display: false }, { left: '$', right: '$', display: false }], throwOnError: false,
});

// Sơ đồ cây HTML/CSS: gốc ở trên, các điều kiện đủ ở dưới, mũi tên ⇑ (đọc từ dưới lên), căn cứ chữ nhỏ cạnh nút;
// các nút cùng suy ra từ một điều giống hệt nhau thì điều đó vẽ một lần ở dưới, nối chung (groupKids).
function treeView(tree) {
  const col = (...kids) => { const c = svEl('div', 'st-col'); c.append(...kids.flat().filter(Boolean)); return c; };
  const arrow = () => svEl('div', 'st-a', '⇑');
  const seg = (i, n) => (n < 2 ? null : svEl('div', `st-seg${i === 0 ? ' first' : ''}${i === n - 1 ? ' last' : ''}`));
  const txt = (n) => {
    // Ô gộp nhiều lá (sơ đồ trên bảng, compactTree): mỗi ý một dòng trong cùng một ô.
    const t = n.items ? svEl('div', 'st-t st-items') : svEl('div', 'st-t', n.t);
    if (n.items) t.append(...n.items.map((s) => svEl('div', '', s)));
    t.dataset.t = n.t; // bản gốc (LaTeX) để sơ đồ trên bảng xuất được ra PNG/PDF
    if (n.why && n.why !== 'gt') { t.append(' ', svEl('span', 'st-why', `(${n.why})`)); t.dataset.why = n.why; }
    return t;
  };
  const node = (n) => col(txt(n), kids(n.from));
  function kids(from) {
    if (!from.length) return [];
    const groups = groupKids(from);
    const total = groups.reduce((s, g) => s + g.nodes.length, 0);
    if (total === 1) return [arrow(), node(groups[0].nodes[0])];
    const row = svEl('div', 'st-row');
    let i = 0;
    for (const g of groups) {
      if (g.nodes.length === 1) { row.append(col(seg(i++, total), arrow(), node(g.nodes[0]))); continue; }
      const inner = svEl('div', 'st-row stretch');
      g.nodes.forEach((c, j) => {
        const bottom = svEl('div', 'st-b');
        bottom.append(...[arrow(), seg(j, g.nodes.length)].filter(Boolean));
        inner.append(col(seg(i++, total), arrow(), txt(c), bottom));
      });
      row.append(col(inner, arrow(), node(g.shared)));
    }
    return [arrow(), row];
  }
  const root = svEl('div', 'st-root');
  root.append(node(tree));
  return root;
}
// Cây rộng hơn khung chat thì thu nhỏ cho vừa (không nhỏ hơn 50%), vẫn cuộn ngang được.
function fitTree(box) {
  const t = box.firstElementChild;
  if (!t) return;
  t.style.zoom = '';
  const k = Math.min(1, (box.clientWidth - 8) / Math.max(1, t.scrollWidth));
  if (k < 1) t.style.zoom = Math.max(0.5, k).toFixed(3);
}
function treeBox(tree) {
  const box = svEl('div', 'sv-tree');
  box.append(treeView(tree));
  return box;
}
function showTree(box, tree) {
  box.replaceChildren(treeView(tree));
  mathIn(box);
  fitTree(box);
}

function placeLines(lines, what, extra = null) {
  if (!lines.length) return;
  writeSolution(lines, { below: true, extra });
  toast(`✓ Mình đã ${what} lên bảng rồi ạ`);
}
// Lời giải một ý: dòng đầu "a) Chứng minh …" in đậm làm tiêu đề.
const placeSolution = (p) => placeLines(solutionLines(p), 'viết lời giải', p.name || p.goal ? { head: 1 } : null);
// Sơ đồ một ý: vẽ dạng cây gọn (lá cùng cha gộp một ô), chữ nhỏ hơn lời giải; o.lines là bản chữ dự phòng.
const placeTree = (p) => placeLines(treeLines(p), 'đặt sơ đồ', { tree: structuredClone(p.tree), title: treeTitle(p), size: isNotebook() ? 20 : 22 });
// Ô dàn ý: phím Tab thụt vào 2 dấu cách (Shift+Tab lùi ra) thay vì nhảy sang ô khác.
function outlineArea(value) {
  const ta = svEl('textarea', 'sv-outline');
  ta.spellcheck = false;
  ta.value = value;
  ta.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const { selectionStart: a, value: v } = ta;
    const ls = v.lastIndexOf('\n', a - 1) + 1;
    if (e.shiftKey) {
      const cut = v.startsWith('  ', ls) ? 2 : v.startsWith(' ', ls) ? 1 : 0;
      ta.value = v.slice(0, ls) + v.slice(ls + cut);
      ta.selectionStart = ta.selectionEnd = Math.max(ls, a - cut);
    } else {
      ta.value = `${v.slice(0, ls)}  ${v.slice(ls)}`;
      ta.selectionStart = ta.selectionEnd = a + 2;
    }
    ta.dispatchEvent(new Event('input'));
  });
  return ta;
}
const actBtn = (text, fn) => { const b = svEl('button', 'sv-btn', text); b.type = 'button'; b.addEventListener('click', fn); return b; };

// Thẻ kết quả trong khung chat: GT–KL, rồi từng ý a), b)… gồm sơ đồ, lời giải và các nút đưa lên bảng.
function solveCard(r, data) {
  const row = addMsg('ai solve', '');
  const card = row.querySelector('.msg');
  card.textContent = '';
  card.append(svEl('div', 'sv-title', 'Phân tích đi lên & lời giải'));
  if (data.demo) card.append(svEl('div', 'sv-demo', 'Ví dụ mẫu: Thầy Bút chưa được bật AI nên chưa giải được đề thật.'));
  if (r.gt.length || r.kl.length) {
    const gk = svEl('div', 'sv-gk');
    gk.append(svEl('b', '', 'GT'), svEl('div', '', ''), svEl('b', 'sv-k1', 'KL'), svEl('div', 'sv-k1', ''));
    gk.children[1].append(...r.gt.flatMap((x, i) => (i ? [svEl('br'), x] : [x])));
    gk.children[3].append(...r.kl.flatMap((x, i) => (i ? [svEl('br'), x] : [x])));
    card.append(gk);
  }
  const boxes = [];
  r.parts.forEach((p) => {
    const sec = svEl('section', 'sv-part');
    const head = [p.name, p.goal].filter(Boolean).join(' ');
    if (head) sec.append(svEl('div', 'sv-goal', head));
    if (p.warning) sec.append(svEl('div', 'sv-warn', `⚠ ${p.warning}`));
    else if (p.note) sec.append(svEl('div', 'sv-note', p.note));
    sec.append(svEl('div', 'sv-sec', 'Sơ đồ phân tích đi lên'));
    const box = treeBox(p.tree);
    boxes.push(box);
    sec.append(box);
    // Sửa sơ đồ bằng dàn ý: mỗi dòng một nút, thụt 2 dấu cách = điều kiện của dòng trên, căn cứ sau dấu |.
    const edit = svEl('div', 'sv-edit');
    edit.hidden = true;
    const ta = outlineArea(toOutline(p.tree));
    edit.append(svEl('div', 'sv-hint', 'Mỗi dòng một mệnh đề; thụt vào 2 dấu cách = điều kiện để suy ra dòng trên; sau dấu | là căn cứ (c.g.c, gt…).'), ta,
      actBtn('Áp dụng', () => {
        const t = fromOutline(ta.value);
        if (!t) { toast('Sơ đồ đang trống ạ', { error: true }); return; }
        p.tree = t;
        showTree(box, t);
        edit.hidden = true;
      }));
    if (p.solution.length) {
      sec.append(svEl('div', 'sv-sec', 'Lời giải'));
      const sol = svEl('div', 'sv-sol');
      for (const l of p.solution) sol.append(svEl('div', '', l));
      sec.append(sol);
    }
    const acts = svEl('div', 'sv-acts');
    if (p.solution.length) acts.append(actBtn('Viết lời giải lên bảng', () => placeSolution(p)));
    acts.append(actBtn('Đặt sơ đồ lên bảng', () => placeTree(p)),
      actBtn('Sửa sơ đồ', () => { edit.hidden = !edit.hidden; if (!edit.hidden) { ta.value = toOutline(p.tree); ta.focus(); } }));
    sec.append(acts, edit);
    card.append(sec);
  });
  const took = data.latency_ms ? `Trả lời trong ${(data.latency_ms / 1000).toFixed(1).replace('.', ',')} giây` : '';
  const sc = data.scope?.grade ? `phạm vi lớp ${data.scope.grade}${data.scope.upto ? ` đến ${data.scope.upto.split('.')[0]}` : ''}`
    + (data.scope.retried ? (data.scope.violations ? ', đã nhắc AI giải lại nhưng vẫn còn chỗ vượt' : ', đã nhắc AI giải lại cho đúng phạm vi') : '') : '';
  card.append(svEl('span', 'meta', [took, sc, 'thầy cô kiểm tra lại trước khi dùng nhé'].filter(Boolean).join(', ')));
  mathIn(card);
  boxes.forEach(fitTree);
  chatLog.scrollTop = chatLog.scrollHeight;
  return row;
}

// Tự lập sơ đồ (không cần AI): gõ dàn ý → xem trước cây → đặt lên bảng.
function manualSolveCard() {
  toggleAssistant(true);
  const row = addMsg('ai solve', '');
  const card = row.querySelector('.msg');
  card.textContent = '';
  const part = { name: '', goal: guessGoal(chatInput.value), tree: null, solution: [] };
  const ta = outlineArea(outlineTemplate(part.goal));
  const box = svEl('div', 'sv-tree');
  const refresh = () => { part.tree = fromOutline(ta.value); if (part.tree) showTree(box, part.tree); else box.replaceChildren(svEl('i', 'sv-hint', 'Sơ đồ đang trống')); };
  let timer = 0;
  ta.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(refresh, 300); });
  const acts = svEl('div', 'sv-acts');
  acts.append(actBtn('Đặt sơ đồ lên bảng', () => {
    refresh();
    if (part.tree) placeTree(part); else toast('Sơ đồ đang trống ạ', { error: true });
  }));
  card.append(svEl('div', 'sv-title', 'Tự lập sơ đồ phân tích đi lên'),
    svEl('div', 'sv-hint', 'Mỗi dòng một mệnh đề; dòng đầu là điều cần chứng minh; thụt vào 2 dấu cách = điều kiện để suy ra dòng trên; sau dấu | là căn cứ (c.g.c, gt…). Công thức viết trong $…$.'),
    ta, svEl('div', 'sv-sec', 'Xem trước'), box, acts);
  refresh();
  ta.focus();
  ta.setSelectionRange(0, ta.value.indexOf('\n'));
  chatLog.scrollTop = chatLog.scrollHeight;
}

async function solveAsk(message, images = []) {
  if (!BOARD.ai_enabled) return; // bản model tự train: không có LLM để trò chuyện / giải bài
  const send = $('#chat-form .send');
  if (send.disabled) return;
  message = message.trim();
  toggleAssistant(true);
  addMsg('user', `Giải bài: ${message || (images.length ? '(đề trong ảnh)' : 'bài đang có trên bảng')}`, null, images);
  const thinking = addMsg('ai thinking', '');
  const status = (t) => { const s = thinking.querySelector('small'); if (s) s.textContent = t; chatLog.scrollTop = chatLog.scrollHeight; };
  const slow = setTimeout(() => status('Mình đang phân tích ngược từ kết luận về giả thiết, thầy cô đợi khoảng một phút nhé…'), 6000);
  setMood('thinking');
  send.disabled = true;
  try {
    const texts = [], raw = [];
    if (images.length) {
      status('Thầy Bút đang đọc đề trong ảnh…');
      await Promise.race([Promise.all(images.map((im) => im.job)), new Promise((ok) => setTimeout(ok, 30000))]);
      for (const im of images) if (im.text) texts.push(im.text.slice(0, 3000)); else raw.push(im.url);
    }
    const text = [message, ...texts.map((t, i) => `Đề bài trong ảnh${texts.length > 1 ? ` ${i + 1}` : ''} (máy đọc từ ảnh):\n${t}`)].filter(Boolean).join('\n\n');
    const payload = { message: text.slice(0, 4000), images: BOARD.ai_enabled ? raw : [], ...solveScope() };
    if (message.length < 40 && !images.length) {
      // "Giải bài trên bảng": đề là ảnh chụp đề / chữ viết tay đang có trên bảng
      status('Thầy Bút đang đọc đề trên bảng…');
      await Promise.all([readBoardImages(), readBoardInk()]);
      payload.context = boardContext().slice(0, 6000);
    }
    status('Thầy Bút đang phân tích đi lên…');
    // NV-8: xin chạy nền — máy chủ trả mã việc ngay, mình hỏi lại mỗi ~3 s (không vướng mốc 100 s của Cloudflare nên
    // DeepSeek được suy luận). Máy chủ cũ / chế độ mock / hết chỗ chạy nền vẫn trả kết quả luôn như trước.
    const first = await api('/api/ai/solve', { ...payload, background: true });
    let data = first;
    if (first?.job) {
      clearTimeout(slow);
      const ctl = new AbortController();
      solveJobCtl = ctl;
      const stop = actBtn('Hủy', () => ctl.abort());
      stop.classList.add('sv-cancel');
      thinking.querySelector('.msg')?.append(stop);
      status(progressText(0));
      try {
        data = await waitSolveJob(first, { get: apiPoll, signal: ctl.signal, onTick: (s) => status(progressText(s)) });
      } finally {
        if (solveJobCtl === ctl) solveJobCtl = null;
      }
    }
    thinking.remove();
    const r = normResult(data);
    solveCard(r, data);
    const brief = r.parts.map((p) => `${[p.name, p.goal].filter(Boolean).join(' ')}: ${p.solution.join(' ')}`).join('\n');
    history.push({ role: 'user', content: `Giải bài (phân tích đi lên): ${message || r.de || '(đề trong ảnh)'}`.slice(0, 2000) },
      { role: 'assistant', content: `Mình đã lập sơ đồ phân tích đi lên và lời giải.\n${brief}`.slice(0, 2000) });
    setMood('happy', 1600);
  } catch (err) {
    thinking.remove();
    if (err.cancelled) { addMsg('ai', `${err.message}. Thầy cô gửi lại đề khi cần nhé.`); setMood(''); } // NV-8: Hủy / đóng khung chat
    else { addMsg('ai err', `⚠ ${err.message}`); setMood('sad', 1800); }
  } finally {
    clearTimeout(slow);
    send.disabled = false;
  }
}
// ---- Phạm vi kiến thức: lớp, "đã học đến" bài nào (SGK Kết nối tri thức), chip "Cấm dùng thêm" — nhớ ở localStorage.
// Chuyển từ HinhHocTHCS (tác giả cho phép): giaibaijs — chọn lớp / học đến / chip cấm (uptoOpts, chips, savePref).
// Danh sách bài nằm ở máy chủ (ai/pham_vi.py, một nguồn dữ liệu), lấy một lần qua /api/ai/pham_vi.
const SCOPE_KEY = 'bangve.solve';
// { grade, upto: {lớp: tên bài}, ban: {lớp: [kiến thức cấm thêm]} } — mỗi lớp nhớ riêng bài đã học và danh sách cấm.
const scopePref = { grade: null, upto: {}, ban: {} };
try {
  const saved = JSON.parse(localStorage.getItem(SCOPE_KEY) || '{}') || {};
  if ([6, 7, 8, 9].includes(saved.grade)) scopePref.grade = saved.grade;
  for (const g of [6, 7, 8, 9]) {
    if (typeof saved.upto?.[g] === 'string') scopePref.upto[g] = saved.upto[g];
    if (Array.isArray(saved.ban?.[g])) scopePref.ban[g] = saved.ban[g].filter((x) => typeof x === 'string' && x.trim()).slice(0, 12);
  }
} catch { /* dữ liệu cũ hỏng: dùng mặc định */ }
const saveScope = () => { try { localStorage.setItem(SCOPE_KEY, JSON.stringify(scopePref)); } catch { /* bỏ qua */ } };
const bansOf = (g) => (scopePref.ban[g] ||= []);
let scopeData = null, scopeLoading = null, scopeFailed = false, banOpen = false;
function loadScopeData() {
  scopeFailed = false;
  scopeLoading ||= fetch('/api/ai/pham_vi').then((r) => { if (!r.ok) throw new Error(`lỗi ${r.status}`); return r.json(); })
    .then((d) => { scopeData = d; })
    .catch(() => { scopeLoading = null; scopeFailed = true; })
    .finally(() => renderScope());
  return scopeLoading;
}
// Gửi kèm /api/ai/solve và /api/ai/chat: chưa chọn lớp thì không gửi gì (chat giữ nguyên như cũ).
function solveScope() {
  const g = scopePref.grade;
  if (![6, 7, 8, 9].includes(g)) return {};
  return { grade: g, upto: scopePref.upto[g] || '', extra: bansOf(g).slice(0, 12) };
}
function renderScope() {
  const box = $('#solve-scope');
  box.textContent = '';
  if (!scopeData) {
    if (scopeFailed) box.append(actBtn('Chưa tải được danh sách bài – bấm để thử lại', () => { renderScope(); loadScopeData(); }));
    else box.append(svEl('span', 'sv-hint', 'Đang tải danh sách bài…'));
    return;
  }
  const g = scopePref.grade;
  const row = svEl('div', 'sb-row');
  const lop = svEl('select', 'sb-sel sb-lop');
  lop.title = 'Lớp của học sinh: lời giải chỉ dùng kiến thức đã học';
  lop.append(new Option('Mọi lớp', ''), ...[6, 7, 8, 9].map((n) => new Option(`Lớp ${n}`, String(n))));
  lop.value = g ? String(g) : '';
  lop.addEventListener('change', () => { scopePref.grade = Number(lop.value) || null; saveScope(); renderScope(); });
  row.append(lop);
  if (g) {
    const upto = svEl('select', 'sb-sel sb-upto');
    upto.title = 'Đã học đến bài nào (bài sau và lớp trên bị cấm dùng)';
    upto.append(new Option(`Đã học hết lớp ${g}`, ''), ...(scopeData.bai[g] || []).map((b) => new Option(`Đến hết ${b}`, b)));
    upto.value = scopePref.upto[g] || '';
    if (upto.value !== (scopePref.upto[g] || '')) upto.value = '';
    upto.addEventListener('change', () => { scopePref.upto[g] = upto.value; saveScope(); });
    const n = bansOf(g).length;
    const ban = svEl('button', `sb-btn sb-ban${n ? ' on' : ''}`, n ? `Cấm thêm (${n})` : 'Cấm thêm');
    ban.type = 'button';
    ban.title = 'Cấm dùng thêm một số kiến thức (dù đã học)';
    ban.addEventListener('click', () => { banOpen = !banOpen; renderScope(); });
    row.append(upto, ban);
  }
  box.append(row);
  if (g && banOpen) {
    const list = bansOf(g);
    const on = new Set(list.map((x) => x.toLowerCase()));
    const chips = svEl('div', 'sb-chips');
    for (const c of scopeData.chips[g] || []) {
      const b = svEl('button', `sb-chip${on.has(c.toLowerCase()) ? ' on' : ''}`, c);
      b.type = 'button';
      b.setAttribute('aria-pressed', on.has(c.toLowerCase()));
      b.addEventListener('click', () => {
        const k = list.findIndex((y) => y.toLowerCase() === c.toLowerCase());
        if (k >= 0) list.splice(k, 1); else if (list.length < 12) list.push(c);
        saveScope(); renderScope();
      });
      chips.append(b);
    }
    const chipSet = new Set((scopeData.chips[g] || []).map((c) => c.toLowerCase()));
    const typed = svEl('input', 'sb-typed');
    typed.placeholder = 'Gõ thêm, cách nhau dấu phẩy (vd: tam giác đồng dạng)';
    typed.value = list.filter((x) => !chipSet.has(x.toLowerCase())).join(', ');
    typed.addEventListener('change', () => {
      const mine = typed.value.split(/[,;\n]/).map((x) => x.trim().slice(0, 60)).filter(Boolean);
      scopePref.ban[g] = [...list.filter((x) => chipSet.has(x.toLowerCase())), ...mine].slice(0, 12);
      saveScope(); renderScope();
    });
    box.append(chips, typed);
  }
}

$('#btn-solve').addEventListener('click', () => setSolveMode(!solveMode));
$('#btn-solve-off').addEventListener('click', () => setSolveMode(false));
$('#btn-solve-manual').addEventListener('click', () => manualSolveCard());
window.addEventListener('resize', () => { if (assistantOpen()) chatLog.querySelectorAll('.sv-tree').forEach(fitTree); });

// Ô nhập tự cao theo nội dung (tối đa ~6 dòng).
const chatInput = $('#chat-input');
function fitInput() { chatInput.style.height = 'auto'; chatInput.style.height = `${Math.min(chatInput.scrollHeight, 150)}px`; }
chatInput.addEventListener('input', fitInput);
$('#chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($('#chat-form .send').disabled) return; // đang chờ câu trả lời trước: giữ nguyên chữ và ảnh đang soạn
  const v = chatInput.value, imgs = chatPending;
  chatInput.value = '';
  chatPending = [];
  renderChatAttach();
  fitInput();
  if (solveMode) solveAsk(v, imgs); else ask(v, false, imgs);
});
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#chat-form').requestSubmit(); }
});
const SUG_ICONS = {
  lab: '<path d="M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/><path d="M7.5 15h9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  build: '<path d="M12 3 3 8l9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  graph: '<path d="M4 4v16h16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M6 15c2-7 4-7 6-2s4 5 7-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  explain: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  tree: '<rect x="8.5" y="3" width="7" height="4.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="2.5" y="16.5" width="7" height="4.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="14.5" y="16.5" width="7" height="4.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 15V8M6 16.5V12h12v4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  ask: '<path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M10 9a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2M12 13.6v.1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
};
// Gợi ý theo môn — mỗi gợi ý là một tờ giấy ghim lên bảng (màu theo môn). lib: thẻ thí nghiệm luôn mở bài viết sẵn đã kiểm
// (ai/sim_lib) — Thầy Bút vẫn trả lời bằng AI nhưng thí nghiệm không phụ thuộc lần AI viết mã.
const SUG_GROUPS = {
  toan: { name: 'Toán', items: [
    { icon: 'build', title: 'Hình chóp', text: 'Cho hình chóp S.ABCD đáy là hình vuông, SA ⊥ đáy' },
    { icon: 'graph', title: 'Đồ thị', text: 'Vẽ đồ thị y = A sin x + B' },
    { icon: 'build', title: 'Tam giác vuông', text: 'Cho tam giác ABC vuông tại A, đường cao AH' },
    { icon: 'ask', title: 'Thể tích', text: 'Tính thể tích hình chóp tứ giác đều có cạnh đáy 4 cm, chiều cao 6 cm' },
  ] },
  ly: { name: 'Lý', items: [
    { icon: 'lab', lib: 'con_lac_don', title: 'Con lắc đơn', text: 'Mô phỏng con lắc đơn, cho chỉnh chiều dài dây, góc thả và g; hiện chu kì và đồ thị li độ' },
    { icon: 'lab', lib: 'khuc_xa', title: 'Khúc xạ', text: 'Mô phỏng tia sáng đi từ không khí vào nước, chỉnh góc tới, hiện góc khúc xạ và phản xạ toàn phần' },
    { icon: 'lab', lib: 'mach_dien', title: 'Mạch điện', text: 'Mô phỏng mạch hai điện trở mắc nối tiếp hoặc song song, chỉnh U, R₁, R₂, hiện ampe kế và vôn kế' },
    { icon: 'lab', lib: 'nem_xien', title: 'Ném xiên', text: 'Mô phỏng chuyển động ném xiên, chỉnh vận tốc đầu và góc ném, hiện tầm xa và độ cao cực đại' },
  ] },
  hoa: { name: 'Hóa', items: [
    { icon: 'lab', lib: 'toc_do_phan_ung', title: 'Tốc độ phản ứng', text: 'Mô phỏng tốc độ phản ứng kẽm với HCl, chỉnh nhiệt độ, nồng độ và dạng kẽm viên/bột, hiện đồ thị thể tích khí' },
    { icon: 'lab', lib: 'bao_toan_khoi_luong', title: 'Bảo toàn khối lượng', text: 'Mô phỏng định luật bảo toàn khối lượng: đổ BaCl₂ vào Na₂SO₄ trên cân, hiện kết tủa và số chỉ của cân' },
    { icon: 'lab', lib: 'trung_hoa_quy_tim', title: 'pH & chỉ thị', text: 'Mô phỏng nhỏ NaOH vào HCl có quỳ tím, chỉnh thể tích NaOH, hiện màu quỳ và pH' },
    { icon: 'lab', lib: 'pha_dung_dich', title: 'Pha dung dịch', text: 'Mô phỏng pha dung dịch muối ăn, chỉnh khối lượng muối và thể tích nước, hiện C% và CM' },
  ] },
  hoi: { name: 'Hỏi đáp', items: [
    { icon: 'explain', title: 'Giải thích', text: 'Giải thích hình đang có trên bảng' },
    { icon: 'explain', title: 'Cách giảng', text: 'Gợi ý cách giảng định lí Pythagore cho học sinh lớp 8 thật dễ hiểu' },
    { icon: 'ask', title: 'Ra đề', text: 'Ra 3 câu hỏi trắc nghiệm về hình chóp tam giác đều, hình chóp tứ giác đều (Toán 8), có đáp án' },
    { icon: 'ask', title: 'Chữa bài', text: 'Giải chi tiết: tính thể tích hình chóp S.ABCD đáy vuông cạnh a, SA ⊥ đáy, SA = a√2' },
    // Không gửi câu hỏi: bật chế độ Giải bài để thầy cô gõ / dán ảnh đề.
    { icon: 'tree', title: 'Giải bài (phân tích đi lên)', text: 'Gõ hoặc dán ảnh đề hình học: sơ đồ phân tích đi lên + lời giải kiểu vở', action: 'solve' },
  ] },
};
let sugTab = 'toan';
try { if (SUG_GROUPS[localStorage.getItem('bangve.sugTab')]) sugTab = localStorage.getItem('bangve.sugTab'); } catch { /* bỏ qua */ }
function renderSuggestions() {
  const tabs = $('#sug-tabs'), box = $('#suggestions');
  tabs.textContent = '';
  for (const [id, g] of Object.entries(SUG_GROUPS)) {
    const t = Object.assign(document.createElement('button'), { type: 'button', className: `sug-tab t-${id}${id === sugTab ? ' on' : ''}`, textContent: g.name });
    t.setAttribute('role', 'tab');
    t.setAttribute('aria-selected', id === sugTab);
    t.addEventListener('click', () => {
      sugTab = id;
      try { localStorage.setItem('bangve.sugTab', id); } catch { /* bỏ qua */ }
      renderSuggestions();
    });
    tabs.appendChild(t);
  }
  box.textContent = '';
  box.className = `suggestions s-${sugTab}`;
  SUG_GROUPS[sugTab].items.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sug note';
    b.style.setProperty('--tilt', `${[-1.6, 1.2, 1, -1.3][i % 4]}deg`);
    b.style.animationDelay = `${i * 0.05}s`;
    b.innerHTML = `<i class="pin" aria-hidden="true"></i><span class="sug-ico"><svg viewBox="0 0 24 24" aria-hidden="true">${SUG_ICONS[s.icon]}</svg></span>`;
    const body = document.createElement('span');
    body.className = 'sug-body';
    body.append(Object.assign(document.createElement('b'), { textContent: s.title }), Object.assign(document.createElement('small'), { textContent: s.text }));
    b.appendChild(body);
    if (s.action === 'solve') b.classList.add('wide');
    b.addEventListener('click', () => (s.action === 'solve' ? setSolveMode(true) : ask(s.text, false, [], s.lib ? { lib: s.lib, title: s.title } : {})));
    box.appendChild(b);
  });
}
renderSuggestions();

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SR) {
  const mic = $('#btn-mic');
  mic.hidden = false;
  let rec = null;
  mic.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    rec = new SR();
    rec.lang = 'vi-VN';
    rec.interimResults = true;
    rec.continuous = true; // đọc đề dài có ngắt hơi: nghe tiếp tới khi im lặng ~2 giây hoặc bấm micro lần nữa
    rec.maxAlternatives = 4;
    let silence = null;
    rec.onresult = (e) => {
      // Mỗi đoạn: chọn phương án có nhiều từ Toán hơn, rồi đổi tên điểm đọc theo âm ("ét a bê xê đê") thành ký hiệu.
      const text = [...e.results].map((r) => (r.isFinal ? normalizeSpeech(pickAlternative([...r])) : r[0].transcript)).join(' ');
      chatInput.value = text.replace(/\s+/g, ' ').trim();
      fitInput();
      clearTimeout(silence);
      silence = setTimeout(() => rec?.stop(), 2200);
    };
    rec.onend = () => {
      clearTimeout(silence);
      mic.classList.remove('listening'); rec = null;
      const v = chatInput.value.trim();
      if (v) { chatInput.value = ''; fitInput(); if (solveMode) solveAsk(normalizeSpeech(v)); else ask(normalizeSpeech(v), true); }
    };
    rec.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Mình chưa nghe được, thầy cô kiểm tra micro giúp mình nhé'); };
    mic.classList.add('listening');
    rec.start();
  });
}

// ======================= Ẩn / hiện, nhóm (visibility.js) — Prompt 18 =======================
// Chuyển từ HinhHocTHCS (tác giả cho phép): ý tưởng khối `hideobj` (ẩn kiểu GeoGebra, đối tượng ẩn vẫn tham gia dựng hình,
// bấm vào nét mờ để hiện lại) và `grpw` (nhóm). Viết lại cho canvas: dữ liệu `o.userHidden`, `step.userHidden`,
// `step.userHiddenEdges`, `o.group`; mọi thay đổi qua mutate() (Hoàn tác được, tự lưu).
const GHOST_INK = '#868e96';
let hiddenEl = null;
const textBtn = (t, title, fn) => Object.assign(iconBtn(t, title, fn), { className: 'icon-btn text-btn' });

// Nút Ẩn / Nhóm / Bỏ nhóm: thêm vào thanh nổi có sẵn của hình đang chọn (host), không có thì tạo thanh nhỏ.
function hideGroupBar(host) {
  if (app.tool !== 'select' || rep || run || tfPick || hideView) return;
  if (app.selection.length > 1) {
    const objs = app.selection.map(itemById).filter(Boolean); // NV-3: cả khối 3D / thí nghiệm
    if (objs.length < 2) return;
    const b = bbox(objs.flatMap((o) => { const q = itemBox(o); return [{ x: q.minX, y: q.minY }, { x: q.maxX, y: q.maxY }]; }));
    const bar = floatbar(b.minX + b.w / 2, b.maxY + 14, [b]);
    const ids = objs.map((o) => o.id);
    const st = groupState(allItems(), ids);
    bar.append(Object.assign(document.createElement('span'), {
      className: 'title', textContent: st === 'one' ? `Nhóm ${objs.length} hình` : `${objs.length} hình` }));
    if (st !== 'one') bar.append(textBtn('Nhóm', 'Nhóm các hình đang chọn: chạm một hình bất kì là chọn và kéo được cả nhóm', () => groupSel(ids)));
    if (st !== 'none') bar.append(textBtn('Bỏ nhóm', 'Tách nhóm ra để chọn, kéo từng hình riêng', () => ungroupSel(ids)));
    bar.append(textBtn('Ẩn', 'Ẩn các hình đang chọn (vẫn tham gia dựng hình). Hiện lại bằng nút ở góc dưới bên phải', () => hideObjects(ids)));
    bar.append(textBtn('Lưu hình', 'Lưu vào Hình của tôi để dùng lại (menu Chèn hình → Hình của tôi)', () => saveMine(ids)));
    return;
  }
  const o = byId(app.selected);
  if (!o || o.userHidden || markSel) return;
  const bar = host || (() => { const b = objBox(o); return floatbar(b.minX + b.w / 2, b.maxY + 14, [b]); })();
  if (figSel && figSel.id === o.id) {
    bar.append(textBtn('Ẩn', 'Ẩn các điểm / đường đang chọn — vẫn tham gia dựng hình (hình phụ thuộc không đổi)', () => hideFigItems(o)));
  } else {
    bar.append(textBtn('Ẩn', 'Ẩn hình này (vẫn tham gia dựng hình). Hiện lại bằng nút ở góc dưới bên phải', () => hideObjects([o.id])));
    bar.append(textBtn('Lưu hình', 'Lưu vào Hình của tôi để dùng lại (menu Chèn hình → Hình của tôi)', () => saveMine([o.id])));
  }
}

const HIDE_TIP = 'Bấm "Hiện … đối tượng ẩn" ở góc dưới bên phải để hiện lại';
function hideObjects(ids) {
  const objs = ids.map(itemById).filter((o) => o && !o.userHidden);
  if (!objs.length) return;
  mutate(() => {
    for (const o of objs) o.userHidden = true;
    app.selected = null; app.selection = []; figSel = null; markSel = null;
  });
  toast(`Đã ẩn ${objs.length} hình — vẫn tham gia dựng hình. ${HIDE_TIP}`);
}

// ======================= NV-3 (R4): khối 3D và thí nghiệm cũng Ẩn / Nhóm / Lưu hình, khoanh vùng gom được =======================
// Thẻ (app.solids, app.sims) dùng chung trường `userHidden`, `group` với hình phẳng; các hàm của visibility.js chạy trên
// allItems(). Thẻ ẩn: class `user-hidden` (không hiện); chế độ "Hiện đối tượng ẩn": class `card-ghost` (mờ, chạm để hiện lại).
function allItems() { return [...app.objects, ...app.solids, ...app.sims]; }
function cardById(id) { return app.solids.find((c) => c.id === id) || app.sims.find((c) => c.id === id) || null; }
function itemById(id) { return byId(id) || cardById(id); }
function cardEntry(id) { return solidViews.get(id) || simViews.get(id) || null; }
function itemBox(it) {
  if (cardById(it.id) !== it) return objBox(it);
  return { minX: it.x, minY: it.y, maxX: it.x + it.w, maxY: it.y + it.h, w: it.w, h: it.h };
}
function hiddenTotal() { return hiddenCount(allItems()); }
function placeCard(c) {
  const e = cardEntry(c.id);
  if (!e) return;
  Object.assign(e.el.style, { left: `${c.x}px`, top: `${c.y}px` });
  e.tools?.fit();
}
// Dời một thẻ (gesture kéo nhóm trên bảng).
function moveCard(c, d) { c.x += d.x; c.y += d.y; placeCard(c); }
// Kéo thẻ bằng ⠿: các thành viên khác cùng nhóm đi theo.
function moveCardGroup(s, dx, dy) {
  if (!s.group || (!dx && !dy)) return;
  for (const it of allItems()) {
    if (it === s || it.group !== s.group || it.userHidden) continue;
    if (cardById(it.id) === it) moveCard(it, { x: dx, y: dy }); else translate(it, { x: dx, y: dy });
  }
  draw();
}
// Chạm vào thẻ: chọn thẻ (thẻ trong nhóm → chọn cả nhóm). Trả true nếu đã vẽ lại (renderOverlays gắn class).
function selectCard(s) {
  const grp = s.group && !s.userHidden ? groupIds(allItems(), s) : [];
  if (grp.length > 1) {
    if (!app.selected && grp.length === app.selection.length && grp.every((id) => app.selection.includes(id))) return false;
    app.selected = null; app.selection = grp;
  } else {
    if (app.selected === s.id && !app.selection.length && cardEntry(s.id)?.el.classList.contains('selected')) { cardBarButtons(); return false; }
    app.selected = s.id; app.selection = [];
  }
  figSel = null; markSel = null;
  draw(); renderOverlays();
  return true;
}
function cardClasses(c, el = cardEntry(c.id)?.el) {
  if (!el) return;
  el.classList.toggle('selected', app.selected === c.id);
  // nằm trong vùng chọn nhiều hình: chỉ viền (thanh riêng của thẻ ẩn đi, không đè thanh "N hình · Nhóm · Ẩn · Lưu hình")
  el.classList.toggle('in-selection', app.selection.includes(c.id));
  el.classList.toggle('user-hidden', !!c.userHidden && !hideView);
  el.classList.toggle('card-ghost', !!c.userHidden && hideView);
}
// Chế độ "Hiện đối tượng ẩn": chạm thẻ mờ → hiện lại (một bước Hoàn tác).
function cardRevealTap(c, e) {
  if (!c.userHidden || !hideView) return false;
  e.preventDefault(); e.stopPropagation();
  mutate(() => { delete c.userHidden; });
  if (!hiddenTotal()) setHideView(false);
  return true;
}
// Nút Ẩn / Lưu hình trên thanh của khối 3D (hoặc đầu thẻ thí nghiệm) đang được chọn một mình.
function cardBarButtons() {
  const ok = !(app.tool !== 'select' || rep || run || tfPick || hideView || app.selection.length);
  const c = ok ? cardById(app.selected) : null, e = c && !c.userHidden ? cardEntry(c.id) : null;
  // Giữ nguyên nút đang có của đúng thẻ này (dựng lại giữa lúc bấm thì cú bấm bị mất)
  for (const v of [...solidViews.values(), ...simViews.values()]) {
    if (v !== e) v.el.querySelectorAll('.hg-card').forEach((b) => b.remove());
  }
  const host = e && (e.bar || e.head);
  if (!host || host.querySelector('.hg-card')) return;
  const close = [...host.children].find((b) => b.matches?.('.icon-btn[title^="Xóa"]')) || null;
  for (const b of [
    textBtn('Ẩn', 'Ẩn khối / thí nghiệm này. Hiện lại bằng nút ở góc dưới bên phải', () => hideObjects([c.id])),
    textBtn('Lưu hình', 'Lưu vào Hình của tôi để dùng lại (menu Chèn hình → Hình của tôi)', () => saveMine([c.id])),
  ]) { b.classList.add('hg-card'); host.insertBefore(b, close); }
}
function hideFigItems(o) {
  const items = (figSel?.items || []).slice();
  // Thử trên bản sao trước: không có gì để ẩn thì không tạo bước hoàn tác (mutate xóa danh sách Làm lại).
  if (!hideInFigure(JSON.parse(JSON.stringify(o.steps)), items)) return;
  let n = 0;
  mutate(() => { n = hideInFigure(o.steps, items); figSel = null; });
  toast(`Đã ẩn ${n} phần tử — vẫn tham gia dựng hình. ${HIDE_TIP}`);
}
function groupSel(ids) {
  mutate(() => { makeGroup(allItems(), ids, uid('g')); pruneGroups(allItems()); }); // NV-3: nhóm được cả khối 3D / thí nghiệm
  toast(`Đã nhóm ${ids.length} hình — chạm một hình bất kì trong nhóm là chọn và kéo được cả nhóm`);
}
function ungroupSel(ids) {
  mutate(() => { ungroup(allItems(), ids); });
  toast('Đã bỏ nhóm — giờ chạm từng hình để chọn riêng');
}

// Nét của một phần tử hình dựng (đoạn, cung, đường tròn) — dùng để vẽ mờ phần tử ẩn.
function tracePrim(pr) {
  if (pr.seg) { ctx.moveTo(pr.seg[0].x, pr.seg[0].y); ctx.lineTo(pr.seg[1].x, pr.seg[1].y); }
  else if (pr.arc) ctx.arc(pr.circle.c.x, pr.circle.c.y, pr.circle.r, pr.arc[0], pr.arc[1]);
  else { ctx.moveTo(pr.circle.c.x + pr.circle.r, pr.circle.c.y); ctx.arc(pr.circle.c.x, pr.circle.c.y, pr.circle.r, 0, Math.PI * 2); }
}
// Chế độ "Hiện N đối tượng ẩn": đối tượng ẩn vẽ mờ, phần tử ẩn trong hình dựng vẽ nét đứt xám (gọi khi vẽ lớp đệm).
function drawHiddenGhosts() {
  ctx.save();
  ctx.globalAlpha = 0.3;
  ghostPass = true;
  try { for (const o of app.objects) if (o.userHidden) drawObject(o); } finally { ghostPass = false; }
  ctx.restore();
  for (const o of app.objects) {
    if (o.type !== 'figure' || o.userHidden) continue;
    const G = figureLayout(o).ghosts;
    if (!G || (!G.prims.length && !G.points.length)) continue;
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = GHOST_INK; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.setLineDash([6, 5]);
    for (const pr of G.prims) { ctx.beginPath(); tracePrim(pr); ctx.stroke(); }
    ctx.setLineDash([2, 2]);
    ctx.lineWidth = 1.4;
    for (const pt of G.points) {
      ctx.fillStyle = isDarkPaper() ? '#2b3a36' : '#fff';
      ctx.beginPath(); ctx.arc(pt.at.x, pt.at.y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (pt.label) drawLabel(pt.label, { x: pt.at.x + 13, y: pt.at.y - 13 }, null, true, GHOST_INK);
    }
    ctx.restore();
  }
}
// Đối tượng / phần tử ẩn dưới ngón tay: điểm ẩn trước (dễ chạm), rồi nét ẩn trong hình dựng, rồi cả đối tượng ẩn.
function hiddenHit(p) {
  let best = null;
  for (const f of app.objects) {
    if (f.type !== 'figure' || f.userHidden) continue;
    const G = figureLayout(f).ghosts;
    if (!G) continue;
    for (const pt of G.points) {
      const d = dist(pt.at, p) - 6; // điểm ưu tiên hơn nét đi qua nó
      if (d < TOUCH_R && (!best || d < best.d)) best = { d, fig: f, step: pt.owner };
    }
    for (const pr of G.prims) {
      const d = primDistance(p, pr);
      if (d < TOUCH_R && (!best || d < best.d)) best = { d, fig: f, step: pr.owner, pair: pr.ref?.pair || null };
    }
  }
  if (best) return best;
  const o = hitTest(p, { hidden: true });
  return o ? { obj: o } : null;
}
function revealTap(p) {
  const h = hiddenHit(p);
  if (!h) { toast('Chạm vào hình mờ để hiện lại — hoặc bấm "Hiện tất cả"'); return; }
  if (h.obj) mutate(() => { delete h.obj.userHidden; });
  else if (showInFigure(JSON.parse(JSON.stringify(h.step)), h.pair)) mutate(() => { showInFigure(h.step, h.pair); }); // thử bản sao trước
  if (!hiddenTotal()) setHideView(false);
}
function setHideView(on) {
  hideView = !!on && hiddenTotal() > 0; // NV-3: tính cả khối 3D / thí nghiệm đang ẩn
  if (hideView) { app.selected = null; app.selection = []; figSel = null; markSel = null; }
  draw();
  renderOverlays();
}
// Nút góc dưới bên phải: "Hiện N đối tượng ẩn" → chế độ hiện mờ (chạm từng cái để hiện lại, "Hiện tất cả", "Xong").
function hiddenChip() {
  // Đang phát lại từng bước / cho điểm chạy: không mời hiện đối tượng ẩn (hiện lại sẽ sửa hình đang phát lại) — lỗi S1-9.
  const n = rep || run ? 0 : hiddenTotal();
  if (!n && hideView) { hideView = false; draw(); }
  if (!hiddenEl) {
    hiddenEl = Object.assign(document.createElement('div'), { className: 'hidden-chip chrome' });
    hiddenEl.setAttribute('role', 'toolbar');
    hiddenEl.setAttribute('aria-label', 'Đối tượng ẩn');
    stage.appendChild(hiddenEl);
  }
  hiddenEl.hidden = !n;
  hiddenEl.classList.toggle('above-pager', !$('#pager')?.hidden);
  hiddenEl.classList.toggle('on', hideView);
  const key = `${n}|${hideView}`;
  if (hiddenEl.dataset.key === key) return;
  hiddenEl.dataset.key = key;
  hiddenEl.textContent = '';
  if (!n) return;
  const btn = (text, title, fn, cls = '') => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: cls, title, textContent: text });
    b.addEventListener('click', fn);
    return b;
  };
  if (!hideView) {
    hiddenEl.append(btn(`Hiện ${n} đối tượng ẩn`, 'Hiện mờ các đối tượng đang ẩn — chạm vào từng cái để hiện lại', () => setHideView(true)));
    return;
  }
  hiddenEl.append(
    Object.assign(document.createElement('span'), { className: 'hc-tip', textContent: `${n} đối tượng ẩn — chạm hình mờ để hiện lại` }),
    btn('Hiện tất cả', 'Hiện lại mọi đối tượng đang ẩn', () => {
      let k = 0;
      mutate(() => { k = showAll(allItems()); });
      setHideView(false);
      toast(`Đã hiện lại ${k} đối tượng`);
    }),
    btn('Xong', 'Thôi hiện đối tượng ẩn', () => setHideView(false), 'primary'),
  );
}

// ======================= Hình của tôi (mylib.js, mylibui.js) — Prompt 19 =======================
// Chuyển từ HinhHocTHCS (tác giả cho phép): ý tưởng "Thư viện của tôi" (dòng 4404–4471). Hình lưu ở localStorage của
// trình duyệt (bảng không cần đăng nhập), toạ độ đã dời về gốc; ảnh nhỏ và bóng mờ vẽ bằng chính drawObject của bảng.
const MY_PAD = 14; // lề quanh hình khi lưu (để nhãn, kí hiệu sát mép không bị cắt)
let myTmp = 0;
const myTmpId = () => `mylib~${myTmp++}`; // id tạm (ảnh nhỏ, bóng mờ): lặp lại được nên bộ nhớ đệm hình dựng không phình

// Vẽ một danh sách đối tượng (không thuộc bảng) lên ctx g — như renderBoardImage nhưng cho bản sao tạm.
// light: vẽ như trên nền sáng (ảnh nhỏ trong thư viện) dù bảng đang dùng nền bảng đen/xanh.
function paintObjects(g, objs, light = false) {
  const saved = { objects: app.objects, selected: app.selected, selection: app.selection, paper: app.paper };
  const marks = [figSel, markSel];
  const screen = ctx;
  Object.assign(app, { objects: objs, selected: null, selection: [] });
  if (light) app.paper = 'grid';
  figSel = null; markSel = null;
  ctx = g;
  try {
    for (const o of objs) if (o.type === 'image') drawObject(o);
    for (const o of objs) if (o.type === 'plot' || o.type === 'chart') drawObject(o);
    for (const o of objs) if (o.type !== 'plot' && o.type !== 'image' && o.type !== 'chart') drawObject(o);
    for (const o of objs) {
      if (prettyOf(o) === 'math' && !o.userHidden) drawPrettyText({ ...o, read: { ...o.read, text: o.read.text || o.read.latex } }, g);
      if (o.type === 'text' && !o.userHidden) drawTextCanvas(g, o);
    }
  } finally {
    ctx = screen;
    Object.assign(app, saved);
    [figSel, markSel] = marks;
  }
}
function registerAssets(item) {
  for (const [k, v] of Object.entries(item.assets || {})) if (!imageData.has(k)) imageData.set(k, v);
}

// "Lưu hình": đặt tên → đóng gói (bỏ liên kết ra ngoài vùng chọn) → localStorage; đầy thì báo.
async function saveMine(ids) {
  const objs = app.objects.filter((o) => ids.includes(o.id) && !o.userHidden);
  const cards = [...app.solids, ...app.sims].filter((c) => ids.includes(c.id) && !c.userHidden); // NV-3
  if (!objs.length && !cards.length) return;
  const name = await askName(suggestName());
  if (!name) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const o of [...objs, ...cards]) {
    const b = itemBox(o);
    minX = Math.min(minX, b.minX); minY = Math.min(minY, b.minY); maxX = Math.max(maxX, b.maxX); maxY = Math.max(maxY, b.maxY);
  }
  const box = { minX: minX - MY_PAD, minY: minY - MY_PAD, w: maxX - minX + 2 * MY_PAD, h: maxY - minY + 2 * MY_PAD };
  const assets = Object.fromEntries(objs.filter((o) => o.type === 'image' && imageData.has(o.asset)).map((o) => [o.asset, imageData.get(o.asset)]));
  const packed = packItem(objs, box, {
    assets,
    freeEnd: (s, w) => { const p = resolveEnd(s, w); return { x: p.x, y: p.y, label: segLabel(s, w) }; },
    cards, htmlOf: (c) => simHtml.get(c.id) || '',
  });
  const item = { id: uid('m'), name, at: Date.now(), ...packed };
  if (addMyItem(item, toast)) toast(`Đã lưu "${name}" vào Hình của tôi — mở lại: Chèn hình → Hình của tôi`);
}

// Ảnh nhỏ cho thư viện: vẽ bản tạm của hình vào canvas 340×220 (hiển thị 170×110).
function myThumb(item) {
  registerAssets(item);
  myTmp = 0;
  const objs = instantiate(item, 0, 0, myTmpId);
  const c = document.createElement('canvas');
  c.width = 340; c.height = 220;
  const g = c.getContext('2d');
  const k = Math.min((c.width - 12) / item.w, (c.height - 12) / item.h, 2);
  g.setTransform(k, 0, 0, k, (c.width - item.w * k) / 2, (c.height - item.h * k) / 2);
  paintObjects(g, objs, true);
  paintCardBoxes(g, item.cards, 1 / k);
  return c.toDataURL('image/png');
}
// NV-3: khối 3D / thí nghiệm trong "Hình của tôi" vẽ thành khung có tên (ảnh nhỏ, bóng mờ khi đặt).
function paintCardBoxes(g, cards, px = 1) {
  for (const c of cards || []) {
    g.save();
    g.strokeStyle = '#4c8dff'; g.lineWidth = 2 * px; g.setLineDash([8 * px, 6 * px]);
    g.fillStyle = 'rgba(76,141,255,.08)';
    g.beginPath(); g.roundRect(c.x, c.y, c.w, c.h, 10 * px); g.fill(); g.stroke();
    g.fillStyle = '#1f3a8a';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const t = (c.state ? solidTitle(c.state.kind, c.state.labels) || 'Khối 3D' : `Thí nghiệm: ${c.title || ''}`).slice(0, 40);
    let fs = 15 * px;
    g.font = `600 ${fs}px Inter, system-ui, sans-serif`;
    const tw = g.measureText(t).width;
    if (tw > c.w * 0.9) { fs *= (c.w * 0.9) / tw; g.font = `600 ${fs}px Inter, system-ui, sans-serif`; }
    g.fillText(t, c.x + c.w / 2, c.y + c.h / 2);
    g.restore();
  }
}

function openMyLibrary() {
  closePopover();
  openMyLib({ thumb: myThumb, onPick: startMyPlace, toast });
}
function startMyPlace(item) {
  if (hideView) setHideView(false); // các chế độ chạm khác đang bật thì tắt (không thì cú chạm không đặt được hình)
  if (tfPick) tfPickStop(true);
  registerAssets(item);
  myTmp = 0;
  let objs = null;
  try { objs = instantiate(item, 0, 0, myTmpId); } catch (err) { console.warn('Hình hỏng:', err); }
  if (!objs?.length && !item.cards?.length) { toast('Hình này bị hỏng, không đặt được', { error: true }); return; }
  myPlace = { item, objs: objs || [], at: null, down: false };
  app.selected = null; app.selection = []; figSel = null; markSel = null;
  renderOverlays();
  showPlaceBar(item.name, cancelMyPlace);
  draw();
}
function cancelMyPlace() {
  myPlace = null;
  hidePlaceBar();
  draw();
}
function drawMyGhost() {
  const { item, objs, at } = myPlace;
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.translate(at.x - item.w / 2, at.y - item.h / 2);
  try { paintObjects(ctx, objs); paintCardBoxes(ctx, item.cards); } catch (err) {
    // Hình hỏng (tệp nhập bị sửa tay…): thôi đặt, không để bảng lỗi vẽ mỗi khung.
    console.warn('Không vẽ được hình:', err);
    myPlace = null;
    hidePlaceBar();
    toast('Hình này bị hỏng, không đặt được', { error: true });
  }
  ctx.restore();
}
// Nhấc tay: đặt hình (id mới, nhóm mới) sao cho tâm hình ở chỗ chạm. MỘT mutate.
function finishMyPlace() {
  const { item, at } = myPlace;
  cancelMyPlace();
  if (!at) return;
  const { objects: objs, cards } = instantiateAll(item, Math.round(at.x - item.w / 2), Math.round(at.y - item.h / 2), uid);
  if (!objs.length && !cards.length) return;
  registerAssets(item);
  setTool('select');
  mutate(() => {
    app.objects.push(...objs);
    // NV-3: khối 3D / thí nghiệm đã lưu cùng hình
    for (const c of cards) {
      if (typeof c.html === 'string' && c.html) simHtml.set(c.id, cleanSimHtml(c.html));
      delete c.html;
      (c.state ? app.solids : app.sims).push(c);
    }
    if (cards.length) syncCards();
    const all = [...objs, ...cards].map((o) => o.id);
    if (all.length === 1) { app.selected = all[0]; app.selection = []; }
    else { app.selected = null; app.selection = all; }
  });
  toast(`Đã đặt "${item.name}" — kéo để dời, Ctrl+Z để bỏ`);
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (myPlace) cancelMyPlace();
  else if (hideView) setHideView(false); // Esc: thôi "Hiện đối tượng ẩn"
});

// ======================= Khởi động =======================
const OLD_INK = { '#1f2937': CHALK[0], '#1c7ed6': CHALK[3], '#e03131': CHALK[2], '#2f9e44': CHALK[4] };
function migrate(scene) {
  if (scene.version === 2) return scene;
  const objects = (scene.objects || []).map((o) => ({ ...o, color: OLD_INK[o.color] || o.color }));
  const solids = [];
  for (const c of scene.cards || []) {
    if (c.type === 'solid') solids.push({ id: c.id, kind: c.state.kind, x: c.x, y: c.y, w: c.w, h: c.h, state: c.state, alternatives: c.alternatives });
    if (c.type === 'graph') {
      objects.unshift({
        id: c.id, type: 'plot', x: c.x, y: c.y, w: c.w, h: c.h, params: {},
        view: { cx: c.state.cx || 0, cy: c.state.cy || 0, ppu: c.state.ppu || 34 },
        curves: (c.state.exprs || []).map((src, i) => ({ src, color: CURVE_COLORS[i % CURVE_COLORS.length] })),
      });
    }
  }
  return { version: 2, objects, solids };
}

function load() {
  const scene = migrate(BOARD.scene || {});
  app.objects = scene.objects || [];
  for (const [k, v] of Object.entries(scene.assets || {})) if (typeof v === 'string' && v.startsWith('data:image/')) imageData.set(k, v);
  app.solids = scene.solids || [];
  app.sims = (Array.isArray(scene.sims) ? scene.sims : []).map(({ html, ...m }) => { if (html) simHtml.set(m.id, cleanSimHtml(html)); return m; });
  app.strokes = BOARD.strokes || [];
  try { app.scrollY = Number(localStorage.getItem(`bangve.scroll.${BOARD.id}`)) || 0; } catch { app.scrollY = 0; }
  setPaper(scene.paper || 'grid', false);
  renderPens();
  renderShapeButton();
  setTool('ink', 0);
  $('#btn-autopretty').hidden = !BOARD.ai_enabled;
  setAutoPretty(autoPretty && BOARD.ai_enabled);
  // Google Fonts tách font theo bảng chữ: phải đưa mẫu chữ có dấu thì mới tải phần tiếng Việt.
  document.fonts?.load(prettyFont(32), 'Aa ăâđêôơư ứừữựặẫ').then(() => draw()).catch(() => {});
  resizeCanvas();
  mountAll(app.solids, mountSolid, 'khối 3D');
  mountAll(app.sims, mountSim, 'thí nghiệm');
  $('#ai-status').hidden = !!BOARD.ai_enabled; // chỉ báo khi AI không dùng được
  // Bản model tự train: không có Thầy Bút (LLM) → ẩn nút gọi trợ lý; nhãn trạng thái cho biết AI đang chạy là gì.
  $('#btn-assistant').hidden = !BOARD.ai_enabled;
  if (!BOARD.ai_enabled && BOARD.vision_enabled) {
    $('#ai-status').textContent = 'AI: CNN tự train';
    $('#ai-status').title = 'Khoanh vùng quanh một hình để GeometryCNN (2D/3D) nhận dạng và dựng lại';
    $('#ai-status').classList.remove('ai-off');
  }
  document.querySelectorAll('[data-face]').forEach((el) => { el.innerHTML = FACE_SVG; });
  setSaveState('saved');
  if (CAN_EDIT) rememberThisBoard(); else setupViewOnly(); // S6
}
load();
