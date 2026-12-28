'use strict';

const { Contract, isAddress, getAddress } = require('ethers');

const FACTORY_ABI = ['function getPair(address tokenA,address tokenB) view returns (address pair)'];
const PAIR_ABI = [
  'function token0() view returns (address)',
  'function token1() view returns (address)',
  'function getReserves() view returns (uint112 reserve0,uint112 reserve1,uint32 blockTimestampLast)',
];

function normalizeAddress(value, label) {
  if (!isAddress(value)) throw new TypeError(label + ' is not a valid EVM address');
  return getAddress(value);
}

/**
 * Read a canonical V2 pair. The reserve value is an upper bound only; this
 * function deliberately does not report it as executable flash-swap capacity.
 */
async function probeUniswapV2Pair({ provider, factory, asset, intermediate, feeNumerator, feeDenominator }) {
  const factoryAddress = normalizeAddress(factory, 'factory');
  const assetAddress = normalizeAddress(asset, 'asset');
  const intermediateAddress = normalizeAddress(intermediate, 'intermediate');
  if (assetAddress === intermediateAddress) throw new TypeError('asset and intermediate must differ');

  const factoryContract = new Contract(factoryAddress, FACTORY_ABI, provider);
  const pairValue = await factoryContract.getPair(assetAddress, intermediateAddress);
  if (!pairValue || pairValue === '0x0000000000000000000000000000000000000000') {
    return {
      provider: 'UNISWAP_V2_FLASH_SWAP',
      factory: factoryAddress,
      asset: assetAddress,
      intermediate: intermediateAddress,
      eligible: false,
      status: 'PAIR_NOT_FOUND',
    };
  }

  const pairAddress = normalizeAddress(pairValue, 'pair');
  const pair = new Contract(pairAddress, PAIR_ABI, provider);
  const [token0Value, token1Value, reserves, blockNumber] = await Promise.all([
    pair.token0(),
    pair.token1(),
    pair.getReserves(),
    provider.getBlockNumber(),
  ]);
  const token0 = normalizeAddress(token0Value, 'token0');
  const token1 = normalizeAddress(token1Value, 'token1');
  if (!((token0 === assetAddress && token1 === intermediateAddress) ||
        (token1 === assetAddress && token0 === intermediateAddress))) {
    return {
      provider: 'UNISWAP_V2_FLASH_SWAP',
      factory: factoryAddress,
      pair: pairAddress,
      eligible: false,
      status: 'PAIR_TOKEN_MISMATCH',
    };
  }

  const reserveAsset = token0 === assetAddress ? reserves.reserve0 : reserves.reserve1;
  const reserveIntermediate = token0 === assetAddress ? reserves.reserve1 : reserves.reserve0;
  return {
    provider: 'UNISWAP_V2_FLASH_SWAP',
    factory: factoryAddress,
    pair: pairAddress,
    asset: assetAddress,
    intermediate: intermediateAddress,
    pairReserveUpperBoundRaw: BigInt(reserveAsset).toString(),
    intermediateReserveRaw: BigInt(reserveIntermediate).toString(),
    feeNumerator: feeNumerator == null ? null : BigInt(feeNumerator).toString(),
    feeDenominator: feeDenominator == null ? null : BigInt(feeDenominator).toString(),
    eligible: BigInt(reserveAsset) > 0n && BigInt(reserveIntermediate) > 0n,
    status: BigInt(reserveAsset) > 0n && BigInt(reserveIntermediate) > 0n ? 'READ_OK' : 'NO_LIQUIDITY',
    blockNumber: Number(blockNumber),
    capacitySemantics: 'PAIR_RESERVE_UPPER_BOUND_NOT_EXECUTABLE_CAPACITY',
  };
}

module.exports = { probeUniswapV2Pair };
