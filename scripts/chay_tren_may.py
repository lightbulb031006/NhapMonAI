"""Chạy Bảng vẽ AI trên máy: tự cấu hình, chuẩn bị CSDL, mở trình duyệt.

CHAY_BANG_VE.bat gọi file này bằng Python trong .runtime. Chỉ dùng thư viện chuẩn của Python
(Django chạy ở tiến trình con qua manage.py).
"""
import os
import secrets
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUNTIME = ROOT / '.runtime'
MANAGE = str(ROOT / 'manage.py')
PORT_FILE = RUNTIME / 'port'
TITLE_MARK = 'Bảng vẽ AI'.encode('utf-8')


def say(msg=''):
    print('  ' + msg if msg else '', flush=True)


def build_env():
    RUNTIME.mkdir(exist_ok=True)
    key_file = RUNTIME / 'secret_key'
    if not key_file.exists():
        key_file.write_text(secrets.token_urlsafe(50), encoding='ascii')
    env = dict(os.environ)
    env.update({
        'DJANGO_SECRET_KEY': key_file.read_text(encoding='ascii').strip(),
        'DJANGO_DEBUG': 'false',
        'DJANGO_HTTPS': 'false',            # localhost không có SSL: cookie "chỉ HTTPS" sẽ làm hỏng lưu bảng
        'DJANGO_ALLOWED_HOSTS': 'localhost,127.0.0.1',
        # Một người dùng trên máy này: không khóa sửa bảng (S6) — bảng nào mở được cũng sửa được như trước.
        'BOARD_EDIT_LOCK': 'false',
        'PYTHONUTF8': '1',
        'PYTHONIOENCODING': 'utf-8',
    })
    # Luôn dùng SQLite trong thư mục này, không bao giờ kết nối CSDL của server.
    for k in ('DATABASE_URL', 'DJANGO_CSRF_TRUSTED_ORIGINS'):
        env.pop(k, None)
    # Model tự train nằm trong thư mục models/ (2 file ZIP).
    if not list((ROOT / 'models').glob('geometry_cnn_*_run.zip')):
        say('Lưu ý: thư mục models/ chưa có file model → khoanh vùng chỉ dùng bộ nhận dạng nét có sẵn.')
    return env


def manage(env, *args):
    r = subprocess.run([sys.executable, MANAGE, *args], cwd=ROOT, env=env, capture_output=True, text=True,
                       encoding='utf-8', errors='replace')
    if r.returncode != 0:
        say(f'[LỖI] Không chạy được "{" ".join(args)}":')
        print(r.stdout[-2000:], r.stderr[-3000:], sep='\n')
        sys.exit(1)


def already_running():
    """Bấm đúp lần nữa khi Bảng vẽ đang chạy → chỉ mở lại trình duyệt, không chạy thêm server."""
    try:
        port = int(PORT_FILE.read_text().strip())
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/', timeout=3) as res:
            if TITLE_MARK in res.read(20000):
                return port
    except Exception:  # noqa: BLE001
        pass
    return None


def free_port():
    for port in range(8000, 8100):
        with socket.socket() as s:
            try:
                s.bind(('127.0.0.1', port))
                return port
            except OSError:
                continue
    say('[LỖI] Không tìm được cổng trống (8000–8099).')
    sys.exit(1)


def tat_che_do_chon_chu():
    """Windows: bấm chuột vào cửa sổ đen sẽ bật chế độ chọn chữ (QuickEdit, tiêu đề hiện "Select")
    và TẠM DỪNG mọi chương trình đang in ra cửa sổ → Bảng vẽ đứng im rồi báo lỗi. Tắt chế độ này đi."""
    if os.name != 'nt':
        return
    try:
        import ctypes
        k32 = ctypes.windll.kernel32
        handle = k32.GetStdHandle(-10)  # STD_INPUT_HANDLE
        mode = ctypes.c_uint32()
        if k32.GetConsoleMode(handle, ctypes.byref(mode)):
            k32.SetConsoleMode(handle, (mode.value & ~0x0040) | 0x0080)  # bỏ QUICK_EDIT, giữ EXTENDED_FLAGS
    except Exception:  # noqa: BLE001 — không tắt được thì vẫn chạy bình thường
        pass


def wait_up(port, proc, seconds=240):
    """Chờ server mở cổng. Lần đầu trên máy chậm / có diệt virus quét file có thể mất vài phút."""
    start = time.time()
    next_note = start + 15
    while time.time() - start < seconds:
        if proc.poll() is not None:
            return 'exited'
        try:
            with socket.create_connection(('127.0.0.1', port), timeout=1):
                return 'ok'
        except OSError:
            time.sleep(0.3)
        if time.time() > next_note:
            say(f'Vẫn đang khởi động ({int(time.time() - start)} giây)... lần đầu có thể hơi lâu, đừng bấm vào cửa sổ này.')
            next_note += 15
    return 'timeout'


def main():
    tat_che_do_chon_chu()
    say()
    say('BẢNG VẼ AI — chạy trên máy này')
    say('=' * 46)
    port = already_running()
    if port:
        url = f'http://127.0.0.1:{port}/'
        say(f'Bảng vẽ đang chạy sẵn → mở {url}')
        webbrowser.open(url)
        time.sleep(2)
        return

    env = build_env()
    say('Đang chuẩn bị dữ liệu...')
    manage(env, 'migrate', '--no-input')
    manage(env, 'collectstatic', '--no-input')

    port = free_port()
    url = f'http://127.0.0.1:{port}/'
    proc = subprocess.Popen([sys.executable, MANAGE, 'runserver', f'127.0.0.1:{port}', '--noreload'], cwd=ROOT, env=env)
    status = wait_up(port, proc)
    if status != 'ok':
        if status == 'exited':
            say(f'[LỖI] Bảng vẽ bị dừng (mã {proc.returncode}) — xem thông báo phía trên.')
        else:
            say('[LỖI] Chờ 4 phút mà Bảng vẽ chưa mở được. Có thể máy quá chậm hoặc phần mềm diệt virus đang chặn.')
            proc.kill()
        say('Hãy chụp màn hình cửa sổ này, rồi bấm đúp lại CHAY_BANG_VE.bat để thử lần nữa.')
        sys.exit(1)
    PORT_FILE.write_text(str(port))
    webbrowser.open(url)
    say()
    say('=' * 46)
    say(f'Bảng vẽ AI đang chạy:  {url}')
    say('Trình duyệt đã tự mở. Nếu không thấy, chép địa chỉ trên vào trình duyệt.')
    say('Nhận dạng hình chạy bằng model tự train ngay trên máy này, không cần mạng.')
    say()
    say('ĐÓNG CỬA SỔ NÀY LÀ TẮT BẢNG VẼ (bảng đã lưu vẫn còn ở lần sau).')
    say('=' * 46)
    try:
        proc.wait()
    except KeyboardInterrupt:
        proc.terminate()


if __name__ == '__main__':
    main()
