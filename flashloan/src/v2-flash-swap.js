'use strict';

function uint(value, label) {
  let parsed;
  try { parsed = typeof value === 'bigint' ? value : BigInt(value); }
  catch { throw new TypeError(label + ' must be an integer base-unit value'); }
  if (parsed < 0n) throw new RangeError(label + ' cannot be negative');
  return parsed;
}

function feeConfig(feeNumerator = 997n, feeDenominator = 1000n) {
  const numerator = uint(feeNumerator, 'feeNumerator');
  const denominator = uint(feeDenominator, 'feeDenominator');
  if (numerator === 0n || denominator <= numerator) throw new RangeError('fee must satisfy 0 < numerator < denominator');
  return { numerator, denominator };
}

function ceilDiv(numerator, denominator) {
  if (denominator <= 0n) throw new RangeError('denominator must be positive');
  return numerator === 0n ? 0n : ((numerator - 1n) / denominator) + 1n;
}

function sameTokenRepayment(amountOut, feeNumerator = 997n, feeDenominator = 1000n) {
  const amount = uint(amountOut, 'amountOut');
  const fee = feeConfig(feeNumerator, feeDenominator);
  return ceilDiv(amount * fee.denominator, fee.numerator).toString();
}

function getAmountOut(amountIn, reserveIn, reserveOut, feeNumerator = 997n, feeDenominator = 1000n) {
  const input = uint(amountIn, 'amountIn');
  const rin = uint(reserveIn, 'reserveIn');
  const rout = uint(reserveOut, 'reserveOut');
  const fee = feeConfig(feeNumerator, feeDenominator);
  if (input === 0n || rin === 0n || rout === 0n) throw new RangeError('amount and reserves must be positive');
  const amountWithFee = input * fee.numerator;
  return ((amountWithFee * rout) / (rin * fee.denominator + amountWithFee)).toString();
}

function getAmountIn(amountOut, reserveIn, reserveOut, feeNumerator = 997n, feeDenominator = 1000n) {
  const output = uint(amountOut, 'amountOut');
  const rin = uint(reserveIn, 'reserveIn');
  const rout = uint(reserveOut, 'reserveOut');
  const fee = feeConfig(feeNumerator, feeDenominator);
  if (output === 0n || rin === 0n || rout === 0n || output >= rout) throw new RangeError('invalid amount or reserves');
  const numerator = rin * output * fee.denominator;
  const denominator = (rout - output) * fee.numerator;
  return (numerator / denominator + 1n).toString();
}

/**
 * Quote asset -> intermediate -> asset across two independent V2 pools.
 * All reserves and costs must use the corresponding token's base units.
 * This is a quote primitive, not a transaction simulator or profitability guarantee.
 */
function quoteTwoPoolFlashSwap({
  amountBorrowed,
  firstReserveIn,
  firstReserveOut,
  secondReserveIn,
  secondReserveOut,
  sourceFeeNumerator = 997n,
  sourceFeeDenominator = 1000n,
  firstFeeNumerator = 997n,
  firstFeeDenominator = 1000n,
  secondFeeNumerator = 997n,
  secondFeeDenominator = 1000n,
  gasCost = 0n,
  l1Cost = 0n,
  slippageReserve = 0n,
  mevReserve = 0n,
}) {
  const amount = uint(amountBorrowed, 'amountBorrowed');
  if (amount === 0n) throw new RangeError('amountBorrowed must be positive');
  const intermediate = BigInt(getAmountOut(amount, firstReserveIn, firstReserveOut, firstFeeNumerator, firstFeeDenominator));
  const finalOutput = BigInt(getAmountOut(intermediate, secondReserveIn, secondReserveOut, secondFeeNumerator, secondFeeDenominator));
  const repayment = BigInt(sameTokenRepayment(amount, sourceFeeNumerator, sourceFeeDenominator));
  const costs = [gasCost, l1Cost, slippageReserve, mevReserve]
    .map((value, index) => uint(value, ['gasCost', 'l1Cost', 'slippageReserve', 'mevReserve'][index]))
    .reduce((sum, item) => sum + item, 0n);
  const net = finalOutput - repayment - costs;
  return Object.freeze({
    intermediateAmount: intermediate.toString(),
    finalOutput: finalOutput.toString(),
    repayment: repayment.toString(),
    estimatedCosts: costs.toString(),
    netProfit: net.toString(),
    profitable: net > 0n,
  });
}

module.exports = { ceilDiv, sameTokenRepayment, getAmountOut, getAmountIn, quoteTwoPoolFlashSwap };
