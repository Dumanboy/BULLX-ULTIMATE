'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isAddress } = require('ethers');

const REGISTRY_PATH = path.resolve(__dirname, '../config/providers.verified-addresses.json');

function loadDeploymentRegistry() {
  const parsed = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
  if (parsed.schemaVersion !== 1 || parsed.liveExecutionEnabled !== false) {
    throw new Error('Unsupported or unsafe BULLX deployment registry');
  }
  return parsed;
}

function validateDeploymentRegistry(registry = loadDeploymentRegistry()) {
  const errors = [];
  if (registry.liveExecutionEnabled !== false) errors.push('Global live execution must remain disabled in the address registry');
  for (const [chainId, network] of Object.entries(registry.networks || {})) {
    if (Number(network.chainId) !== Number(chainId)) errors.push(chainId + ': chainId key mismatch');
    if (network.runtimeCodeVerification?.status !== 'RUNTIME_CODE_PRESENT') errors.push(chainId + ': runtime bytecode check is incomplete');
    for (const [label, address] of [
      ['Aave V3 Pool', network.aaveV3?.pool],
      ['Aave AddressesProvider', network.aaveV3?.addressesProvider],
      ['Balancer V2 Vault', network.balancerV2?.vault],
      ['Uniswap V2 Factory', network.uniswapV2?.factory],
      ['Uniswap V2 Router02', network.uniswapV2?.router02],
    ]) {
      if (!address || !isAddress(address)) errors.push(chainId + ': invalid ' + label + ' address');
    }
    if (network.uniswapV2?.liveFlashSwapEnabled !== false) errors.push(chainId + ': V2 live flash swap must remain disabled');
    for (const label of ['Aave V3 Pool','Aave AddressesProvider','Balancer V2 Vault','Uniswap V2 Factory','Uniswap V2 Router02']) {
      if (network.runtimeCodeVerification?.contracts?.[label]?.hasRuntimeCode !== true) errors.push(chainId + ': runtime code missing for ' + label);
    }
  }
  return { valid: errors.length === 0, errors };
}

function getReadOnlyProviderConfig(chainId, registry = loadDeploymentRegistry()) {
  const network = registry.networks[String(chainId)];
  if (!network || network.runtimeCodeVerification?.status !== 'RUNTIME_CODE_PRESENT') {
    throw new Error('No runtime-code-verified provider configuration for chain ' + chainId);
  }
  const code = network.runtimeCodeVerification.contracts || {};
  for (const label of ['Aave V3 Pool','Aave AddressesProvider','Balancer V2 Vault','Uniswap V2 Factory','Uniswap V2 Router02']) {
    if (code[label]?.hasRuntimeCode !== true) throw new Error('Runtime code missing for ' + label + ' on chain ' + chainId);
  }
  return Object.freeze({
    chainId: Number(chainId),
    aaveV3: Object.freeze({ enabled: false, readOnlyProbeEnabled: true, pool: network.aaveV3.pool, addressesProvider: network.aaveV3.addressesProvider }),
    balancerV2: Object.freeze({ enabled: false, readOnlyProbeEnabled: true, vault: network.balancerV2.vault }),
    uniswapV2: Object.freeze({ enabled: false, quoteProbeEnabled: true, liveFlashSwapEnabled: false, factory: network.uniswapV2.factory, router02: network.uniswapV2.router02, feeNumerator: network.uniswapV2.feeNumerator, feeDenominator: network.uniswapV2.feeDenominator })
  });
}
module.exports = { REGISTRY_PATH, loadDeploymentRegistry, validateDeploymentRegistry, getReadOnlyProviderConfig };
module.exports = { REGISTRY_PATH, loadDeploymentRegistry, validateDeploymentRegistry };
