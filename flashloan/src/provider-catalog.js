'use strict';

/**
 * Canonical BULLX provider catalog.
 *
 * This catalog describes protocol/provider classes and where read-only
 * capacity evidence can be obtained. It is not a lender registry for every
 * permissionless ERC-3156 deployment and never authorizes transaction signing.
 */
const PROVIDER_CATALOG = Object.freeze([
  {
    id: 'AAVE_V3',
    name: 'Aave V3',
    kind: 'FLASH_LOAN_LENDER',
    borrowerCallback: 'executeOperation',
    executorSource: 'IMPLEMENTED',
    capacityProbe: 'LIVE_AAVE_RESERVE_READ',
    runtimeReadApi: '/api/flash-loans/liquidity',
    runtimeReadGroup: null,
    capacitySemantics: 'Aave reserve liquidity and flash-loan eligibility from on-chain reserve reads',
    executionStatus: 'DEPLOYMENT_AND_AUDIT_REQUIRED',
  },
  {
    id: 'MORPHO_BLUE',
    name: 'Morpho Blue',
    kind: 'FLASH_LOAN_LENDER',
    borrowerCallback: 'onMorphoFlashLoan',
    executorSource: 'IMPLEMENTED',
    capacityProbe: 'READ_ONLY_SINGLETON_BALANCE',
    runtimeReadApi: '/api/flash-loans/providers',
    runtimeReadGroup: 'core',
    capacitySemantics: 'Morpho singleton token balance; not a per-market borrow-capacity figure',
    executionStatus: 'DEPLOYMENT_AND_AUDIT_REQUIRED',
  },
  {
    id: 'DODO_V2',
    name: 'DODO V2',
    kind: 'POOL_FLASH_LIQUIDITY',
    borrowerCallback: 'DVM/DPP/DSP flash-loan callback',
    executorSource: 'SOURCE_AND_READ_ADAPTER',
    capacityProbe: 'READ_ONLY_FACTORY_POOL_DISCOVERY',
    runtimeReadApi: '/api/flash-loans/providers',
    runtimeReadGroup: 'core',
    capacitySemantics: 'Configured token-pair pools discovered through DODO factories; pool balances are upper bounds',
    executionStatus: 'ADAPTER_FORK_TEST_AND_AUDIT_REQUIRED',
  },
  {
    id: 'SPARK',
    name: 'SparkLend',
    kind: 'FLASH_LOAN_LENDER',
    borrowerCallback: 'Aave-compatible callback; verify deployed interface',
    executorSource: 'NOT_CONFIGURED',
    capacityProbe: 'READ_ONLY_ETHEREUM_MAINNET',
    runtimeReadApi: '/api/flash-loans/providers',
    runtimeReadGroup: 'lending',
    capacitySemantics: 'Read-only SparkLend reserve probe on Ethereum mainnet only',
    executionStatus: 'ADAPTER_DEPLOYMENT_AND_FORK_TEST_REQUIRED',
  },
  {
    id: 'BALANCER_V2',
    name: 'Balancer V2 Vault',
    kind: 'FLASH_LOAN_LENDER',
    borrowerCallback: 'receiveFlashLoan',
    executorSource: 'IMPLEMENTED',
    capacityProbe: 'READ_ONLY_UPPER_BOUND',
    runtimeReadApi: '/api/flash-loans/providers',
    runtimeReadGroup: 'lending',
    capacitySemantics: 'Vault token balance is an upper bound; actual feeAmounts arrive in the callback',
    executionStatus: 'DEPLOYMENT_FORK_TEST_AND_AUDIT_REQUIRED',
  },
  {
    id: 'CURVE_CRVUSD',
    name: 'Curve crvUSD FlashLender',
    kind: 'ERC3156_FLASH_LENDER',
    borrowerCallback: 'onFlashLoan',
    executorSource: 'GENERIC_CALLBACK_AVAILABLE_BUT_LENDER_NOT_ALLOWLISTED',
    capacityProbe: 'READ_ONLY_ONLY',
    runtimeReadApi: '/api/flash-loans/providers',
    runtimeReadGroup: 'lending',
    capacitySemantics: 'Deployment-specific lender probe; ERC-3156 does not provide a global lender registry',
    executionStatus: 'LENDER_DEPLOYMENT_REGISTRATION_AND_FORK_TEST_REQUIRED',
  },
  {
    id: 'AAVE_GHO_FLASHMINTER',
    name: 'Aave GHO FlashMinter',
    kind: 'ERC3156_LIKE_FLASH_MINT',
    borrowerCallback: 'onFlashLoan',
    executorSource: 'GENERIC_CALLBACK_AVAILABLE_BUT_PROVIDER_NOT_ALLOWLISTED',
    capacityProbe: 'LIVE_MAX_FLASH_MINT_BUCKET',
    runtimeReadApi: '/api/flash-loans/providers',
    runtimeReadGroup: 'lending',
    capacitySemantics: 'Unused GHO facilitator bucket capacity and fee() from the configured FlashMinter',
    executionStatus: 'PROVIDER_INTERFACE_AND_DEPLOYMENT_VERIFICATION_REQUIRED',
  },
  {
    id: 'UNISWAP_V3_POOL_FLASH',
    name: 'Uniswap V3 / PancakeSwap V3 Pool Flash',
    kind: 'POOL_FLASH',
    borrowerCallback: 'uniswapV3FlashCallback',
    executorSource: 'IMPLEMENTED',
    capacityProbe: 'READ_ONLY_POOL_BALANCE_UPPER_BOUND',
    runtimeReadApi: '/api/flash-loans/providers',
    runtimeReadGroup: 'dex',
    capacitySemantics: 'Configured V3 pool token balances are an upper bound; active liquidity and callback fee must be verified',
    executionStatus: 'POOL_ALLOWLIST_DEPLOYMENT_FORK_TEST_AND_AUDIT_REQUIRED',
  },
  {
    id: 'UNISWAP_V2_FLASH_SWAP',
    name: 'Uniswap V2 / compatible V2 pairs',
    kind: 'AMM_FLASH_SWAP',
    borrowerCallback: 'uniswapV2Call / pancakeCall',
    executorSource: 'SEPARATE_EXECUTOR_IMPLEMENTED',
    capacityProbe: 'PAIR_RESERVE_UPPER_BOUND',
    runtimeReadApi: null,
    runtimeReadGroup: null,
    capacitySemantics: 'Pair reserves are not a flash-loan lender capacity quote',
    executionStatus: 'DEPLOYMENT_FORK_TEST_AND_AUDIT_REQUIRED',
  },
  {
    id: 'EIP3156',
    name: 'ERC-3156 compatible lender standard',
    kind: 'FLASH_LOAN_STANDARD',
    borrowerCallback: 'onFlashLoan',
    executorSource: 'GENERIC_INTERFACE_IMPLEMENTED',
    capacityProbe: 'LIVE_MAX_FLASH_LOAN_AND_FEE_WHEN_LENDER_REGISTERED',
    runtimeReadApi: '/api/flash-loans/providers',
    runtimeReadGroup: 'lending',
    capacitySemantics: 'A standard, not a global lender registry; each lender address and token must be registered and probed',
    mode: 'REGISTERED_LENDERS_READ_ONLY',
    executionStatus: 'LENDER_REGISTRATION_AND_DEPLOYMENT_REQUIRED',
  },
  {
    id: 'DYDX_SOLO',
    name: 'dYdX Solo (historical)',
    kind: 'HISTORICAL_FLASH_LIQUIDITY',
    borrowerCallback: 'legacy callFunction / operate pattern',
    executorSource: 'NOT_SUPPORTED',
    capacityProbe: 'NOT_SUPPORTED',
    runtimeReadApi: null,
    runtimeReadGroup: null,
    capacitySemantics: 'Historical product; no supported BULLX read adapter',
    executionStatus: 'UNSUPPORTED_RETIRED_PRODUCT',
  },
  {
    id: 'FURUCOMBO',
    name: 'Furucombo',
    kind: 'DEFI_AGGREGATOR',
    borrowerCallback: null,
    executorSource: 'NOT_SUPPORTED',
    capacityProbe: 'NOT_SUPPORTED',
    runtimeReadApi: null,
    runtimeReadGroup: null,
    capacitySemantics: 'Aggregator, not a lender; public app execution is retired',
    executionStatus: 'PUBLIC_APP_RETIRED_AND_PUBLIC_EXECUTION_DISABLED',
  },
  {
    id: 'DEFI_SAVER',
    name: 'DeFi Saver Recipe Creator',
    kind: 'RECIPE_ORCHESTRATOR_NOT_A_LENDER',
    borrowerCallback: null,
    executorSource: 'NO_DIRECT_BULLX_RECIPE_ADAPTER',
    capacityProbe: 'PROTOCOL_SOURCES_MUST_BE_PROBED_DIRECTLY',
    runtimeReadApi: null,
    runtimeReadGroup: null,
    capacitySemantics: 'Smart-wallet recipe orchestrator; capacity belongs to underlying protocols',
    mode: 'ORCHESTRATOR_NO_DIRECT_ADAPTER',
    executionStatus: 'SEPARATE_SMART_WALLET_RECIPE_INTEGRATION_REQUIRED',
    sourceProtocols: ['AAVE_V3', 'BALANCER_V2', 'MORPHO_BLUE', 'MAKER', 'SPARK', 'CURVE_CRVUSD'],
  },
]);

function getProviderCatalog() {
  return PROVIDER_CATALOG.map((provider) => ({
    ...provider,
    sourceProtocols: provider.sourceProtocols ? [...provider.sourceProtocols] : undefined,
    liveExecutionEnabled: false,
    mode: provider.mode || (provider.executorSource === 'NOT_SUPPORTED'
      ? 'UNSUPPORTED'
      : provider.capacityProbe === 'NOT_SUPPORTED'
        ? 'SOURCE_ONLY'
        : provider.runtimeReadApi
          ? 'READ_ONLY_API_AVAILABLE'
          : 'SOURCE_ONLY'),
  }));
}

function getProviderCapability(id) {
  const item = PROVIDER_CATALOG.find((provider) => provider.id === String(id));
  return item ? { ...item, liveExecutionEnabled: false } : null;
}

module.exports = { PROVIDER_CATALOG, getProviderCatalog, getProviderCapability };
