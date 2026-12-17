"""Test /api/ai/scan chạy bằng model tự train (ai/local_vision): ảnh vẽ tổng hợp giống ảnh main.js gửi lên
(nét trắng trên nền bảng tối #2a3238)."""
import base64
import io
import json

import cv2
import numpy as np
from django.test import TestCase
from PIL import Image

from ai import local_vision
from ai.local_vision import geometry as G
from ai.models import AIRequest

BG = (0x38, 0x32, 0x2a)  # BGR của #2a3238


def board_png(draw, w=420, h=360):
    a = np.full((h, w, 3), BG, np.uint8)
    draw(a)
    buf = io.BytesIO()
    Image.fromarray(a[:, :, ::-1].copy()).save(buf, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()


def polygon(pts):
    return board_png(lambda a: cv2.polylines(a, [np.array(pts, np.int32)], True, (255, 255, 255), 6, cv2.LINE_AA))


def solid(label, base, t, w=420, h=380):
    """Khung dây của khối (cạnh khuất vẽ nét đứt), dùng chính hàm chiếu của Analyzer 3D."""
    every, seen = G.segments(label, base, t, 'all'), G.segments(label, base, t, 'visible')
    lo, hi = every.min(axis=(0, 1)), every.max(axis=(0, 1))
    k = 280 / max(hi - lo)
    to_px = lambda s: (s - (lo + hi) / 2) * k + np.array([w / 2, h / 2])  # noqa: E731
    shown = {tuple(np.round(s, 5).ravel()) for s in seen}

    def draw(a):
        for s in every:
            p, q = to_px(s)
            if tuple(np.round(s, 5).ravel()) in shown:
                cv2.line(a, tuple(p.astype(int)), tuple(q.astype(int)), (255, 255, 255), 6, cv2.LINE_AA)
                continue
            n = int(np.linalg.norm(q - p) // 14) + 1
            for i in range(n):
                u, v = p + (q - p) * i / n, p + (q - p) * (i + .5) / n
                cv2.line(a, tuple(u.astype(int)), tuple(v.astype(int)), (255, 255, 255), 6, cv2.LINE_AA)

    return board_png(draw, w, h)


class LocalScanTests(TestCase):
    def setUp(self):
        if not local_vision.available():
            self.skipTest('Chưa có file model trong thư mục models/')

    def scan(self, image, **extra):
        return self.client.post('/api/ai/scan', json.dumps({'image': image, 'size': [420, 360], **extra}),
                                content_type='application/json')

    def test_only_scan_endpoint(self):
        # Đã bỏ hết endpoint LLM (chat, solve, read, ocr, simulate…): chỉ còn /api/ai/scan.
        for path in ('/api/ai/chat', '/api/ai/solve', '/api/ai/read', '/api/ai/ocr', '/api/ai/simulate'):
            self.assertEqual(self.client.post(path, '{}', content_type='application/json').status_code, 404, path)

    def test_triangle(self):
        r = self.scan(polygon([(210, 40), (60, 310), (370, 300)]))
        self.assertEqual(r.status_code, 200, r.content)
        d = r.json()
        self.assertEqual(d['kind'], 'plane')
        self.assertEqual(len(d['shapes'][0]['points']), 3)
        self.assertEqual(d['cnn']['mode'], '2d')
        # tọa độ trả về theo pixel ẢNH GỐC (main.js đổi sang tọa độ bảng bằng img.toBoard)
        xs = sorted(p[0] for p in d['shapes'][0]['points'])
        self.assertAlmostEqual(xs[0], 60, delta=12)
        self.assertAlmostEqual(xs[-1], 370, delta=12)

    def test_quadrilateral_has_four_vertices(self):
        d = self.scan(polygon([(90, 60), (330, 60), (330, 300), (90, 300)])).json()
        self.assertEqual(d['kind'], 'plane')
        self.assertEqual(len(d['shapes'][0]['points']), 4)

    def test_circle(self):
        d = self.scan(board_png(lambda a: cv2.circle(a, (210, 180), 140, (255, 255, 255), 6, cv2.LINE_AA))).json()
        self.assertEqual(d['shapes'][0]['type'], 'circle')
        self.assertAlmostEqual(d['shapes'][0]['radius'], 140, delta=12)

    def test_solids(self):
        cases = [
            (('pyramid', 'square', [2.5, 2, 0, 30, 20, 0]), 'square_pyramid'),
            (('pyramid', 'triangle', [2.4, 1.6, 0, 25, 18, 0]), 'tri_pyramid'),
            (('prism', 'triangle', [2.2, 1.6, 1, 30, 20, 0]), 'tri_prism'),
            (('cone', 'round', [2.4, 2, 0, 0, 20, 0]), 'cone'),
            (('cone_frustum', 'round', [2, 2, .5, 0, 20, 0]), 'frustum'),
            (('sphere', 'round', [1, 1, 1, 0, 20, 0]), 'sphere'),
        ]
        for args, want in cases:
            with self.subTest(want):
                r = self.scan(solid(*args))
                self.assertEqual(r.status_code, 200, r.content)
                self.assertEqual((r.json()['kind'], r.json()['solid']), ('solid', want))

    def test_box_offers_cube(self):
        d = self.scan(solid('prism', 'square', [1.9, 2, 1, 35, 22, 0])).json()
        self.assertIn(d['solid'], ('cube', 'box'))
        self.assertTrue({'cube', 'box'} <= set(d['alternatives']))

    def test_text_is_rejected_so_browser_falls_back(self):
        img = board_png(lambda a: cv2.putText(a, 'y = x2 - 3', (20, 200), cv2.FONT_HERSHEY_SIMPLEX, 2.6,
                                              (255, 255, 255), 6, cv2.LINE_AA))
        self.assertEqual(self.scan(img).status_code, 422)

    def test_empty_region(self):
        self.assertEqual(self.scan(board_png(lambda a: None)).status_code, 422)

    def test_logged_as_local(self):
        self.scan(polygon([(210, 40), (60, 310), (370, 300)]))
        row = AIRequest.objects.latest('id')
        self.assertEqual((row.source, row.ok, row.cost), ('local', True, 0))
        self.assertIn('top3', row.output['cnn'])

    def test_forced_mode(self):
        d = self.scan(polygon([(210, 40), (60, 310), (370, 300)]), mode='2d').json()
        self.assertEqual(d['cnn']['mode'], '2d')


class BoardPageFlagTests(TestCase):
    def test_vision_flag_on_board_page(self):
        r = self.client.post('/boards/new/')
        html = self.client.get(r['Location']).content.decode()
        self.assertIn('"ai_enabled": false', html)
        self.assertIn(f'"vision_enabled": {str(local_vision.available()).lower()}', html)
