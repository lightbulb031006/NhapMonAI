import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_NET_ERRORS, SOLVE_MSG, isSolveJob, pollEvery, progressText, waitSolveJob,
} from '../../boards/static/boards/js/solvejob.js';

const RESULT = { gt: ['$AB=AC$'], kl: ['$\\hat B=\\hat C$'], parts: [{ name: 'a)', tree: { t: 'x', from: [] }, solution: ['…'] }], latency_ms: 51000 };
const FIRST = { job: 'J'.repeat(43), poll_ms: 3000 };

// Máy chủ giả: trả lần lượt các phản hồi trong `script` (phần tử là {status, data} hoặc Error = lỗi mạng).
function fakeServer(script) {
  const calls = [];
  const get = async (url) => {
    calls.push(url);
    const next = script.length > 1 ? script.shift() : script[0];
    if (next instanceof Error) throw next;
    return next;
  };
  return { get, calls };
}
function clock() {
  let t = 0;
  const slept = [];
  return { now: () => t, sleep: async (ms) => { slept.push(ms); t += ms; }, slept };
}
const running = (s) => ({ status: 200, data: { status: 'running', elapsed_s: s } });
const done = { status: 200, data: { status: 'done', ...RESULT } };

test('kết quả đồng bộ (mock / máy chủ cũ / hết chỗ chạy nền) trả luôn, không hỏi lại', async () => {
  const srv = fakeServer([done]);
  assert.equal(await waitSolveJob(RESULT, { get: srv.get }), RESULT);
  assert.equal(srv.calls.length, 0);
  assert.equal(isSolveJob(RESULT), false);
  assert.equal(isSolveJob({ job: '' }), false);
  assert.equal(isSolveJob(null), false);
  assert.equal(isSolveJob(FIRST), true);
});

test('running ×2 → done: trả kết quả (bỏ trường status), báo tiến độ, hỏi mỗi poll_ms', async () => {
  const srv = fakeServer([running(3), running(6), done]);
  const c = clock();
  const ticks = [];
  const r = await waitSolveJob(FIRST, { get: srv.get, sleep: c.sleep, now: c.now, onTick: (s) => ticks.push(s) });
  assert.deepEqual(r, RESULT);
  assert.equal('status' in r, false);
  assert.deepEqual(ticks, [3, 6]);
  assert.deepEqual(c.slept, [3000, 3000, 3000]);
  assert.equal(srv.calls[0], `/api/ai/solve/${FIRST.job}`);
});

test('lỗi của việc (vd hết hạn mức) → ném đúng thông báo máy chủ', async () => {
  const srv = fakeServer([{ status: 200, data: { status: 'error', error: 'Hôm nay mình đã dùng hết hạn mức rồi.', code: 429 } }]);
  await assert.rejects(waitSolveJob(FIRST, { get: srv.get, sleep: clock().sleep }), /hết hạn mức/);
});

test('lost / 404 → báo máy chủ vừa khởi động lại', async () => {
  for (const res of [{ status: 404, data: { status: 'lost', error: 'x' } }, { status: 404, data: null }]) {
    const srv = fakeServer([running(3), res]);
    await assert.rejects(waitSolveJob(FIRST, { get: srv.get, sleep: clock().sleep }), { message: SOLVE_MSG.lost });
  }
});

test('lỗi mạng / 502 tạm thời: thử tiếp rồi lấy được kết quả', async () => {
  const srv = fakeServer([new TypeError('Failed to fetch'), { status: 502, data: null }, running(9), done]);
  const c = clock();
  const r = await waitSolveJob(FIRST, { get: srv.get, sleep: c.sleep, now: c.now });
  assert.deepEqual(r, RESULT);
  assert.equal(srv.calls.length, 4);
  assert.equal(c.slept[1], 6000);  // sau lỗi thì chờ lâu hơn
});

test('lỗi mạng liên tiếp quá nhiều → báo mất kết nối', async () => {
  const srv = fakeServer([new TypeError('Failed to fetch')]);
  await assert.rejects(waitSolveJob(FIRST, { get: srv.get, sleep: clock().sleep }), { message: SOLVE_MSG.network });
  assert.equal(srv.calls.length, MAX_NET_ERRORS + 1);
});

test('429 (hỏi nhanh quá): chậm lại, không tính là lỗi', async () => {
  const many = Array.from({ length: MAX_NET_ERRORS + 3 }, () => ({ status: 429, data: { status: 'wait' } }));
  const srv = fakeServer([...many, done]);
  const c = clock();
  assert.deepEqual(await waitSolveJob(FIRST, { get: srv.get, sleep: c.sleep, now: c.now }), RESULT);
  assert.equal(c.slept.at(-1), 6000);
});

test('quá ~6 phút vẫn running → báo lâu quá, ngừng hỏi', async () => {
  const srv = fakeServer([running(1)]);
  const c = clock();
  await assert.rejects(waitSolveJob(FIRST, { get: srv.get, sleep: c.sleep, now: c.now }), { message: SOLVE_MSG.tooLong });
  assert.ok(c.now() <= 6 * 60 * 1000 + 3000);
  assert.ok(srv.calls.length >= 100 && srv.calls.length <= 121);
});

test('hủy (đóng khung chat / bấm Hủy) → ngừng hỏi, lỗi có cờ cancelled', async () => {
  const ctl = new AbortController();
  const srv = fakeServer([running(3)]);
  let n = 0;
  const p = waitSolveJob(FIRST, {
    get: srv.get, signal: ctl.signal, sleep: async () => {}, onTick: () => { if (++n === 2) ctl.abort(); },
  });
  await assert.rejects(p, (err) => err.cancelled === true && err.message === SOLVE_MSG.cancelled);
  assert.equal(srv.calls.length, 2);
});

test('hủy trong lúc chờ (sleep mặc định có setTimeout) dừng ngay', async () => {
  const ctl = new AbortController();
  const srv = fakeServer([running(3)]);
  const p = waitSolveJob({ ...FIRST, poll_ms: 10000 }, { get: srv.get, signal: ctl.signal });
  setTimeout(() => ctl.abort(), 20);
  const t0 = Date.now();
  await assert.rejects(p, (err) => err.cancelled === true);
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(srv.calls.length, 0);
});

test('pollEvery / progressText', () => {
  assert.equal(pollEvery(3000), 3000);
  assert.equal(pollEvery(50), 1000);
  assert.equal(pollEvery(1e9), 10000);
  assert.equal(pollEvery('x'), 3000);
  assert.equal(pollEvery(undefined), 3000);
  assert.equal(progressText(5), 'Thầy Bút đang suy nghĩ… 5 s');
  assert.match(progressText(42), /42 s \(bài khó có thể mất 2–4 phút\)/);
});
