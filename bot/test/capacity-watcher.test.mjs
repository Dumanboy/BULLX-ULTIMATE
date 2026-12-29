import test from 'node:test';
import assert from 'node:assert/strict';
import { createCapacityWatcher } from '../src/capacity-watcher.mjs';

test('dedicated capacity worker refreshes every configured chain sequentially', async () => {
  const seen = [];
  let watcher;
  watcher = createCapacityWatcher({
    getChains: () => [{ id: 'ethereum' }, { id: 'arbitrum' }, { id: 'base' }],
    refreshChain: async (chain) => {
      seen.push(chain);
      if (seen.length === 3) watcher.stop();
    },
    intervalMs: 12_500,
    sleepFn: async () => {},
  });

  await watcher.start();
  assert.deepEqual(seen, ['ethereum', 'arbitrum', 'base']);
  assert.equal(watcher.getStats().cycles, 3);
  assert.equal(watcher.getStats().running, false);
  assert.equal(watcher.getStats().workerId, 'capacity-watcher-1');
});

test('capacity worker records a provider error and continues to the next chain', async () => {
  const seen = [];
  let watcher;
  watcher = createCapacityWatcher({
    getChains: () => ['ethereum', 'polygon'],
    refreshChain: async (chain) => {
      seen.push(chain);
      if (chain === 'ethereum') throw new Error('RPC unavailable');
      watcher.stop();
    },
    sleepFn: async () => {},
  });

  await watcher.start();
  assert.deepEqual(seen, ['ethereum', 'polygon']);
  assert.equal(watcher.getStats().failures, 1);
  assert.equal(watcher.getStats().cycles, 1);
  assert.equal(watcher.getStats().lastChain, 'polygon');
});
