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

test('registry records verified bytecode on all external providers but never enables executor execution', () => {
  const registry = loadDeploymentRegistry();
  assert.equal(registry.liveExecutionEnabled, false);
  assert.equal(registry.executor.multiProviderDeployed, false);
  assert.equal(registry.executor.v2FlashSwapDeployed, false);
  assert.match(registry.verificationPolicy.runtimeCodeCheck, /PASSED_IN_GITHUB_ACTIONS_RUN_/);
  for (const network of Object.values(registry.networks)) {
    assert.equal(network.runtimeCodeVerification.status, 'RUNTIME_CODE_PRESENT');
    assert.equal(network.runtimeCodeVerification.contracts['Aave V3 Pool'].hasRuntimeCode, true);
    assert.equal(network.runtimeCodeVerification.contracts['Aave AddressesProvider'].hasRuntimeCode, true);
    assert.equal(network.runtimeCodeVerification.contracts['Balancer V2 Vault'].hasRuntimeCode, true);
    assert.equal(network.runtimeCodeVerification.contracts['Uniswap V2 Factory'].hasRuntimeCode, true);
    assert.equal(network.runtimeCodeVerification.contracts['Uniswap V2 Router02'].hasRuntimeCode, true);
    assert.equal(network.uniswapV2.liveFlashSwapEnabled, false);
  }
});

test('read-only provider adapter loads verified addresses for the six configured networks', () => {
  const { getReadOnlyProviderConfig } = require('../src/deployment-registry');
  const config = getReadOnlyProviderConfig(1);
  assert.equal(config.aaveV3.pool, '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2');
  assert.equal(config.aaveV3.enabled, false);
  assert.equal(config.aaveV3.readOnlyProbeEnabled, true);
  assert.equal(config.balancerV2.enabled, false);
  assert.equal(config.uniswapV2.liveFlashSwapEnabled, false);
  assert.throws(() => getReadOnlyProviderConfig(99999), /No runtime-code-verified/);
});

test('example provider configuration is fully addressed but all execution switches remain off', () => {
  const config = JSON.parse(require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../config/providers.example.json'), 'utf8'));
  assert.equal(config.mode, 'observe');
  assert.equal(config.liveExecutionEnabled, false);
  assert.equal(config.strategies.v2FlashSwap.enabled, false);
  assert.equal(config.strategies.flashbots.submissionEnabled, false);
  for (const [chainId, chain] of Object.entries(config.chains)) {
    assert.ok(chain.providers.aaveV3.pool, chainId + ': missing Aave pool');
    assert.ok(chain.providers.balancerV2.vault, chainId + ': missing Balancer vault');
    assert.ok(chain.providers.uniswapV2.factory, chainId + ': missing V2 factory');
    assert.ok(chain.providers.uniswapV2.router02, chainId + ': missing V2 Router02');
    assert.equal(chain.providers.aaveV3.enabled, false);
    assert.equal(chain.providers.balancerV2.enabled, false);
    assert.equal(chain.providers.uniswapV2.enabled, false);
    assert.equal(chain.providers.uniswapV2.liveFlashSwapEnabled, false);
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
