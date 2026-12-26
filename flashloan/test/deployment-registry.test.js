'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadDeploymentRegistry, validateDeploymentRegistry } = require('../src/deployment-registry');

test('official-address registry covers all six configured BULLX EVM networks', () => {
  const registry = loadDeploymentRegistry();
  assert.deepEqual(
    Object.keys(registry.networks).sort((a,b) => Number(a)-Number(b)),
    ['1','10','56','137','8453','42161']
  );
  const validation = validateDeploymentRegistry(registry);
  assert.equal(validation.valid, true, validation.errors.join('\\n'));
});

test('registry never claims runtime bytecode was verified or enables live execution', () => {
  const registry = loadDeploymentRegistry();
  assert.equal(registry.liveExecutionEnabled, false);
  assert.equal(registry.executor.multiProviderDeployed, false);
  assert.equal(registry.executor.v2FlashSwapDeployed, false);
  assert.equal(registry.verificationPolicy.runtimeCodeCheck, 'NOT_RUN_FROM_THIS_TOOL_SESSION: public RPC endpoints returned HTTP 403');
  for (const network of Object.values(registry.networks)) {
    assert.equal(network.uniswapV2.liveFlashSwapEnabled, false);
    assert.equal(network.aaveV3.readOnlyProbeEnabled, true);
    assert.equal(network.balancerV2.readOnlyProbeEnabled, true);
  }
});

test('per-asset base-unit caps are described for each deployed executor', () => {
  const multi = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../contracts/BullxMultiProviderFlashExecutor.sol'), 'utf8');
  const v2 = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../contracts/BullxUniswapV2FlashSwapExecutor.sol'), 'utf8');
  assert.match(multi, /function setAssetLimits\(address asset, uint256 maxLoanPerTx_, uint256 dailyLoanLimit_\)/);
  assert.match(multi, /maxLoanPerAsset\[plan\.asset\]/);
  assert.match(v2, /function setAssetLimits\(/);
  assert.match(v2, /maxAmountPerAsset\[asset\]/);
  assert.match(v2, /_consumeQuota\(borrowedAsset, amount\)/);
});
