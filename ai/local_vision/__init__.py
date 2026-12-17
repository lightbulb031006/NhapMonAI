"""Nhận dạng hình bằng model tự train (GeometryCNN 2D 7 lớp + 3D 6 lớp), thay cho GPT/DeepSeek ở /api/ai/scan.

Luồng:  ảnh vùng khoanh (nét sáng trên nền tối, kích thước bất kỳ)
        → chuẩn hóa về bảng 256×256 nét đen nền trắng (giống dữ liệu train)
        → chọn chế độ 2D / 3D (đếm vùng kín + số mảnh nét)
        → CNN dự đoán Top-3  → Analyzer hình học (notebook 11) tìm đỉnh / tâm / loại đáy
        → JSON đúng schema scan cũ của smart-board (kind = plane | solid).

Model đặt ở thư mục LOCAL_VISION_DIR (mặc định <repo>/models): hai file ZIP xuất từ notebook train, không giải nén.
"""
import io
import threading
import time
import zipfile
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from . import geometry as G

IMAGE_SIZE = 128
CANVAS = 256
FIT = 170          # cạnh dài của hình sau khi chuẩn hóa (≈ 2/3 bảng 256, đo từ validation_preview.png lúc train)
STROKE = 3         # độ dày nét (px trên bảng 256), + làm mờ nhẹ như nét bút canvas
MODEL_FILES = {'2d': 'geometry_cnn_2d_7classes_v1_run.zip', '3d': 'geometry_cnn_3d_v1_run.zip'}
LABELS = {'2d': G.LABELS_2D, '3d': G.LABELS_3D}


class VisionError(ValueError):
    """Không nhận dạng được (ảnh trống, không phải hình, thiếu model...). View trả 422 → trình duyệt tự dùng bộ nhận dạng nét."""


# ---------------------------------------------------------------- model
_lock = threading.Lock()
_models = {}


def _build(num_classes):
    import torch
    from torch import nn

    class GeometryCNN(nn.Module):  # giống hệt lúc train (notebook 04 / 11)
        def __init__(self, n):
            super().__init__()
            layers = []
            for cin, cout in zip([1, 32, 64, 128], [32, 64, 128, 256]):
                layers.extend([nn.Conv2d(cin, cout, 3, padding=1, bias=False), nn.BatchNorm2d(cout),
                               nn.ReLU(inplace=True), nn.MaxPool2d(2, 2)])
            self.features = nn.Sequential(*layers)
            self.gap = nn.AdaptiveAvgPool2d((1, 1))
            self.classifier = nn.Sequential(nn.Flatten(), nn.Linear(256, 128), nn.ReLU(inplace=True),
                                            nn.Dropout(0.3), nn.Linear(128, n))

        def forward(self, x):
            return self.classifier(self.gap(self.features(x)))

    return GeometryCNN(num_classes), torch


def model_dir():
    try:
        from django.conf import settings
        return Path(getattr(settings, 'LOCAL_VISION_DIR'))
    except Exception:  # chạy ngoài Django (test, script)
        return Path(__file__).resolve().parents[2] / 'models'


def available():
    d = model_dir()
    return all((d / f).is_file() for f in MODEL_FILES.values())


def load(mode):
    with _lock:
        if mode in _models:
            return _models[mode]
        path = model_dir() / MODEL_FILES[mode]
        if not path.is_file():
            raise VisionError(f'Thiếu file model {path.name} trong thư mục {path.parent}')
        with zipfile.ZipFile(path) as z:
            names = [n for n in z.namelist() if Path(n).name == 'best_model.pth']
            if len(names) != 1:
                raise VisionError(f'{path.name}: cần đúng một best_model.pth')
            raw = z.read(names[0])
        model, torch = _build(len(LABELS[mode]))
        ck = torch.load(io.BytesIO(raw), map_location='cpu', weights_only=True)
        expected = {k: i for i, k in enumerate(LABELS[mode])}
        if ck['class_mapping'] != expected:
            raise VisionError(f'{mode}: class_mapping không khớp {ck["class_mapping"]}')
        cfg = ck['config']
        if cfg['image_size'] != IMAGE_SIZE or cfg['preprocessing'] != 'grayscale_lanczos_invert_0_1':
            raise VisionError(f'{mode}: cấu hình tiền xử lý không tương thích')
        model.load_state_dict(ck['model_state_dict'], strict=True)
        model.eval()
        torch.set_num_threads(max(1, min(4, torch.get_num_threads())))
        _models[mode] = (model, torch)
        return _models[mode]


def infer(canvas, mode, k=3):
    """canvas: ảnh PIL 256×256 nét đen nền trắng → top-k [{label, score}]. Tiền xử lý y hệt lúc train."""
    model, torch = load(mode)
    a = np.array(canvas.convert('L').resize((IMAGE_SIZE, IMAGE_SIZE), Image.Resampling.LANCZOS), dtype=np.float32)
    x = torch.from_numpy(1 - a / 255.).unsqueeze(0).unsqueeze(0)
    with torch.inference_mode():
        prob = torch.softmax(model(x)[0], dim=0)
    scores, ids = prob.topk(min(k, len(LABELS[mode])))
    return [{'label': LABELS[mode][i], 'score': float(s)} for i, s in zip(ids.tolist(), scores.tolist())]


