import test from 'node:test';
import assert from 'node:assert/strict';
import { flashloanProviderStatus } from '../src/flashloan-provider-status.mjs';

test('provider catalog exposes deployed read-only source groups', () => {
  const providers = Object.fromEntries(flashloanProviderStatus().map((provider) => [provider.id, provider]));
  for (const id of ['AAVE_V3', 'MORPHO_BLUE', 'DODO_V2', 'SPARK', 'BALANCER_V2', 'CURVE_CRVUSD', 'AAVE_GHO_FLASHMINTER', 'UNISWAP_V3_POOL_FLASH']) {
    assert.ok(providers[id], id + ' is present');
    assert.equal(providers[id].liveExecutionEnabled, false);
    assert.ok(providers[id].runtimeReadApi, id + ' read API is declared');
  }
  assert.equal(providers.AAVE_V3.runtimeReadApi, '/api/flash-loans/liquidity');
  assert.equal(providers.MORPHO_BLUE.runtimeReadGroup, 'core');
  assert.equal(providers.BALANCER_V2.capacitySemantics.includes('upper bound'), true);
});

test('protocol standard and retired/orchestrator entries are not misrepresented as lenders', () => {
  const providers = Object.fromEntries(flashloanProviderStatus().map((provider) => [provider.id, provider]));
  assert.equal(providers.EIP3156.kind, 'FLASH_LOAN_STANDARD');
  assert.equal(providers.DYDX_SOLO.mode, 'UNSUPPORTED');
  assert.equal(providers.FURUCOMBO.mode, 'UNSUPPORTED');
  assert.equal(providers.DEFI_SAVER.kind, 'RECIPE_ORCHESTRATOR_NOT_A_LENDER');
  assert.equal(providers.DEFI_SAVER.mode, 'ORCHESTRATOR_NO_DIRECT_ADAPTER');
  assert.equal(providers.EIP3156.mode, 'REGISTERED_LENDERS_READ_ONLY');
});

test('provider status never advertises live execution', () => {
  for (const provider of flashloanProviderStatus()) {
    assert.equal(provider.liveExecutionEnabled, false);
  }
});
