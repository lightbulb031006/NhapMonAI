# S6 – quyền sửa bảng: thêm mã đường dẫn (tạm cho phép rỗng), cờ bảng cũ, mã sửa và bảng khóa sửa.

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('boards', '0002_board_deleted_at'),
    ]

    operations = [
        migrations.AddField(
            model_name='board',
            name='code',
            field=models.CharField(editable=False, max_length=16, null=True, verbose_name='Mã đường dẫn'),
        ),
        migrations.AddField(
            model_name='board',
            name='legacy_url',
            field=models.BooleanField(default=False, verbose_name='Mở được bằng số (bảng cũ)'),
        ),
        migrations.AddField(
            model_name='board',
            name='edit_code_hash',
            field=models.CharField(blank=True, default='', editable=False, max_length=128),
        ),
        migrations.AddField(
            model_name='board',
            name='edit_code_at',
            field=models.DateTimeField(blank=True, editable=False, null=True, verbose_name='Tạo mã sửa lúc'),
        ),
        migrations.CreateModel(
            name='BoardKey',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('key_hash', models.CharField(db_index=True, max_length=64)),
                ('via', models.CharField(blank=True, default='', max_length=20, verbose_name='Cấp khi')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('board', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='edit_keys',
                                            to='boards.board')),
            ],
            options={
                'verbose_name': 'khóa sửa',
                'verbose_name_plural': 'khóa sửa',
            },
        ),
    ]