# ---------------------------------------------------------------- tiền xử lý
def ink_mask(image):
    """Ảnh bất kỳ → mặt nạ nét (255 = nét). Tự nhận nền tối (bảng phấn) hay nền sáng (giấy)."""
    rgba = image.convert('RGBA')
    gray = np.array(Image.alpha_composite(Image.new('RGBA', rgba.size, (0, 0, 0, 255)), rgba).convert('L')) \
        if rgba.getextrema()[3][0] < 255 else np.array(rgba.convert('L'))
    dark_bg = np.median(gray) < 128
    flag = cv2.THRESH_BINARY if dark_bg else cv2.THRESH_BINARY_INV
    _, mask = cv2.threshold(gray, 0, 255, flag + cv2.THRESH_OTSU)
    if np.ptp(gray) < 40:
        raise VisionError('Vùng khoanh không có nét')
    n, cc, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    keep = [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] >= 6]
    return np.isin(cc, keep).astype(np.uint8) * 255


def _thin(mask):
    """Làm mảnh nét về 1 px (Zhang-Suen) để vẽ lại với độ dày chuẩn, bất kể ảnh gốc nét dày hay mỏng."""
    if hasattr(cv2, 'ximgproc'):
        return cv2.ximgproc.thinning(mask)
    img = (mask > 0).astype(np.uint8)
    k = np.ones((3, 3), np.uint8)
    skel = np.zeros_like(img)
    while img.any():  # skeleton hình thái học (đủ tốt khi không có opencv-contrib)
        er = cv2.erode(img, k)
        skel |= img - cv2.dilate(er, k)
        img = er
    return skel * 255


def normalize(image):
    """→ (bảng 256×256 nét đen nền trắng, hàm đổi tọa độ bảng 256 → pixel ảnh gốc, mặt nạ 256)."""
    mask = ink_mask(image)
    ys, xs = np.nonzero(mask)
    if len(xs) < 20 or min(np.ptp(xs), np.ptp(ys)) < 6:
        raise VisionError('Hình trống hoặc quá ít nét')
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    s = FIT / max(x1 - x0, y1 - y0)
    w, h = max(1, round((x1 - x0) * s)), max(1, round((y1 - y0) * s))
    crop = cv2.resize(mask[y0:y1, x0:x1], (w, h), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR)
    crop = (crop > 40).astype(np.uint8) * 255
    ox, oy = (CANVAS - w) // 2, (CANVAS - h) // 2
    big = np.zeros((CANVAS, CANVAS), np.uint8)
    big[oy:oy + h, ox:ox + w] = crop
    big = cv2.dilate(_thin(big), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (STROKE, STROKE)))
    soft = cv2.GaussianBlur(big, (3, 3), 0)  # khử răng cưa như nét bút trên canvas
    canvas = Image.fromarray(255 - soft).convert('RGB')

    def to_src(p):
        return [float((p[0] - ox) / s + x0), float((p[1] - oy) / s + y0)]

    return canvas, to_src, big


MAX_PARTS = 3      # sau khi nối nét đứt mà vẫn còn nhiều mảnh rời → chữ viết, không phải một hình


