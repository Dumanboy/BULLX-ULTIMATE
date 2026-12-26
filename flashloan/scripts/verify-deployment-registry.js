'use strict';

const { JsonRpcProvider, keccak256 } = require('ethers');
const { loadDeploymentRegistry, validateDeploymentRegistry } = require('../src/deployment-registry');

async function main() {
  const registry = loadDeploymentRegistry();
  const schema = validateDeploymentRegistry(registry);
  if (!schema.valid) throw new Error(schema.errors.join('\n'));

  const results = [];
  for (const [chainId, network] of Object.entries(registry.networks)) {
    const rpcUrl = process.env['RPC_' + chainId];
    if (!rpcUrl) {
      results.push({ chainId: Number(chainId), network: network.name, status: 'SKIPPED_NO_RPC', contracts: [] });
      continue;
    }
    const provider = new JsonRpcProvider(rpcUrl);
    try {
      const actual = Number((await provider.getNetwork()).chainId);
      if (actual !== Number(chainId)) {
        results.push({ chainId: Number(chainId), network: network.name, status: 'CHAIN_ID_MISMATCH', actualChainId: actual, contracts: [] });
        continue;
      }
      const contracts = [];
      for (const [name, address] of [
        ['Aave V3 Pool', network.aaveV3.pool],
        ['Aave AddressesProvider', network.aaveV3.addressesProvider],
        ['Balancer V2 Vault', network.balancerV2.vault],
        ['Uniswap V2 Factory', network.uniswapV2.factory],
        ['Uniswap V2 Router02', network.uniswapV2.router02],
      ]) {
        const code = await provider.getCode(address);
        contracts.push({
          name,
          address,
          hasRuntimeCode: code !== '0x',
          runtimeCodeBytes: code === '0x' ? 0 : (code.length - 2) / 2,
          runtimeCodeHash: code === '0x' ? null : keccak256(code),
        });
      }
      results.push({
        chainId: Number(chainId),
        network: network.name,
        blockNumber: Number(await provider.getBlockNumber()),
        status: contracts.every(item => item.hasRuntimeCode) ? 'RUNTIME_CODE_PRESENT' : 'MISSING_RUNTIME_CODE',
        contracts,
      });
    } catch (error) {
      results.push({ chainId: Number(chainId), network: network.name, status: 'RPC_ERROR', error: String(error.message || error).slice(0, 240), contracts: [] });
    } finally {
      provider.destroy();
    }
  }

  process.stdout.write(JSON.stringify({
    registryStatus: registry.status,
    runtimeVerificationComplete: results.every(item => item.status === 'RUNTIME_CODE_PRESENT'),
    networks: results,
  }, null, 2) + '\n');

  if (results.some(item => item.status !== 'RUNTIME_CODE_PRESENT')) process.exitCode = 1;
}

main().catch(error => {
  process.stderr.write(String(error.stack || error) + '\n');
  process.exitCode = 1;
});
