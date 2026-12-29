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
test('any strictly positive net profit is eligible without a USD or percentage floor', () => {
  const base = { positiveNet: true, profitability: 'ESTIMATED_NET_PROFIT', netProfitUsd: '0.01', netProfitPercent: '0' };
  assert.equal(evaluateNetOpportunity(base).eligible, true);
  assert.equal(evaluateNetOpportunity({ ...base, netProfitUsd: '0.000001', netProfitPercent: '0.000001' }).eligible, true);
  assert.equal(evaluateNetOpportunity({ ...base, positiveNet: false }).eligible, false);
  assert.equal(evaluateNetOpportunity({ ...base, profitability: 'PARTIAL_ESTIMATE_L1_FEE_MISSING' }).eligible, false);
  assert.equal(evaluateNetOpportunity({ ...base, netProfitUsd: '0' }).reason, 'NET_NOT_POSITIVE');
  assert.equal(evaluateNetOpportunity({ ...base, netProfitUsd: '-0.01' }).reason, 'NET_NOT_POSITIVE');
  assert.equal(evaluateNetOpportunity({ ...base, netProfitPercent: '-0.01' }).reason, 'NET_FIELDS_INCONSISTENT');
  assert.equal(evaluateNetOpportunity({ ...base, notEvaluableReason: 'GAS_MISSING' }).reason, 'COST_MODEL_INCOMPLETE');
});
test('Aave capacity requires a fresh snapshot and an exact token contract address', () => {
  const address = '0x' + '11'.repeat(20);
  const opportunity = { inputToken: 'USDC', inputTokenAddress: address, inputAmount: '100.00' };
  const liquidity = { observedAt: new Date().toISOString(), assets: [{ symbol: 'USDC', asset: address, decimals: 6, flashLoanEnabled: true, eligible: true, meetsApplicationMinimum: true, availableLiquidity: '1000.0' }] };
  assert.equal(hasAaveFlashCapacity(opportunity, liquidity).available, true);
  assert.equal(hasAaveFlashCapacity({ ...opportunity, inputAmount: '1001' }, liquidity).available, false);
  assert.equal(hasAaveFlashCapacity(opportunity, { ...liquidity, assets: [{ ...liquidity.assets[0], flashLoanEnabled: false }] }).available, false);
  assert.equal(hasAaveFlashCapacity({ ...opportunity, inputTokenAddress: '0x' + '22'.repeat(20) }, liquidity).reason, 'AAVE_ASSET_ADDRESS_MISMATCH');
  assert.equal(hasAaveFlashCapacity({ inputToken: 'USDC', inputAmount: '100' }, liquidity).reason, 'TOKEN_CONTRACT_ADDRESS_MISSING');
  assert.equal(hasAaveFlashCapacity(opportunity, { ...liquidity, observedAt: '2020-01-01T00:00:00Z' }).reason, 'AAVE_CAPACITY_SNAPSHOT_STALE');
  assert.equal(hasAaveFlashCapacity(opportunity, { assets: liquidity.assets }).reason, 'AAVE_CAPACITY_TIMESTAMP_MISSING');
});
test('Aave capacity accepts positive sub-cent net profit without a dollar floor', () => {
  const address = '0x' + '55'.repeat(20);
  const observedAt = new Date().toISOString();
  const opportunity = {
    inputToken: 'USDC', inputTokenAddress: address, inputAmount: '1.00',
    positiveNet: true, profitability: 'ESTIMATED_NET_PROFIT',
    netProfitUsd: '0.000001', netProfitPercent: '0',
  };
  const snapshot = {
    aave: { observedAt, assets: [{
      symbol: 'USDC', asset: address, decimals: 6,
      flashLoanEnabled: true, eligible: true, meetsApplicationMinimum: true,
      availableLiquidity: '1000.0',
    }] },
    providers: { checkedAt: observedAt, providers: [] },
  };
  const result = hasSupportedFlashCapacity(opportunity, snapshot);
  assert.equal(result.available, true);
  assert.equal(result.provider, 'Aave V3');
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
  const address = '0x' + '33'.repeat(20);
  const opportunity = { inputToken: 'WETH', inputTokenAddress: address, inputAmount: '0.5', netProfitUsd: '0.01', netProfitPercent: '0.0001' };
  const snapshot = { aave: { observedAt: new Date().toISOString(), assets: [] }, providers: { checkedAt: new Date().toISOString(), providers: [{ protocol: 'Morpho Blue', assets: [
    { symbol: 'WETH', address, decimals: 18, availableLiquidity: '2.0', source: 'MORPHO_BLUE', borrowType: 'FLASH_LOAN', feeModel: 'ZERO_FEE' }
  ] }] } };
  const result = hasSupportedFlashCapacity(opportunity, snapshot);
  assert.equal(result.available, true);
  assert.equal(result.provider, 'Morpho Blue');
});
test('Morpho ordinary balances are not flash-loan capacity', () => {
  const address = '0x' + '33'.repeat(20);
  const opportunity = { inputToken: 'WETH', inputTokenAddress: address, inputAmount: '0.5' };
  const snapshot = { aave: { observedAt: new Date().toISOString(), assets: [] }, providers: { checkedAt: new Date().toISOString(), providers: [{ protocol: 'Morpho Blue', assets: [
    { symbol: 'WETH', address, decimals: 18, availableLiquidity: '2.0', source: 'MORPHO_BLUE', borrowType: 'COLLATERAL_BORROW', feeModel: 'ZERO_FEE' }
  ] }] } };
  assert.equal(hasSupportedFlashCapacity(opportunity, snapshot).available, false);
});

test('provider capacity is rejected when its timestamp is missing or stale', () => {
  const address = '0x' + '44'.repeat(20);
  const opportunity = { inputToken: 'WETH', inputTokenAddress: address, inputAmount: '0.5', netProfitUsd: '0.01', netProfitPercent: '0.0001' };
  const provider = { protocol: 'Morpho Blue', assets: [{ symbol: 'WETH', address, decimals: 18, availableLiquidity: '2', source: 'MORPHO_BLUE', borrowType: 'FLASH_LOAN', feeModel: 'ZERO_FEE' }] };
  const stale = hasSupportedFlashCapacity(opportunity, { aave: { observedAt: new Date().toISOString(), assets: [] }, providers: { checkedAt: '2020-01-01T00:00:00Z', providers: [provider] } });
  assert.equal(stale.available, false);
  assert.equal(stale.reason, 'CAPACITY_SNAPSHOT_STALE_OR_UNVERIFIABLE');
  const missing = hasSupportedFlashCapacity(opportunity, { aave: { observedAt: new Date().toISOString(), assets: [] }, providers: { providers: [provider] } });
  assert.equal(missing.available, false);
  assert.equal(missing.reason, 'CAPACITY_SNAPSHOT_STALE_OR_UNVERIFIABLE');
});
