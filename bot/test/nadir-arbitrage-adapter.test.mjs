import test from 'node:test';
import assert from 'node:assert/strict';
import {
  inspectNadirOpportunity,
  nadirIntegrationStatus,
  normalizeNadirDex,
} from '../src/nadir-arbitrage-adapter.mjs';

const quote = {
  pair: 'WETH/USDC',
  inputToken: 'USDC',
  outputToken: 'WETH',
  inputAmount: '1000',
  positiveNet: true,
  profitability: 'ESTIMATED_NET_PROFIT',
  netProfitUsd: '3.25',
  netProfitPercent: '0.24',
  buy: { dex: 'Uniswap V2', pool: '0xPoolA', tokenIn: 'USDC', tokenOut: 'WETH', chainId: 1 },
  sell: { dex: 'SushiSwap', pool: '0xPoolB', tokenIn: 'WETH', tokenOut: 'USDC', chainId: 1 },
};

test('maps upstream numeric DEX identifiers and common venue labels', () => {
  assert.equal(normalizeNadirDex(0), 'UNISWAP_V2');
  assert.equal(normalizeNadirDex(1), 'UNISWAP_V3');
  assert.equal(normalizeNadirDex(2), 'SUSHISWAP');
  assert.equal(normalizeNadirDex('Balancer Vault'), 'BALANCER_V2');
  assert.equal(normalizeNadirDex('Curve Finance'), 'CURVE');
  assert.equal(normalizeNadirDex('DODO Exchange'), 'DODO');
  assert.equal(normalizeNadirDex(99), null);
});

test('accepts a complete BULLX quote-backed cross-DEX route as compatible metadata', () => {
  const result = inspectNadirOpportunity(quote);
  assert.equal(result.compatible, true);
  assert.equal(result.strategy, 'CROSS_DEX');
  assert.equal(result.buyVenue, 'UNISWAP_V2');
  assert.equal(result.sellVenue, 'SUSHISWAP');
  assert.equal(result.executionEnabled, false);
  assert.deepEqual(result.reasons, []);
});

test('recognizes upstream numeric route fields but does not trust legacy estimates or missing pools', () => {
  const result = inspectNadirOpportunity({
    sourceDex: 1,
    targetDex: 2,
    sourceFee: 500,
    targetFee: 3000,
    pair: { tokenA: 'WETH', tokenB: 'USDC' },
    amountIn: '1000000000000000000',
    expectedProfit: '42',
  });
  assert.equal(result.buyVenue, 'UNISWAP_V3');
  assert.equal(result.sellVenue, 'SUSHISWAP');
  assert.equal(result.compatible, false);
  assert.ok(result.reasons.includes('POOL_METADATA_MISSING'));
  assert.ok(result.reasons.includes('BULLX_NET_QUOTE_REQUIRED'));
});

test('rejects a mismatched or cross-chain route', () => {
  const bad = {
    ...quote,
    sell: { ...quote.sell, tokenIn: 'DAI', chainId: 56 },
  };
  const result = inspectNadirOpportunity(bad);
  assert.equal(result.compatible, false);
  assert.ok(result.reasons.includes('SELL_INPUT_TOKEN_MISMATCH'));
  assert.ok(result.reasons.includes('CROSS_CHAIN_ROUTE_NOT_ATOMIC'));
});

test('registry reports a connected quote-only integration without enabling execution', () => {
  const status = nadirIntegrationStatus();
  assert.equal(status.status, 'CONNECTED_TO_BULLX_QUOTE_PIPELINE');
  assert.equal(status.mode, 'QUOTE_ONLY');
  assert.equal(status.executionEnabled, false);
  assert.equal(status.supportedVenueMetadata.length, 6);
});
