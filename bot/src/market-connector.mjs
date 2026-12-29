/**
 * Small connector boundary inspired by Hummingbot's adapter pattern.
 * Only currently configured BULLX Worker APIs are supported; no CEX or private mempool is claimed.
 */
export function createBullxWorkerConnector(request) {
  if (typeof request !== 'function') throw new TypeError('request must be a function');
  return Object.freeze({
    id: 'bullx-worker',
    async getScanOptions() {
      const result = await request('/api/scan-options');
      if (!Array.isArray(result?.chains)) throw new Error('BULLX scan-options response is malformed');
      return result.chains;
    },
    async scan(task) {
      const result = await request('/api/scan', {
        method: 'POST',
        body: { chain: task.chain, tokenIn: task.tokenIn, tokenOut: task.tokenOut, tokenInAddress: task.tokenInAddress, tokenOutAddress: task.tokenOutAddress, amount: task.amount },
        timeoutMs: 40_000,
      });
      if (!Array.isArray(result?.opportunities)) throw new Error('BULLX scan response is malformed');
      return result;
    },
    async getFlashLiquidity(chain) {
      return request('/api/flash-loans/liquidity?chain=' + encodeURIComponent(chain), { timeoutMs: 40_000 });
    },
    async getProviderSnapshot(chain) {
      return request('/api/flash-loans/providers?chain=' + encodeURIComponent(chain) + '&group=all', { timeoutMs: 40_000 });
    },
  });
}