def choose_mode(mask):
    """2D hay 3D? Hình phẳng đơn = 1 mảnh nét bao 1 vùng kín. Khối 3D có nhiều mặt (nhiều vùng kín).
    Nét đứt (cạnh khuất) được nối lại trước khi đếm mảnh; còn nhiều mảnh rời thì coi là chữ → từ chối."""
    joined = cv2.dilate(mask, np.ones((9, 9), np.uint8))
    n_parts = cv2.connectedComponents(joined, 8)[0] - 1
    closed = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    contours, hier = cv2.findContours(closed, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    holes = 0
    if hier is not None:
        holes = sum(1 for c, hh in zip(contours, hier[0]) if hh[3] >= 0 and cv2.contourArea(c) > 150)
    stats = {'parts': int(n_parts), 'regions': int(holes)}
    if n_parts > MAX_PARTS:
        return None, stats
    return ('2d' if n_parts == 1 and holes <= 1 else '3d'), stats


# ---------------------------------------------------------------- 2D → schema "plane"
QUAD_VARIANT = {'square': 'square', 'rectangle': 'rectangle', 'parallelogram': 'parallelogram', 'trapezoid': 'trapezoid'}


MAX_POLY_ERR = .045   # sai số trung bình nét → cạnh (chia đường chéo bbox); nét tay run vẫn < 0,03
MAX_ROUND_ERR = .12   # sai số tương đối nét → đường tròn/elip


def _plane(canvas, to_src, label):
    """Analyzer kiểm chứng nhãn CNN: dựng hình theo nhãn rồi đo nét vẽ có khớp không. Không khớp → ValueError."""
    r, _, _ = G.analyze_geometry(canvas, label)
    if label in ('circle', 'ellipse'):
        if r['relative_fit_error'] > MAX_ROUND_ERR:
            raise ValueError('nét không khớp đường cong')
        if label == 'ellipse':
            if r['semi_minor'] / r['semi_major'] < .8:
                raise ValueError('bảng vẽ chưa hỗ trợ elip')
            c, rad = r['center'], (r['semi_major'] + r['semi_minor']) / 2
        else:
            c, rad = r['center'], r['radius']
        cs = to_src(c)
        rs = abs(to_src([c[0] + rad, c[1]])[0] - cs[0])
        return {'type': 'circle', 'center': cs, 'radius': rs, 'label': ''}, r
    ang = r['interior_angles_deg']
    if r['relative_fit_error'] > MAX_POLY_ERR or min(ang) < 15 or max(ang) > 150:
        raise ValueError('nét không khớp đa giác')  # vd. tam giác bị ép thành tứ giác → có góc gần 180°
    pts = [to_src(p) for p in r['vertices']]
    sh = {'type': 'polygon', 'points': pts, 'labels': [''] * len(pts)}
    # Kiểu tứ giác chỉ gửi khi CNN và đo hình học đồng ý; khác nhau thì để trình duyệt tự đo góc/cạnh (makePolygon).
    if label in QUAD_VARIANT and r.get('suggested_label') == label:
        sh['variant'] = QUAD_VARIANT[label]
    return sh, r


# ---------------------------------------------------------------- 3D → schema "solid"
def _solid_kind(label, base):
    if label == 'sphere':
        return 'sphere'
    if label == 'cone':
        return 'cone'
    if label == 'cone_frustum':
        return 'frustum'
    if label == 'pyramid_frustum':
        return 'pyramid_frustum'
    if label == 'pyramid':
        return 'tri_pyramid' if base == 'triangle' else 'square_pyramid'
    # prism
    return {'triangle': 'tri_prism', 'square': 'cube'}.get(base, 'box')


def _base_of(canvas, label):
    if label not in G.POLY:
        return 'round', None
    try:
        r, _ = G.analyze_3d(canvas, label)
        return r['base_type'], r.get('structure_margin')
    except (ValueError, RuntimeError):
        return 'square', None


# ---------------------------------------------------------------- điểm vào
def scan(image, mode=None):
    """image: PIL. mode: None (tự chọn) | '2d' | '3d'. Trả dict theo schema scan + khóa 'local' để ghi nhật ký."""
    t0 = time.perf_counter()
    canvas, to_src, mask = normalize(image)
    picked, stats = choose_mode(mask)
    if picked is None:
        raise VisionError(f'Có vẻ là chữ viết, không phải một hình ({stats["parts"]} cụm nét rời)')
    mode = mode if mode in LABELS else picked
    ranked = infer(canvas, mode, k=len(LABELS[mode]))
    info = {'mode': mode, 'auto_mode': picked, 'shape_stats': stats, 'top3': ranked[:3]}
    if mode == '2d':
        tried = []
        for rank, cand in enumerate(ranked):  # CNN xếp hạng, Analyzer kiểm chứng: nhãn nào dựng khớp nét vẽ trước thì lấy
            try:
                sh, r = _plane(canvas, to_src, cand['label'])
            except (ValueError, np.linalg.LinAlgError) as exc:
                tried.append(f'{cand["label"]}: {exc}')
                continue
            info.update(label=cand['label'], cnn_rank=rank + 1, rejected=tried, warnings=r.get('warnings', []),
                        ms=int((time.perf_counter() - t0) * 1000))
            return {'kind': 'plane', 'text': '', 'shapes': [sh], 'local': info}
        raise VisionError('Không dựng được hình phẳng khớp nét vẽ (' + '; '.join(tried[:3]) + ')')
    label, score = ranked[0]['label'], ranked[0]['score']
    if score < MIN_3D_SCORE:
        raise VisionError(f'CNN 3D chưa chắc chắn ({label} {score:.0%})')
    base, margin = _base_of(canvas, label)
    kind = _solid_kind(label, base)
    alts = {'cube': ['box'], 'box': ['cube']}.get(kind, [])  # vuông hay chữ nhật: nhìn phối cảnh rất dễ nhầm
    for cand in ranked[1:3]:
        k = _solid_kind(cand['label'], 'square')
        if k != kind and k not in alts:
            alts.append(k)
    info.update(label=label, base=base, base_margin=margin, ms=int((time.perf_counter() - t0) * 1000))
    return {'kind': 'solid', 'text': '', 'solid': kind, 'labels': [], 'alternatives': alts[:2], 'local': info}


MIN_3D_SCORE = .6
