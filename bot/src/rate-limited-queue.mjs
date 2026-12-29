import { setTimeout as sleep } from 'node:timers/promises';

export function createRateLimitedQueue({
  intervalMs = 0,
  now = () => Date.now(),
  sleepFn = sleep,
} = {}) {
  const interval = Math.max(0, Number(intervalMs) || 0);
  let tail = Promise.resolve();
  let lastStartedAt = null;

  return function enqueue(operation) {
    if (typeof operation !== 'function') return Promise.reject(new TypeError('operation must be a function'));
    const run = tail.catch(() => undefined).then(async () => {
      if (lastStartedAt !== null && interval > 0) {
        const waitMs = Math.max(0, interval - (now() - lastStartedAt));
        if (waitMs > 0) await sleepFn(waitMs);
      }
      lastStartedAt = now();
      return operation();
    });
    tail = run.catch(() => undefined);
    return run;
  };
}
