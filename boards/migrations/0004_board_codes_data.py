# S6 – cấp mã đường dẫn ngẫu nhiên cho mọi bảng đã có (kể cả bảng trong thùng rác) và đánh dấu "bảng cũ":
# đường dẫn số /boards/<id>/ vẫn mở (xem) được. Không đụng tới nội dung bảng. Chưa cấp mã sửa: quản trị viên cấp bằng
# `python manage.py board_codes` hoặc trang quản trị (action "Cấp mã sửa mới").

import secrets

from django.db import migrations

ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'


def fill_codes(apps, schema_editor):
    Board = apps.get_model('boards', 'Board')
    used = set(Board.objects.exclude(code__isnull=True).values_list('code', flat=True))
    for board in Board.objects.filter(code__isnull=True).only('id').iterator():
        code = ''.join(secrets.choice(ALPHABET) for _ in range(12))
        while code in used:
            code = ''.join(secrets.choice(ALPHABET) for _ in range(12))
        used.add(code)
        # update() để không đổi updated_at (auto_now) và không ghi lại strokes / scene.
        Board.objects.filter(id=board.id).update(code=code, legacy_url=True)


class Migration(migrations.Migration):

    dependencies = [
        ('boards', '0003_board_access'),
    ]

    operations = [
        migrations.RunPython(fill_codes, migrations.RunPython.noop),
    ]
