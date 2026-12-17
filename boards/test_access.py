"""S6 – quyền sửa bảng: mã ngẫu nhiên trong đường dẫn, khóa sửa trong cookie, mã sửa, bảng cũ dạng số."""
import json
import re
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import Client, TestCase, override_settings

from .models import Board, BoardKey, hash_key, normalize_edit_code

CODE_RE = re.compile(r'^/b/([a-z0-9]{12})/$')


def make_board(client=None):
    """Tạo bảng như trình duyệt (POST /boards/new/) → (client có khóa sửa, bảng)."""
    client = client or Client()
    r = client.post('/boards/new/')
    assert r.status_code == 302, r.status_code
    m = CODE_RE.match(r.url)
    assert m, r.url
    return client, Board.objects.get(code=m.group(1))


def put(client, url, body=None):
    return client.put(url, json.dumps(body or {'strokes': [], 'scene': {'objects': []}}), content_type='application/json')


@override_settings(BOARD_EDIT_LOCK=True)
class NewBoardAccessTests(TestCase):
    def setUp(self):
        cache.clear()
        self.owner, self.board = make_board()
        self.page = f'/b/{self.board.code}/'
        self.api = f'/b/{self.board.code}/api/'
        self.other = Client()

    def test_new_board_url_uses_random_code(self):
        self.assertRegex(self.board.code, r'^[a-hj-km-np-z2-9]{12}$')  # không có i, l, o, 0, 1
        _, b2 = make_board()
        self.assertNotEqual(self.board.code, b2.code)

    def test_cookie_is_httponly_lax_scoped_to_board_and_hashed_in_db(self):
        r = Client().post('/boards/new/')
        code = CODE_RE.match(r.url).group(1)
        c = r.cookies['sb_edit']
        self.assertTrue(c['httponly'])
        self.assertEqual(c['samesite'], 'Lax')
        self.assertEqual(c['path'], f'/b/{code}/')
        self.assertGreater(int(c['max-age']), 300 * 86400)
        self.assertFalse(c['secure'])  # http (test) → không Secure
        board = Board.objects.get(code=code)
        self.assertFalse(BoardKey.objects.filter(key_hash=c.value).exists())  # không lưu khóa thô
        self.assertTrue(BoardKey.objects.filter(board=board, key_hash=hash_key(c.value)).exists())

    def test_cookie_secure_on_https(self):
        r = Client().post('/boards/new/', secure=True)
        self.assertTrue(r.cookies['sb_edit']['secure'])

    def test_owner_can_save_rename_delete(self):
        r = put(self.owner, self.api, {'title': 'Bài của tôi', 'strokes': [], 'scene': {'paper': 'grid'}})
        self.assertEqual(r.status_code, 200, r.content)
        self.board.refresh_from_db()
        self.assertEqual(self.board.title, 'Bài của tôi')
        self.assertEqual(self.owner.delete(self.api).status_code, 200)

    def test_other_client_can_view_but_not_write(self):
        self.assertEqual(self.other.get(self.page).status_code, 200)
        self.assertEqual(self.other.get(self.api).status_code, 200)
        page = self.other.get(self.page)
        data = json.loads(re.search(r'id="board-data"[^>]*>(.*?)</script>', page.content.decode(), re.S).group(1))
        self.assertFalse(data['can_edit'])
        self.assertTrue(json.loads(re.search(r'id="board-data"[^>]*>(.*?)</script>', self.owner.get(self.page).content.decode(),
                                             re.S).group(1))['can_edit'])
        r = put(self.other, self.api, {'title': 'Bị sửa', 'strokes': [], 'scene': {}})
        self.assertEqual(r.status_code, 403)
        self.assertIn('error', r.json())
        self.assertEqual(self.other.delete(self.api).status_code, 403)
        self.board.refresh_from_db()
        self.assertNotEqual(self.board.title, 'Bị sửa')
        self.assertIsNone(self.board.deleted_at)

    def test_forged_cookie_rejected(self):
        self.other.cookies['sb_edit'] = 'x' * 43
        self.assertEqual(put(self.other, self.api).status_code, 403)
        # Khóa của bảng khác không mở được bảng này
        owner2, b2 = make_board()
        key2 = owner2.cookies['sb_edit'].value
        self.other.cookies['sb_edit'] = key2
        self.assertEqual(put(self.other, self.api).status_code, 403)

    def test_numeric_id_never_opens_new_board(self):
        for url in (f'/boards/{self.board.id}/', f'/api/boards/{self.board.id}/'):
            self.assertEqual(self.owner.get(url).status_code, 404, url)
        self.assertEqual(put(self.owner, f'/api/boards/{self.board.id}/').status_code, 404)
        self.assertEqual(self.owner.delete(f'/api/boards/{self.board.id}/').status_code, 404)

    def test_write_requires_csrf(self):
        c = Client(enforce_csrf_checks=True)
        c.cookies['sb_edit'] = self.owner.cookies['sb_edit'].value
        self.assertEqual(put(c, self.api).status_code, 403)
        self.assertEqual(c.delete(self.api).status_code, 403)

    def test_staff_can_edit_any_board(self):
        staff = get_user_model().objects.create_user('qt', password='x', is_staff=True)
        c = Client()
        c.force_login(staff)
        self.assertEqual(put(c, self.api).status_code, 200)

    def test_home_and_menu_do_not_list_other_boards(self):
        b = Board.objects.create(title='Bảng bí mật của cô Lan')
        r = self.other.get('/')
        self.assertEqual(r.status_code, 200)  # trang chủ không còn chuyển tới bảng mới nhất của người khác
        self.assertNotIn(b.code, r.content.decode())
        self.assertNotIn('Bảng bí mật', r.content.decode())
        page = self.other.get(self.page).content.decode()
        self.assertNotIn('Bảng bí mật', page)
        self.assertNotIn(b.code, page)

    @override_settings(BOARD_WRITE_RATE_PER_MINUTE=3)
    def test_put_rate_limited_per_ip(self):
        cache.clear()  # lượt tạo bảng trong setUp cũng tính là một lần ghi
        codes = [put(self.owner, self.api).status_code for _ in range(5)]
        self.assertEqual(codes[:3], [200, 200, 200])
        self.assertEqual(codes[3], 429)
        self.assertIn('error', put(self.owner, self.api).json())


