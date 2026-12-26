# BULLX Finance live-provider status — 2026-12-26

## Deployed Cloudflare read layer
- Worker: `bullx-ai-console`
- Deployed Worker version: `61` (`e7a25fa9-c85c-4b07-a6e3-c912c9b1b4ec`)
- Deployment: `546610d5-8483-45bf-a6cb-86bc49ef39d4`
- Traffic: 100% to version 61.
- Existing AI, D1 and secret-text bindings were preserved.

## Sources returned by the authenticated Finance endpoint
- Aave V3 Reserve flash-loan eligibility and liquidity via on-chain reserve reads.
- Morpho Blue contract token balances and market API data; total contract token balance is not the same thing as immediately reserved market liquidity.
- DODO V2 pools discovered through configured token pairs and factory registries.
- SparkLend (Ethereum mainnet).
- Curve crvUSD FlashLender (ERC-3156) and Aave GHO FlashMinter (ERC-3156), where deployed.
- Balancer V2 Vault token balances, read from the canonical Vault address and reported with the exact block number.
- Configured Uniswap V3 and PancakeSwap V3 pool flash-liquidity reads.

Provider coverage is chain- and token-dependent. ERC-3156 is an interface standard, not a global lender registry. Balancer Vault balances are an upper bound only; `feeAmounts` are supplied to `receiveFlashLoan` and must be repaid. AMM reserve/balance values are not guaranteed execution capacity. Sources must be refreshed and simulated immediately before any transaction.

## Transaction execution status
This change only extends authenticated, read-only Finance data. It does not enable flash-loan execution, V2 flash-swap submission, Flashbots bundle sending, or unattended wallet signing. The mobile transaction gate remains closed because the Android legacy executor ABI does not match the repository executor ABI, no verified production executor address/bytecode is configured, and the independent external contract audit is still pending. Do not remove the guard until those prerequisites are met.
