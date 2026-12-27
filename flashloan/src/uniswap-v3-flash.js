'use strict';

const FEE_DENOMINATOR = 1_000_000n;

function asUint(value, field) {
  let parsed;
  try { parsed = typeof value === 'bigint' ? value : BigInt(value); }
  catch { throw new TypeError(field + ' must be an integer base-unit value'); }
  if (parsed < 0n) throw new RangeError(field + ' cannot be negative');
  return parsed;
}

function calculateUniswapV3FlashFee(amount, feePpm) {
  const borrowed = asUint(amount, 'amount');
  const fee = asUint(feePpm, 'feePpm');
  if (borrowed === 0n) throw new RangeError('amount must be positive');
  if (fee === 0n || fee >= FEE_DENOMINATOR) throw new RangeError('feePpm must be between 1 and 999999');
  // Uniswap V3 rounds flash fees up using FullMath.mulDivRoundingUp(amount, fee, 1e6).
  return ((borrowed * fee + FEE_DENOMINATOR - 1n) / FEE_DENOMINATOR).toString();
}

/**
 * A V3 pool's ERC-20 balance is only an upper bound for a one-sided flash.
 * The actual transaction must still be simulated against the target block.
 */
function evaluateUniswapV3FlashCapacity({ requestedAmount, poolTokenBalance, activeLiquidity, feePpm }) {
  const requested = asUint(requestedAmount ?? 0n, 'requestedAmount');
  const balance = asUint(poolTokenBalance, 'poolTokenBalance');
  const liquidity = asUint(activeLiquidity, 'activeLiquidity');
  const fee = asUint(feePpm, 'feePpm');
  if (fee >= FEE_DENOMINATOR) throw new RangeError('feePpm must be below 1000000');
  const feeRaw = requested > 0n && fee > 0n
    ? BigInt(calculateUniswapV3FlashFee(requested, fee))
    : null;
  const hasPoolLiquidity = liquidity > 0n;
  const hasTokenBalance = balance > 0n;
  const requestedFits = requested === 0n || requested <= balance;
  return Object.freeze({
    eligible: hasPoolLiquidity && hasTokenBalance && requestedFits,
    requestedAmountRaw: requested.toString(),
    availableUpperBoundRaw: balance.toString(),
    activeLiquidityRaw: liquidity.toString(),
    feePpm: fee.toString(),
    requestedFeeRaw: feeRaw === null ? null : feeRaw.toString(),
    status: !hasPoolLiquidity
      ? 'NO_ACTIVE_LIQUIDITY'
      : !hasTokenBalance
        ? 'NO_TOKEN_BALANCE'
        : !requestedFits
          ? 'REQUEST_EXCEEDS_POOL_BALANCE'
          : 'READ_UPPER_BOUND_AVAILABLE',
    capacitySemantics: 'POOL_TOKEN_BALANCE_UPPER_BOUND_NOT_EXECUTABLE_CAPACITY',
  });
}

module.exports = {
  FEE_DENOMINATOR: FEE_DENOMINATOR.toString(),
  calculateUniswapV3FlashFee,
  evaluateUniswapV3FlashCapacity,
};