@override_settings(BOARD_EDIT_LOCK=True)
class EditCodeTests(TestCase):
    def setUp(self):
        cache.clear()
        self.owner, self.board = make_board()
        self.base = f'/b/{self.board.code}/'
        self.other = Client()

    def new_code(self, client=None):
        return (client or self.owner).post(self.base + 'edit-code/', '{}', content_type='application/json')

    def unlock(self, client, code):
        return client.post(self.base + 'unlock/', json.dumps({'code': code}), content_type='application/json')

    def test_owner_gets_code_once_only_hash_stored(self):
        r = self.new_code()
        self.assertEqual(r.status_code, 200)
        code = r.json()['code']
        self.assertRegex(code, r'^[A-HJ-KM-NP-Z2-9]{4}-[A-HJ-KM-NP-Z2-9]{4}$')
        self.board.refresh_from_db()
        self.assertNotIn(normalize_edit_code(code), self.board.edit_code_hash)
        self.assertTrue(self.board.edit_code_hash)
        self.assertNotIn('code', self.owner.get(self.base + 'api/').json())

    def test_non_owner_cannot_create_code(self):
        self.assertEqual(self.new_code(self.other).status_code, 403)

    def test_correct_code_case_insensitive_grants_edit(self):
        code = self.new_code().json()['code']
        self.assertEqual(put(self.other, self.base + 'api/').status_code, 403)
        r = self.unlock(self.other, code.lower().replace('-', ' '))
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.cookies['sb_edit']['path'], self.base)
        self.assertEqual(put(self.other, self.base + 'api/').status_code, 200)

    def test_wrong_code_and_no_code(self):
        self.assertEqual(self.unlock(self.other, 'ABCD-EFGH').status_code, 403)  # bảng chưa có mã sửa
        self.new_code()
        r = self.unlock(self.other, 'ABCD-EFGH')
        self.assertEqual(r.status_code, 403)
        self.assertIn('error', r.json())
        self.assertNotIn('sb_edit', r.cookies)
        self.assertEqual(put(self.other, self.base + 'api/').status_code, 403)

    def test_new_code_invalidates_old_code(self):
        old = self.new_code().json()['code']
        self.new_code()
        self.assertEqual(self.unlock(self.other, old).status_code, 403)

    def test_too_many_tries_per_ip(self):
        code = self.new_code().json()['code']
        statuses = [self.unlock(self.other, 'AAAA-AAAA').status_code for _ in range(12)]
        self.assertIn(429, statuses)
        self.assertEqual(self.unlock(self.other, code).status_code, 429)  # đang bị chặn thì mã đúng cũng chờ


