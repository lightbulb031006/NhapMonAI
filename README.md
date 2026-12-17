# Bảng vẽ AI: nhận dạng hình vẽ tay bằng CNN tự train

Người dùng vẽ tay một hình rồi khoanh vùng quanh nó. **GeometryCNN** (model tự train) cho biết đó là hình gì, **Analyzer hình học** tìm đỉnh, tâm và loại đáy, sau đó bảng vẽ dựng lại hình chuẩn. Khối 3D dựng lại xoay được bằng chuột.

- Không gọi API AI bên ngoài nào.
- Model chạy bằng CPU ngay trên máy.

## Chạy

Bấm đúp `CHAY_BANG_VE.bat`.

- Lần đầu, script tự cài Python, Django, PyTorch (CPU) và OpenCV vào thư mục `.runtime`, mất khoảng 5–15 phút. Không đóng cửa sổ khi đang cài.
- Xong thì trình duyệt tự mở.

Cách dùng: tạo bảng → vẽ **một hình** → chọn công cụ khoanh vùng → khoanh quanh hình. Màn hình sẽ hiện nhãn CNN, ví dụ `✦ CNN 3D: pyramid 97%, đáy square`.

Nếu đã có sẵn Python 3.11+, có thể chạy thủ công:

```bat
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py runserver
```

## Cấu trúc thư mục

```
smart_board_ai/
├── models/                       ← 2 model đã train (ZIP xuất từ notebook, không giải nén)
│   ├── geometry_cnn_2d_7classes_v1_run.zip
│   └── geometry_cnn_3d_v1_run.zip
├── ai/                           ← PHẦN AI
│   ├── local_vision/
│   │   ├── __init__.py           ← nạp CNN, tiền xử lý ảnh, chọn 2D/3D, ghép CNN + Analyzer
│   │   └── geometry.py           ← Analyzer hình học (lấy từ notebook 11)
│   ├── views.py                  ← API duy nhất: POST /api/ai/scan
│   ├── models.py                 ← bảng AIRequest: ghi lại mỗi lần nhận dạng (Top-3, độ trễ)
│   └── test_local_vision.py      ← test model qua API bằng ảnh vẽ tổng hợp
├── boards/                       ← bảng vẽ: lưu/mở bảng (Django) + giao diện vẽ, dựng hình 2D/3D (JS, Three.js)
├── config/                       ← cấu hình Django
├── scripts/                      ← cài đặt + chạy trên Windows
└── tests/js/                     ← test của phần giao diện
```

Ba file chứa toàn bộ phần AI: `ai/local_vision/__init__.py`, `ai/local_vision/geometry.py` và `ai/views.py` (khoảng 750 dòng). Các phần còn lại là bảng vẽ để demo.

## Luồng nhận dạng

```
Trình duyệt                                  Máy chủ
───────────                                  ───────
khoanh vùng → ảnh PNG (nét trắng, nền tối) ──POST /api/ai/scan──►  ai/views.py → local_vision.scan()
                                              1. normalize: → ảnh 256×256 nét đen nền trắng, hình chiếm ~2/3 khung, nét 3 px
                                                 (giống ảnh lúc train)
                                              2. choose_mode: đếm cụm nét + vùng kín → 2D / 3D / chữ (từ chối)
                                              3. CNN: resize 128×128, đảo màu, chuẩn hóa 0–1 → softmax → xếp hạng các lớp
                                              4. 2D: Analyzer thử từng nhãn theo thứ tự CNN, lấy nhãn đầu tiên dựng KHỚP nét vẽ
                                                 3D: CNN ≥ 60 % → Analyzer 3D khớp khung dây để đoán loại đáy
                                              5. trả JSON: plane {shapes: đỉnh/tâm/bán kính} | solid {loại khối}
dựng hình chuẩn (2D) / khối Three.js (3D)  ◄─────────┘
lỗi 422 (model không nhận ra) → bộ nhận dạng nét có sẵn trong trình duyệt làm thay
```

Nhãn CNN 3D được đổi sang loại khối của bảng vẽ như sau:

| CNN 3D | Đáy (Analyzer) | Bảng vẽ dựng |
|---|---|---|
| pyramid | tam giác / tứ giác | `tri_pyramid` / `square_pyramid` |
| prism | tam giác / vuông / chữ nhật | `tri_prism` / `cube` / `box` |
| pyramid_frustum | | `pyramid_frustum` |
| cone, cone_frustum, sphere | | `cone`, `frustum`, `sphere` |

## Kết quả model (từ lúc train)

| Model | Số lớp | Val accuracy | Val macro F1 |
|---|---|---|---|
| CNN 3D | 6 | 99,6 % | 0,996 |
| CNN 2D | 7 | 78,3 % | 0,784 |

CNN 2D còn yếu, hay nhầm giữa chữ nhật, bình hành và hình thang. Vì vậy hệ thống cho **Analyzer kiểm chứng** từng nhãn: nhãn nào dựng không khớp nét vẽ thì bị loại. Kiểu tứ giác (vuông, chữ nhật…) chỉ được gửi xuống khi CNN và phép đo góc/cạnh **cùng đồng ý**.

## Thay model mới

Train lại rồi chép 2 file ZIP mới vào `models/`, giữ nguyên tên file. Nếu đổi số lớp hoặc tên lớp, sửa `MODEL_FILES` và `LABELS` trong `ai/local_vision/__init__.py`. Nếu đổi tên lớp 3D, sửa thêm `_solid_kind()`.

Bảng `AIRequest` ghi lại Top-3 của CNN cho mỗi lần khoanh vùng. Xem trong trang `/admin`, sau khi tạo tài khoản bằng `python manage.py createsuperuser`. Đây là nguồn dữ liệu thật để đánh giá và train lại model.

## Kiểm thử

```bat
.venv\Scripts\python manage.py test ai boards accounts   :: 62 test
npm test                                                  :: 443 test giao diện (cần Node.js)
```

## Giới hạn

- **Chưa có lớp hình trụ.** Vẽ hình trụ sẽ bị nhận sai.
- **Mỗi lần khoanh chỉ nhận một hình.** Nhiều hình ghép (tam giác + đường cao…) do bộ nhận dạng nét trong trình duyệt xử lý.
- **Không đọc chữ, công thức hay tên đỉnh viết tay.** Bảng vẽ tự đặt tên A, B, C…
- **Điểm softmax không phải độ chắc chắn thật**, vì model chưa được hiệu chỉnh (calibration).

## Nguồn gốc

Frontend và phần lưu bảng lấy từ dự án `smart-board`. Bản này đã bỏ toàn bộ phần gọi LLM (GPT/DeepSeek), trợ lý Thầy Bút, giải bài, thí nghiệm mô phỏng, đọc chữ/OCR và phần triển khai lên máy chủ. Thay vào đó là endpoint nhận dạng chạy bằng model tự train.
