# BULLX Flash Liquidity Provider Matrix — 2026-12-27

This file records the exact capability boundary for the Android build candidate.

## Implemented source modules

| Protocol / feature | Source support | Runtime status |
|---|---|---|
| Aave V3 | Multi-provider flash-loan callback, reserve probe and per-asset limits | Read-only market data; executor not deployed |
| Balancer V2 | Flash-loan callback and Vault balance probe | Read-only probe; executor not deployed |
| EIP-3156 | Generic lender callback, maxFlashLoan and flashFee probe | No lender enabled or configured |
| Morpho Blue | Native flashLoan callback and singleton-balance probe | Read-only balance; not a per-market borrow-capacity value |
| Uniswap V2-style Flash Swap | Dedicated pair callback executor and BigInt quote math | Not deployed; disabled |
| PancakeSwap V2-style Flash Swap | pancakeCall callback selector in the V2 executor | Not deployed; factory/router/fee config disabled |
| Uniswap V3 | Allowlisted single-hop adapter | Not deployed or allowlisted |
| Flashbots | Bundle construction, simulation and relay client primitives | Submission disabled; relay is not a lender |

## Not enabled as a BULLX execution provider

- dYdX: current dYdX chain / perpetuals trading stack is not an EVM flash-loan lender integration.
- Furucombo: no supported live transaction integration is included in this build.
- DeFi Saver: no supported BULLX recipe/SDK execution adapter is included in this build.

## Release boundary

The Android app may display the Finance provider status and read-only liquidity data where connected. It must not represent source modules, token reserves, pool TVL, or router addresses as guaranteed executable loan capacity. Live transaction execution remains disabled until the appropriate executor is deployed on each chain, runtime code and provider configuration are verified, fork tests pass, independent security review is complete, and a separately authorized signer/operator is configured.

The example provider configuration remains observe-only. No private key, seed phrase, or signing bundle belongs in the source tree, APK assets, app logs, or this document.
