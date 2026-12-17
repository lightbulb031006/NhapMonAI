from django.contrib import admin
from django.templatetags.static import static
from django.urls import include, path
from django.views.generic import RedirectView

urlpatterns = [
    # Trình duyệt/bookmark cũ tự hỏi /favicon.ico ở gốc trang.
    path('favicon.ico', RedirectView.as_view(url=static('boards/icons/favicon.ico'), permanent=True)),
    path('admin/', admin.site.urls),
    path('api/ai/', include('ai.urls')),
    path('', include('boards.urls')),
]
