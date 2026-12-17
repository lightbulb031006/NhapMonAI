// Thư viện khối 3D trong chương trình GDPT 2018, dựng bằng Three.js.
// Cạnh khuất vẽ nét đứt (quy ước SGK), có nhãn đỉnh, nhấn vào mặt để tô màu.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  CURVED, REVOLVABLE, bbox, canUnfold, curvedNet, netPose, netTree, polyModel, revModel, sceneScale, solidDims,
} from './solidmath.js';
import { DEFAULT_LABELS, disposeTree } from './solidinfo.js';

// Tên khối, nhãn mặc định, tên kiểu SGK ở solidinfo.js (không cần Three.js — main.js dùng trước khi nạp module này).
export { DEFAULT_LABELS, SOLID_NAMES, solidTitle } from './solidinfo.js';

const FACE_BASE = 0x74c0fc;
export const FACE_PALETTE = [FACE_BASE, 0xffd43b, 0xff8787, 0x8ce99a, 0xffa94d, 0xb197fc];
// Màu cạnh theo nền bảng: mực tối trên giấy, phấn trắng trên bảng xanh (đặt qua setSolidTheme rồi dựng lại khối).
let edgeColor = 0x273142;
export function setSolidTheme(dark) { edgeColor = dark ? 0xf1f3f5 : 0x273142; }
// Tuỳ chọn hình dạng (đáy chữ nhật, đỉnh nằm trên một đỉnh đáy) truyền cho solidmath.js.
const shapeOpts = (o) => ({ base: o.base, apex_over: o.apex_over, labels: o.labels });

// Trả về { verts, faces } cho khối đa diện. Kích thước theo o.dims (cm, Prompt 15; bảng cũ không có → mặc định),
// đổi sang đơn vị cảnh 3D để khối luôn vừa khung; thứ tự đỉnh/mặt giữ như cũ (màu mặt đã tô vẫn đúng mặt).
function polyhedron(kind, o) {
  const m = polyModel(kind, o.dims, shapeOpts(o));
  if (!m) return null;
  const k = sceneScale(kind, o.dims, shapeOpts(o));
  return { verts: m.verts.map((v) => new THREE.Vector3(v[0] * k, v[1] * k, v[2] * k)), faces: m.faces };
}

function orientFaces(verts, faces) {
  const c = new THREE.Vector3();
  verts.forEach((v) => c.add(v));
  c.divideScalar(verts.length);
  return faces.map((f) => {
    const p = f.map((i) => verts[i]);
    const n = new THREE.Vector3().subVectors(p[1], p[0]).cross(new THREE.Vector3().subVectors(p[2], p[0]));
    const fc = p.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(p.length);
    return n.dot(fc.sub(c)) < 0 ? f.slice().reverse() : f;
  });
}

function faceMaterial(color) {
  return new THREE.MeshLambertMaterial({
    color, transparent: true, opacity: 0.42, side: THREE.FrontSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
}

// Mỗi tập đoạn thẳng vẽ 2 lần: nét liền nơi thấy được, nét đứt nơi bị che.
function edgeLines(positions) {
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const visible = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: edgeColor, transparent: true }));
  const hidden = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({
    color: edgeColor, dashSize: 0.1, gapSize: 0.08, transparent: true, opacity: 0.6,
    depthFunc: THREE.GreaterDepth, depthWrite: false,
  }));
  hidden.computeLineDistances();
  visible.renderOrder = hidden.renderOrder = 2;
  const g = new THREE.Group();
  g.add(visible, hidden);
  return g;
}

