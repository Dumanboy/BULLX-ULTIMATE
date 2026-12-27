import test from 'node:test';
import assert from 'node:assert/strict';
import { flashloanProviderStatus } from '../src/flashloan-provider-status.mjs';

test('bot integration status lists the supported flash provider classes', () => {
  const providers = flashloanProviderStatus();
  const byId = Object.fromEntries(providers.map((provider) => [provider.id, provider]));
  assert.ok(byId.AAVE_V3);
  assert.ok(byId.BALANCER_V2);
  assert.ok(byId.MORPHO_BLUE);
  assert.ok(byId.EIP3156);
  assert.ok(byId.UNISWAP_V2_FLASH_SWAP);
  assert.ok(byId.UNISWAP_V3_POOL_FLASH);
});

test('bot status keeps all provider live-execution flags disabled', () => {
  for (const provider of flashloanProviderStatus()) {
    assert.equal(provider.liveExecutionEnabled, false);
  }
  const providers = Object.fromEntries(flashloanProviderStatus().map((provider) => [provider.id, provider]));
  assert.equal(providers.DYDX_SOLO.mode, 'UNSUPPORTED');
  assert.equal(providers.FURUCOMBO.mode, 'UNSUPPORTED');
  assert.equal(providers.DEFI_SAVER.mode, 'READ_ONLY_OR_SOURCE_ONLY');
});
