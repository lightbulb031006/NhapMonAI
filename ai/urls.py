from django.urls import path

from . import views

urlpatterns = [
    path('scan', views.scan, name='ai_scan'),  # khoanh vùng → model tự train nhận dạng hình
]
