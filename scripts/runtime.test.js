import assert from 'node:assert/strict';
import test from 'node:test';
import { Writable } from 'node:stream';
import { once } from 'node:events';
import { Runtime } from '../build/runtime.js';

function fixture() {
  const rt = new Runtime(50);
  const sent = [];
  rt.child = { stdin: { write(line) { sent.push(JSON.parse(line)); } } };
  return { rt, sent };
}

test('stalled calls release all slots, late results do not resolve new writes', async () => {
  const { rt, sent } = fixture();
  const jobs = Array.from({ length: 64 }, () => rt.call('write'));
  assert.match((await rt.call('overflow')).content[0].text, /busy/);
  for (const result of await Promise.all(jobs)) assert.match(result.content[0].text, /timed out/);
  assert.equal(rt.waiting.size, 0);
  const next = rt.call('read');
  rt.receive({ id: 1, result: 'late' });
  assert.equal(rt.waiting.size, 1);
  rt.receive({ id: 65, result: 'current' });
  assert.equal(await next, 'current');
  assert.equal(sent.length, 65);
  assert.throws(() => rt.receive({ id: 66 }), /Unexpected/);
});

test('cancellation before and after dispatch does not retry or retain requests', async () => {
  const { rt, sent } = fixture();
  const c = new AbortController();
  const call = rt.call('write', {}, c.signal);
  c.abort();
  assert.match((await call).content[0].text, /cancelled/);
  assert.match((await rt.call('write', {}, c.signal)).content[0].text, /before dispatch/);
  assert.equal(sent.length, 1);
  assert.equal(rt.waiting.size, 0);
  rt.receive({ id: 1, result: 'late' });
});

test('catalog has a deadline and bridge failure releases active calls', async () => {
  const { rt } = fixture();
  await assert.rejects(rt.request({ op: 'catalog' }), /timed out/);
  const pending = rt.call('read');
  rt.fail(new Error('closed'));
  assert.match((await pending).content[0].text, /closed/);
  assert.equal(rt.waiting.size, 0);
});

function blockedPipe(timeout) {
  const rt = new Runtime(timeout);
  const sent = [];
  let finish;
  let killed = false;
  const stdin = new Writable({
    highWaterMark: 1024,
    write(chunk, encoding, done) {
      sent.push(JSON.parse(chunk.toString()));
      finish = done;
    },
  });
  rt.child = { stdin, kill() { killed = true; } };
  return { rt, stdin, sent, killed: () => killed, drain: () => finish() };
}

test('cancelled calls cannot grow a blocked pipe; drain resumes without replay', async () => {
  const { rt, stdin, sent, drain } = blockedPipe(2000);
  const controller = new AbortController();
  const call = rt.call('write', { text: 'a'.repeat(1024) }, controller.signal);
  controller.abort();
  await call;
  const size = stdin.writableLength;
  for (let i = 0; i < 192; i++) {
    assert.match((await rt.call('write')).content[0].text, /not dispatched/);
  }
  assert.equal(stdin.writableLength, size);
  assert.equal(rt.waiting.size, 0);
  const resumed = once(stdin, 'drain');
  drain();
  await resumed;
  const next = rt.call('read');
  rt.receive({ id: 1, result: 'late' });
  rt.receive({ id: 2, result: 'ok' });
  assert.equal(await next, 'ok');
  assert.deepEqual(sent.map(row => row.name), ['write', 'read']);
  drain();
  stdin.destroy();
});

test('permanently blocked pipe fails closed after the deadline', async () => {
  const { rt, stdin, killed } = blockedPipe(30);
  const closed = once(stdin, 'close');
  await rt.call('write', { text: 'b'.repeat(1024) });
  const guard = setTimeout(() => {}, 500);
  try { await closed; } finally { clearTimeout(guard); }
  assert.equal(killed(), true);
  assert.equal(stdin.listenerCount('drain'), 0);
  assert.match((await rt.call('read')).content[0].text, /stalled/);
});

test('oversized UTF-8 frames never enter the pipe', async () => {
  const { rt, sent } = fixture();
  const result = await rt.call('write', { text: '界'.repeat(12 * 1024 * 1024) });
  assert.match(result.content[0].text, /32 MiB/);
  assert.equal(sent.length, 0);
  assert.equal(rt.waiting.size, 0);
});
