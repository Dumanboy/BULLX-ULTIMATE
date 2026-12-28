'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { sameTokenRepayment, getAmountOut, getAmountIn, quoteTwoPoolFlashSwap } = require('../src/v2-flash-swap');

test('same-token flash-swap repayment rounds up and uses source-factory fee', () => {
  assert.equal(sameTokenRepayment(1000n, 997n, 1000n), '1004');
  assert.equal(sameTokenRepayment(1000n, 9975n, 10000n), '1003');
});

test('V2 amount-out and amount-in follow integer pair math', () => {
  assert.equal(getAmountOut(1000n, 100000n, 100000n, 997n, 1000n), '987');
  assert.equal(getAmountIn(1000n, 100000n, 100000n, 997n, 1000n), '1014');
});

test('two-pool flash-swap quote includes source pair repayment and external costs', () => {
  const quote = quoteTwoPoolFlashSwap({
    amountBorrowed: 1000n,
    firstReserveIn: 100000n,
    firstReserveOut: 200000n,
    secondReserveIn: 100000n,
    secondReserveOut: 300000n,
    sourceFeeNumerator: 997n,
    sourceFeeDenominator: 1000n,
    firstFeeNumerator: 997n,
    firstFeeDenominator: 1000n,
    secondFeeNumerator: 997n,
    secondFeeDenominator: 1000n,
    gasCost: 10n,
    l1Cost: 2n,
    slippageReserve: 3n,
    mevReserve: 5n,
  });
  assert.equal(quote.intermediateAmount, '1974');
  assert.equal(quote.finalOutput, '5790');
  assert.equal(quote.repayment, '1004');
  assert.equal(quote.estimatedCosts, '20');
  assert.equal(quote.netProfit, '4766');
  assert.equal(quote.profitable, true);
});

test('invalid fees, reserves and amounts are rejected', () => {
  assert.throws(() => sameTokenRepayment(1n, 1000n, 1000n), /fee/);
  assert.throws(() => getAmountOut(1n, 0n, 10n), /positive/);
  assert.throws(() => getAmountIn(10n, 10n, 10n), /invalid/);
});
