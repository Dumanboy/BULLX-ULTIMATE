import { setTimeout as sleep } from 'node:timers/promises';

function positiveInteger(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.max(1, Math.trunc(number)) : fallback;
}

/**
 * There is no arbitrary global worker ceiling: the available scan-task count is
 * the natural maximum. Operators can request a target, and the pool may grow
 * toward every queued task while provider backpressure remains healthy.
 */
export function resolveScanConcurrency({ requested, taskCount, cpuCount = 2, defaultPerCpu = 12, bonusWorkers = 1 } = {}) {
  const availableTasks = positiveInteger(taskCount, 0);
  if (!availableTasks) return 0;
  const cpu = positiveInteger(cpuCount, 2);
  const perCpu = positiveInteger(defaultPerCpu, 12);
  const bonus = Number.isFinite(Number(bonusWorkers)) ? Math.max(0, Math.trunc(Number(bonusWorkers))) : 1;
  const defaultWorkers = Math.max(24, cpu * perCpu) + bonus;
  const target = positiveInteger(requested, defaultWorkers);
  return Math.min(availableTasks, target);
}

function taskKey(task) {
  return [
    String(task?.chain || '').toLowerCase(),
    String(task?.tokenIn || '').toUpperCase(),
    String(task?.tokenOut || '').toUpperCase(),
    String(task?.amount ?? ''),
  ].join('|');
}

/**
 * Work-stealing task picker. Multiple tasks may run on each chain; the
 * per-chain allowance is derived from the full worker-pool size, not fixed
 * to one worker per network. A specific task cannot be leased twice.
 */
export function createChainAwareTaskPicker(getTasks, { maxPerChain = Infinity } = {}) {
  if (typeof getTasks !== 'function') throw new TypeError('getTasks must be a function');
  const perChainLimit = Number.isFinite(Number(maxPerChain))
    ? Math.max(1, Math.trunc(Number(maxPerChain)))
    : Infinity;
  let cursor = 0;
  const activeByChain = new Map();
  const activeKeys = new Set();

  return Object.freeze({
    next() {
      const tasks = getTasks();
      if (!Array.isArray(tasks) || tasks.length === 0) return null;
      const length = tasks.length;
      for (let offset = 0; offset < length; offset += 1) {
        const index = (cursor + offset) % length;
        const task = tasks[index];
        const chain = String(task?.chain || '').toLowerCase();
        if (!chain) continue;
        const key = taskKey(task);
        if (activeKeys.has(key)) continue;
        if ((activeByChain.get(chain) || 0) >= perChainLimit) continue;

        activeKeys.add(key);
        activeByChain.set(chain, (activeByChain.get(chain) || 0) + 1);
        cursor = (index + 1) % length;
        let released = false;
        return {
          task,
          chain,
          key,
          release() {
            if (released) return;
            released = true;
            activeKeys.delete(key);
            const remaining = Math.max(0, (activeByChain.get(chain) || 1) - 1);
            if (remaining) activeByChain.set(chain, remaining);
            else activeByChain.delete(chain);
          },
        };
      }
      return null;
    },
    release(claim) {
      claim?.release?.();
    },
    snapshot() {
      return Object.fromEntries(activeByChain.entries());
    },
  });
}

function isProviderBackpressure(error) {
  const status = Number(error?.status || error?.statusCode || 0);
  const message = String(error?.message || error || '').toLowerCase();
  return status === 429 || status === 503
    || message.includes('rate limit')
    || message.includes('too many requests')
    || message.includes('temporarily unavailable');
}

function retryDelay(error, fallbackMs) {
  const seconds = Number(error?.retryAfter || error?.retryAfterSeconds || 0);
  const milliseconds = Number(error?.retryAfterMs || 0);
  return Math.min(30_000, Math.max(fallbackMs, milliseconds, seconds * 1_000));
}

