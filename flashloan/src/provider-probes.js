'use strict';

const { Contract, isAddress, getAddress } = require('ethers');
const { evaluateUniswapV3FlashCapacity } = require('./uniswap-v3-flash');

const ERC20_ABI = ['function balanceOf(address account) view returns (uint256)'];
const AAVE_POOL_ABI = ['function FLASHLOAN_PREMIUM_TOTAL() view returns (uint128)'];
const EIP3156_ABI = [
  'function maxFlashLoan(address token) view returns (uint256)',
  'function flashFee(address token,uint256 amount) view returns (uint256)',
];
const UNISWAP_V3_POOL_ABI = [
  'function token0() view returns (address)',
  'function token1() view returns (address)',
  'function fee() view returns (uint24)',
  'function liquidity() view returns (uint128)',
];

function address(value, label) {
  if (!isAddress(value)) throw new TypeError(`${label} is not a valid EVM address`);
  return getAddress(value);
}

function asString(value) {
  return BigInt(value).toString();
}

async function probeAaveV3({ provider, pool, reserveAToken, asset, requestedAmount, flashLoanEnabled }) {
  const tokenAddress = address(asset, 'asset');
  const aTokenAddress = address(reserveAToken, 'reserveAToken');
  const poolAddress = address(pool, 'pool');
  const aToken = new Contract(tokenAddress, ERC20_ABI, provider);
  const aavePool = new Contract(poolAddress, AAVE_POOL_ABI, provider);

  const [available, premiumBps] = await Promise.all([
    aToken.balanceOf(aTokenAddress),
    aavePool.FLASHLOAN_PREMIUM_TOTAL(),
  ]);
  const requested = requestedAmount == null ? 0n : BigInt(requestedAmount);
  const premium = BigInt(premiumBps);
  const fee = requested === 0n ? 0n : (requested * premium) / 10_000n;

  return {
    provider: 'AAVE_V3',
    asset: tokenAddress,
    availableRaw: asString(available),
    requestedFeeRaw: asString(fee),
    feeBps: asString(premium),
    flashLoanEnabled: flashLoanEnabled === true,
    eligible: flashLoanEnabled === true && BigInt(available) > 0n,
    status: flashLoanEnabled !== true ? 'FLASH_LOAN_DISABLED' : BigInt(available) > 0n ? 'READ_OK' : 'NO_LIQUIDITY',
    feeStatus: 'POOL_PREMIUM_READ',
  };
}

async function probeEip3156({ provider, lender, asset, requestedAmount }) {
  const lenderAddress = address(lender, 'lender');
  const tokenAddress = address(asset, 'asset');
  const contract = new Contract(lenderAddress, EIP3156_ABI, provider);
  const available = await contract.maxFlashLoan(tokenAddress);
  const requested = requestedAmount == null ? 0n : BigInt(requestedAmount);
  let fee = null;
  let feeStatus = 'NOT_REQUESTED';
  if (requested > 0n) {
    try {
      fee = await contract.flashFee(tokenAddress, requested);
      feeStatus = 'LIVE_FEE_READ';
    } catch {
      feeStatus = 'FEE_QUERY_FAILED';
    }
  }

  return {
    provider: 'EIP3156',
    lender: lenderAddress,
    asset: tokenAddress,
    availableRaw: asString(available),
    requestedFeeRaw: fee == null ? null : asString(fee),
    eligible: BigInt(available) > 0n,
    status: BigInt(available) > 0n ? 'READ_OK' : 'NO_LIQUIDITY',
    feeStatus,
  };
}

async function probeMorphoBlue({ provider, singleton, asset }) {
  const singletonAddress = address(singleton, 'singleton');
  const tokenAddress = address(asset, 'asset');
  const token = new Contract(tokenAddress, ERC20_ABI, provider);
  const available = await token.balanceOf(singletonAddress);

  return {
    provider: 'MORPHO_BLUE',
    singleton: singletonAddress,
    asset: tokenAddress,
    availableRaw: asString(available),
    requestedFeeRaw: '0',
    eligible: BigInt(available) > 0n,
    status: BigInt(available) > 0n ? 'READ_OK' : 'NO_LIQUIDITY',
    feeStatus: 'ZERO_FEE_BY_CURRENT_CORE_INTERFACE',
    note: 'Morpho flashLoan can use the singleton token balance; this is not a per-market borrow-capacity figure.',
  };
}

async function probeBalancerV2({ provider, vault, asset }) {
  const vaultAddress = address(vault, 'vault');
  const tokenAddress = address(asset, 'asset');
  const token = new Contract(tokenAddress, ERC20_ABI, provider);
  const available = await token.balanceOf(vaultAddress);

  return {
    provider: 'BALANCER_V2',
    vault: vaultAddress,
    asset: tokenAddress,
    availableRaw: asString(available),
    requestedFeeRaw: null,
    eligible: BigInt(available) > 0n,
    status: BigInt(available) > 0n ? 'READ_OK' : 'NO_LIQUIDITY',
    feeStatus: 'ACTUAL_FEE_REQUIRED_FROM_FLASHLOAN_CALLBACK',
  };
}


/**
 * A Uniswap V3 pool's ERC-20 balance is only a same-block upper bound. This
 * probe deliberately does not convert it into executable flash capacity.
 */
async function probeUniswapV3FlashPool({ provider, pool, asset, requestedAmount }) {
  const poolAddress = address(pool, 'pool');
  const tokenAddress = address(asset, 'asset');
  const poolContract = new Contract(poolAddress, UNISWAP_V3_POOL_ABI, provider);
  const blockNumber = await provider.getBlockNumber();
  const [token0Value, token1Value, feeValue, liquidityValue] = await Promise.all([
    poolContract.token0({ blockTag: blockNumber }),
    poolContract.token1({ blockTag: blockNumber }),
    poolContract.fee({ blockTag: blockNumber }),
    poolContract.liquidity({ blockTag: blockNumber }),
  ]);
  const token0 = address(token0Value, 'token0');
  const token1 = address(token1Value, 'token1');
  if (token0 === token1 || (tokenAddress !== token0 && tokenAddress !== token1)) {
    throw new TypeError('asset is not one of the pool tokens');
  }
  const token = new Contract(tokenAddress, ERC20_ABI, provider);
  const balance = await token.balanceOf(poolAddress, { blockTag: blockNumber });
  const result = evaluateUniswapV3FlashCapacity({
    requestedAmount: requestedAmount == null ? 0n : requestedAmount,
    poolTokenBalance: balance,
    activeLiquidity: liquidityValue,
    feePpm: feeValue,
  });
  return Object.freeze({
    provider: 'UNISWAP_V3_POOL_FLASH',
    pool: poolAddress,
    asset: tokenAddress,
    token0,
    token1,
    otherAsset: tokenAddress === token0 ? token1 : token0,
    ...result,
    blockNumber: Number(blockNumber),
    feeStatus: 'POOL_FEE_READ_AND_CALCULATED',
  });
}

module.exports = {
  probeAaveV3,
  probeEip3156,
  probeMorphoBlue,
  probeBalancerV2,
  probeUniswapV3FlashPool,
};
