import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  createChainAwareTaskPicker,
  createScanWorkerPool,
  resolveScanConcurrency,
} from '../src/scan-worker-pool.mjs';

test('scan pool scales naturally to all available tasks with no arbitrary eight-worker cap', () => {
  assert.equal(resolveScanConcurrency({ requested: '80', taskCount: 60 }), 60);
  assert.equal(resolveScanConcurrency({ requested: '24', taskCount: 60 }), 24);
  assert.equal(resolveScanConcurrency({ taskCount: 60, cpuCount: 2 }), 25);
  assert.equal(resolveScanConcurrency({ taskCount: 60, cpuCount: 2, bonusWorkers: 0 }), 24);
  assert.equal(resolveScanConcurrency({ taskCount: 60, cpuCount: 2, bonusWorkers: 3 }), 27);
  assert.equal(resolveScanConcurrency({ taskCount: 60, cpuCount: 1 }), 25);
  assert.equal(resolveScanConcurrency({ taskCount: 10, cpuCount: 8 }), 10);
  assert.equal(resolveScanConcurrency({ requested: '10000', taskCount: 0 }), 0);
  assert.equal(resolveScanConcurrency({ requested: 'not-a-number', taskCount: 5 }), 5);
});

test('round-robin work leasing permits multiple parallel tasks per chain', () => {
  const tasks = [
    { chain: 'bsc', tokenIn: 'A', tokenOut: 'B', amount: '10' },
    { chain: 'bsc', tokenIn: 'A', tokenOut: 'C', amount: '10' },
    { chain: 'bsc', tokenIn: 'B', tokenOut: 'C', amount: '10' },
    { chain: 'ethereum', tokenIn: 'A', tokenOut: 'B', amount: '10' },
    { chain: 'polygon', tokenIn: 'A', tokenOut: 'B', amount: '10' },
  ];
  const picker = createChainAwareTaskPicker(() => tasks, { maxPerChain: 3 });
  const a = picker.next();
  const b = picker.next();
  const c = picker.next();
  const d = picker.next();

  assert.deepEqual([a.chain, b.chain, c.chain, d.chain], ['bsc', 'bsc', 'bsc', 'ethereum']);
  const polygon = picker.next();
  assert.equal(polygon.chain, 'polygon');
  assert.equal(picker.next(), null, 'every available task has been leased');

  picker.release(polygon);
  picker.release(b);
  const next = picker.next();
  assert.equal(next.chain, 'bsc');
  assert.equal(next.task.tokenOut, 'C');
  picker.release(a);
  picker.release(c);
  picker.release(d);
  picker.release(next);
  assert.deepEqual(picker.snapshot(), {});
});

test('parallel scan workers process every task once up to the number of tasks', async () => {
  const tasks = Array.from({ length: 60 }, (_, index) => ({ id: index }));
  let cursor = 0;
  let active = 0;
  let maxActive = 0;
  const completed = [];
  const pool = createScanWorkerPool({
    concurrency: 60,
    maxConcurrency: tasks.length,
    minConcurrency: 2,
    intervalMs: 0,
    idlePollMs: 1,
    getNextTask: () => tasks[cursor++] || null,
    executeTask: async (claim) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await sleep(8);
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
  assert.equal(maxActive, 60, 'all task slots should be available when explicitly requested');
  assert.equal(pool.getStats().activeWorkers, 0);
  assert.equal(pool.getStats().maxAvailableWorkers, 60);
});

test('provider backpressure scales down concurrency and applies retry cooldown', async () => {
  let cursor = 0;
  let attempts = 0;
  const pool = createScanWorkerPool({
    concurrency: 12,
    maxConcurrency: 24,
    minConcurrency: 2,
    intervalMs: 0,
    idlePollMs: 1,
    backoffMs: 25,
    getNextTask: () => ({ id: cursor++ }),
    executeTask: async () => {
      attempts += 1;
      const error = new Error('RPC rate limit');
      error.status = 429;
      throw error;
    },
  });
  const done = pool.start();
  for (let attempt = 0; attempt < 100 && pool.getStats().activeWorkerLimit > 2; attempt += 1) {
    await sleep(2);
  }
  pool.stop();
  await done;

  assert.ok(attempts > 0);
  assert.ok(pool.getStats().providerThrottleEvents > 0);
  assert.ok(pool.getStats().activeWorkerLimit <= 6);
});

test('stable successful scans gradually restore concurrency after a provider cooldown', async () => {
  let cursor = 0;
  let failOnce = true;
  let lastConcurrency = 0;
  const pool = createScanWorkerPool({
    concurrency: 8,
    maxConcurrency: 12,
    minConcurrency: 2,
    intervalMs: 0,
    idlePollMs: 1,
    backoffMs: 5,
    successesToGrow: 1,
    getNextTask: () => ({ id: cursor++ }),
    executeTask: async () => {
      if (failOnce) {
        failOnce = false;
        const error = new Error('too many requests');
        error.status = 429;
        throw error;
      }
    },
    onConcurrencyChange: ({ current }) => { lastConcurrency = current; },
  });
  const done = pool.start();
  for (let attempt = 0; attempt < 100 && (lastConcurrency < 12 || pool.getStats().providerThrottleEvents === 0); attempt += 1) {
    await sleep(2);
  }
  pool.stop();
  await done;
  assert.ok(pool.getStats().providerThrottleEvents >= 1);
  assert.equal(lastConcurrency, 12);
});

test('concurrent provider throttle failures only halve the pool once per cooldown window', async () => {
  let cursor = 0;
  const pool = createScanWorkerPool({
    concurrency: 12,
    maxConcurrency: 24,
    minConcurrency: 2,
    intervalMs: 0,
    idlePollMs: 1,
    backoffMs: 80,
    getNextTask: () => ({ id: cursor++ }),
    executeTask: async () => {
      await sleep(5);
      const error = new Error('upstream temporarily unavailable');
      error.status = 503;
      throw error;
    },
  });
  const done = pool.start();
  for (let attempt = 0; attempt < 100 && pool.getStats().providerThrottleEvents < 12; attempt += 1) {
    await sleep(2);
  }
  const stats = pool.getStats();
  pool.stop();
  await done;

  assert.equal(stats.providerThrottleEvents, 12);
  assert.equal(stats.activeWorkerLimit, 6, 'concurrent failures must not cascade from 12 to the minimum');
});