// ---------- Khai triển & phép quay (Prompt 15) ----------
const VIEW_DIST = Math.hypot(4.6, 3.4, 7.2);
const DEFAULT_DIR = new THREE.Vector3(4.6, 3.4, 7.2).normalize();
const TOP_DIR = new THREE.Vector3(0, 1, 0.002).normalize();
const NET_FIT = 4.4; // cạnh dài nhất của lưới khi mở hết (đơn vị cảnh) — vừa khung ở góc nhìn mặc định
const NET_MAX3D = 4.8; // cạnh dài nhất của hộp bao khi đang gập/mở dở
const BASE_YELLOW = 0xffd43b;
// Góc bắt đầu quay: hình phẳng đứng chính diện với góc nhìn mặc định (toạ độ kiểu LatheGeometry: (x·sinφ, y, x·cosφ)).
const REV0 = Math.atan2(4.6, 7.2) + Math.PI / 2;
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function netMaterial(color) {
  return new THREE.MeshLambertMaterial({
    color, transparent: true, opacity: 0.72, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
}
// Cạnh của lưới khai triển: đặt toạ độ mỗi khung (không dựng lại), cạnh bị mặt khác che vẫn thành nét đứt.
function dynEdges(nVerts) {
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(nVerts * 3), 3));
  const visible = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: edgeColor, transparent: true }));
  const hidden = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({
    color: edgeColor, dashSize: 0.1, gapSize: 0.08, transparent: true, opacity: 0.6, depthFunc: THREE.GreaterDepth, depthWrite: false,
  }));
  visible.renderOrder = hidden.renderOrder = 2;
  visible.frustumCulled = hidden.frustumCulled = false;
  const group = new THREE.Group();
  group.add(visible, hidden);
  return { group, geo, hidden };
}
// Đường gấp khúc thành ống tròn nhỏ (cạnh màu xanh lá sinh ra mặt xung quanh — nét Line của WebGL chỉ dày 1 px).
class PolyCurve extends THREE.Curve {
  constructor(pts) { super(); this.pts = pts; }
  getPoint(t, target = new THREE.Vector3()) {
    const n = this.pts.length - 1, x = Math.min(n - 1e-9, Math.max(0, t * n)), i = Math.floor(x);
    return target.copy(this.pts[i]).lerp(this.pts[i + 1], x - i);
  }
}
const revAt = (x, y, phi) => new THREE.Vector3(x * Math.sin(phi), y, x * Math.cos(phi));
function plainLine(points, color, opacity = 1, loop = false) {
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const mat = new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity });
  const l = loop ? new THREE.LineLoop(geo, mat) : new THREE.Line(geo, mat);
  l.renderOrder = 3;
  return l;
}

function circlePoints(r, y, n = 96) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
    out.push(r * Math.cos(a), y, r * Math.sin(a), r * Math.cos(b), y, r * Math.sin(b));
  }
  return out;
}

// Điểm / đường giáo viên dựng thêm (trung điểm, nối đoạn…): màu đỏ nổi bật; đoạn bị khối che tự thành nét đứt.
const EXTRA_COLOR = 0xe03131;
function extraLines(positions) {
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const visible = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: EXTRA_COLOR, transparent: true }));
  const hidden = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({
    color: EXTRA_COLOR, dashSize: 0.1, gapSize: 0.08, transparent: true, opacity: 0.7, depthFunc: THREE.GreaterDepth, depthWrite: false,
  }));
  hidden.computeLineDistances();
  visible.renderOrder = hidden.renderOrder = 4;
  const g = new THREE.Group();
  g.add(visible, hidden);
  return g;
}
// Vị trí điểm dựng: trung điểm, điểm chia đoạn theo tỉ số t (từ `from` tới `to`), trọng tâm nhiều điểm, giao điểm hai đường.
function constructPoint(pt, named) {
  const g = (n) => named.get(n);
  if (pt.type === 'midpoint') { const [a, b] = pt.of.map(g); return a && b ? a.clone().add(b).multiplyScalar(0.5) : null; }
  if (pt.type === 'ratio') { const a = g(pt.from), b = g(pt.to); return a && b ? a.clone().lerp(b, pt.t) : null; }
  if (pt.type === 'center') {
    const ps = pt.of.map(g);
    return ps.every(Boolean) ? ps.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / ps.length) : null;
  }
  if (pt.type === 'intersect') {
    const [[a1, b1], [a2, b2]] = pt.of.map((pair) => pair.map(g));
    if (![a1, b1, a2, b2].every(Boolean)) return null;
    const d1 = b1.clone().sub(a1), d2 = b2.clone().sub(a2), r = a1.clone().sub(a2);
    const a = d1.dot(d1), b = d1.dot(d2), c = d2.dot(d2), d = d1.dot(r), e = d2.dot(r), den = a * c - b * b;
    if (Math.abs(den) < 1e-9) return null; // hai đường song song
    const s = (b * e - c * d) / den, u = (a * e - b * d) / den;
    return a1.clone().add(d1.multiplyScalar(s)).add(a2.clone().add(d2.multiplyScalar(u))).multiplyScalar(0.5);
  }
  return null;
}

function makeLabel(text) {
  const el = document.createElement('div');
  el.className = 'lbl3d';
  el.textContent = text;
  return new CSS2DObject(el);
}

