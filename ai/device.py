"""Mã máy (cookie `sb_dev`) để tính giới hạn lượt THEO TỪNG MÁY thay vì theo IP.

Vì sao: mạng 4G (nhà mạng cho nhiều thuê bao chung một IP công khai — CGNAT) và wifi trường làm nhiều người ở gần nhau
có CÙNG một IP → giới hạn theo IP chặn oan cả nhóm (vd. nhiều giám khảo thử web cùng lúc). Có mã máy:
  • mỗi máy giữ đúng hạn mức của MỘT người (AI_RATE_PER_MINUTE, BOARD_WRITE_RATE_PER_MINUTE) — không tăng;
  • IP chỉ còn một trần rộng hơn (AI_IP_RATE_PER_MINUTE, BOARD_WRITE_IP_RATE_PER_MINUTE) để chặn người tự xóa cookie /
    tự tạo mã máy mới liên tục;
  • không có cookie (curl, bot, trình duyệt chặn cookie) → tính theo IP với hạn mức của MỘT máy, y như trước.
Trang bảng và trang chủ cấp cookie (`remember`). Mã máy chỉ dùng để đếm lượt, không phải quyền gì.
"""
import re
import secrets

from django.conf import settings

COOKIE = 'sb_dev'
AGE = 365 * 24 * 3600
_RE = re.compile(r'^[A-Za-z0-9_-]{20,40}$')


def device_id(request):
    """Mã máy hợp lệ trong cookie, không có / sai dạng → ''."""
    value = request.COOKIES.get(COOKIE, '')
    return value if isinstance(value, str) and _RE.match(value) else ''


def remember(request, response):
    """Cấp mã máy cho trình duyệt chưa có (gọi khi trả trang HTML)."""
    if not device_id(request):
        response.set_cookie(COOKIE, secrets.token_urlsafe(18), max_age=AGE, path='/', httponly=True, samesite='Lax',
                            secure=request.is_secure() or bool(getattr(settings, 'SESSION_COOKIE_SECURE', False)))
    return response


def over_limit(bump, request, ip, prefix, minute, weight, per_device, per_ip):
    """Cộng `weight` lượt rồi kiểm giới hạn. bump(key, weight) → số đã đếm (kể cả lần này).

    Trả 'device' (máy này hỏi quá nhanh), 'ip' (cả mạng / IP này quá nhiều) hoặc None. Lượt được cho qua nếu TRƯỚC lượt
    này còn dưới giới hạn (giống _guard cũ). Không có mã máy → khóa `{prefix}:{ip}:{minute}` với hạn mức một máy (như cũ).
    """
    dev = device_id(request)
    if not dev:
        return 'ip' if bump(f'{prefix}:{ip}:{minute}', weight) - weight >= per_device else None
    if bump(f'{prefix}-dev:{dev}:{minute}', weight) - weight >= per_device:
        return 'device'
    if bump(f'{prefix}-ip:{ip}:{minute}', weight) - weight >= max(per_ip, per_device):
        return 'ip'
    return None
