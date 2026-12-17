// NV-8 – Giải bài chạy nền: POST /api/ai/solve {background: true} trả ngay 202 {job, poll_ms}; trình duyệt hỏi lại
// GET /api/ai/solve/<job> tới khi xong (mỗi lần hỏi < 1 s nên không chạm mốc 100 s của Cloudflare, DeepSeek được suy luận).
// Module không phụ thuộc DOM (test: tests/js/solvejob.test.mjs); main.js truyền hàm hỏi máy chủ, hàm báo tiến độ, AbortSignal.
//
// Máy chủ trả: {status: 'running', elapsed_s} | {status: 'done', …kết quả như /api/ai/solve} | {status: 'error', error, code}
// | 404 {status: 'lost'} (worker khởi động lại / việc hết hạn). Phản hồi POST không có `job` (chế độ mock, máy chủ cũ, hết
// chỗ chạy nền) là kết quả đồng bộ → trả luôn như cũ.

export const SOLVE_MSG = {
  lost: 'Máy chủ vừa khởi động lại, thầy cô gửi lại đề nhé',
  network: 'Mình mất kết nối với máy chủ lúc chờ lời giải, thầy cô thử lại giúp mình nhé',
  tooLong: 'Bài này mình giải lâu quá, thầy cô thử lại hoặc chia nhỏ câu hỏi giúp mình nhé',
  failed: 'Kết quả lần này chưa dùng được, thầy cô thử lại giúp mình nhé.',
  cancelled: 'Đã dừng chờ lời giải',
};
export const MAX_WAIT_MS = 6 * 60 * 1000;  // hạn việc nền tối đa 330 s + 30 s chờ thêm
export const MAX_NET_ERRORS = 4;           // lỗi mạng / máy chủ tạm thời liên tiếp tối đa trước khi báo lỗi

/** Phản hồi POST là mã việc nền (chưa có kết quả)? */
export const isSolveJob = (data) => !!data && typeof data.job === 'string' && data.job.length > 0 && !Array.isArray(data.parts);

/** Khoảng hỏi lại (ms) theo máy chủ gợi ý, giới hạn 1–10 s; sai / thiếu → 3 s. */
export function pollEvery(ms) {
  const n = Number(ms);
  return Number.isFinite(n) && n > 0 ? Math.min(10000, Math.max(1000, n)) : 3000;
}

/** Câu tiến độ hiện ở bong bóng "đang chờ". */
export const progressText = (s) => `Thầy Bút đang suy nghĩ… ${Math.max(0, Math.round(Number(s) || 0))} s`
  + (s >= 20 ? ' (bài khó có thể mất 2–4 phút)' : '');

const cancelled = () => Object.assign(new Error(SOLVE_MSG.cancelled), { cancelled: true });

function defaultSleep(ms, signal) {
  return new Promise((resolve) => {
    const t = setTimeout(done, ms);
    function done() { clearTimeout(t); signal?.removeEventListener?.('abort', done); resolve(); }
    signal?.addEventListener?.('abort', done, { once: true });
  });
}

/**
 * Chờ kết quả giải bài.
 * first: JSON của POST /api/ai/solve. opts:
 *   get(url, signal) → Promise<{status, data}> (data: JSON hoặc null); ném lỗi khi lỗi mạng.
 *   onTick(giây đã chạy) — mỗi lần máy chủ báo đang chạy; signal: AbortSignal (đóng khung chat / bấm Hủy);
 *   sleep(ms, signal), now() — thay được khi test.
 * Trả kết quả (không có trường status); ném Error (err.cancelled = true khi bị hủy).
 */
export async function waitSolveJob(first, {
  get, onTick, signal, sleep = defaultSleep, now = () => Date.now(), maxWaitMs = MAX_WAIT_MS, maxNetErrors = MAX_NET_ERRORS,
} = {}) {
  if (!isSolveJob(first)) return first;
  const url = `/api/ai/solve/${encodeURIComponent(first.job)}`;
  const every = pollEvery(first.poll_ms);
  const start = now();
  let errors = 0, waitMore = false;
  for (;;) {
    if (signal?.aborted) throw cancelled();
    if (now() - start > maxWaitMs) throw new Error(SOLVE_MSG.tooLong);
    await sleep(errors || waitMore ? every * 2 : every, signal);
    if (signal?.aborted) throw cancelled();
    waitMore = false;
    let res;
    try {
      res = await get(url, signal);
    } catch {
      if (signal?.aborted) throw cancelled();
      if (++errors > maxNetErrors) throw new Error(SOLVE_MSG.network);
      continue;  // mất mạng tạm thời: hỏi lại sau
    }
    const status = Number(res?.status) || 0;
    const d = res?.data && typeof res.data === 'object' ? res.data : null;
    if (status === 404 || d?.status === 'lost') throw new Error(SOLVE_MSG.lost);
    if (status === 429) { waitMore = true; continue; }  // hỏi nhanh quá: chậm lại, không tính là lỗi
    if (!d || status >= 500 || status === 0) {         // máy chủ / proxy trục trặc tạm thời (502 của Cloudflare…)
      if (++errors > maxNetErrors) throw new Error(d?.error || SOLVE_MSG.network);
      continue;
    }
    errors = 0;
    if (d.status === 'running') {
      onTick?.(Number.isFinite(Number(d.elapsed_s)) ? Number(d.elapsed_s) : Math.round((now() - start) / 1000));
      continue;
    }
    if (d.status === 'done') {
      const { status: _s, ...result } = d;
      return result;
    }
    if (d.status === 'error') throw new Error(d.error || SOLVE_MSG.failed);
    throw new Error(d.error || (status >= 400 ? `lỗi ${status}` : SOLVE_MSG.failed));
  }
}
