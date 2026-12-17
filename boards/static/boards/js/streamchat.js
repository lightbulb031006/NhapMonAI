// Đọc phản hồi stream (text/event-stream) của /api/ai/chat — lời Thầy Bút hiện dần (AI_CHAT_STREAM, ai/stream.py).
// Thuần (không đụng DOM), chạy được trong node:test. Mỗi dòng `data:` là một JSON:
//   {t:'delta', text} phần chữ mới của "reply" | {t:'reset'} bỏ chữ đã hiện | {t:'status', text}
//   {t:'done', ...kết quả như JSON không stream, used} | {t:'error', error, status}
// Dòng bắt đầu bằng ':' (": ping") là comment giữ kết nối, bỏ qua.

export const STREAM_LOST = 'Mất kết nối giữa chừng, thầy cô hỏi lại giúp mình nhé';

// Bộ tách sự kiện SSE: feed(chuỗi) nhiều lần (chunk cắt ở đâu cũng được), end() khi hết dữ liệu.
export function createSSEParser(onEvent) {
  let buf = '';
  let data = [];
  const dispatch = () => {
    if (!data.length) return;
    const raw = data.join('\n');
    data = [];
    let ev;
    try { ev = JSON.parse(raw); } catch { return; }
    if (ev && typeof ev === 'object') onEvent(ev);
  };
  const line = (s) => {
    if (s === '') { dispatch(); return; }
    if (s[0] === ':') return;
    if (s.startsWith('data:')) data.push(s[5] === ' ' ? s.slice(6) : s.slice(5));
    // các trường khác (event:, id:, retry:) không dùng
  };
  return {
    feed(text) {
      buf += text;
      let i;
      while ((i = buf.search(/\r\n|\n|\r/)) >= 0) {
        // "\r" cuối chunk có thể là nửa đầu của "\r\n": chờ chunk sau
        if (buf[i] === '\r' && i === buf.length - 1) break;
        const n = buf[i] === '\r' && buf[i + 1] === '\n' ? 2 : 1;
        line(buf.slice(0, i));
        buf = buf.slice(i + n);
      }
    },
    end() {
      if (buf) { line(buf.replace(/\r$/, '')); buf = ''; }
      dispatch();
    },
  };
}

// Đọc hết một ReadableStream byte (response.body), giải mã UTF-8 đúng cả khi chữ bị cắt giữa các byte.
export async function readEventStream(body, onEvent) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  const p = createSSEParser(onEvent);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    p.feed(dec.decode(value, { stream: true }));
  }
  p.feed(dec.decode());
  p.end();
}

export function isEventStream(res) {
  return /text\/event-stream/i.test(res?.headers?.get?.('Content-Type') || '');
}

// Đọc stream trả lời của Thầy Bút: gọi onDelta / onReset / onStatus theo thứ tự; trả { data, used } khi có `done`.
// `error` → ném Error(câu báo) có .status; stream đứt trước `done` → ném Error(STREAM_LOST).
export async function consumeChatStream(res, { onDelta, onReset, onStatus } = {}) {
  let done = null, error = null;
  try {
    await readEventStream(res.body, (ev) => {
      if (done || error) return;
      if (ev.t === 'delta') { if (ev.text) onDelta?.(String(ev.text)); }
      else if (ev.t === 'reset') onReset?.();
      else if (ev.t === 'status') { if (ev.text) onStatus?.(String(ev.text)); }
      else if (ev.t === 'done') done = ev;
      else if (ev.t === 'error') error = ev;
    });
  } catch {
    if (!done && !error) throw new Error(STREAM_LOST);
  }
  if (error) {
    const e = new Error(error.error || STREAM_LOST);
    e.status = error.status;
    throw e;
  }
  if (!done) throw new Error(STREAM_LOST);
  const { t, used, ...data } = done; // eslint-disable-line no-unused-vars
  return { data, used: typeof used === 'string' ? used : '' };
}

// Chữ đang hiện dần trong bóng trả lời: cộng dồn, xóa khi reset.
export function streamText() {
  let text = '';
  return {
    add(t) { text += t; return text; },
    reset() { text = ''; return text; },
    get text() { return text; },
  };
}
