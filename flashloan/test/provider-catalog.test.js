'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getProviderCatalog, getProviderCapability } = require('../src/provider-catalog');

test('catalog distinguishes native flash loans, AMM flash swaps and ERC-3156 standards', () => {
  const catalog = getProviderCatalog();
  const byId = Object.fromEntries(catalog.map((entry) => [entry.id, entry]));
  assert.equal(byId.AAVE_V3.kind, 'FLASH_LOAN_LENDER');
  assert.equal(byId.BALANCER_V2.borrowerCallback, 'receiveFlashLoan');
  assert.equal(byId.MORPHO_BLUE.borrowerCallback, 'onMorphoFlashLoan');
  assert.equal(byId.EIP3156.kind, 'FLASH_LOAN_STANDARD');
  assert.equal(byId.UNISWAP_V2_FLASH_SWAP.kind, 'AMM_FLASH_SWAP');
  assert.equal(byId.UNISWAP_V3_POOL_FLASH.borrowerCallback, 'uniswapV3FlashCallback');
});

test('unsupported or orchestrator-only products are never advertised as lenders', () => {
  const catalog = getProviderCatalog();
  const byId = Object.fromEntries(catalog.map((entry) => [entry.id, entry]));
  assert.equal(byId.DYDX_SOLO.executionStatus, 'UNSUPPORTED_RETIRED_PRODUCT');
  assert.equal(byId.FURUCOMBO.executionStatus, 'PUBLIC_APP_RETIRED_AND_PUBLIC_EXECUTION_DISABLED');
  assert.equal(byId.DEFI_SAVER.kind, 'RECIPE_ORCHESTRATOR_NOT_A_LENDER');
  assert.equal(byId.DEFI_SAVER.executorSource, 'NO_DIRECT_BULLX_RECIPE_ADAPTER');
});

test('provider catalogue cannot enable live execution via public status metadata', () => {
  for (const entry of getProviderCatalog()) {
    assert.equal(entry.liveExecutionEnabled, false);
  }
  assert.equal(getProviderCapability('NOT_A_PROVIDER'), null);
});
