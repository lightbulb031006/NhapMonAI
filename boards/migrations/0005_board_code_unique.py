# S6 – mọi bảng đã có mã → mã bắt buộc, không trùng; bảng mới tự sinh mã ngẫu nhiên.

import boards.models
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('boards', '0004_board_codes_data'),
    ]

    operations = [
        migrations.AlterField(
            model_name='board',
            name='code',
            field=models.CharField(default=boards.models.new_board_code, editable=False, max_length=16, unique=True,
                                   verbose_name='Mã đường dẫn'),
        ),
    ]
