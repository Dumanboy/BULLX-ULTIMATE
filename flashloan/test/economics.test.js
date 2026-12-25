'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateNetProfit, capLoanAmount } = require('../src/economics');

test('net profit deducts flash fee, gas, L1, slippage and MEV reserves', () => {
  const result = calculateNetProfit({
    amountIn: 100_000_000n,
    amountOut: 100_800_000n,
    flashFee: 50_000n,
    gasCost: 200_000n,
    l1Cost: 40_000n,
    slippageReserve: 100_000n,
    mevReserve: 80_000n,
  });
  assert.equal(result.grossProfit, '800000');
  assert.equal(result.totalCosts, '470000');
  assert.equal(result.netProfit, '330000');
  assert.equal(result.profitable, true);
});

test('loss-making candidate stays rejected even when gross spread is positive', () => {
  const result = calculateNetProfit({
    amountIn: 1_000_000n,
    amountOut: 1_001_000n,
    flashFee: 100n,
    gasCost: 900n,
    l1Cost: 100n,
  });
  assert.equal(result.netProfit, '-100');
  assert.equal(result.profitable, false);
});

test('capacity cap respects requested amount, provider liquidity and BULLX limits', () => {
  assert.equal(capLoanAmount({
    requested: '5000000',
    providerLiquidity: '4200000',
    perTradeLimit: '4000000',
    dailyRemaining: '3900000',
  }), '3900000');
});

test('rejects negative and non-integer monetary inputs', () => {
  assert.throws(() => calculateNetProfit({ amountIn: -1, amountOut: 2 }), /negative/);
  assert.throws(() => capLoanAmount({
    requested: '1.2', providerLiquidity: 2, perTradeLimit: 2, dailyRemaining: 2,
  }), /integer/);
});
