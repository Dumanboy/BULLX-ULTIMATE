'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateUniswapV3FlashFee,
  evaluateUniswapV3FlashCapacity,
} = require('../src/uniswap-v3-flash');

test('Uniswap V3 flash fee rounds up at 1e6 denominator', () => {
  assert.equal(calculateUniswapV3FlashFee(1_000_000n, 500), '500');
  assert.equal(calculateUniswapV3FlashFee(1_000_001n, 500), '501');
  assert.equal(calculateUniswapV3FlashFee(100n, 1), '1');
});

test('V3 pool balance is represented as an upper bound, not executable capacity', () => {
  const result = evaluateUniswapV3FlashCapacity({
    requestedAmount: 800n,
    poolTokenBalance: 1_000n,
    activeLiquidity: 20_000n,
    feePpm: 3_000,
  });
  assert.equal(result.eligible, true);
  assert.equal(result.availableUpperBoundRaw, '1000');
  assert.equal(result.requestedFeeRaw, '3');
  assert.equal(result.capacitySemantics, 'POOL_TOKEN_BALANCE_UPPER_BOUND_NOT_EXECUTABLE_CAPACITY');
});

test('rejects request larger than the pool token balance', () => {
  const result = evaluateUniswapV3FlashCapacity({
    requestedAmount: 1_001n,
    poolTokenBalance: 1_000n,
    activeLiquidity: 2_000n,
    feePpm: 500,
  });
  assert.equal(result.eligible, false);
  assert.equal(result.status, 'REQUEST_EXCEEDS_POOL_BALANCE');
});

test('requires active liquidity, token balance and a valid fee tier', () => {
  assert.equal(evaluateUniswapV3FlashCapacity({
    requestedAmount: 0n, poolTokenBalance: 100n, activeLiquidity: 0n, feePpm: 500,
  }).status, 'NO_ACTIVE_LIQUIDITY');
  assert.equal(evaluateUniswapV3FlashCapacity({
    requestedAmount: 0n, poolTokenBalance: 0n, activeLiquidity: 100n, feePpm: 500,
  }).status, 'NO_TOKEN_BALANCE');
  assert.throws(() => calculateUniswapV3FlashFee(1n, 0), /feePpm/);
  assert.throws(() => calculateUniswapV3FlashFee(1n, 1_000_000), /feePpm/);
  assert.throws(() => calculateUniswapV3FlashFee(-1n, 500), /cannot be negative/);
  assert.throws(() => calculateUniswapV3FlashFee('1.2', 500), /integer/);
});
