from django.contrib import admin

from .models import AIRequest


@admin.register(AIRequest)
class AIRequestAdmin(admin.ModelAdmin):
    list_display = ('created_at', 'model', 'ok', 'latency_ms', 'board')
    list_filter = ('model', 'ok')
