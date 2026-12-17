import test from 'node:test';
import assert from 'node:assert/strict';
import { STREAM_LOST, consumeChatStream, createSSEParser, isEventStream, readEventStream, streamText } from '../../boards/static/boards/js/streamchat.js';

const sse = (evs) => ': stream\n\n' + evs.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + ': ping\n\n';
const DONE = { t: 'done', reply: 'Đồ thị $y=x^2$ là parabol.\nXong', build: [{ type: 'graph', expr: 'x^2' }], used: 'gpt' };
const EVS = [
  { t: 'status', text: 'Thầy Bút đang suy nghĩ…' },
  { t: 'delta', text: 'Bản hỏng' }, { t: 'reset' },
  { t: 'delta', text: 'Đồ thị $y=x^2$ ' }, { t: 'delta', text: 'là parabol.\nXong' },
  DONE,
];

function bodyOf(bytes, cuts) {
  // ReadableStream trả các khúc byte cắt tại các vị trí `cuts` (có thể giữa một chữ tiếng Việt nhiều byte)
  const parts = [];
  let last = 0;
  for (const c of [...cuts, bytes.length]) { parts.push(bytes.slice(last, c)); last = c; }
  return new ReadableStream({ start(ctl) { for (const p of parts) ctl.enqueue(p); ctl.close(); } });
}
const fakeRes = (text, cuts = [], type = 'text/event-stream; charset=utf-8') => {
  const bytes = new TextEncoder().encode(text);
  return { body: bodyOf(bytes, cuts), headers: new Headers({ 'Content-Type': type }) };
};

test('tách dòng, comment, nhiều dòng data, \\r\\n', () => {
  const got = [];
  const p = createSSEParser((e) => got.push(e));
  p.feed(': ping\r\n\r\ndata: {"t":"delta",');
  p.feed('"text":"a"}\r');
  p.feed('\n\r\ndata: {"t":\ndata: "reset"}\n\n');
  p.feed('data: khong-phai-json\n\n');
  p.feed('event: x\ndata: {"t":"done","n":1}');
  p.end();
  assert.deepEqual(got, [{ t: 'delta', text: 'a' }, { t: 'reset' }, { t: 'done', n: 1 }]);
});

test('chunk cắt tại MỌI vị trí (kể cả giữa byte UTF-8) → cùng chuỗi sự kiện', async () => {
  const text = sse(EVS);
  const n = new TextEncoder().encode(text).length;
  for (let i = 0; i <= n; i += 1) {
    const got = [];
    await readEventStream(fakeRes(text, [i]).body, (e) => got.push(e));
    assert.deepEqual(got, EVS, `cắt tại ${i}`);
  }
  const got = [];
  await readEventStream(fakeRes(text, [...Array(n).keys()].slice(1)).body, (e) => got.push(e)); // từng byte
  assert.deepEqual(got, EVS);
});

test('consumeChatStream: delta/reset/status theo thứ tự, trả data như JSON + used', async () => {
  const log = [];
  const box = streamText();
  const { data, used } = await consumeChatStream(fakeRes(sse(EVS), [7, 40, 41]), {
    onDelta: (t) => log.push(['d', box.add(t)]), onReset: () => log.push(['r', box.reset()]), onStatus: (t) => log.push(['s', t]),
  });
  assert.deepEqual(log, [['s', 'Thầy Bút đang suy nghĩ…'], ['d', 'Bản hỏng'], ['r', ''], ['d', 'Đồ thị $y=x^2$ '],
    ['d', 'Đồ thị $y=x^2$ là parabol.\nXong']]);
  assert.equal(used, 'gpt');
  assert.deepEqual(data, { reply: DONE.reply, build: DONE.build });
  assert.equal(box.text, data.reply);
});

test('sự kiện error → Error có câu báo và status', async () => {
  await assert.rejects(consumeChatStream(fakeRes(sse([{ t: 'delta', text: 'x' }, { t: 'error', error: 'Hết hạn mức', status: 429 }]))),
    (e) => e.message === 'Hết hạn mức' && e.status === 429);
});

test('stream đứt trước done → STREAM_LOST', async () => {
  await assert.rejects(consumeChatStream(fakeRes(sse([{ t: 'delta', text: 'x' }]))), new RegExp(STREAM_LOST));
  const broken = { body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('data: {"t":"delta","text":"a"}\n\n')); c.error(new Error('net')); } }) };
  await assert.rejects(consumeChatStream(broken), new RegExp(STREAM_LOST));
});

test('isEventStream phân biệt JSON (bị chặn lượt, không AI, máy chủ cũ) với stream', () => {
  assert.equal(isEventStream(fakeRes('', [], 'text/event-stream; charset=utf-8')), true);
  assert.equal(isEventStream(fakeRes('', [], 'application/json')), false);
  assert.equal(isEventStream(null), false);
});
