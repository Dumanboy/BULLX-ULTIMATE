import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUnits, evaluateNetOpportunity, hasAaveFlashCapacity, hasSupportedFlashCapacity, liveExecutionGate, makeOpportunityKey } from '../src/risk.mjs';

test('parseUnits preserves token base-unit precision', () => {
  assert.equal(parseUnits('12.345', 3), 12345n);
  assert.equal(parseUnits('100', 6), 100000000n);
});
test('parseUnits rejects excessive decimals and non-numeric inputs', () => {
  assert.throws(() => parseUnits('1.0001', 3), /too many/);
  assert.throws(() => parseUnits('1e6', 18), /decimal string/);
});
test('net opportunity requires strictly positive, evaluable net profit', () => {
  const base = { positiveNet: true, profitability: 'ESTIMATED_NET_PROFIT', netProfitUsd: '2.50', netProfitPercent: '0.50' };
  assert.equal(evaluateNetOpportunity(base, 0.5, 0.1).eligible, true);
  assert.equal(evaluateNetOpportunity({ ...base, positiveNet: false }).eligible, false);
  assert.equal(evaluateNetOpportunity({ ...base, profitability: 'PARTIAL_ESTIMATE_L1_FEE_MISSING' }).eligible, false);
  assert.equal(evaluateNetOpportunity({ ...base, netProfitUsd: '0.10' }, 0.5).eligible, false);
});
test('Aave capacity must be flash enabled, eligible, and large enough', () => {
  const opportunity = { inputToken: 'USDC', inputAmount: '100.00' };
  const liquidity = { assets: [{ symbol: 'USDC', decimals: 6, flashLoanEnabled: true, eligible: true, meetsApplicationMinimum: true, availableLiquidity: '1000.0' }] };
  assert.equal(hasAaveFlashCapacity(opportunity, liquidity).available, true);
  assert.equal(hasAaveFlashCapacity({ ...opportunity, inputAmount: '1001' }, liquidity).available, false);
  assert.equal(hasAaveFlashCapacity(opportunity, { assets: [{ ...liquidity.assets[0], flashLoanEnabled: false }] }).available, false);
});
test('opportunity key is stable and chain-scoped', () => {
  const op = { inputToken: 'USDC', outputToken: 'WETH', inputAmount: '100', buy: { pool: '0xABC' }, sell: { pool: '0xDEF' } };
  assert.equal(makeOpportunityKey('base', op), 'base|USDC|WETH|100|0xabc|0xdef');
  assert.notEqual(makeOpportunityKey('ethereum', op), makeOpportunityKey('base', op));
});
test('live execution is hard-disabled until a verified executor and signer exist', () => {
  assert.deepEqual(liveExecutionGate(), { enabled: false, reason: 'NO_VERIFIED_DEPLOYED_EXECUTOR_OR_APPROVED_SIGNER' });
});
test('Morpho Blue zero-fee flash liquidity validates only with explicit flash-loan evidence', () => {
  const opportunity = { inputToken: 'WETH', inputAmount: '0.5' };
  const snapshot = { aave: { assets: [] }, providers: { providers: [{ protocol: 'Morpho Blue', assets: [
    { symbol: 'WETH', decimals: 18, availableLiquidity: '2.0', source: 'MORPHO_BLUE', borrowType: 'FLASH_LOAN', feeModel: 'ZERO_FEE' }
  ] }] } };
  const result = hasSupportedFlashCapacity(opportunity, snapshot);
  assert.equal(result.available, true);
  assert.equal(result.provider, 'Morpho Blue');
});
test('Curve crvUSD ERC-3156 maxFlashLoan and fee snapshot can qualify for an alert', () => {
  const opportunity = { inputToken: 'crvUSD', inputAmount: '100' };
  const snapshot = { aave: { assets: [] }, providers: { providers: [{ protocol: 'Curve crvUSD FlashLender', assets: [
    { symbol: 'crvUSD', decimals: 18, availableLiquidity: '1000', source: 'CURVE_CRVUSD_FLASH', borrowType: 'ERC3156_FLASH_LOAN', feeModel: 'ERC3156_FEE' }
  ] }] } };
  const result = hasSupportedFlashCapacity(opportunity, snapshot);
  assert.equal(result.available, true);
  assert.equal(result.provider, 'Curve crvUSD FlashLender');
});
test('GHO FlashMinter bucket capacity is distinguished from ordinary token balance', () => {
  const opportunity = { inputToken: 'GHO', inputAmount: '100' };
  const snapshot = { aave: { assets: [] }, providers: { providers: [{ protocol: 'Aave GHO FlashMinter', assets: [
    { symbol: 'GHO', decimals: 18, availableLiquidity: '1000', source: 'AAVE_GHO_FLASHMINTER', borrowType: 'ERC3156_FLASH_MINT', feeModel: 'GHO_FLASHMINT_FEE' }
  ] }] } };
  assert.equal(hasSupportedFlashCapacity(opportunity, snapshot).available, true);
});
test('Balancer vault balance upper-bound is not promoted to confirmed capacity', () => {
  const opportunity = { inputToken: 'USDC', inputAmount: '100' };
  const snapshot = { aave: { assets: [] }, providers: { providers: [{ protocol: 'Balancer V2', assets: [
    { symbol: 'USDC', decimals: 6, availableLiquidity: '1000', source: 'BALANCER_V2_VAULT', borrowType: 'BALANCER_V2_FLASH_LOAN', feeModel: 'FEE_FROM_RECEIVE_FLASH_LOAN_CALLBACK', capacitySemantics: 'VAULT_BALANCE_UPPER_BOUND_NOT_EXECUTABLE_CAPACITY' }
  ] }] } };
  assert.equal(hasSupportedFlashCapacity(opportunity, snapshot).available, false);
});
test('Morpho ordinary balances are not flash-loan capacity', () => {
  const opportunity = { inputToken: 'WETH', inputAmount: '0.5' };
  const snapshot = { aave: { assets: [] }, providers: { providers: [{ protocol: 'Morpho Blue', assets: [
    { symbol: 'WETH', decimals: 18, availableLiquidity: '2.0', source: 'MORPHO_BLUE', borrowType: 'COLLATERAL_BORROW', feeModel: 'ZERO_FEE' }
  ] }] } };
  assert.equal(hasSupportedFlashCapacity(opportunity, snapshot).available, false);
});
