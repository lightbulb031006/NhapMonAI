from django.urls import path, re_path

from . import views

urlpatterns = [
    path('', views.home, name='home'),
    path('boards/new/', views.new_board, name='new_board'),
    # S6: bảng mở bằng mã ngẫu nhiên /b/<mã>/ (API, nhập mã sửa, tạo mã sửa cùng tiền tố → cookie khóa sửa theo path).
    re_path(r'^b/(?P<code>[a-z0-9]{6,16})/$', views.board_page, name='board_code'),
    re_path(r'^b/(?P<code>[a-z0-9]{6,16})/api/$', views.board_api, name='board_code_api'),
    re_path(r'^b/(?P<code>[a-z0-9]{6,16})/unlock/$', views.unlock, name='board_unlock'),
    re_path(r'^b/(?P<code>[a-z0-9]{6,16})/edit-code/$', views.edit_code, name='board_edit_code'),
    # Đường dẫn số cũ: chỉ bảng tạo trước S6 (legacy_url), chỉ xem trừ quản trị viên.
    path('boards/<int:board_id>/', views.legacy_board_page, name='board'),
    path('api/boards/<int:board_id>/', views.legacy_board_api, name='board_api'),
]
