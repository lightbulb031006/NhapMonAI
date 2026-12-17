import json

from django.test import TestCase, override_settings

from .models import Board


# S6: các test cũ chạy ở chế độ không khóa sửa (như trước S6); quyền sửa test ở test_access.py.
@override_settings(BOARD_EDIT_LOCK=False)
class BoardApiTests(TestCase):
    def setUp(self):
        self.board = Board.objects.create(title='Bảng thử')
        self.url = f'/b/{self.board.code}/api/'

    def put(self, body, raw=False):
        return self.client.put(self.url, body if raw else json.dumps(body), content_type='application/json')

    def test_save_returns_short_ack_and_persists(self):
        r = self.put({'title': 'Bài 1', 'strokes': [{'id': 'k1', 'pts': [[1, 2, 0, 0.5]]}],
                      'scene': {'version': 2, 'objects': [], 'paper': 'greenboard'}})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(set(r.json()), {'id', 'updated_at'})  # không gửi lại cả bảng mỗi lần lưu
        self.board.refresh_from_db()
        self.assertEqual(self.board.title, 'Bài 1')
        self.assertEqual(self.board.scene['paper'], 'greenboard')

    def test_non_object_body_is_400_json_not_500(self):
        r = self.put([])
        self.assertEqual(r.status_code, 400)
        self.assertIn('error', r.json())

    def test_bad_json_is_400_json(self):
        r = self.put('{nope', raw=True)
        self.assertEqual(r.status_code, 400)
        self.assertIn('error', r.json())

    def test_wrong_types_rejected(self):
        self.assertEqual(self.put({'strokes': {}, 'scene': {}}).status_code, 400)
        self.assertEqual(self.put({'strokes': [], 'scene': []}).status_code, 400)

    def test_board_over_default_django_limit_still_saves(self):
        # ~3 MB > mặc định 2,5 MB của Django: trước đây lưu thất bại âm thầm.
        big = [{'id': f'k{i}', 'pts': [[i, i, 0, 0.5]] * 40} for i in range(5000)]
        r = self.put({'strokes': big, 'scene': {}})
        self.assertEqual(r.status_code, 200, r.content[:200])

    def test_oversize_is_rejected_with_json_error(self):
        r = self.put({'strokes': [], 'scene': {'blob': 'x' * (9 * 1024 * 1024)}})
        self.assertIn(r.status_code, (400, 413))

    def test_get_returns_board(self):
        self.assertEqual(self.client.get(self.url).json()['title'], 'Bảng thử')


class NewBoardTests(TestCase):
    def test_get_does_not_create_board(self):
        before = Board.objects.count()
        self.assertEqual(self.client.get('/boards/new/').status_code, 405)
        self.assertEqual(Board.objects.count(), before)

    def test_post_creates_board(self):
        before = Board.objects.count()
        r = self.client.post('/boards/new/')
        self.assertEqual(r.status_code, 302)
        self.assertEqual(Board.objects.count(), before + 1)

    def test_new_title_does_not_reuse_numbers_after_delete(self):
        for n in (1, 2, 3):
            Board.objects.create(title=f'Bảng {n}')
        Board.objects.filter(title='Bảng 1').delete()
        Board.objects.filter(title='Bảng 2').update(deleted_at='2026-11-25T00:00:00Z')
        self.client.post('/boards/new/')
        self.assertTrue(Board.objects.filter(title='Bảng 4').exists())
        self.assertEqual(Board.objects.filter(title='Bảng 3').count(), 1)


@override_settings(BOARD_EDIT_LOCK=False)
class DeleteBoardTests(TestCase):
    def setUp(self):
        self.keep = Board.objects.create(title='Giữ lại')
        self.trash = Board.objects.create(title='Bỏ đi', strokes=[{'id': 1}])
        self.url = f'/b/{self.trash.code}/api/'

    def test_delete_moves_to_trash_and_keeps_data(self):
        r = self.client.delete(self.url)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()['next'], '/')
        self.trash.refresh_from_db()
        self.assertIsNotNone(self.trash.deleted_at)
        self.assertEqual(self.trash.strokes, [{'id': 1}])  # dữ liệu vẫn còn để khôi phục

    def test_deleted_board_hidden_everywhere(self):
        self.client.delete(self.url)
        self.assertEqual(self.client.get(f'/b/{self.trash.code}/').status_code, 404)
        self.assertEqual(self.client.get(self.url).status_code, 404)
        self.assertEqual(self.client.put(self.url, '{}', content_type='application/json').status_code, 404)
        page = self.client.get(f'/b/{self.keep.code}/').content.decode()
        self.assertNotIn('Bỏ đi', page)
        self.assertIn('Giữ lại', page)

    def test_home_skips_deleted_boards(self):
        Board.objects.update(deleted_at='2026-11-25T00:00:00Z')
        r = self.client.get('/')
        self.assertEqual(r.status_code, 302)
        self.assertEqual(Board.objects.alive().count(), 1)  # tự tạo "Bảng demo" mới
        self.assertEqual(r.url, f'/b/{Board.objects.alive().get().code}/')

    def test_delete_twice_is_404(self):
        self.client.delete(self.url)
        self.assertEqual(self.client.delete(self.url).status_code, 404)

    def test_delete_requires_csrf(self):
        from django.test import Client
        r = Client(enforce_csrf_checks=True).delete(self.url)
        self.assertEqual(r.status_code, 403)
        self.trash.refresh_from_db()
        self.assertIsNone(self.trash.deleted_at)
