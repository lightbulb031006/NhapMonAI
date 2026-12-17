import hashlib
import re
import secrets

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.db import models
from django.urls import reverse
from django.utils import timezone

# S6 – quyền sửa bảng. Bỏ các kí tự dễ nhầm (i, l, o, 0, 1) để đọc / gõ lại được.
CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
CODE_LEN = 12  # 31^12 ≈ 2^59: không đoán được bằng cách thử
EDIT_ALPHABET = CODE_ALPHABET.upper()
EDIT_LEN = 8  # mã sửa XXXX-XXXX: 31^8 ≈ 2^40, giới hạn số lần thử theo IP; lưu băm PBKDF2
MAX_KEYS_PER_BOARD = 30  # số máy giữ khóa sửa của một bảng (cũ nhất bị bỏ)


def new_board_code():
    return ''.join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LEN))


def new_edit_code():
    s = ''.join(secrets.choice(EDIT_ALPHABET) for _ in range(EDIT_LEN))
    return f'{s[:4]}-{s[4:]}'


def normalize_edit_code(value):
    """Không phân biệt hoa thường, bỏ gạch / dấu cách: 'abcd efgh' = 'ABCD-EFGH'."""
    return re.sub(r'[^A-Z0-9]', '', str(value or '').upper())[:32]


def hash_key(raw):
    """Băm khóa sửa trong cookie (chuỗi ngẫu nhiên 256 bit → SHA-256 là đủ, kiểm nhanh ở mỗi lần lưu)."""
    return hashlib.sha256(str(raw).encode('utf-8', 'replace')).hexdigest()


class Lesson(models.Model):
    title = models.CharField('Tên bài giảng', max_length=200)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title


class BoardQuerySet(models.QuerySet):
    def alive(self):
        """Bảng chưa bị xóa. Bảng đã xóa chỉ bị ẩn (vào thùng rác), khôi phục được trong trang quản trị."""
        return self.filter(deleted_at__isnull=True)


class Board(models.Model):
    objects = BoardQuerySet.as_manager()

    lesson = models.ForeignKey(Lesson, null=True, blank=True, on_delete=models.CASCADE, related_name='boards')
    title = models.CharField('Tên bảng', max_length=200, default='Bảng mới')
    strokes = models.JSONField(default=list, blank=True)  # nét vẽ thô
    scene = models.JSONField(default=dict, blank=True)  # hình đã dựng
    thumbnail = models.TextField(blank=True)  # data URL PNG
    updated_at = models.DateTimeField(auto_now=True)
    deleted_at = models.DateTimeField('Đã xóa lúc', null=True, blank=True)  # khác rỗng = đang ở thùng rác
    # S6: đường dẫn /b/<code>/ (mã ngẫu nhiên). id số chỉ là khóa chính nội bộ.
    code = models.CharField('Mã đường dẫn', max_length=16, unique=True, default=new_board_code, editable=False)
    # Bảng tạo trước S6: còn mở (xem) được bằng /boards/<số>/. Bảng mới luôn False.
    legacy_url = models.BooleanField('Mở được bằng số (bảng cũ)', default=False)
    # Mã sửa (XXXX-XXXX) lưu băm PBKDF2; chỉ hiện MỘT lần lúc tạo. Rỗng = chưa có mã sửa.
    edit_code_hash = models.CharField(max_length=128, blank=True, default='', editable=False)
    edit_code_at = models.DateTimeField('Tạo mã sửa lúc', null=True, blank=True, editable=False)

    class Meta:
        ordering = ['-updated_at']

    def __str__(self):
        return self.title

    def get_absolute_url(self):
        return reverse('board_code', args=[self.code])

    def set_edit_code(self):
        """Tạo mã sửa mới (mã cũ hết hiệu lực). Trả mã thô — chỉ để hiện ngay một lần, không lưu."""
        raw = new_edit_code()
        self.edit_code_hash = make_password(normalize_edit_code(raw))
        self.edit_code_at = timezone.now()
        # update() để không đè dữ liệu bảng / không đổi updated_at khi một lần lưu khác đang chạy.
        Board.objects.filter(pk=self.pk).update(edit_code_hash=self.edit_code_hash, edit_code_at=self.edit_code_at)
        return raw

    def check_edit_code(self, raw):
        code = normalize_edit_code(raw)
        return bool(self.edit_code_hash) and len(code) == EDIT_LEN and check_password(code, self.edit_code_hash)

    def grant_key(self, via=''):
        """Cấp khóa sửa cho một máy: trả chuỗi thô (đặt vào cookie), DB chỉ giữ băm."""
        raw = secrets.token_urlsafe(32)
        BoardKey.objects.create(board=self, key_hash=hash_key(raw), via=via[:20])
        old = list(self.edit_keys.order_by('-created_at', '-id').values_list('id', flat=True)[MAX_KEYS_PER_BOARD:])
        if old:
            BoardKey.objects.filter(id__in=old).delete()
        return raw

    def key_ok(self, raw):
        return bool(raw) and len(raw) <= 200 and self.edit_keys.filter(key_hash=hash_key(raw)).exists()


class BoardKey(models.Model):
    """Một máy được quyền sửa bảng (cookie sb_edit). Chỉ lưu băm SHA-256 của khóa."""
    board = models.ForeignKey(Board, on_delete=models.CASCADE, related_name='edit_keys')
    key_hash = models.CharField(max_length=64, db_index=True)
    via = models.CharField('Cấp khi', max_length=20, blank=True, default='')  # create | code
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'khóa sửa'
        verbose_name_plural = 'khóa sửa'