export function createScanWorkerPool({
  concurrency = 24,
  maxConcurrency,
  minConcurrency = 2,
  intervalMs = 750,
  idlePollMs = 100,
  backoffMs = 2_000,
  successesToGrow = 20,
  getNextTask,
  releaseTask = (claim) => claim?.release?.(),
  executeTask,
  onWorkerStart = () => {},
  onWorkerFinish = () => {},
  onTaskError = () => {},
  onConcurrencyChange = () => {},
  sleepFn = sleep,
} = {}) {
  const maxWorkers = positiveInteger(maxConcurrency, positiveInteger(concurrency, 1));
  const minWorkers = Math.min(maxWorkers, positiveInteger(minConcurrency, 1));
  const initialWorkers = Math.min(maxWorkers, Math.max(minWorkers, positiveInteger(concurrency, minWorkers)));
  if (typeof getNextTask !== 'function') throw new TypeError('getNextTask must be a function');
  if (typeof executeTask !== 'function') throw new TypeError('executeTask must be a function');

  let desiredWorkers = initialWorkers;
  let started = false;
  let stopped = false;
  let donePromise = Promise.resolve();
  let cooldownUntil = 0;
  let stableSuccesses = 0;
  let totalCompleted = 0;
  let totalFailed = 0;
  let totalThrottled = 0;
  const active = new Map();

  function setConcurrency(next, reason) {
    const normalized = Math.min(maxWorkers, Math.max(minWorkers, Math.trunc(next)));
    if (normalized === desiredWorkers) return;
    const previous = desiredWorkers;
    desiredWorkers = normalized;
    try { onConcurrencyChange({ previous, current: normalized, maxWorkers, reason }); } catch {}
  }

  // Count every throttle, but treat concurrent 429/503 responses as one backpressure wave.
  // Only the first error per cooldown window halves concurrency; later errors extend cooldown.
  function applyBackpressure(error, reason) {
    totalThrottled += 1;
    const now = Date.now();
    if (now >= cooldownUntil) {
      setConcurrency(Math.floor(desiredWorkers / 2), reason);
    }
    cooldownUntil = Math.max(cooldownUntil, now + retryDelay(error, backoffMs));
  }

  async function runWorker(workerId) {
    while (!stopped) {
      if (workerId >= desiredWorkers) {
        await sleepFn(idlePollMs);
        continue;
      }

      const now = Date.now();
      if (now < cooldownUntil) {
        await sleepFn(Math.min(idlePollMs, cooldownUntil - now));
        continue;
      }

      let claim = null;
      try {
        claim = await getNextTask(workerId);
      } catch (error) {
        totalFailed += 1;
        stableSuccesses = 0;
        try { onTaskError(error, null, workerId); } catch {}
        if (isProviderBackpressure(error)) applyBackpressure(error, 'TASK_LEASE_BACKPRESSURE');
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
        try { onWorkerStart(workerId, claim, active.size); } catch {}
        await executeTask(claim, workerId);
        totalCompleted += 1;
        stableSuccesses += 1;
        if (stableSuccesses >= successesToGrow && desiredWorkers < maxWorkers) {
          stableSuccesses = 0;
          setConcurrency(desiredWorkers + 1, 'STABLE_THROUGHPUT_SCALE_UP');
        }
      } catch (error) {
        totalFailed += 1;
        stableSuccesses = 0;
        try { onTaskError(error, claim, workerId); } catch {}
        if (isProviderBackpressure(error)) applyBackpressure(error, 'PROVIDER_BACKPRESSURE');
      } finally {
        active.delete(workerId);
        try { releaseTask(claim, workerId); } catch {}
        try { onWorkerFinish(workerId, claim, active.size); } catch {}
      }

      const workerIntervalMs = Math.max(1, Number.isFinite(Number(intervalMs)) ? Math.max(0, Number(intervalMs)) : 750);
      const remaining = Math.max(0, workerIntervalMs - (Date.now() - startedAt));
      if (remaining > 0 && !stopped && workerId < desiredWorkers) await sleepFn(remaining);
    }
  }

  return Object.freeze({
    start() {
      if (!started) {
        started = true;
        donePromise = Promise.all(
          Array.from({ length: maxWorkers }, (_, workerId) => runWorker(workerId)),
        ).then(() => undefined);
      }
      return donePromise;
    },
    stop() {
      stopped = true;
    },
    getStats() {
      return {
        configuredWorkers: initialWorkers,
        activeWorkerLimit: desiredWorkers,
        maxAvailableWorkers: maxWorkers,
        activeWorkers: active.size,
        currentTasks: Object.fromEntries([...active.entries()].map(([id, claim]) => [id, claim?.task || claim])),
        completedTasks: totalCompleted,
        failedTasks: totalFailed,
        providerThrottleEvents: totalThrottled,
        cooldownRemainingMs: Math.max(0, cooldownUntil - Date.now()),
        stopped,
      };
    },
  });
}
