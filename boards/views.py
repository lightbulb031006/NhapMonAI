import re
import time
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.core.exceptions import RequestDataTooBig
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_http_methods, require_POST

from ai import device, local_vision
from ai.ratelimit import peek
from ai.views import _bump, _client_ip  # bộ đếm theo phút trong cache + IP theo AI_CLIENT_IP_SOURCE (dùng chung với AI)
from ai.views import parse_json_body

from .models import Board

# Phải < DATA_UPLOAD_MAX_MEMORY_SIZE trong settings (settings để dư 1 MB) để bảng quá lớn nhận 413 JSON, không 400 HTML.
MAX_BOARD_BYTES = 8 * 1024 * 1024
JS_DIR = Path(__file__).resolve().parent / 'static' / 'boards' / 'js'

# S6 – quyền sửa bảng. Cookie khóa sửa: một cookie cho mỗi bảng, path = /b/<mã>/ (trình duyệt chỉ gửi cookie của đúng
# bảng đang mở → giáo viên có trăm bảng cũng không làm header phình to).
EDIT_COOKIE = 'sb_edit'
EDIT_COOKIE_AGE = 2 * 365 * 24 * 3600
# K-17: chỉ đếm lần nhập SAI; giới hạn chung tính theo TỪNG BẢNG (trước đây đếm mọi lần thử ở mọi bảng → 60 lần sai ở
# đâu đó làm cả hệ thống không ai mở khóa được, kể cả người nhập đúng).
UNLOCK_TRIES_PER_MINUTE = 6         # lần sai mỗi IP
UNLOCK_TRIES_BOARD_PER_MINUTE = 30  # lần sai vào MỘT bảng (mọi IP cộng lại: khi IP bị giả / nhiều IP)
MSG_VIEW_ONLY = 'Máy này chỉ xem được bảng — nhập mã sửa (thanh dưới màn hình) để sửa.'
MSG_LEGACY = ('Bảng cũ (đường dẫn số) chỉ quản trị viên sửa được. Xin quản trị viên đường dẫn mới và mã sửa của bảng.')
MSG_GONE = 'bảng đã bị xóa'
MSG_TOO_BIG = 'bảng quá lớn để lưu (tối đa 8 MB) — hãy tách sang bảng mới'
MSG_CONFLICT = 'bảng đã được sửa ở nơi khác (tab hoặc máy khác)'


def js_modules():
    """Module JS kèm phiên bản theo thời điểm sửa — để trình duyệt không dùng bản cũ trong cache."""
    return [(f.name, int(f.stat().st_mtime)) for f in sorted(JS_DIR.glob('*.js'))]


def _is_staff(request):
    return bool(getattr(request.user, 'is_staff', False))


def can_edit(request, board, via_code):
    """Quyền ghi. via_code: request đi qua đường dẫn mã (/b/<mã>/…) — cookie khóa sửa chỉ có ở đó; đường dẫn số
    (bảng cũ) chỉ quản trị viên sửa."""
    if not settings.BOARD_EDIT_LOCK or _is_staff(request):
        return True
    return via_code and board.key_ok(request.COOKIES.get(EDIT_COOKIE, ''))


def _set_edit_cookie(response, request, board, raw):
    response.set_cookie(EDIT_COOKIE, raw, max_age=EDIT_COOKIE_AGE, path=board.get_absolute_url(), httponly=True,
                        samesite='Lax', secure=request.is_secure() or bool(getattr(settings, 'SESSION_COOKIE_SECURE', False)))
    return response


