"""Cấu hình Django cho Bảng vẽ AI (bản chạy trên máy, nhận dạng hình bằng model tự train). Đọc thêm từ file .env."""
import os
import sys
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / '.env')


def env_bool(name, default=False):
    return os.getenv(name, str(default)).strip().lower() in ('1', 'true', 'yes', 'on')


def env_int(name, default):
    """Số nguyên từ biến môi trường; ghi sai (chữ, rỗng) thì dùng mặc định thay vì làm server không khởi động được."""
    try:
        return int(os.getenv(name, '').strip())
    except ValueError:
        return default


def cache_config(kind, location):
    """CACHES theo DJANGO_CACHE: file (mặc định) | db | locmem.

    Bộ đếm giới hạn lượt AI và cờ "nguồn AI đang lỗi" nằm trong cache: LocMemCache riêng từng tiến trình nên 2 worker
    gunicorn = giới hạn ×2. file / db dùng chung giữa các worker trên cùng máy chủ (db cần `python manage.py createcachetable`)."""
    kind = (kind or '').strip().lower()
    if kind == 'locmem':
        return {'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}}
    if kind == 'db':
        return {'default': {'BACKEND': 'django.core.cache.backends.db.DatabaseCache', 'LOCATION': 'django_cache'}}
    return {'default': {'BACKEND': 'django.core.cache.backends.filebased.FileBasedCache', 'LOCATION': str(location),
                        'OPTIONS': {'MAX_ENTRIES': 5000}}}


# `manage.py test`: cache trong bộ nhớ (test độc lập, không đụng thư mục cache thật) và WhiteNoise không quét staticfiles
# mỗi lần tạo Client (đo: ~14 s mỗi lần).
TESTING = len(sys.argv) > 1 and sys.argv[1] == 'test'


DEV_SECRET_KEY = 'dev-only-insecure-key-change-me'
SECRET_KEY = os.getenv('DJANGO_SECRET_KEY', DEV_SECRET_KEY)
# Mặc định TẮT debug: quên đặt biến môi trường khi deploy thì cũng không lộ trang debug. Máy dev đặt
# DJANGO_DEBUG=true trong .env.
DEBUG = env_bool('DJANGO_DEBUG', False)
if not DEBUG and SECRET_KEY == DEV_SECRET_KEY:
    raise ImproperlyConfigured('Chạy production cần DJANGO_SECRET_KEY riêng (không dùng khóa dev mặc định).')
# Bảng dài (nhiều nét) có thể vượt mặc định 2,5 MB của Django → lưu thất bại. Lớn hơn MAX_BOARD_BYTES (8 MB) 1 MB để bảng
# quá lớn nhận 413 JSON "bảng quá lớn" từ boards/views.py (bằng đúng 8 MB thì Django chặn trước → 400 HTML, K-18).
DATA_UPLOAD_MAX_MEMORY_SIZE = 9 * 1024 * 1024
ALLOWED_HOSTS = [h.strip() for h in os.getenv('DJANGO_ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',') if h.strip()]

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'accounts',
    'boards',
    'ai',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

# Máy dev: SQLite. Server (Render…): đặt DATABASE_URL tới PostgreSQL — ổ đĩa server bị xóa mỗi lần deploy/khởi động lại
# nên SQLite ở đó sẽ làm mất bảng của giáo viên.
DATABASES = {
    'default': dj_database_url.config(default=f'sqlite:///{BASE_DIR / "db.sqlite3"}', conn_max_age=600, conn_health_checks=True),
}
if DATABASES['default'].get('ENGINE', '').endswith('sqlite3'):
    # Nhiều người cùng lưu bảng + ghi nhật ký AI (gunicorn nhiều luồng): WAL cho đọc không chặn ghi; giao dịch IMMEDIATE +
    # chờ khóa 20 s thay vì lỗi "database is locked" sau 5 s. Tắt bằng SQLITE_TUNE=false.
    if env_bool('SQLITE_TUNE', True):
        DATABASES['default'].setdefault('OPTIONS', {}).update({
            'timeout': 20, 'transaction_mode': 'IMMEDIATE',
            'init_command': 'PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;',
        })

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'vi'
TIME_ZONE = 'Asia/Ho_Chi_Minh'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STORAGES = {
    'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'},
    'staticfiles': {'BACKEND': 'whitenoise.storage.CompressedStaticFilesStorage'},
}
if TESTING:
    WHITENOISE_AUTOREFRESH = True

# Cache dùng chung giữa các worker (giới hạn lượt AI, cờ nguồn lỗi). Thư mục mặc định data/cache trong dự án; đổi bằng
# DJANGO_CACHE_DIR. DJANGO_CACHE=db → bảng django_cache (chạy createcachetable một lần); locmem → như trước (riêng từng worker).
CACHES = cache_config('locmem' if TESTING else os.getenv('DJANGO_CACHE', 'file'),
                      os.getenv('DJANGO_CACHE_DIR', '').strip() or BASE_DIR / 'data' / 'cache')

# Chạy trên máy (localhost, không SSL).
CSRF_TRUSTED_ORIGINS = [o.strip() for o in os.getenv('DJANGO_CSRF_TRUSTED_ORIGINS', '').split(',') if o.strip()]

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# S6 – quyền sửa bảng (README "Đường dẫn bảng và mã sửa"). true (mặc định, web công khai): chỉ máy tạo bảng (cookie khóa
# sửa), máy đã nhập đúng mã sửa và quản trị viên được sửa; máy khác chỉ xem. false: ai mở được bảng cũng sửa được như
# trước — chỉ dùng khi chạy một người trên máy (bản ZIP học sinh, scripts/chay_tren_may.py).
BOARD_EDIT_LOCK = env_bool('BOARD_EDIT_LOCK', True)
# Số lần ghi bảng (lưu tự động, đổi tên, xóa, tạo bảng) tối đa mỗi IP mỗi phút. Lưu tự động ~1 lần / 1,2 s khi đang vẽ
# (≈ 50 lần/phút một bảng); nhiều giáo viên chung một IP trường học thì nâng lên. Lấy IP như AI_CLIENT_IP_SOURCE.
BOARD_WRITE_RATE_PER_MINUTE = max(10, env_int('BOARD_WRITE_RATE_PER_MINUTE', 240))
# Từ 10/12/2026 số trên tính cho MỖI MÁY (cookie sb_dev, ai/device.py); một IP (nhiều máy chung 4G / wifi) có trần này.
BOARD_WRITE_IP_RATE_PER_MINUTE = max(10, env_int('BOARD_WRITE_IP_RATE_PER_MINUTE', 1500))
# Trần chung số bảng MỚI mỗi phút trên toàn hệ thống (mọi IP cộng lại) — chống tạo bảng rác hàng loạt bằng nhiều IP.
BOARD_NEW_GLOBAL_PER_MINUTE = max(5, env_int('BOARD_NEW_GLOBAL_PER_MINUTE', 60))

# ======================================================================= AI: model tự train
# Khoanh vùng trên bảng → /api/ai/scan → GeometryCNN 2D/3D + Analyzer hình học (ai/local_vision). Không gọi API ngoài.
LOCAL_VISION = env_bool('LOCAL_VISION', True)
# Thư mục chứa 2 file ZIP model xuất từ notebook train (không giải nén).
LOCAL_VISION_DIR = Path(os.getenv('LOCAL_VISION_DIR', '').strip() or BASE_DIR / 'models')
# Số lần khoanh vùng tối đa mỗi máy mỗi phút (chống bấm liên tục).
AI_RATE_PER_MINUTE = max(5, env_int('AI_RATE_PER_MINUTE', 60))
