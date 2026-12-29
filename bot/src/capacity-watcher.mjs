import { setTimeout as sleep } from 'node:timers/promises';

/**
 * One dedicated background worker keeps per-chain flash-liquidity snapshots
 * warm, independently of quote-scan task workers. It processes chains
 * sequentially so provider-wide rate limits are respected.
 */
export function createCapacityWatcher({
  getChains,
  refreshChain,
  intervalMs = 15_000,
  sleepFn = sleep,
  onUpdate = () => {},
} = {}) {
  if (typeof getChains !== 'function') throw new TypeError('getChains must be a function');
  if (typeof refreshChain !== 'function') throw new TypeError('refreshChain must be a function');

  const interval = Math.max(12_500, Number(intervalMs) || 15_000);
  let stopRequested = false;
  let workerPromise = null;
  let cursor = 0;
  const stats = {
    workerId: 'capacity-watcher-1',
    role: 'FLASH_LOAN_LIQUIDITY_REFRESH',
    running: false,
    intervalMs: interval,
    cycles: 0,
    failures: 0,
    lastChain: null,
    lastStartedAt: null,
    lastCompletedAt: null,
    lastError: null,
  };

  function publish() {
    try { onUpdate({ ...stats }); } catch {}
  }

  async function run() {
    stats.running = true;
    publish();
    while (!stopRequested) {
      const chains = getChains();
      if (!Array.isArray(chains) || chains.length === 0) {
        stats.lastError = 'NO_CONFIGURED_CHAINS';
        publish();
        await sleepFn(interval);
        continue;
      }

      const chain = chains[cursor % chains.length];
      cursor = (cursor + 1) % chains.length;
      const chainId = typeof chain === 'string' ? chain : String(chain?.id || '');
      if (!chainId) {
        stats.failures += 1;
        stats.lastError = 'INVALID_CHAIN_ENTRY';
      } else {
        stats.lastChain = chainId;
        stats.lastStartedAt = new Date().toISOString();
        stats.lastError = null;
        publish();
        try {
          await refreshChain(chainId);
          stats.cycles += 1;
          stats.lastCompletedAt = new Date().toISOString();
        } catch (error) {
          stats.failures += 1;
          stats.lastError = String(error?.message || error).slice(0, 200);
        }
      }
      publish();
      if (!stopRequested) await sleepFn(interval);
    }
    stats.running = false;
    publish();
  }

  return Object.freeze({
    start() {
      if (!workerPromise) workerPromise = run();
      return workerPromise;
    },
    stop() {
      stopRequested = true;
    },
    getStats() {
      return { ...stats };
    },
  });
}
