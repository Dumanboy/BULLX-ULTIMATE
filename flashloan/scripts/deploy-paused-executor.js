'use strict';

// Deploys one executor only after an explicit local confirmation. It leaves the
// executor paused, with no providers, assets, adapters or operators allowlisted.
const { JsonRpcProvider, Wallet, ContractFactory, isAddress, getAddress, keccak256 } = require('ethers');
const path = require('node:path');
const fs = require('node:fs');

async function main() {
  const kind = String(process.env.BULLX_DEPLOY_CONTRACT || '').trim();
  const chainId = Number(process.env.CHAIN_ID || 0);
  const rpcUrl = String(process.env.RPC_URL || '');
  const privateKey = String(process.env.DEPLOYER_PRIVATE_KEY || '');
  const recipient = String(process.env.PROFIT_RECIPIENT || '');

  if (!['multi-provider', 'v2-flash-swap'].includes(kind)) throw new Error('BULLX_DEPLOY_CONTRACT must be multi-provider or v2-flash-swap');
  if (!Number.isSafeInteger(chainId) || chainId <= 0) throw new Error('CHAIN_ID must be a positive integer');
  if (!rpcUrl) throw new Error('RPC_URL is required');
  if (!/^0x[0-9a-fA-F]{64}$/.test(privateKey)) throw new Error('DEPLOYER_PRIVATE_KEY must be supplied locally as a 32-byte hex secret');
  if (!isAddress(recipient) || getAddress(recipient) !== recipient) throw new Error('PROFIT_RECIPIENT must be a checksummed EVM address');

  const provider = new JsonRpcProvider(rpcUrl);
  const signer = new Wallet(privateKey, provider);
  try {
    const network = await provider.getNetwork();
    if (Number(network.chainId) !== chainId) throw new Error('RPC chainId does not match CHAIN_ID');
    const balance = await provider.getBalance(signer.address);
    const contractName = kind === 'multi-provider'
      ? 'BullxMultiProviderFlashExecutor'
      : 'BullxUniswapV2FlashSwapExecutor';
    const artifactPath = path.resolve(__dirname, '../artifacts/' + contractName + '.json');
    if (!fs.existsSync(artifactPath)) throw new Error('Compile the Solidity artifacts before deployment: npm run compile');
    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
    let args;
    if (kind === 'multi-provider') {
      const maxFlashFeeBps = Number(process.env.MAX_FLASH_FEE_BPS || 100);
      const maxTradesPerDay = Number(process.env.MAX_TRADES_PER_DAY || 3);
      const cooldownSeconds = Number(process.env.COOLDOWN_SECONDS || 60);
      const maxDeadlineSeconds = Number(process.env.MAX_DEADLINE_SECONDS || 90);
      args = [recipient, maxFlashFeeBps, maxTradesPerDay, cooldownSeconds, maxDeadlineSeconds];
    } else {
      args = [recipient];
    }

    const factory = new ContractFactory(artifact.abi, artifact.bytecode, signer);
    const deployment = await factory.getDeployTransaction(...args);
    const gasEstimate = await provider.estimateGas({ ...deployment, from: signer.address });
    const feeData = await provider.getFeeData();
    process.stdout.write(JSON.stringify({
      action: 'DEPLOY_PAUSED_EXECUTOR',
      contract: contractName,
      chainId,
      deployer: signer.address,
      profitRecipient: recipient,
      executorStartsPaused: true,
      providersAllowlisted: false,
      assetsAllowlisted: false,
      adaptersAllowlisted: false,
      operatorsAllowlisted: false,
      gasEstimate: gasEstimate.toString(),
      maxFeePerGas: feeData.maxFeePerGas?.toString() || null,
      balanceWei: balance.toString(),
      confirmationRequired: 'Set BULLX_CONFIRM_DEPLOY=YES in this local shell to broadcast.',
    }, null, 2) + '\n');

    if (process.env.BULLX_CONFIRM_DEPLOY !== 'YES') {
      throw new Error('Deployment not broadcast. Set BULLX_CONFIRM_DEPLOY=YES only after reviewing chain, deployer, recipient and gas.');
    }
    const contract = await factory.deploy(...args, {
      gasLimit: gasEstimate * 120n / 100n,
    });
    const tx = contract.deploymentTransaction();
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error('Executor deployment transaction did not succeed');
    const address = await contract.getAddress();
    const code = await provider.getCode(address);
    if (code === '0x') throw new Error('Deployed executor has no runtime bytecode');
    process.stdout.write(JSON.stringify({
      status: 'DEPLOYED_PAUSED',
      contract: contractName,
      chainId,
      address,
      transactionHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      runtimeCodeBytes: (code.length - 2) / 2,
      runtimeCodeHash: keccak256(code),
      followUp: 'Configure per-asset limits and allowlists, test on a fork, obtain independent audit; do not unpause yet.',
    }, null, 2) + '\n');
  } finally {
    provider.destroy();
  }
}

main().catch(error => {
  process.stderr.write(String(error.stack || error) + '\n');
  process.exitCode = 1;
});
