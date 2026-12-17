"""In đường dẫn mã + cấp mã sửa mới cho bảng (S6). Chỉ in ra màn hình, không ghi file.

    python manage.py board_codes                    # mọi bảng cũ (tạo trước S6) còn dùng
    python manage.py board_codes --ids 3 7 12       # chỉ các bảng này (cũ hay mới đều được)
    python manage.py board_codes --all              # mọi bảng còn dùng
    python manage.py board_codes --ids 3 --base-url https://bangdayhocai.site --close-numeric

Mỗi lần chạy cấp mã sửa MỚI (mã cũ của bảng đó hết hiệu lực). --list: chỉ in đường dẫn, không cấp mã.
"""
from django.core.management.base import BaseCommand, CommandError

from boards.models import Board


class Command(BaseCommand):
    help = 'In đường dẫn /b/<mã>/ và cấp mã sửa mới cho bảng (mặc định: mọi bảng cũ dạng số).'

    def add_arguments(self, parser):
        parser.add_argument('--ids', nargs='+', type=int, help='id số của bảng (xem trong /admin/ hoặc đường dẫn cũ)')
        parser.add_argument('--all', action='store_true', help='mọi bảng còn dùng, kể cả bảng mới')
        parser.add_argument('--list', action='store_true', help='chỉ in đường dẫn, KHÔNG cấp mã sửa mới')
        parser.add_argument('--base-url', default='', help='vd https://bangdayhocai.site để in đường dẫn đầy đủ')
        parser.add_argument('--close-numeric', action='store_true',
                            help='tắt luôn đường dẫn số /boards/<id>/ của các bảng này (chỉ mở bằng đường dẫn mã)')

    def handle(self, *args, ids=None, all=False, list=False, base_url='', close_numeric=False, **kw):
        qs = Board.objects.alive().order_by('id')
        if ids:
            qs = qs.filter(id__in=ids)
            missing = sorted(set(ids) - set(qs.values_list('id', flat=True)))
            if missing:
                self.stderr.write(f'Không có (hoặc đã xóa): {", ".join(map(str, missing))}')
        elif not all:
            qs = qs.filter(legacy_url=True)
        boards = [*qs]
        if not boards:
            raise CommandError('Không có bảng nào phù hợp.')
        base = base_url.rstrip('/')
        for b in boards:
            line = f'#{b.id}\t{b.title}\t{base}{b.get_absolute_url()}'
            if not list:
                line += f'\tmã sửa: {b.set_edit_code()}'
            self.stdout.write(line)
        if close_numeric:
            n = Board.objects.filter(id__in=[b.id for b in boards], legacy_url=True).update(legacy_url=False)
            self.stdout.write(f'Đã tắt đường dẫn số của {n} bảng.')
        if not list:
            self.stdout.write(self.style.WARNING(
                f'Đã cấp mã sửa mới cho {len(boards)} bảng. Mã chỉ hiện lần này (máy chủ lưu băm). Gửi giáo viên đường '
                'dẫn + mã: mở đường dẫn → ô "Mã sửa" ở thanh dưới → Mở khóa.'))
