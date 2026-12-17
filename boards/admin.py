from django.contrib import admin, messages

from .models import Board, BoardKey, Lesson


@admin.register(Lesson)
class LessonAdmin(admin.ModelAdmin):
    list_display = ('title', 'owner', 'created_at')


class TrashFilter(admin.SimpleListFilter):
    title = 'thùng rác'
    parameter_name = 'trash'

    def lookups(self, request, model_admin):
        return [('alive', 'Đang dùng'), ('deleted', 'Đã xóa (thùng rác)')]

    def queryset(self, request, queryset):
        if self.value() == 'alive':
            return queryset.filter(deleted_at__isnull=True)
        if self.value() == 'deleted':
            return queryset.filter(deleted_at__isnull=False)
        return queryset


@admin.register(Board)
class BoardAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'link', 'legacy_url', 'edit_code_at', 'updated_at', 'deleted_at')
    list_filter = (TrashFilter, 'legacy_url')
    search_fields = ('title', 'code')
    exclude = ('thumbnail',)
    readonly_fields = ('link', 'edit_code_at')
    actions = ['restore', 'issue_edit_code', 'close_numeric_url', 'revoke_edit_keys']

    @admin.display(description='Đường dẫn')
    def link(self, obj):
        return obj.get_absolute_url() if obj.code else ''

    # S6 – trả quyền sửa cho giáo viên (bảng cũ chưa có khóa sửa, hoặc giáo viên mất cookie / quên mã sửa).
    @admin.action(description='Cấp mã sửa mới (hiện một lần — gửi giáo viên đường dẫn + mã)')
    def issue_edit_code(self, request, queryset):
        for board in queryset:
            raw = board.set_edit_code()
            url = request.build_absolute_uri(board.get_absolute_url())
            self.message_user(request, f'#{board.id} "{board.title}": đường dẫn {url} — mã sửa {raw}', messages.WARNING)
        self.message_user(request, 'Mã sửa chỉ hiện MỘT lần (máy chủ chỉ lưu băm). Mã cũ của các bảng này hết hiệu lực; '
                                   'máy đã mở khóa trước đó vẫn sửa được. Giáo viên mở đường dẫn → "Mở khóa" → gõ mã.')

    @admin.action(description='Tắt mở bằng đường dẫn số /boards/<id>/ (chỉ mở bằng đường dẫn mã)')
    def close_numeric_url(self, request, queryset):
        n = queryset.filter(legacy_url=True).update(legacy_url=False)
        self.message_user(request, f'Đã tắt đường dẫn số của {n} bảng.')

    @admin.action(description='Thu hồi quyền sửa của mọi máy (xóa khóa sửa và mã sửa)')
    def revoke_edit_keys(self, request, queryset):
        n, _ = BoardKey.objects.filter(board__in=queryset).delete()
        queryset.update(edit_code_hash='', edit_code_at=None)
        self.message_user(request, f'Đã thu hồi {n} khóa sửa. Cấp mã sửa mới để giáo viên sửa lại được.')

    @admin.action(description='Khôi phục bảng đã chọn (lấy ra khỏi thùng rác)')
    def restore(self, request, queryset):
        n = queryset.filter(deleted_at__isnull=False).update(deleted_at=None)
        self.message_user(request, f'Đã khôi phục {n} bảng.')
