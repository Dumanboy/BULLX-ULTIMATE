import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  createChainAwareTaskPicker,
  createScanWorkerPool,
  normalizeScanConcurrency,
} from '../src/scan-worker-pool.mjs';

test('scan concurrency is bounded and safely normalizes configuration', () => {
  assert.equal(normalizeScanConcurrency(undefined), 4);
  assert.equal(normalizeScanConcurrency('6'), 6);
  assert.equal(normalizeScanConcurrency('99'), 8);
  assert.equal(normalizeScanConcurrency('0'), 1);
  assert.equal(normalizeScanConcurrency('not-a-number'), 4);
});

test('round-robin task picker keeps concurrent RPC scans on different chains', () => {
  const tasks = [
    { chain: 'bsc', pair: 'A/B', amount: '10' },
    { chain: 'bsc', pair: 'A/C', amount: '10' },
    { chain: 'ethereum', pair: 'A/B', amount: '10' },
    { chain: 'polygon', pair: 'A/B', amount: '10' },
    { chain: 'arbitrum', pair: 'A/B', amount: '10' },
  ];
  const picker = createChainAwareTaskPicker(() => tasks);
  const a = picker.next();
  const b = picker.next();
  const c = picker.next();
  const d = picker.next();

  assert.deepEqual([a.chain, b.chain, c.chain, d.chain], ['bsc', 'ethereum', 'polygon', 'arbitrum']);
  assert.equal(picker.next(), null, 'a chain can only have one active scan at a time');

  picker.release(b);
  const next = picker.next();
  assert.equal(next.chain, 'ethereum');
  picker.release(a);
  picker.release(c);
  picker.release(d);
  picker.release(next);
  assert.deepEqual(picker.snapshot(), []);
});

test('parallel scan workers process each task once and never exceed configured concurrency', async () => {
  const tasks = Array.from({ length: 24 }, (_, index) => ({ id: index }));
  let cursor = 0;
  let active = 0;
  let maxActive = 0;
  const completed = [];
  const pool = createScanWorkerPool({
    concurrency: 4,
    intervalMs: 0,
    idlePollMs: 1,
    getNextTask: () => tasks[cursor++] || null,
    executeTask: async (claim) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await sleep(12);
      completed.push(claim.id);
      active -= 1;
    },
  });

  const done = pool.start();
  for (let attempt = 0; attempt < 400 && completed.length < tasks.length; attempt += 1) {
    await sleep(5);
  }
  pool.stop();
  await done;

  assert.equal(completed.length, tasks.length);
  assert.equal(new Set(completed).size, tasks.length);
  assert.ok(maxActive > 1, 'scan work must overlap across workers');
  assert.ok(maxActive <= 4, 'scan work must respect the configured upper bound');
  assert.equal(pool.getStats().activeWorkers, 0);
});

test('scan pool honors pause-like empty task periods and resumes when work returns', async () => {
  let next = null;
  let processed = 0;
  const pool = createScanWorkerPool({
    concurrency: 2,
    intervalMs: 0,
    idlePollMs: 2,
    getNextTask: () => {
      const value = next;
      next = null;
      return value;
    },
    executeTask: async () => { processed += 1; },
  });
  const done = pool.start();
  await sleep(10);
  assert.equal(processed, 0);
  next = { task: { chain: 'base' } };
  for (let attempt = 0; attempt < 40 && processed === 0; attempt += 1) await sleep(2);
  pool.stop();
  await done;
  assert.equal(processed, 1);
});
