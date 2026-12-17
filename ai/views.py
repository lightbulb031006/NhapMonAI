"""API nhận dạng hình bằng model tự train — endpoint duy nhất của app `ai`.

    POST /api/ai/scan   {image: "data:image/png;base64,...", size: [w, h], mode?: "2d" | "3d", board_code?}
      200 → {kind: "plane", shapes: [...]}  hoặc  {kind: "solid", solid, labels, alternatives}  + cnn: {mode, label, top3, base}
      422 → model không nhận ra (chữ viết, nhiều hình ghép, CNN chưa chắc) → trình duyệt tự dùng bộ nhận dạng nét

Toàn bộ phần AI nằm trong ai/local_vision (CNN + Analyzer hình học). File này chỉ: đọc request, giới hạn lượt, gọi model,
kiểm tra kết quả đúng định dạng main.js cần, ghi nhật ký AIRequest (để đánh giá model sau này).
"""
import base64
import io
import json
import logging
import re
import time

from django.conf import settings
from django.core.exceptions import RequestDataTooBig
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from PIL import Image

from boards.models import Board

from . import device, local_vision, ratelimit
from .models import AIRequest

logger = logging.getLogger(__name__)

MODEL_NAME = 'GeometryCNN-v1 (2D 7 lớp + 3D 6 lớp) + Analyzer'
MAX_IMAGE_BYTES = 2 * 1024 * 1024
IMAGE_RE = re.compile(r'^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$')
MAX_COORD = 5000
# Số đỉnh của từng loại khối trên bảng vẽ (main.js cần mảng labels đủ số đỉnh; '' = để bảng vẽ tự đặt tên A, B, C…).
SOLID_VERTS = {'cube': 8, 'box': 8, 'tetrahedron': 4, 'tri_pyramid': 4, 'square_pyramid': 5, 'tri_prism': 6,
               'pyramid_frustum': 8, 'cylinder': 2, 'cone': 2, 'sphere': 1, 'frustum': 2}
QUAD_VARIANTS = {'square', 'rectangle', 'parallelogram', 'trapezoid'}


# ---------------------------------------------------------------- tiện ích (boards/views.py cũng dùng)
def _no_nan(word):
    raise ValueError(f'số không hợp lệ: {word}')


def parse_json_body(request, allow_nan=True):
    """Body JSON → object Python; body lỗi / lồng quá sâu / quá lớn → None (trả 400 thay vì 500).
    allow_nan=False: từ chối NaN / Infinity (dữ liệu sắp ghi vào CSDL)."""
    try:
        return json.loads(request.body) if allow_nan else json.loads(request.body, parse_constant=_no_nan)
    except (ValueError, UnicodeDecodeError, RecursionError, RequestDataTooBig):
        return None


def _client_ip(request):
    """Chạy trên máy (localhost): địa chỉ TCP thật của người gọi."""
    return request.META.get('REMOTE_ADDR') or '?'


def _bump(key, weight=1):
    """Bộ đếm theo phút trong cache (giới hạn lượt); trả số lượt đã dùng trong phút này."""
    return ratelimit.bump(key, weight)


def _bad(msg='Dữ liệu gửi lên không hợp lệ', status=400):
    return JsonResponse({'error': msg}, status=status)


def _board(data):
    """Bảng để gắn dòng nhật ký: chỉ bảng còn sống mà người gọi biết mã."""
    code = data.get('board_code')
    if isinstance(code, str) and 6 <= len(code) <= 16:
        return Board.objects.alive().filter(code=code).first()
    return None


def _log(board, inp, out, ok, latency_ms):
    """Nhật ký mỗi lần nhận dạng (Top-3 của CNN, nhãn chọn, độ trễ) — dữ liệu để đánh giá / train lại model."""
    try:
        AIRequest.objects.create(board=board, input=inp, output=out, model=MODEL_NAME, ok=ok,
                                 latency_ms=max(0, int(latency_ms)), source='local')
    except Exception:  # noqa: BLE001 — ghi log lỗi không được làm hỏng kết quả trả về
        logger.exception('Không ghi được AIRequest')


