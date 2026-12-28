import { setTimeout as sleep } from 'node:timers/promises';

const MAX_SCAN_WORKERS = 8;

export function normalizeScanConcurrency(value, fallback = 4) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(MAX_SCAN_WORKERS, Math.max(1, Math.trunc(fallbackNumber)))
    : 4;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return safeFallback;
  return Math.min(MAX_SCAN_WORKERS, Math.max(1, Math.trunc(parsed)));
}

export function createChainAwareTaskPicker(getTasks) {
  if (typeof getTasks !== 'function') throw new TypeError('getTasks must be a function');
  let cursor = 0;
  const activeChains = new Set();

  return Object.freeze({
    next() {
      const tasks = getTasks();
      if (!Array.isArray(tasks) || tasks.length === 0) return null;
      const length = tasks.length;
      for (let offset = 0; offset < length; offset += 1) {
        const index = (cursor + offset) % length;
        const task = tasks[index];
        const chain = String(task?.chain || '').toLowerCase();
        if (!chain || activeChains.has(chain)) continue;
        activeChains.add(chain);
        cursor = (index + 1) % length;
        return { task, chain };
      }
      return null;
    },
    release(claim) {
      const chain = String(claim?.chain || claim?.task?.chain || '').toLowerCase();
      if (chain) activeChains.delete(chain);
    },
    snapshot() {
      return [...activeChains];
    },
  });
}

export function createScanWorkerPool({
  concurrency = 4,
  intervalMs = 16_000,
  idlePollMs = 200,
  initialStaggerMs = 0,
  getNextTask,
  executeTask,
  onWorkerStart = () => {},
  onWorkerFinish = () => {},
  onTaskError = () => {},
  sleepFn = sleep,
} = {}) {
  const workerCount = normalizeScanConcurrency(concurrency);
  if (typeof getNextTask !== 'function') throw new TypeError('getNextTask must be a function');
  if (typeof executeTask !== 'function') throw new TypeError('executeTask must be a function');

  let started = false;
  let stopped = false;
  let donePromise = Promise.resolve();
  const active = new Map();

  async function runWorker(workerId) {
    if (workerId > 0 && initialStaggerMs > 0) {
      await sleepFn(initialStaggerMs * workerId);
    }

    while (!stopped) {
      let claim = null;
      try {
        claim = await getNextTask(workerId);
      } catch (error) {
        try { onTaskError(error, null, workerId); } catch {}
        await sleepFn(idlePollMs);
        continue;
      }

      if (!claim) {
        await sleepFn(idlePollMs);
        continue;
      }

      const startedAt = Date.now();
      active.set(workerId, claim);
      try {
        onWorkerStart(workerId, claim, active.size);
        await executeTask(claim, workerId);
      } catch (error) {
        try { onTaskError(error, claim, workerId); } catch {}
      } finally {
        active.delete(workerId);
        try { onWorkerFinish(workerId, claim, active.size); } catch {}
      }

      const remaining = Math.max(0, Number(intervalMs) - (Date.now() - startedAt));
      if (remaining > 0 && !stopped) await sleepFn(remaining);
    }
  }

  return Object.freeze({
    start() {
      if (!started) {
        started = true;
        donePromise = Promise.all(
          Array.from({ length: workerCount }, (_, workerId) => runWorker(workerId)),
        ).then(() => undefined);
      }
      return donePromise;
    },
    stop() {
      stopped = true;
    },
    getStats() {
      return {
        workerCount,
        activeWorkers: active.size,
        currentTasks: Object.fromEntries([...active.entries()].map(([id, claim]) => [id, claim?.task || claim])),
        stopped,
      };
    },
  });
}
