import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  enqueueWorkerTask,
  getWorkerTask,
  listWorkerTasks,
  processWorkerQueue,
  workerCapabilities,
} = require('../src/task-worker.cjs');

test('worker accepts only allowlisted task commands', () => {
  const task = enqueueWorkerTask({ command: 'STATUS', text: 'show bot status' });
  assert.equal(task.command, 'STATUS');
  assert.equal(task.status, 'queued');
  assert.throws(() => enqueueWorkerTask({ command: 'RUN_SHELL', text: 'rm -rf /' }), /Unsupported/);
  assert.equal(workerCapabilities().acceptsArbitraryShell, false);
});

test('worker processes tasks in order and records result', async () => {
  const first = enqueueWorkerTask({ command: 'PAUSE_SCANNER' });
  const second = enqueueWorkerTask({ command: 'RESUME_SCANNER' });
  const calls = [];
  await processWorkerQueue({
    PAUSE_SCANNER: async () => { calls.push('pause'); return { paused: true }; },
    RESUME_SCANNER: async () => { calls.push('resume'); return { paused: false }; },
  });
  assert.deepEqual(calls, ['pause', 'resume']);
  assert.equal(getWorkerTask(first.id).status, 'done');
  assert.equal(getWorkerTask(first.id).result.paused, true);
  assert.equal(getWorkerTask(second.id).status, 'done');
});

test('worker marks handler failures and exposes queue status', async () => {
  const task = enqueueWorkerTask({ command: 'ANALYTICS' });
  await processWorkerQueue({ ANALYTICS: async () => { throw new Error('test failure'); } });
  assert.equal(getWorkerTask(task.id).status, 'failed');
  assert.match(getWorkerTask(task.id).error, /test failure/);
  assert.ok(listWorkerTasks(10).some((item) => item.id === task.id));
});

test('worker capabilities never claim transaction signing or arbitrary shell access', () => {
  const capabilities = workerCapabilities();
  assert.equal(capabilities.signsTransactions, false);
  assert.equal(capabilities.broadcastsTransactions, false);
  assert.equal(capabilities.acceptsArbitraryShell, false);
});