export class SolidView {
  constructor(container, state) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    this.camera.position.set(4.6, 3.4, 7.2);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.domElement.className = 'lbl-layer';
    container.append(this.renderer.domElement, this.labelRenderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 20;
    this.controls.zoomSpeed = 0.35;
    this.controls.addEventListener('start', () => { this.camAnim = null; clearTimeout(this.camTimer); }); // người dùng xoay → thôi tự bay camera // chụm 2 ngón trên màn cảm ứng: phóng chậm lại
    // G-04: xoay xong (đợi quán tính dừng) → báo main.js lưu góc nhìn thành MỘT bước Hoàn tác.
    this.onRotate = () => {};
    this.controls.addEventListener('end', () => { clearTimeout(this.camTimer); this.camTimer = setTimeout(() => { if (this.alive) this.onRotate(); }, 450); });
    // Lăn chuột: không nhảy cả nấc như mặc định của OrbitControls mà đặt khoảng cách đích,
    // camera trượt dần tới đó trong vòng lặp vẽ (xem smoothZoom()).
    this.zoomTarget = null;
    this.renderer.domElement.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      const cur = this.zoomTarget ?? this.camera.position.distanceTo(this.controls.target);
      this.zoomTarget = Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, cur * Math.exp(e.deltaY * 0.0012)));
    }, { capture: true, passive: false });
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 3;
    this.rotTimer = setTimeout(() => { this.controls.autoRotate = false; }, 1600);

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    this.light = new THREE.DirectionalLight(0xffffff, 1.6);
    this.scene.add(this.light);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.raycaster = new THREE.Raycaster();
    this.onChange = () => {};
    // Chế độ xem (không lưu vào bảng): 'solid' khối thường, 'net' khai triển (unfold 0–1), 'rev' tạo bằng phép quay (revAngle 0–360°).
    this.mode = 'solid';
    this.unfold = 0;
    this.revAngle = 360;
    this.anim = null; // { key: 'unfold' | 'revAngle', from, to, t0, dur }
    this.camAnim = null;
    this.onAnim = () => {}; // báo giao diện cập nhật thanh trượt khi đang tự chạy

    let down = null;
    this.renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    this.renderer.domElement.addEventListener('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) this.paintAt(e);
      down = null;
    });

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.set(state);
    this.resize();
    this.alive = true;
    const loop = () => {
      if (!this.alive) return;
      this.tick(performance.now());
      this.smoothZoom();
      this.controls.update();
      this.updateSilhouette();
      this.light.position.copy(this.camera.position).add(new THREE.Vector3(2, 4, 1));
      this.renderer.render(this.scene, this.camera);
      this.labelRenderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    loop();
  }

  set(state) {
    const kind = state.kind;
    const def = DEFAULT_LABELS[kind];
    const labels = state.labels && state.labels.length === def.length ? state.labels : def;
    this.state = { showLabels: true, faceColors: {}, ...state, kind, labels };
    // Đổi loại khối (Thầy Bút sửa, hoàn tác…) mà chế độ đang mở không hợp → về khối thường.
    if ((this.mode === 'net' && !canUnfold(kind)) || (this.mode === 'rev' && !REVOLVABLE.includes(kind))) this.mode = 'solid';
    // G-04: góc nhìn đã lưu (vectơ camera − tâm; trường tùy chọn, bảng cũ không có thì giữ cách mở cũ: tự xoay 1,6 s).
    const cam = state.cam;
    if (Array.isArray(cam) && cam.length === 3 && cam.every(Number.isFinite) && Math.hypot(...cam) > 0.5) {
      clearTimeout(this.rotTimer);
      this.controls.autoRotate = false;
      this.camera.position.copy(this.controls.target).add(new THREE.Vector3(...cam));
    }
    this.build();
  }

  /** Góc nhìn hiện tại để lưu: [x, y, z] của camera so với tâm (làm tròn). */
  camState() {
    const o = this.camera.position.clone().sub(this.controls.target);
    return [o.x, o.y, o.z].map((v) => Math.round(v * 1000) / 1000);
  }

  build() {
    disposeTree(this.root); // cả material — trước đây chỉ geometry nên mỗi lần dựng lại rò material (S5)
    this.root.clear();
    this.silhouette = null;
    this.net = null;
    this.rev = null;
    if (this.mode === 'net') { this.buildNet(); return; }
    if (this.mode === 'rev') { this.buildRev(); return; }
    const { kind, labels, faceColors } = this.state;
    const poly = polyhedron(kind, this.state);
    const labelPts = [];
    if (poly) {
      const faces = orientFaces(poly.verts, poly.faces);
      const pos = [];
      const geo = new THREE.BufferGeometry();
      let start = 0;
      faces.forEach((f, fi) => {
        for (let k = 1; k < f.length - 1; k++) {
          for (const i of [f[0], f[k], f[k + 1]]) pos.push(poly.verts[i].x, poly.verts[i].y, poly.verts[i].z);
        }
        const count = (f.length - 2) * 3;
        geo.addGroup(start, count, fi);
        start += count;
      });
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      this.materials = faces.map((_, i) => faceMaterial(faceColors[i] ?? FACE_BASE));
      this.mesh = new THREE.Mesh(geo, this.materials);
      this.mesh.renderOrder = 1;
      this.root.add(this.mesh);
      const seen = new Set(), ep = [];
      for (const f of faces) {
        for (let k = 0; k < f.length; k++) {
          const a = f[k], b = f[(k + 1) % f.length], key = a < b ? `${a}-${b}` : `${b}-${a}`;
          if (seen.has(key)) continue;
          seen.add(key);
          ep.push(...poly.verts[a].toArray(), ...poly.verts[b].toArray());
        }
      }
      this.root.add(edgeLines(ep));

      poly.verts.forEach((v, i) => labelPts.push([labels[i], v]));
    } else {
      this.buildCurved(kind, labels, labelPts);
    }
    const center = new THREE.Vector3();
    this.labels = [];
    for (const [text, p] of labelPts) {
      const lbl = makeLabel(text);
      const dir = p.clone().sub(center);
      const off = dir.lengthSq() > 0.01 ? dir.normalize().multiplyScalar(0.22) : new THREE.Vector3(0.18, -0.18, 0);
      lbl.position.copy(p).add(off);
      lbl.visible = this.state.showLabels;
      this.labels.push(lbl);
      this.root.add(lbl);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), new THREE.MeshBasicMaterial({ color: edgeColor }));
      dot.position.copy(p);
      this.root.add(dot);
    }
    this.buildExtras(labelPts);
  }

  // Điểm và đoạn dựng thêm theo đề (state.points / state.segments).
  buildExtras(labelPts) {
    const named = new Map(labelPts.map(([t, p]) => [t, p]));
    for (const pt of this.state.points || []) {
      const p = constructPoint(pt, named);
      if (!p) continue;
      named.set(pt.name, p);
      const lbl = makeLabel(pt.name);
      lbl.element.classList.add('extra');
      const off = p.lengthSq() > 0.01 ? p.clone().normalize().multiplyScalar(0.22) : new THREE.Vector3(0.18, -0.18, 0);
      lbl.position.copy(p).add(off);
      lbl.visible = this.state.showLabels;
      this.labels.push(lbl);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), new THREE.MeshBasicMaterial({ color: EXTRA_COLOR }));
      dot.position.copy(p);
      this.root.add(lbl, dot);
    }
    const ep = [];
    for (const sg of this.state.segments || []) {
      const a = named.get(sg.from), b = named.get(sg.to);
      if (a && b) ep.push(...a.toArray(), ...b.toArray());
    }
    if (ep.length) this.root.add(extraLines(ep));
  }

  buildCurved(kind, labels, labelPts) {
    const color = this.state.faceColors[0] ?? FACE_BASE;
    this.materials = [faceMaterial(color)];
    let geo;
    const ep = [];
    const dm = solidDims(kind, this.state.dims), k = sceneScale(kind, this.state.dims);
    if (kind === 'sphere') {
      const r = dm.R * k;
      geo = new THREE.SphereGeometry(r, 64, 48);
      ep.push(...circlePoints(r, 0));
      ep.push(0, 0, 0, r, 0, 0);
      labelPts.push([labels[0], new THREE.Vector3(0, 0, 0)]);
      this.silhouette = { type: 'sphere', r };
    } else {
      const h = dm.h * k;
      const rb = (kind === 'frustum' ? dm.R : dm.r) * k;
      const rt = kind === 'cylinder' ? rb : kind === 'cone' ? 0 : dm.r * k;
      geo = new THREE.CylinderGeometry(rt, rb, h, 96, 1, false);
      ep.push(...circlePoints(rb, -h / 2));
      if (rt > 0) ep.push(...circlePoints(rt, h / 2));
      ep.push(0, -h / 2, 0, 0, h / 2, 0); // trục / đường cao
      ep.push(0, -h / 2, 0, rb, -h / 2, 0); // bán kính đáy
      if (kind === 'cone') labelPts.push([labels[0], new THREE.Vector3(0, h / 2, 0)], [labels[1], new THREE.Vector3(0, -h / 2, 0)]);
      else labelPts.push([labels[0], new THREE.Vector3(0, -h / 2, 0)], [labels[1], new THREE.Vector3(0, h / 2, 0)]);
      this.silhouette = { type: 'generators', h, rb, rt };
    }
    this.mesh = new THREE.Mesh(geo, this.materials[0]);
    this.mesh.renderOrder = 1;
    this.root.add(this.mesh, edgeLines(ep));
    // Đường bao (luôn thấy) — cập nhật theo góc nhìn mỗi khung hình.
    const sGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(97 * 3 * 2), 3));
    this.silLine = new THREE.LineSegments(sGeo, new THREE.LineBasicMaterial({ color: edgeColor, depthTest: false, transparent: true }));
    this.silLine.renderOrder = 3;
    this.root.add(this.silLine);
  }

  updateSilhouette() {
    if (!this.silhouette) return;
    const view = this.camera.position.clone().sub(this.controls.target);
    const pos = this.silLine.geometry.attributes.position;
    const s = this.silhouette;
    if (s.type === 'sphere') {
      const n = view.clone().normalize();
      const u = new THREE.Vector3(0, 1, 0).cross(n).normalize();
      if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
      const v = n.clone().cross(u).normalize();
      // Bán kính vành nhìn thấy dưới phối cảnh: r·√(1 − r²/d²)
      const d = view.length();
      const rr = s.r * Math.sqrt(1 - (s.r * s.r) / (d * d));
      const shift = n.clone().multiplyScalar((s.r * s.r) / d);
      for (let i = 0; i < 96; i++) {
        for (const [k, j] of [[0, i], [1, i + 1]]) {
          const a = (j / 96) * Math.PI * 2;
          const p = u.clone().multiplyScalar(rr * Math.cos(a)).add(v.clone().multiplyScalar(rr * Math.sin(a))).add(shift);
          pos.setXYZ(i * 2 + k, p.x, p.y, p.z);
        }
      }
      pos.needsUpdate = true;
      this.silLine.geometry.setDrawRange(0, 192);
    } else {
      const side = new THREE.Vector3(view.z, 0, -view.x).normalize();
      let idx = 0;
      for (const sg of [1, -1]) {
        const b = side.clone().multiplyScalar(sg * s.rb).setY(-s.h / 2);
        const t = side.clone().multiplyScalar(sg * s.rt).setY(s.h / 2);
        pos.setXYZ(idx++, b.x, b.y, b.z);
        pos.setXYZ(idx++, t.x, t.y, t.z);
      }
      pos.needsUpdate = true;
      this.silLine.geometry.setDrawRange(0, 4);
    }
  }

  // ======================= Khai triển, phép quay (Prompt 15) =======================
  // Chuyển chế độ xem: 'solid' | 'net' | 'rev'. Chỉ đổi cách hiện, không đổi dữ liệu bảng.
  setMode(mode) {
    if (mode === 'net' && !canUnfold(this.state.kind)) mode = 'solid';
    if (mode === 'rev' && !REVOLVABLE.includes(this.state.kind)) mode = 'solid';
    if (mode === this.mode) return;
    const wasTop = this.topView;
    this.anim = null;
    this.mode = mode;
    this.unfold = 0;
    this.revAngle = mode === 'rev' ? 0 : 360;
    clearTimeout(this.rotTimer);
    this.controls.autoRotate = false;
    this.build();
    if (wasTop) this.flyTo(DEFAULT_DIR);
  }

  setUnfold(u) {
    this.unfold = Math.max(0, Math.min(1, u));
    this.poseNet();
    // Mở hết → nhìn thẳng từ trên xuống; gập kín lại → về góc nhìn nghiêng mặc định.
    if (this.unfold >= 0.999 && !this.topView) this.flyTo(TOP_DIR);
    else if (this.unfold <= 0.001 && this.topView) this.flyTo(DEFAULT_DIR);
  }

  setRevAngle(deg) {
    this.revAngle = Math.max(0, Math.min(360, deg));
    this.updateRev();
  }

  // Nút tự chạy: khai triển thì mở ↔ gập (theo phía đang gần), phép quay thì quay tới 360°. Bấm lần nữa để dừng.
  play(key) {
    if (this.anim?.key === key) { this.anim = null; return false; }
    const now = performance.now();
    if (key === 'unfold') {
      const to = this.unfold > 0.5 ? 0 : 1;
      this.anim = { key, from: this.unfold, to, t0: now, dur: 300 + 2700 * Math.abs(to - this.unfold) };
    } else {
      const from = this.revAngle >= 359.5 ? 0 : this.revAngle;
      this.anim = { key, from, to: 360, t0: now, dur: 300 + 4700 * ((360 - from) / 360) };
    }
    return true;
  }

  tick(now) {
    const a = this.anim;
    if (a) {
      const t = Math.min(1, (now - a.t0) / a.dur), v = a.from + (a.to - a.from) * easeInOut(t);
      if (t >= 1) this.anim = null;
      if (a.key === 'unfold') this.setUnfold(v); else this.setRevAngle(v);
      this.onAnim(a.key, v, !this.anim);
    }
    const c = this.camAnim;
    if (c) {
      const t = Math.min(1, (now - c.t0) / c.dur), e = easeInOut(t);
      const dist = this.camera.position.distanceTo(this.controls.target);
      const dir = c.d0.clone().lerp(c.d1, e);
      if (dir.lengthSq() < 1e-6) dir.copy(c.d1);
      this.camera.position.copy(this.controls.target).add(dir.normalize().multiplyScalar(dist));
      if (t >= 1) this.camAnim = null;
    }
  }

  flyTo(dir) {
    this.topView = dir === TOP_DIR;
    const d0 = this.camera.position.clone().sub(this.controls.target).normalize();
    this.camAnim = { d0, d1: dir.clone(), t0: performance.now(), dur: 900 };
  }

  // Lưới khai triển: dựng lưới một lần, mỗi lần đổi độ mở chỉ ghi lại toạ độ (kéo thanh trượt mượt).
  buildNet() {
    const { kind, labels, faceColors, dims } = this.state;
    const curved = CURVED.includes(kind);
    const net = { curved, kind, kFold: sceneScale(kind, dims, shapeOpts(this.state)), nu: 64 };
    let flat, nTri, nEdge, marks;
    if (curved) {
      const f = curvedNet(kind, dims, 1, net.nu);
      flat = [...f.rims.flat(), ...f.discs.flatMap((d) => d.rim)];
      net.nDisc = f.discs.length;
      nTri = net.nu * 2 + net.nDisc * net.nu;
      nEdge = net.nu * 2 + 2 + net.nDisc * net.nu;
      marks = [labels[0], labels[1]]; // nón: S ở đỉnh, O ở tâm đáy; trụ / nón cụt: O, O' ở tâm hai đáy
      this.materials = [netMaterial(faceColors[0] ?? FACE_BASE), netMaterial(BASE_YELLOW)];
    } else {
      net.m = polyModel(kind, dims, shapeOpts(this.state));
      net.tree = netTree(net.m.verts, net.m.faces, 0);
      flat = netPose(net.m, net.tree, 1).flat();
      nTri = net.m.faces.reduce((s, fc) => s + fc.length - 2, 0);
      nEdge = net.m.faces.reduce((s, fc) => s + fc.length, 0);
      marks = net.m.faces.flatMap((fc) => fc.map((i) => labels[i]));
      this.materials = net.m.faces.map((_, i) => netMaterial(faceColors[i] ?? FACE_BASE));
    }
    const ext = bbox(flat).size;
    net.kNet = NET_FIT / Math.max(ext[0], ext[2], 1e-6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(nTri * 9), 3));
    if (curved) {
      geo.addGroup(0, net.nu * 6, 0);
      geo.addGroup(net.nu * 6, net.nDisc * net.nu * 3, 1);
    } else {
      let start = 0;
      net.m.faces.forEach((fc, fi) => { const cnt = (fc.length - 2) * 3; geo.addGroup(start, cnt, fi); start += cnt; });
    }
    const mesh = new THREE.Mesh(geo, this.materials);
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    net.geo = geo;
    net.edges = dynEdges(nEdge * 2);
    net.labels = marks.map((name) => {
      const lbl = makeLabel(name);
      lbl.visible = false;
      this.root.add(lbl);
      return lbl;
    });
    this.labels = net.labels;
    this.root.add(mesh, net.edges.group);
    this.mesh = curved ? null : mesh; // tô màu mặt ở lưới đa diện (cùng chỉ số mặt với khối)
    this.net = net;
    this.poseNet();
  }

  poseNet() {
    const net = this.net;
    if (!net) return;
    const u = this.unfold, { kind, dims } = this.state;
    const tris = [], edges = [], marks = []; // marks: [điểm, tâm mặt chứa nó | null]
    if (net.curved) {
      const n = curvedNet(kind, dims, u, net.nu), [r0, r1] = n.rims;
      for (let i = 0; i < net.nu; i++) tris.push(r0[i], r0[i + 1], r1[i + 1], r0[i], r1[i + 1], r1[i]);
      for (const d of n.discs) for (let i = 0; i < net.nu; i++) tris.push(d.c, d.rim[i], d.rim[i + 1]);
      for (let i = 0; i < net.nu; i++) edges.push(r0[i], r0[i + 1], r1[i], r1[i + 1]);
      edges.push(r0[0], r1[0], r0[net.nu], r1[net.nu]);
      for (const d of n.discs) for (let i = 0; i < net.nu; i++) edges.push(d.rim[i], d.rim[i + 1]);
      if (kind === 'cone') marks.push([n.apex, null], [n.discs[0].c, null]);
      else marks.push([n.discs[0].c, null], [n.discs[1].c, null]);
    } else {
      const P = netPose(net.m, net.tree, u);
      P.forEach((f) => {
        for (let i = 1; i < f.length - 1; i++) tris.push(f[0], f[i], f[i + 1]);
        f.forEach((p, i) => edges.push(p, f[(i + 1) % f.length]));
        const c = f.reduce((s, p) => [s[0] + p[0] / f.length, s[1] + p[1] / f.length, s[2] + p[2] / f.length], [0, 0, 0]);
        f.forEach((p) => marks.push([p, c]));
      });
    }
    // Dời tâm hộp bao về gốc, phóng dần từ cỡ khối sang cỡ lưới.
    const bb = bbox(tris);
    const c = [0, 1, 2].map((i) => (bb.min[i] + bb.max[i]) / 2);
    // Giữa chừng (mặt cong đã trải nhưng chưa nằm xuống) hình có thể to hơn cả lúc đầu lẫn lúc cuối → không cho vượt NET_MAX3D.
    const k = Math.min(net.kFold + (net.kNet - net.kFold) * u, NET_MAX3D / Math.max(...bb.size, 1e-6));
    const put = (arr, pts) => pts.forEach((p, i) => { arr[i * 3] = (p[0] - c[0]) * k; arr[i * 3 + 1] = (p[1] - c[1]) * k; arr[i * 3 + 2] = (p[2] - c[2]) * k; });
    put(net.geo.attributes.position.array, tris);
    net.geo.attributes.position.needsUpdate = true;
    net.geo.computeVertexNormals();
    put(net.edges.geo.attributes.position.array, edges);
    net.edges.geo.attributes.position.needsUpdate = true;
    net.edges.hidden.computeLineDistances();
    // Tên đỉnh: cùng tên ở cùng chỗ (các mặt chung đỉnh) chỉ ghi một lần, đẩy ra xa tâm các mặt chứa nó.
    const seen = new Map();
    marks.forEach(([p, fc], i) => {
      const key = `${net.labels[i].element.textContent}@${p.map((v) => Math.round(v * 50)).join(',')}`;
      const g = seen.get(key);
      if (g) { if (fc) g.cs.push(fc); return; }
      seen.set(key, { i, p, cs: fc ? [fc] : [] });
    });
    net.labels.forEach((l) => { l.visible = false; });
    for (const { i, p, cs } of seen.values()) {
      const lbl = net.labels[i];
      const pos = new THREE.Vector3((p[0] - c[0]) * k, (p[1] - c[1]) * k, (p[2] - c[2]) * k);
      let off = new THREE.Vector3(0.18, 0.12, 0.18);
      if (cs.length) {
        const m = cs.reduce((s, q) => s.add(new THREE.Vector3(q[0], q[1], q[2])), new THREE.Vector3()).multiplyScalar(1 / cs.length);
        const d = new THREE.Vector3(p[0] - m.x, p[1] - m.y, p[2] - m.z);
        if (d.lengthSq() > 1e-8) off = d.normalize().multiplyScalar(0.24);
      }
      lbl.position.copy(pos).add(off);
      lbl.visible = this.state.showLabels;
    }
  }

  // Tạo khối tròn bằng phép quay: hình phẳng màu cam quay quanh trục nét đứt, mặt được quét hiện dần.
  buildRev() {
    const { kind, labels, dims } = this.state;
    const k = sceneScale(kind, dims), rm = revModel(kind, dims, labels);
    const rev = { rm, k, dyn: new THREE.Group(), shape: new THREE.Group() };
    const [y0, y1] = rm.axis;
    const axis = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, y0 * k - 0.45, 0), new THREE.Vector3(0, y1 * k + 0.45, 0)]),
      new THREE.LineDashedMaterial({ color: edgeColor, dashSize: 0.14, gapSize: 0.1 }),
    );
    axis.computeLineDistances();
    // Vành mờ: khối sẽ tạo thành khi quay đủ một vòng.
    for (const [x, y] of rm.rims) {
      const pts = Array.from({ length: 96 }, (_, i) => revAt(x * k, y * k, (2 * Math.PI * i) / 96));
      this.root.add(plainLine(pts, 0x8a97b5, 0.4, true));
    }
    // Hình phẳng (cam), viền nâu, cạnh tạo ra mặt xung quanh (xanh lá), tên điểm — quay theo nhóm rev.shape.
    const sh = new THREE.Shape(rm.shape.map(([x, y]) => new THREE.Vector2(x * k, y * k)));
    const face = new THREE.Mesh(new THREE.ShapeGeometry(sh, 24), new THREE.MeshBasicMaterial({
      color: 0xff922b, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false,
    }));
    face.renderOrder = 5;
    const outline = plainLine(rm.shape.map(([x, y]) => new THREE.Vector3(x * k, y * k, 0.002)), 0x7c3a00, 1, true);
    const gen = new THREE.Mesh(
      new THREE.TubeGeometry(new PolyCurve(rm.gen.map(([x, y]) => new THREE.Vector3(x * k, y * k, 0.004))), Math.max(8, rm.gen.length * 2), 0.035, 8, false),
      new THREE.MeshBasicMaterial({ color: 0x2f9e44 }),
    );
    gen.renderOrder = 6;
    rev.shape.add(face, outline, gen);
    this.labels = rm.pts.map((pt) => {
      const lbl = makeLabel(pt.name);
      const onAxis = pt.x === 0;
      lbl.position.set(pt.x * k + (onAxis ? -0.24 : 0.24), pt.y * k + (pt.y > 0 ? 0.1 : pt.y < 0 ? -0.1 : 0), 0);
      lbl.visible = this.state.showLabels;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), new THREE.MeshBasicMaterial({ color: edgeColor }));
      dot.position.set(pt.x * k, pt.y * k, 0);
      rev.shape.add(lbl, dot);
      return lbl;
    });
    this.root.add(axis, rev.dyn, rev.shape);
    this.mesh = null;
    this.rev = rev;
    this.updateRev();
  }

  updateRev() {
    const rev = this.rev;
    if (!rev) return;
    rev.dyn.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => m.dispose?.()); });
    rev.dyn.clear();
    const { rm, k } = rev, phi = (this.revAngle * Math.PI) / 180;
    if (phi > 0.01) {
      const N = Math.max(2, Math.ceil((72 * phi) / (2 * Math.PI)));
      rm.laths.forEach((pts, i) => {
        const geo = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x * k, y * k)), N, REV0, phi);
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
          color: i === 0 ? (this.state.faceColors[0] ?? FACE_BASE) : BASE_YELLOW, side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false,
        }));
        mesh.renderOrder = 1;
        rev.dyn.add(mesh);
      });
      // Vành đã quét (nét đậm) và các vị trí đường sinh mỗi 30° (xanh dương).
      const n = Math.max(4, N);
      for (const [x, y] of rm.rims) {
        rev.dyn.add(plainLine(Array.from({ length: n + 1 }, (_, i) => revAt(x * k, y * k, REV0 + (phi * i) / n)), edgeColor, 1));
      }
      for (let dg = 0; dg <= this.revAngle + 0.01; dg += 30) {
        const psi = REV0 + (dg * Math.PI) / 180;
        rev.dyn.add(plainLine(rm.gen.map(([x, y]) => revAt(x * k, y * k, psi)), 0x3b5bdb, 0.6));
      }
    }
    rev.shape.rotation.y = REV0 + phi - Math.PI / 2;
  }

  paintAt(e) {
    if (!this.mesh || this.anim) return; // phép quay / khai triển khối tròn: không tô mặt
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.mesh)[0];
    if (!hit) return;
    const fi = Array.isArray(this.mesh.material) ? hit.face.materialIndex : 0;
    const cur = this.state.faceColors[fi] ?? FACE_BASE;
    const next = FACE_PALETTE[(FACE_PALETTE.indexOf(cur) + 1) % FACE_PALETTE.length];
    this.state.faceColors = { ...this.state.faceColors, [fi]: next };
    this.materials[fi].color.setHex(next);
    this.onChange();
  }

  toggleLabels() {
    this.state.showLabels = !this.state.showLabels;
    this.labels.forEach((l) => { l.visible = this.state.showLabels; });
    if (this.net) this.poseNet(); // lưới: tên trùng chỗ chỉ hiện một lần
    this.onChange();
  }

  resetView() {
    this.zoomTarget = null;
    this.camAnim = null;
    this.controls.target.set(0, 0, 0);
    if (this.mode === 'net' && this.unfold > 0.99) this.camera.position.set(0, VIEW_DIST, VIEW_DIST * 0.002);
    else this.camera.position.set(4.6, 3.4, 7.2);
  }

  resize() {
    const w = Math.max(this.container.clientWidth, 10), h = Math.max(this.container.clientHeight, 10);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  }

  getState() {
    const { kind, labels, base, apex_over, faceColors, showLabels, points, segments, dims, cam } = this.state;
    return { kind, labels, base, apex_over, faceColors, showLabels, points, segments, dims, ...(cam ? { cam } : {}) };
  }

  // Mỗi khung hình đưa camera đi ~18% quãng còn lại tới khoảng cách đích → zoom trôi mượt.
  smoothZoom() {
    if (this.zoomTarget == null) return;
    const t = this.controls.target;
    const off = this.camera.position.clone().sub(t);
    const d = off.length();
    const next = d + (this.zoomTarget - d) * 0.18;
    this.camera.position.copy(t).add(off.setLength(next));
    if (Math.abs(this.zoomTarget - next) < 0.01) this.zoomTarget = null;
  }

  // Đổi nền bảng: dựng lại hình với màu cạnh mới, giữ nguyên góc nhìn (không tạo renderer mới).
  retheme() { this.build(); }

  dispose() {
    this.alive = false;
    clearTimeout(this.rotTimer);
    clearTimeout(this.camTimer);
    this.resizeObs.disconnect();
    this.controls.dispose();
    disposeTree(this.root);
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // trình duyệt giới hạn ~16 WebGL context sống
  }
}