@override_settings(BOARD_EDIT_LOCK=True)
class LegacyBoardTests(TestCase):
    def setUp(self):
        cache.clear()
        self.old = Board.objects.create(title='Bảng cũ', legacy_url=True, strokes=[{'id': 'k'}])
        self.url = f'/boards/{self.old.id}/'
        self.api = f'/api/boards/{self.old.id}/'

    def test_old_numeric_url_still_viewable_without_leaking_code(self):
        r = self.client.get(self.url)
        self.assertEqual(r.status_code, 200)  # không chuyển hướng sang mã mới
        self.assertNotIn(self.old.code, r.content.decode())
        self.assertEqual(self.client.get(self.api).json()['strokes'], [{'id': 'k'}])
        self.assertNotIn(self.old.code, self.client.get(self.api).content.decode())

    def test_old_board_only_staff_can_edit(self):
        self.assertEqual(put(self.client, self.api).status_code, 403)
        self.assertEqual(self.client.delete(self.api).status_code, 403)
        self.assertEqual(put(self.client, f'/b/{self.old.code}/api/').status_code, 403)
        staff = get_user_model().objects.create_user('qt', password='x', is_staff=True)
        self.client.force_login(staff)
        self.assertEqual(put(self.client, self.api).status_code, 200)

    def test_command_issues_code_that_works(self):
        out = StringIO()
        call_command('board_codes', '--ids', str(self.old.id), stdout=out)
        text = out.getvalue()
        self.assertIn(f'/b/{self.old.code}/', text)
        code = re.search(r'\b([A-Z2-9]{4}-[A-Z2-9]{4})\b', text).group(1)
        c = Client()
        r = c.post(f'/b/{self.old.code}/unlock/', json.dumps({'code': code}), content_type='application/json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(put(c, f'/b/{self.old.code}/api/').status_code, 200)
        self.assertEqual(put(c, self.api).status_code, 403)  # đường dẫn số vẫn chỉ quản trị sửa

    def test_command_default_only_legacy_boards(self):
        _, new = make_board()
        out = StringIO()
        call_command('board_codes', stdout=out)
        self.assertIn(self.old.code, out.getvalue())
        self.assertNotIn(new.code, out.getvalue())

    def test_admin_action_issues_code(self):
        staff = get_user_model().objects.create_superuser('qt', 'qt@example.com', 'x')
        self.client.force_login(staff)
        r = self.client.post('/admin/boards/board/', {'action': 'issue_edit_code', '_selected_action': [self.old.id]},
                             follow=True)
        self.assertEqual(r.status_code, 200)
        text = r.content.decode()
        code = re.search(r'\b([A-Z2-9]{4}-[A-Z2-9]{4})\b', text).group(1)
        self.assertIn(f'/b/{self.old.code}/', text)
        self.old.refresh_from_db()
        self.assertTrue(self.old.check_edit_code(code))


@override_settings(BOARD_EDIT_LOCK=False)
class LockOffTests(TestCase):
    def test_everyone_can_edit_but_new_boards_still_use_code(self):
        cache.clear()
        _, board = make_board()
        anyone = Client()
        self.assertEqual(put(anyone, f'/b/{board.code}/api/').status_code, 200)
        self.assertEqual(anyone.get(f'/boards/{board.id}/').status_code, 404)
        old = Board.objects.create(title='Cũ', legacy_url=True)
        self.assertEqual(put(anyone, f'/api/boards/{old.id}/').status_code, 200)

    def test_home_goes_to_latest_board_like_before(self):
        r = self.client.get('/')
        self.assertEqual(r.status_code, 302)
        self.assertRegex(r.url, CODE_RE)
