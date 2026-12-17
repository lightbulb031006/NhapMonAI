"""Đợt sửa lỗi R3 – lưu bảng, mã sửa, trang lỗi (theo Bao_cao_kiem_tra_toan_bo.md). Các test hỏng trên mã trước đợt R3."""
import json
from unittest import mock as um

from django.core.cache import cache
from django.test import Client, RequestFactory, TestCase, override_settings

from .models import Board
from .test_access import make_board, put
from .views import MAX_BOARD_BYTES


def board_data(client, board):
    html = client.get(board.get_absolute_url()).content.decode()
    start = html.index('id="board-data"')
    start = html.index('>', start) + 1
    return json.loads(html[start:html.index('</script>', start)])


@override_settings(BOARD_EDIT_LOCK=True, PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class UnlockLimitTests(TestCase):
    """K-17: chỉ đếm lần nhập SAI; giới hạn chung tính theo từng bảng."""

    def setUp(self):
        cache.clear()
        # Cố định "phút" của bộ đếm: test chạy qua ranh giới phút thì bộ đếm về 0, kết quả sai.
        um.patch('boards.views.time', um.Mock(time=lambda: 1_000_020.0)).start()
        self.addCleanup(um.patch.stopall)
        _, self.a = make_board()
        _, self.b = make_board()
        self.code_b = self.b.set_edit_code()

    def unlock(self, board, code, ip):
        return Client(REMOTE_ADDR=ip).post(f'/b/{board.code}/unlock/', json.dumps({'code': code}),
                                           content_type='application/json')

    def test_wrong_codes_elsewhere_do_not_block_other_boards(self):
        self.a.set_edit_code()
        for i in range(60):
            self.unlock(self.a, 'AAAA-AAAA', f'10.0.{i // 200}.{i % 200 + 1}')
        r = self.unlock(self.b, self.code_b, '10.9.9.9')
        self.assertEqual(r.status_code, 200)  # trước đây: 429 "Nhập sai nhiều lần quá"

    def test_correct_code_is_not_counted(self):
        for _ in range(10):
            self.assertEqual(self.unlock(self.b, self.code_b, '10.1.1.1').status_code, 200)

    def test_wrong_codes_still_limited_per_ip_and_per_board(self):
        for _ in range(6):
            self.assertEqual(self.unlock(self.b, 'BBBB-BBBB', '10.2.2.2').status_code, 403)
        self.assertEqual(self.unlock(self.b, self.code_b, '10.2.2.2').status_code, 429)
        self.a.set_edit_code()
        for i in range(30):
            self.unlock(self.a, 'CCCC-CCCC', f'10.3.{i}.1')
        self.assertEqual(self.unlock(self.a, 'CCCC-CCCC', '10.4.4.4').status_code, 429)  # bảng a đang bị dò
        self.assertEqual(self.unlock(self.b, self.code_b, '10.4.4.4').status_code, 200)  # bảng b không sao


@override_settings(BOARD_EDIT_LOCK=True)
class BoardSizeTests(TestCase):
    """K-18: bảng quá lớn → 413 JSON (không phải 400 HTML)."""

    def setUp(self):
        cache.clear()
        self.owner, self.board = make_board()
        self.api = f'/b/{self.board.code}/api/'

    def body_of_size(self, n):
        head = '{"strokes": [], "scene": {"pad": "'
        tail = '"}}'
        return head + 'x' * (n - len(head) - len(tail)) + tail

    def test_exactly_limit_is_saved(self):
        r = self.owner.put(self.api, self.body_of_size(MAX_BOARD_BYTES), content_type='application/json')
        self.assertEqual(r.status_code, 200)

    def test_over_limit_is_413_json(self):
        for n in (MAX_BOARD_BYTES + 1, 9 * 1024 * 1024 + 1, 12 * 1024 * 1024):
            with self.subTest(n=n):
                r = self.owner.put(self.api, self.body_of_size(n), content_type='application/json')
                self.assertEqual(r.status_code, 413)  # trước đây: 400 text/html
                self.assertTrue(r.json()['too_big'])
                self.assertIn('quá lớn', r.json()['error'])


@override_settings(BOARD_EDIT_LOCK=True)
class ConflictTests(TestCase):
    """K-19: hai tab / hai máy cùng sửa — lưu kèm phiên bản, lệch thì 409."""

    def setUp(self):
        cache.clear()
        self.owner, self.board = make_board()
        self.api = f'/b/{self.board.code}/api/'

    def test_stale_version_is_rejected(self):
        v0 = board_data(self.owner, self.board)['updated_at']
        r = put(self.owner, self.api, {'strokes': [], 'scene': {'objects': ['tamgiac']}, 'base_version': v0})
        self.assertEqual(r.status_code, 200)
        v1 = r.json()['updated_at']
        self.assertNotEqual(v0, v1)
        # Tab B vẫn giữ v0: không được ghi đè âm thầm.
        r = put(self.owner, self.api, {'strokes': [], 'scene': {'objects': ['chu']}, 'base_version': v0})
        self.assertEqual(r.status_code, 409)
        self.assertTrue(r.json()['conflict'])
        self.assertEqual(r.json()['updated_at'], v1)
        self.assertEqual(Board.objects.get(id=self.board.id).scene['objects'], ['tamgiac'])
        # Chọn "Ghi đè": gửi lại với phiên bản mới nhất máy chủ vừa báo.
        r = put(self.owner, self.api, {'strokes': [], 'scene': {'objects': ['chu']}, 'base_version': v1})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(Board.objects.get(id=self.board.id).scene['objects'], ['chu'])

    def test_bad_version_is_conflict_and_old_clients_still_save(self):
        r = put(self.owner, self.api, {'strokes': [], 'scene': {}, 'base_version': 'hôm qua'})
        self.assertEqual(r.status_code, 409)
        self.assertEqual(put(self.owner, self.api, {'strokes': [], 'scene': {}}).status_code, 200)  # không gửi phiên bản


@override_settings(BOARD_EDIT_LOCK=True)
class GoneAndErrorPageTests(TestCase):
    """K-38: bảng đã xóa → JSON 404 {gone}; trang 404 / 500 tiếng Việt. K-25: NaN / lồng sâu → 400."""

    def setUp(self):
        cache.clear()
        self.owner, self.board = make_board()
        self.api = f'/b/{self.board.code}/api/'

    def test_deleted_board_api_says_gone(self):
        self.assertEqual(self.owner.delete(self.api).status_code, 200)
        for r in (self.owner.get(self.api), put(self.owner, self.api)):
            self.assertEqual(r.status_code, 404)
            self.assertEqual(r['Content-Type'], 'application/json')  # trước đây: trang 404 HTML
            self.assertTrue(r.json()['gone'])
            self.assertIn('xóa', r.json()['error'])
        r = Client().get('/b/zzzzzzzzzzzz/api/')
        self.assertEqual((r.status_code, r.json()['gone']), (404, True))

    def test_404_and_500_pages_are_vietnamese(self):
        r = Client().get('/b/zzzzzzzzzzzz/')
        self.assertEqual(r.status_code, 404)
        self.assertContains(r, 'Không tìm thấy trang', status_code=404)
        from django.views.defaults import server_error
        r = server_error(RequestFactory().get('/'))
        self.assertEqual(r.status_code, 500)
        self.assertIn('Máy chủ đang trục trặc', r.content.decode())

    def test_nan_and_deep_json_are_400(self):
        r = self.owner.put(self.api, '{"strokes": [], "scene": {"x": NaN}}', content_type='application/json')
        self.assertEqual(r.status_code, 400)  # trước đây: 500 (SQLite JSON_VALID)
        deep = '[' * 100000 + ']' * 100000
        self.assertEqual(self.owner.put(self.api, deep, content_type='application/json').status_code, 400)
        r = Client().post(f'/b/{self.board.code}/unlock/', deep, content_type='application/json')
        self.assertEqual(r.status_code, 400)


@override_settings(BOARD_EDIT_LOCK=True, BOARD_NEW_GLOBAL_PER_MINUTE=5)
class NewBoardGlobalCapTests(TestCase):
    """G-08: trần chung số bảng mới mỗi phút (mọi IP cộng lại)."""

    def test_global_cap(self):
        cache.clear()
        codes = [Client(REMOTE_ADDR=f'10.5.0.{i + 1}').post('/boards/new/').status_code for i in range(6)]
        self.assertEqual(codes, [302] * 5 + [429])


@override_settings(BOARD_EDIT_LOCK=True)
class BoardDataTests(TestCase):
    def test_page_gives_version_code_and_limit(self):
        cache.clear()
        owner, board = make_board()
        data = board_data(owner, board)
        self.assertEqual(data['code'], board.code)  # K-42: mã bảng cho nhật ký AI
        self.assertTrue(data['updated_at'])  # K-19
        self.assertEqual(data['max_bytes'], MAX_BOARD_BYTES)  # K-18: trình duyệt tự biết bảng quá lớn
