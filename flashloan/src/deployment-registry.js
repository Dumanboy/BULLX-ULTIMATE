'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isAddress, getAddress } = require('ethers');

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
    for (const [label, address] of [
      ['Aave V3 Pool', network.aaveV3?.pool],
      ['Aave AddressesProvider', network.aaveV3?.addressesProvider],
      ['Balancer V2 Vault', network.balancerV2?.vault],
      ['Uniswap V2 Factory', network.uniswapV2?.factory],
      ['Uniswap V2 Router02', network.uniswapV2?.router02],
    ]) {
      if (!address || !isAddress(address)) errors.push(chainId + ': invalid ' + label + ' address');
      else if (getAddress(address) !== address) errors.push(chainId + ': non-checksummed ' + label + ' address');
    }
    if (network.uniswapV2?.liveFlashSwapEnabled !== false) errors.push(chainId + ': V2 live flash swap must remain disabled');
  }
  return { valid: errors.length === 0, errors };
}

module.exports = { REGISTRY_PATH, loadDeploymentRegistry, validateDeploymentRegistry };
