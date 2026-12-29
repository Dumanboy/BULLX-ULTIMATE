import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimitedQueue } from '../src/rate-limited-queue.mjs';

test('rate-limited queue spaces starts and preserves request order', async () => {
  let clock = 0;
  const starts = [];
  const waits = [];
  const enqueue = createRateLimitedQueue({
    intervalMs: 1000,
    now: () => clock,
    sleepFn: async (ms) => { waits.push(ms); clock += ms; },
  });

  await Promise.all([
    enqueue(async () => { starts.push(clock); }),
    enqueue(async () => { starts.push(clock); }),
    enqueue(async () => { starts.push(clock); }),
  ]);

  assert.deepEqual(starts, [0, 1000, 2000]);
  assert.deepEqual(waits, [1000, 1000]);
});

test('failed operation does not poison later queued operations', async () => {
  let clock = 0;
  const enqueue = createRateLimitedQueue({
    intervalMs: 10,
    now: () => clock,
    sleepFn: async (ms) => { clock += ms; },
  });
  await assert.rejects(enqueue(async () => { throw new Error('test failure'); }), /test failure/);
  const result = await enqueue(async () => 'continued');
  assert.equal(result, 'continued');
});
