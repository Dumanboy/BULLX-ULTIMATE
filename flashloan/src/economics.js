'use strict';

function asUint(value, field) {
  let parsed;
  try {
    parsed = typeof value === 'bigint' ? value : BigInt(value);
  } catch {
    throw new TypeError(`${field} must be an integer amount in base units`);
  }
  if (parsed < 0n) throw new RangeError(`${field} cannot be negative`);
  return parsed;
}

/**
 * All values must be expressed in the same loan-token base units.
 * Gas/L1/MEV inputs must already be converted into that unit using fresh,
 * trusted prices. This routine deliberately uses BigInt only.
 */
function calculateNetProfit({
  amountIn,
  amountOut,
  flashFee = 0n,
  gasCost = 0n,
  l1Cost = 0n,
  slippageReserve = 0n,
  mevReserve = 0n,
}) {
  const input = asUint(amountIn, 'amountIn');
  const output = asUint(amountOut, 'amountOut');
  const fee = asUint(flashFee, 'flashFee');
  const gas = asUint(gasCost, 'gasCost');
  const l1 = asUint(l1Cost, 'l1Cost');
  const slippage = asUint(slippageReserve, 'slippageReserve');
  const mev = asUint(mevReserve, 'mevReserve');

  const gross = output - input;
  const totalCosts = fee + gas + l1 + slippage + mev;
  const net = gross - totalCosts;

  return Object.freeze({
    grossProfit: gross.toString(),
    totalCosts: totalCosts.toString(),
    netProfit: net.toString(),
    profitable: net > 0n,
  });
}

function capLoanAmount({ requested, providerLiquidity, perTradeLimit, dailyRemaining }) {
  const values = {
    requested: asUint(requested, 'requested'),
    providerLiquidity: asUint(providerLiquidity, 'providerLiquidity'),
    perTradeLimit: asUint(perTradeLimit, 'perTradeLimit'),
    dailyRemaining: asUint(dailyRemaining, 'dailyRemaining'),
  };
  return [
    values.requested,
    values.providerLiquidity,
    values.perTradeLimit,
    values.dailyRemaining,
  ].reduce((smallest, current) => current < smallest ? current : smallest).toString();
}

module.exports = { calculateNetProfit, capLoanAmount };