def _write_limited(request):
    """Giới hạn số lần ghi bảng mỗi MÁY mỗi phút (cookie sb_dev; IP có trần rộng BOARD_WRITE_IP_RATE_PER_MINUTE cho nhiều
    người chung IP 4G / wifi trường; không có cookie → theo IP như trước) → JsonResponse 429 hoặc None."""
    minute = int(time.time() // 60)
    if device.over_limit(_bump, request, _client_ip(request), 'board-write', minute, 1,
                         settings.BOARD_WRITE_RATE_PER_MINUTE, getattr(settings, 'BOARD_WRITE_IP_RATE_PER_MINUTE', 0)):
        return JsonResponse({'error': 'lưu quá nhiều lần trong một phút — đợi chút rồi tự lưu lại'}, status=429)
    return None


def home(request):
    if not settings.BOARD_EDIT_LOCK:
        # Chạy một người trên máy (bản ZIP học sinh): như trước, mở thẳng bảng sửa gần nhất.
        board = Board.objects.alive().first() or Board.objects.create(title='Bảng demo')
        return redirect(board.get_absolute_url())
    # Web công khai: KHÔNG chuyển tới bảng mới nhất (của người khác). Danh sách "Bảng của tôi" do trình duyệt tự nhớ.
    mods = dict(js_modules())
    return device.remember(request, render(request, 'boards/home.html', {'access_v': mods.get('boardaccess.js', 0)}))


def next_board_title():
    """'Bảng N' với N lớn hơn mọi số đã dùng (kể cả bảng đã xóa) — đếm số bảng thì sẽ trùng tên sau khi xóa."""
    used = [int(m.group(1)) for t in Board.objects.values_list('title', flat=True)
            if (m := re.fullmatch(r'Bảng (\d+)', t))]
    return f'Bảng {max(used, default=0) + 1}'


@require_POST  # GET tạo bảng thì trình thu thập/link preview cũng tạo được bảng rác
def new_board(request):
    # G-08: thêm trần chung toàn hệ thống (mọi IP cộng lại) — IP giả / nhiều IP không tạo được hàng nghìn bảng rác.
    if (_write_limited(request)
            or _bump(f'board-new-all:{int(time.time() // 60)}') > settings.BOARD_NEW_GLOBAL_PER_MINUTE):
        return HttpResponse('Tạo bảng quá nhiều lần trong một phút — đợi chút rồi thử lại.', status=429,
                            content_type='text/plain; charset=utf-8')
    board = Board.objects.create(title=next_board_title())
    # Máy tạo bảng giữ khóa sửa (cookie HttpOnly); máy khác mở đường dẫn chỉ xem được.
    return _set_edit_cookie(redirect(board.get_absolute_url()), request, board, board.grant_key('create'))


def board_page(request, code):
    return _page(request, get_object_or_404(Board.objects.alive(), code=code), via_code=True)


def legacy_board_page(request, board_id):
    """Đường dẫn số cũ /boards/<id>/: chỉ bảng tạo trước S6, chỉ xem (trừ quản trị) — KHÔNG chuyển hướng sang đường
    dẫn mã (ai dò số sẽ lấy được mã). Bảng mới không bao giờ mở được bằng số."""
    return _page(request, get_object_or_404(Board.objects.alive(), id=board_id, legacy_url=True), via_code=False)


def _page(request, board, via_code):
    editable = can_edit(request, board, via_code)
    url = board.get_absolute_url() if via_code else reverse('board', args=[board.id])
    lock = settings.BOARD_EDIT_LOCK
    return device.remember(request, render(request, 'boards/board.html', {
        'board': board,
        # Web công khai: không liệt kê bảng của người khác (menu ☰ lấy "Bảng của tôi" từ trình duyệt). Chạy một người
        # (BOARD_EDIT_LOCK=false) thì như trước.
        'boards': [] if lock else Board.objects.alive().only('id', 'code', 'title')[:30],
        'js_modules': js_modules(),
        'css_v': int((JS_DIR.parent / 'css' / 'board.css').stat().st_mtime),
        'board_data': {'id': board.id, 'title': board.title, 'strokes': board.strokes, 'scene': board.scene,
                       # S6: đường dẫn trang / API theo cách đã mở (đường dẫn số không làm lộ mã), quyền sửa.
                       'url': url, 'api': f'{url}api/' if via_code else reverse('board_api', args=[board.id]),
                       # K-19: phiên bản đang mở (gửi kèm mỗi lần lưu); K-42: mã bảng cho nhật ký AI (đường dẫn số: không lộ mã).
                       'updated_at': board.updated_at.isoformat(), 'code': board.code if via_code else None,
                       'max_bytes': MAX_BOARD_BYTES,  # K-18: trình duyệt tự biết bảng quá lớn, không gửi 8 MB vô ích
                       'can_edit': editable, 'lock': lock, 'legacy': not via_code,
                       'edit_code_at': board.edit_code_at.isoformat() if editable and via_code and board.edit_code_at else None,
                       # Không còn LLM (Thầy Bút, giải bài, thí nghiệm, đọc chữ…): ai_enabled luôn false để giao diện ẩn các nút đó.
                       'ai_enabled': False, 'ai_sources': [],
                       # Khoanh vùng → model tự train (ai/local_vision) nhận dạng hình.
                       'vision_enabled': bool(settings.LOCAL_VISION and local_vision.available())},
    }))


def _api_board(**lookup):
    """K-38: API bảng không có / đã xóa trả 404 JSON {error, gone} (trước đây trang 404 HTML → tab còn mở báo "máy chủ
    trả lỗi 404" và tự lưu lại mỗi 5 s). Trả (bảng, None) hoặc (None, JsonResponse)."""
    board = Board.objects.filter(**lookup).first()
    if board is None or board.deleted_at is not None:
        msg = MSG_GONE if board is not None else 'không tìm thấy bảng (có thể đã bị xóa)'
        return None, JsonResponse({'error': msg, 'gone': True}, status=404)
    return board, None


@require_http_methods(['GET', 'PUT', 'DELETE'])
def board_api(request, code):
    board, missing = _api_board(code=code)
    return missing or _api(request, board, via_code=True)


@require_http_methods(['GET', 'PUT', 'DELETE'])
def legacy_board_api(request, board_id):
    board, missing = _api_board(id=board_id, legacy_url=True)
    return missing or _api(request, board, via_code=False)


def _version(value):
    """Phiên bản bảng trình duyệt gửi kèm (chuỗi updated_at ISO) → datetime; sai định dạng → None."""
    if not isinstance(value, str) or len(value) > 40:
        return None
    try:
        when = datetime.fromisoformat(value)
    except ValueError:
        return None
    return when if timezone.is_aware(when) else None


def _put(request, board):
    """Lưu bảng. Lỗi trả JSON {error} để giao diện hiện đúng lý do cho giáo viên."""
    try:
        size = len(request.body)
    except RequestDataTooBig:  # K-18: vượt DATA_UPLOAD_MAX_MEMORY_SIZE (Django chặn trước khi đọc) → vẫn 413 JSON
        size = MAX_BOARD_BYTES + 1
    if size > MAX_BOARD_BYTES:
        return JsonResponse({'error': MSG_TOO_BIG, 'too_big': True}, status=413)
    data = parse_json_body(request, allow_nan=False)  # K-25: lồng quá sâu / NaN → 400, không 500
    if data is None:
        return JsonResponse({'error': 'dữ liệu gửi lên không hợp lệ'}, status=400)
    if (not isinstance(data, dict) or not isinstance(data.get('strokes', []), list)
            or not isinstance(data.get('scene', {}), dict)):
        return JsonResponse({'error': 'sai định dạng dữ liệu bảng'}, status=400)
    now = timezone.now()
    fields = {'strokes': data.get('strokes', []), 'scene': data.get('scene', {}), 'updated_at': now}
    if isinstance(data.get('title'), str) and data['title'].strip():
        fields['title'] = data['title'].strip()[:200]
    thumb = data.get('thumbnail')
    if isinstance(thumb, str) and len(thumb) < 400_000 and thumb.startswith('data:image/'):
        fields['thumbnail'] = thumb
    # Chỉ ghi phần nội dung (update): không đè mã sửa vừa tạo; bảng vừa bị xóa trong lúc này thì không "sống lại".
    rows = Board.objects.filter(id=board.id, deleted_at__isnull=True)
    if 'base_version' in data:
        # K-19: trình duyệt gửi kèm phiên bản nó đang giữ; bảng đã được lưu từ tab / máy khác sau đó → 409, không ghi đè
        # âm thầm. So sánh và ghi trong MỘT câu UPDATE nên hai lần lưu cùng lúc cũng chỉ một lần thắng.
        base = _version(data['base_version'])
        if base is None or base != board.updated_at:
            return _conflict(board)
        rows = rows.filter(updated_at=board.updated_at)
    if not rows.update(**fields):
        fresh = Board.objects.filter(id=board.id).first()
        if fresh is None or fresh.deleted_at is not None:
            return JsonResponse({'error': MSG_GONE, 'gone': True}, status=404)
        return _conflict(fresh)
    # Lưu tự động chạy liên tục: không gửi lại cả bảng, chỉ xác nhận (kèm phiên bản mới cho lần lưu sau).
    return JsonResponse({'id': board.id, 'updated_at': now.isoformat()})


def _conflict(board):
    return JsonResponse({'error': MSG_CONFLICT, 'conflict': True, 'updated_at': board.updated_at.isoformat()}, status=409)


def _api(request, board, via_code):
    if request.method in ('PUT', 'DELETE'):
        if (limited := _write_limited(request)):
            return limited
        if not can_edit(request, board, via_code):
            return JsonResponse({'error': MSG_VIEW_ONLY if via_code else MSG_LEGACY}, status=403)
    if request.method == 'DELETE':
        # Xóa mềm: chỉ đưa vào thùng rác (ẩn khỏi danh sách), khôi phục được trong /admin/.
        # Dùng update() để không đổi updated_at (biết bảng được sửa lần cuối lúc nào).
        Board.objects.filter(id=board.id).update(deleted_at=timezone.now())
        return JsonResponse({'deleted': board.id, 'next': reverse('home')})
    if request.method == 'PUT':
        return _put(request, board)
    return JsonResponse({
        'id': board.id,
        'title': board.title,
        'strokes': board.strokes,
        'scene': board.scene,
        'updated_at': board.updated_at.isoformat(),
    })


def _json_body(request):
    """Body JSON object; rỗng = {}. Lồng quá sâu / NaN / byte lỗi → None (400 JSON, K-25)."""
    try:
        if not request.body:
            return {}
    except RequestDataTooBig:
        return None
    data = parse_json_body(request, allow_nan=False)
    return data if isinstance(data, dict) else None


@require_POST
def unlock(request, code):
    """Nhập mã sửa (thanh "Chỉ xem" ở máy khác / tivi): đúng → cấp khóa sửa cho máy này (cookie). Giới hạn số lần SAI
    (K-17): mỗi IP, và mỗi bảng (mọi IP cộng lại) — đang bị chặn thì mã đúng cũng phải đợi hết phút."""
    board = get_object_or_404(Board.objects.alive(), code=code)
    data = _json_body(request)
    if data is None:
        return JsonResponse({'error': 'dữ liệu gửi lên không hợp lệ'}, status=400)
    minute = int(time.time() // 60)
    keys = (f'board-unlock:{_client_ip(request)}:{minute}', f'board-unlock-board:{board.id}:{minute}')
    if peek(keys[0]) >= UNLOCK_TRIES_PER_MINUTE or peek(keys[1]) >= UNLOCK_TRIES_BOARD_PER_MINUTE:
        return JsonResponse({'error': 'Nhập sai nhiều lần quá — đợi khoảng một phút rồi thử lại.'}, status=429)
    if not board.edit_code_hash:
        return JsonResponse({'error': 'Bảng này chưa có mã sửa. Trên máy đã tạo bảng: menu ☰ → "Mã sửa bảng…" '
                                      '→ Tạo mã sửa.'}, status=403)
    if not board.check_edit_code(data.get('code')):
        for key in keys:
            _bump(key)
        return JsonResponse({'error': 'Mã sửa không đúng.'}, status=403)
    return _set_edit_cookie(JsonResponse({'ok': True}), request, board, board.grant_key('code'))


@require_POST
def edit_code(request, code):
    """Tạo mã sửa mới (menu ☰ → "Mã sửa bảng…") — chỉ máy đang có quyền sửa. Mã chỉ trả về MỘT lần; DB giữ băm.
    Mã cũ hết hiệu lực; các máy đã mở khóa trước đó vẫn sửa được."""
    board = get_object_or_404(Board.objects.alive(), code=code)
    if (limited := _write_limited(request)):
        return limited
    if not can_edit(request, board, via_code=True):
        return JsonResponse({'error': MSG_VIEW_ONLY}, status=403)
    raw = board.set_edit_code()
    return JsonResponse({'code': raw, 'url': request.build_absolute_uri(board.get_absolute_url()),
                         'at': board.edit_code_at.isoformat()})
