// Ghi hoạt cảnh thành GIF (bộ mã hóa tự viết gif.js) hoặc video WebM (MediaRecorder + canvas.captureStream).
// Ghi TRỰC TIẾP trong lúc hoạt cảnh chạy trên bảng: mỗi khung gọi `paint(g, w, h)` vẽ vùng cần ghi vào canvas ra.
// Có bảng nhỏ báo tiến độ (xem trước, số giây / tối đa 30 giây), nút "Dừng & lưu" và "Hủy".
// Chuyển từ HinhHocTHCS (tác giả cho phép): anMakeGif / anMakeVideo / anExport (dòng 4636–4711) — họ dựng từng khung
// ngoài màn hình; ở đây các hoạt cảnh (phát lại, điểm chạy, biến hình, đồ thị, khai triển 3D) chạy theo thời gian thật
// nên ghi theo thời gian thật, GIF bỏ khung trùng và cộng dồn thời gian.
import { GifEncoder } from './gif.js';

export const MAX_MS = 30000;
const GIF_FPS = 10;
const VIDEO_TYPES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1', 'video/mp4'];

let active = null;
export const isRecording = () => !!active;

export function videoType() {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return null;
  return VIDEO_TYPES.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || null;
}

const CSS = `
.rec-panel{position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:12px;
  background:#fff;border:1px solid #d6dbe4;border-radius:14px;box-shadow:0 10px 30px rgba(16,32,58,.18);padding:8px 10px;
  font:500 14px system-ui,-apple-system,"Segoe UI",sans-serif;color:#1f2a37;max-width:calc(100vw - 24px)}
.rec-panel canvas{width:auto;height:auto;max-width:150px;max-height:84px;border-radius:6px;border:1px solid #e3e7ee;background:#f4f6fb}
.rec-info{display:flex;flex-direction:column;gap:6px;min-width:170px}
.rec-info b{font-weight:600}
.rec-info b::before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:#e03131;margin-right:6px;
  animation:rec-blink 1s steps(2) infinite}
.rec-panel.busy .rec-info b::before{background:#f08c00;animation:none}
.rec-bar{height:6px;border-radius:3px;background:#e9edf3;overflow:hidden}
.rec-bar i{display:block;height:100%;width:0;background:#e03131;transition:width .2s linear}
.rec-panel button{min-height:40px;min-width:40px;padding:0 12px;border-radius:10px;border:1px solid #d6dbe4;background:#f7f8fb;
  font:inherit;color:inherit;cursor:pointer}
.rec-panel button.pri{background:#1f2a37;border-color:#1f2a37;color:#fff}
.rec-panel button:disabled{opacity:.5;cursor:default}
@keyframes rec-blink{50%{opacity:.25}}
`;
function ensureCss() {
  if (document.getElementById('rec-css')) return;
  const st = document.createElement('style');
  st.id = 'rec-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}

const sec = (ms) => (ms / 1000).toFixed(1).replace('.', ',');
function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

/**
 * Bắt đầu ghi. opts:
 *  kind 'gif' | 'video'; name (tên tệp, không đuôi); size {w, h} (điểm ảnh của tệp ra);
 *  paint(g, w, h) vẽ khung hiện tại; restart() chạy hoạt cảnh từ đầu (gọi một lần lúc bắt đầu);
 *  done() → true khi hoạt cảnh đã chạy xong (ghi thêm holdMs rồi tự lưu); alive() → false nếu hoạt cảnh bị thoát (hủy ghi);
 *  toast(msg, opts) báo cho người dùng; onEnd() gọi khi xong/hủy (vẽ lại nút).
 */
export function startRecording(opts) {
  if (active) { opts.toast?.('Đang ghi một hoạt cảnh khác — dừng ghi trước nhé'); return false; }
  const { kind, size, paint } = opts;
  const holdMs = opts.holdMs ?? 1000;
  const say = opts.toast || (() => {});
  let mime = null;
  if (kind === 'video') {
    mime = videoType();
    if (!mime) { say('Trình duyệt này không ghi được video — thầy cô dùng GIF nhé', { error: true }); return false; }
  }
  ensureCss();
  const w = Math.max(2, Math.round(size.w / 2) * 2), h = Math.max(2, Math.round(size.h / 2) * 2);
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const g = out.getContext('2d', { willReadFrequently: kind === 'gif' });

  const panel = document.createElement('div');
  panel.className = 'rec-panel';
  panel.setAttribute('role', 'status');
  const info = document.createElement('div');
  info.className = 'rec-info';
  const label = document.createElement('b');
  const bar = document.createElement('div');
  bar.className = 'rec-bar';
  const fill = document.createElement('i');
  bar.append(fill);
  info.append(label, bar);
  const stopBtn = Object.assign(document.createElement('button'), { className: 'pri', textContent: '■ Dừng & lưu', title: 'Dừng ghi và lưu tệp ngay' });
  const cancelBtn = Object.assign(document.createElement('button'), { textContent: '✕ Hủy', title: 'Hủy, không lưu' });
  panel.append(out, info, stopBtn, cancelBtn);
  document.body.appendChild(panel);

  const what = kind === 'gif' ? 'GIF' : 'video';
  const st = active = { t0: 0, raf: 0, doneAt: 0, lastShot: -1e9, stopped: false, enc: null, rec: null, chunks: [], track: null };
  const draw = () => {
    g.save();
    try { paint(g, w, h); } finally { g.restore(); }
  };
  const ui = (now) => {
    const el = now - st.t0;
    label.textContent = `Đang ghi ${what}: ${sec(el)} / ${MAX_MS / 1000} giây`;
    fill.style.width = `${Math.min(100, (el / MAX_MS) * 100)}%`;
  };

  function cleanup() {
    cancelAnimationFrame(st.raf);
    st.track?.stop();
    panel.remove();
    if (active === st) active = null;
    opts.onEnd?.();
  }
  function cancel(msg) {
    if (st.stopped) return;
    st.stopped = true;
    if (st.rec && st.rec.state !== 'inactive') { st.rec.onstop = null; try { st.rec.stop(); } catch { /* bỏ qua */ } }
    cleanup();
    say(msg || `Đã hủy ghi ${what}`);
  }
  async function finish() {
    if (st.stopped) return;
    st.stopped = true;
    cancelAnimationFrame(st.raf);
    const endMs = performance.now() - st.t0;
    panel.classList.add('busy');
    stopBtn.disabled = true;
    label.textContent = `Đang tạo tệp ${what}…`;
    try {
      if (kind === 'gif') {
        await new Promise((r) => setTimeout(r, 0));
        const bytes = st.enc.finish(endMs);
        save(new Blob([bytes], { type: 'image/gif' }), `${opts.name}.gif`);
        say(`✓ Đã lưu ảnh động GIF (${sec(endMs)} giây, ${Math.max(1, Math.round(bytes.length / 1024))} KB). Chèn vào PowerPoint / Word: Chèn → Ảnh`);
      } else {
        const blob = await new Promise((ok) => {
          st.rec.onstop = () => ok(new Blob(st.chunks, { type: mime.split(';')[0] }));
          st.rec.stop();
        });
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        save(blob, `${opts.name}.${ext}`);
        say(`✓ Đã lưu video ${ext.toUpperCase()} (${sec(endMs)} giây)`);
      }
    } catch (err) {
      console.error(err);
      say(`⚠ Chưa lưu được ${what} (${err.message})`, { error: true });
    } finally {
      cleanup();
    }
  }
  stopBtn.addEventListener('click', () => finish());
  cancelBtn.addEventListener('click', () => cancel());

  try {
    opts.restart?.();
  } catch (err) {
    console.error(err);
    st.stopped = true;
    cleanup();
    say('⚠ Chưa chạy lại được hoạt cảnh để ghi', { error: true });
    return false;
  }
  draw();
  if (kind === 'gif') {
    st.enc = new GifEncoder(w, h);
  } else {
    let stream;
    try {
      stream = out.captureStream(0); // khung chỉ được gửi khi gọi requestFrame (đúng lúc mình vẽ xong)
      st.track = stream.getVideoTracks()[0];
      if (!st.track?.requestFrame) { st.track?.stop(); stream = out.captureStream(30); st.track = stream.getVideoTracks()[0]; }
      st.rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6e6 });
    } catch (err) {
      st.stopped = true;
      cleanup();
      say(`⚠ Không ghi được video (${err.message}) — thầy cô dùng GIF nhé`, { error: true });
      return false;
    }
    st.rec.ondataavailable = (e) => { if (e.data?.size) st.chunks.push(e.data); };
    st.rec.start(500);
  }
  st.t0 = performance.now();

  function tick(now) {
    if (st.stopped) return;
    if (opts.alive && !opts.alive()) { cancel(`Hoạt cảnh đã thoát nên mình hủy ghi ${what}`); return; }
    const el = now - st.t0;
    if (kind === 'gif') {
      if (el - st.lastShot >= 1000 / GIF_FPS - 4) {
        st.lastShot = el;
        draw();
        st.enc.addFrame(g.getImageData(0, 0, w, h).data, el);
      }
    } else {
      draw();
      st.track.requestFrame?.();
    }
    ui(now);
    if (!st.doneAt && opts.done?.()) st.doneAt = now;
    if ((st.doneAt && now - st.doneAt >= holdMs) || el >= MAX_MS) { finish(); return; }
    st.raf = requestAnimationFrame(tick);
  }
  st.cancel = cancel;
  ui(st.t0);
  st.raf = requestAnimationFrame(tick);
  opts.onStart?.();
  return true;
}

// Hủy bản ghi đang chạy từ bên ngoài (vd. phím Esc).
export function cancelRecording() {
  active?.cancel?.();
}
