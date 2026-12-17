from django.db import models


class AIRequest(models.Model):
    """Nhật ký mỗi lần nhận dạng: input, Top-3 của CNN, nhãn chọn, độ trễ — để đánh giá / thu dữ liệu train lại."""
    board = models.ForeignKey('boards.Board', null=True, blank=True, on_delete=models.SET_NULL)
    input = models.JSONField(default=dict)
    output = models.JSONField(default=dict)
    model = models.CharField(max_length=100)
    ok = models.BooleanField(default=True)
    latency_ms = models.PositiveIntegerField(default=0)
    cost = models.DecimalField(max_digits=10, decimal_places=6, default=0)
    # source = "local" (model tự train). cost / tokens giữ lại cho tương thích CSDL cũ, luôn = 0.
    source = models.CharField(max_length=20, blank=True, default='')
    tokens = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