# ---------------------------------------------------------------- kiểm tra kết quả model
def _point(p):
    if (isinstance(p, (list, tuple)) and len(p) == 2 and all(isinstance(v, (int, float)) for v in p)
            and all(-MAX_COORD < v < MAX_COORD for v in p)):
        return [float(p[0]), float(p[1])]
    raise ValueError(f'tọa độ không hợp lệ: {p!r}')


def check_result(r):
    """Đảm bảo kết quả local_vision đúng định dạng main.js (runScan) dùng để dựng hình."""
    if r.get('kind') == 'solid':
        kind = r.get('solid')
        if kind not in SOLID_VERTS:
            raise ValueError(f'loại khối không hỗ trợ: {kind!r}')
        alts = [a for a in r.get('alternatives', []) if a in SOLID_VERTS and a != kind][:2]
        return {'kind': 'solid', 'text': '', 'solid': kind, 'labels': [''] * SOLID_VERTS[kind],
                'alternatives': [kind] + alts}
    if r.get('kind') == 'plane':
        shapes = []
        for sh in r.get('shapes', []):
            if sh['type'] == 'circle':
                rad = float(sh['radius'])
                if not 2 < rad < MAX_COORD:
                    raise ValueError('bán kính không hợp lệ')
                shapes.append({'type': 'circle', 'center': _point(sh['center']), 'radius': rad, 'label': ''})
            elif sh['type'] == 'polygon':
                pts = [_point(p) for p in sh['points']]
                if not 3 <= len(pts) <= 8:
                    raise ValueError('đa giác cần 3–8 đỉnh')
                out = {'type': 'polygon', 'points': pts, 'labels': [''] * len(pts)}
                if len(pts) == 4 and sh.get('variant') in QUAD_VARIANTS:
                    out['variant'] = sh['variant']
                shapes.append(out)
        if not shapes:
            raise ValueError('không có hình phẳng hợp lệ')
        return {'kind': 'plane', 'text': '', 'shapes': shapes}
    raise ValueError(f'kind không hợp lệ: {r.get("kind")!r}')


# ---------------------------------------------------------------- endpoint
@require_POST
def scan(request):
    """Giáo viên khoanh vùng → model tự train nhận dạng hình trong ảnh vùng đó."""
    data = parse_json_body(request)
    if not isinstance(data, dict):
        return _bad()
    image = data.get('image', '')
    if not (isinstance(image, str) and len(image) <= MAX_IMAGE_BYTES and IMAGE_RE.match(image)):
        return _bad('Ảnh không hợp lệ')
    if not settings.LOCAL_VISION:
        return _bad('Chưa bật nhận dạng bằng model tự train (LOCAL_VISION=false)', 503)
    minute = int(time.time() // 60)
    if device.over_limit(_bump, request, _client_ip(request), 'ai-rate', minute, 1,
                         settings.AI_RATE_PER_MINUTE, settings.AI_RATE_PER_MINUTE * 10):
        return _bad('Thầy cô khoanh nhanh quá, đợi khoảng một phút rồi thử tiếp nhé!', 429)

    mode = data.get('mode') if data.get('mode') in ('2d', '3d') else None
    board = _board(data)
    inp = {'task': 'scan', 'mode': mode or 'auto', 'size': data.get('size')}
    started = time.monotonic()
    ms = lambda: int((time.monotonic() - started) * 1000)  # noqa: E731
    try:
        pil = Image.open(io.BytesIO(base64.b64decode(image.split(',', 1)[1])))
        pil.load()
    except (OSError, ValueError):
        return _bad('Ảnh không đọc được')
    try:
        raw = local_vision.scan(pil, mode)
        info = json.loads(json.dumps(raw.pop('local'), default=float))
        result = check_result(raw)
    except (local_vision.VisionError, ValueError, KeyError, TypeError) as exc:
        _log(board, inp, {'error': str(exc)}, False, ms())
        return _bad(f'Model chưa nhận ra hình này ({exc})', 422)
    _log(board, inp, {**result, 'cnn': info}, True, ms())
    cnn = {k: info.get(k) for k in ('mode', 'label', 'top3', 'base')}
    return JsonResponse({**result, 'model': MODEL_NAME, 'cnn': cnn, 'latency_ms': ms()})
