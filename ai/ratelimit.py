"""Bộ đếm giới hạn lượt theo phút (AI, ghi bảng, nhập mã) — nguyên tử kể cả với cache file (K-16).

Cache mặc định là FileBasedCache (DJANGO_CACHE=file): `cache.incr` ở đó là đọc → cộng → ghi, không khóa, nên nhiều luồng /
nhiều worker gunicorn gửi cùng lúc thì đếm thiếu (đo: 8 luồng × 200 lần → 33). Ở đây mọi lần cộng đi qua một khóa:
khóa luồng trong tiến trình + khóa file dùng chung giữa các tiến trình trên cùng máy (fcntl trên Linux, msvcrt trên
Windows). Redis / LocMemCache vốn nguyên tử vẫn chạy như cũ (khóa chỉ làm chậm không đáng kể).
"""
import logging
import os
import threading
from contextlib import contextmanager
from pathlib import Path

from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)

TTL = 70  # giây: khóa đếm theo phút sống thêm chút cho chắc
_thread_lock = threading.Lock()


def _lock_path():
    """File khóa: trong thư mục cache file nếu có (cùng chỗ mọi worker dùng chung), không thì data/cache của dự án."""
    conf = settings.CACHES.get('default', {})
    loc = conf.get('LOCATION') if 'FileBasedCache' in conf.get('BACKEND', '') else None
    folder = Path(loc) if loc else Path(getattr(settings, 'BASE_DIR', '.')) / 'data' / 'cache'
    return folder / '.ratelimit.lock'


@contextmanager
def _file_lock():
    path = _lock_path()
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o600)
    except OSError:  # không tạo được file khóa (ổ chỉ đọc…): vẫn chạy, chỉ còn khóa trong tiến trình
        yield
        return
    try:
        try:
            if os.name == 'nt':
                import msvcrt
                msvcrt.locking(fd, msvcrt.LK_LOCK, 1)
            else:
                import fcntl
                fcntl.flock(fd, fcntl.LOCK_EX)
        except OSError:
            logger.warning('Không khóa được %s → bộ đếm chỉ khóa trong tiến trình', path)
        yield
    finally:
        try:
            if os.name == 'nt':
                import msvcrt
                os.lseek(fd, 0, os.SEEK_SET)
                msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
        except OSError:
            pass
        os.close(fd)  # đóng file là nhả flock


def bump(key, weight=1):
    """Cộng `weight` vào bộ đếm `key` (sống ~1 phút); trả số đã đếm (kể cả lần này). Nguyên tử giữa các luồng / worker."""
    with _thread_lock, _file_lock():
        if cache.add(key, weight, TTL):
            return weight
        try:
            return cache.incr(key, weight)
        except ValueError:  # khóa vừa hết hạn giữa add và incr
            cache.set(key, weight, TTL)
            return weight


def peek(key):
    """Số đã đếm của `key` (0 nếu chưa có) — kiểm giới hạn mà không tính thêm lượt."""
    try:
        return int(cache.get(key, 0) or 0)
    except (TypeError, ValueError):
        return 0
