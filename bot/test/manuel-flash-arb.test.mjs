import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyManuelFlashArb, manuelFlashArbStatus } from '../src/manuel-flash-arb.mjs';

const uniPool = '0x1111111111111111111111111111111111111111';
const sushiPool = '0x2222222222222222222222222222222222222222';
const opportunity = {
  pair: 'WETH/USDC',
  buy: { dex: 'Uniswap V3', pool: uniPool, feeTier: 500 },
  sell: { dex: 'SushiSwap V2', pool: sushiPool, version: 'v2' },
};

test('recognizes the Arbitrum Aave V3 route with explicit DEX and pool metadata', () => {
  const result = classifyManuelFlashArb('arbitrum', opportunity);
  assert.equal(result?.chainId, '42161');
  assert.equal(result?.lender, 'Aave V3');
  assert.equal(result?.uniswapV3Fee, 500);
  assert.equal(result?.mode, 'QUOTE_ONLY');
  assert.equal(result?.liveExecutionEnabled, false);
});

test('route direction does not matter', () => {
  const result = classifyManuelFlashArb('42161', {
    ...opportunity, buy: opportunity.sell, sell: opportunity.buy,
  });
  assert.equal(result?.sushiSwapV2Pool, sushiPool);
  assert.equal(result?.uniswapV3Pool, uniPool);
});

test('rejects non-Arbitrum chains', () => {
  assert.equal(classifyManuelFlashArb('base', opportunity), null);
  assert.equal(classifyManuelFlashArb('8453', opportunity), null);
});

test('rejects missing or noncanonical pool addresses', () => {
  assert.equal(classifyManuelFlashArb('arbitrum', {
    ...opportunity, buy: { ...opportunity.buy, pool: '0x1' },
  }), null);
});

test('rejects missing or unsupported Uniswap V3 fee tiers', () => {
  assert.equal(classifyManuelFlashArb('arbitrum', {
    ...opportunity, buy: { dex: 'Uniswap V3', pool: uniPool },
  }), null);
  assert.equal(classifyManuelFlashArb('arbitrum', {
    ...opportunity, buy: { ...opportunity.buy, feeTier: 2500 },
  }), null);
});

test('rejects SushiSwap without explicit V2 identity', () => {
  assert.equal(classifyManuelFlashArb('arbitrum', {
    ...opportunity, sell: { dex: 'SushiSwap', pool: sushiPool },
  }), null);
});

test('status never claims live transaction execution', () => {
  assert.equal(manuelFlashArbStatus(true).mode, 'QUOTE_ONLY');
  assert.equal(manuelFlashArbStatus(true).liveExecutionEnabled, false);
  assert.equal(manuelFlashArbStatus(false).mode, 'DISABLED');
});