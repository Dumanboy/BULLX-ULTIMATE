'use strict';

const PROVIDER_CATALOG = Object.freeze([
  {
    id: 'AAVE_V3',
    name: 'Aave V3',
    kind: 'FLASH_LOAN_LENDER',
    borrowerCallback: 'executeOperation',
    executorSource: 'IMPLEMENTED',
    capacityProbe: 'READ_ONLY',
    executionStatus: 'DEPLOYMENT_AND_AUDIT_REQUIRED',
  },
  {
    id: 'BALANCER_V2',
    name: 'Balancer V2 Vault',
    kind: 'FLASH_LOAN_LENDER',
    borrowerCallback: 'receiveFlashLoan',
    executorSource: 'IMPLEMENTED',
    capacityProbe: 'READ_ONLY_UPPER_BOUND',
    executionStatus: 'DEPLOYMENT_AND_AUDIT_REQUIRED',
  },
  {
    id: 'MORPHO_BLUE',
    name: 'Morpho Blue',
    kind: 'FLASH_LOAN_LENDER',
    borrowerCallback: 'onMorphoFlashLoan',
    executorSource: 'IMPLEMENTED',
    capacityProbe: 'READ_ONLY_SINGLETON_BALANCE',
    executionStatus: 'DEPLOYMENT_AND_AUDIT_REQUIRED',
  },
  {
    id: 'EIP3156',
    name: 'ERC-3156 compatible lender',
    kind: 'FLASH_LOAN_STANDARD',
    borrowerCallback: 'onFlashLoan',
    executorSource: 'GENERIC_INTERFACE_IMPLEMENTED',
    capacityProbe: 'LIVE_MAX_FLASH_LOAN_AND_FEE_WHEN_LENDER_REGISTERED',
    executionStatus: 'LENDER_REGISTRATION_AND_DEPLOYMENT_REQUIRED',
  },
  {
    id: 'UNISWAP_V2_FLASH_SWAP',
    name: 'Uniswap V2 / compatible V2 pairs',
    kind: 'AMM_FLASH_SWAP',
    borrowerCallback: 'uniswapV2Call / pancakeCall',
    executorSource: 'SEPARATE_EXECUTOR_IMPLEMENTED',
    capacityProbe: 'PAIR_RESERVE_UPPER_BOUND',
    executionStatus: 'DEPLOYMENT_FORK_TEST_AND_AUDIT_REQUIRED',
  },
  {
    id: 'UNISWAP_V3_POOL_FLASH',
    name: 'Uniswap V3 Flash Pool',
    kind: 'POOL_FLASH',
    borrowerCallback: 'uniswapV3FlashCallback',
    executorSource: 'IMPLEMENTED',
    capacityProbe: 'POOL_TOKEN_BALANCE_UPPER_BOUND',
    executionStatus: 'POOL_ALLOWLIST_DEPLOYMENT_FORK_TEST_AND_AUDIT_REQUIRED',
  },
  {
    id: 'DYDX_SOLO',
    name: 'dYdX Solo (historical)',
    kind: 'HISTORICAL_FLASH_LIQUIDITY',
    borrowerCallback: 'legacy callFunction / operate pattern',
    executorSource: 'NOT_SUPPORTED',
    capacityProbe: 'NOT_SUPPORTED',
    executionStatus: 'UNSUPPORTED_RETIRED_PRODUCT',
  },
  {
    id: 'FURUCOMBO',
    name: 'Furucombo',
    kind: 'DEFI_AGGREGATOR',
    borrowerCallback: null,
    executorSource: 'NOT_SUPPORTED',
    capacityProbe: 'NOT_SUPPORTED',
    executionStatus: 'PUBLIC_APP_RETIRED_AND_PUBLIC_EXECUTION_DISABLED',
  },
  {
    id: 'DEFI_SAVER',
    name: 'DeFi Saver Recipe Creator',
    kind: 'RECIPE_ORCHESTRATOR_NOT_A_LENDER',
    borrowerCallback: null,
    executorSource: 'NO_DIRECT_BULLX_RECIPE_ADAPTER',
    capacityProbe: 'PROTOCOL_SOURCES_MUST_BE_PROBED_DIRECTLY',
    executionStatus: 'SEPARATE_SMART_WALLET_RECIPE_INTEGRATION_REQUIRED',
    sourceProtocols: ['AAVE_V3', 'BALANCER_V2', 'MORPHO_BLUE', 'MAKER', 'SPARK', 'CURVE_CRVUSD'],
  },
  {
    id: 'SPARK',
    name: 'Spark',
    kind: 'FLASH_LIQUIDITY_SOURCE',
    borrowerCallback: 'Aave-compatible interface requires per-deployment verification',
    executorSource: 'NOT_CONFIGURED',
    capacityProbe: 'READ_ONLY_ONLY_WHERE_WORKER_SNAPSHOT_EXISTS',
    executionStatus: 'ADAPTER_AND_DEPLOYMENT_VERIFICATION_REQUIRED',
  },
  {
    id: 'CURVE_CRVUSD',
    name: 'Curve crvUSD FlashLender',
    kind: 'ERC3156_FLASH_LENDER',
    borrowerCallback: 'onFlashLoan',
    executorSource: 'GENERIC_CALLBACK_AVAILABLE_BUT_LENDER_NOT_ALLOWLISTED',
    capacityProbe: 'READ_ONLY_ONLY',
    executionStatus: 'LENDER_DEPLOYMENT_REGISTRATION_AND_FORK_TEST_REQUIRED',
  },
  {
    id: 'AAVE_GHO_FLASHMINTER',
    name: 'Aave GHO FlashMinter',
    kind: 'ERC3156_LIKE_FLASH_MINT',
    borrowerCallback: 'onFlashLoan',
    executorSource: 'GENERIC_CALLBACK_AVAILABLE_BUT_PROVIDER_NOT_ALLOWLISTED',
    capacityProbe: 'READ_ONLY_ONLY',
    executionStatus: 'PROVIDER_INTERFACE_AND_DEPLOYMENT_VERIFICATION_REQUIRED',
  },
]);

function getProviderCatalog() {
  return PROVIDER_CATALOG.map((provider) => ({
    ...provider,
    sourceProtocols: provider.sourceProtocols ? [...provider.sourceProtocols] : undefined,
    liveExecutionEnabled: false,
    mode: provider.executorSource === 'NOT_SUPPORTED' ? 'UNSUPPORTED' : 'READ_ONLY_OR_SOURCE_ONLY',
  }));
}

function getProviderCapability(id) {
  const item = PROVIDER_CATALOG.find((provider) => provider.id === String(id));
  return item ? { ...item, liveExecutionEnabled: false } : null;
}

module.exports = { PROVIDER_CATALOG, getProviderCatalog, getProviderCapability };
