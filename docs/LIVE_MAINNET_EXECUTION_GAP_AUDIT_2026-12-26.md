# BULLX Mainnet Execution Gap Audit — 2026-12-26

This is a source-level readiness audit of the Android release pipeline, Cloudflare Worker and Railway monitor. It is not a third-party security audit and does not authorize mainnet trading.

## Executive finding

BULLX is not currently a production live-trading system. It contains working read/quote code, local-wallet and WalletConnect signing components, a read-only cloud monitor, and Solidity executor source. These parts are not wired into one deployed, chain-verified execution path. Flipping the Android release boolean would not make them compatible.

## Directly observed blockers

1. **Android sender gate is hard disabled.** In the generated Android source, `LiveTradingScreen.kt` sets `EXECUTION_RELEASE_APPROVED = false`. The confirm button is disabled by this constant, and `LocalWalletTransactionSender.signAndBroadcast()` checks it again immediately before `eth_sendRawTransaction`.

2. **The Android transaction ABI does not match the current flash-loan contract.** The screen encodes the legacy `executeTwoLeg(address,address,address,address,address,address,uint24,uint24,uint256,uint256,uint256,address)` function. The repository's multi-provider executor exposes `execute(ExecutionPlan)` instead. The repository does not contain a deployed, verified contract implementing the legacy signature. The two ABI shapes are not interchangeable.

3. **No production executor deployment is configured.** `flashloan/config/providers.example.json` sets `mode=observe`, `liveExecutionEnabled=false`, every provider disabled, and every provider address blank. The repo includes `BullxMultiProviderFlashExecutor.sol` and one Uniswap V3 adapter source file, but no chain-specific production deployment/adapter addresses or deployment receipts are committed.

4. **The cloud Worker is read-only.** `cloudflare/worker.js` labels scan, flash-loan capacity and additional-provider endpoints as `READ_ONLY`; `/api/scan` returns quotes, not orders. Its additional-provider reader covers Morpho Blue, DODO V2, SparkLend, Curve crvUSD FlashLender, Aave GHO FlashMinter and configured V3 pool balances. It does not construct, sign or broadcast a BULLX flash-loan execution.

5. **The Railway monitor cannot autonomously sign.** `bot/src/risk.mjs` returns `NO_VERIFIED_DEPLOYED_EXECUTOR_OR_APPROVED_SIGNER`; the monitor scans Worker quotes, stores sanitized quote history and sends alerts. It has no transaction-signing/broadcast route. The Android foreground service declaration describes read-only monitoring, and the Android local key's current biometric/authentication flow is not a remote, unattended Railway signer.

6. **Current network scope is limited.** The Worker quote configuration `C` covers six EVM networks: Ethereum, BNB Chain, Polygon, Arbitrum, Optimism and Base. It does not execute on Solana, TRON or TON. The supplied Solana repository inspection found DEX route simulation and swap construction for Orca/Raydium/Meteora, not a verified lending flash-loan callback/repayment integration.

7. **The displayed capacity categories must remain distinct.** Aave's ordinary collateralized borrowability is not a flash-loan limit. Aave V3 flash execution has a dedicated `flashLoanSimple`/callback path; Morpho Blue has a distinct callback and pull-repayment flow; ERC-3156 lenders require their specified callback magic value and repayment allowance; Balancer uses its own recipient callback and push repayment. One generic capacity number cannot safely stand in for all of them.

## What "no demo / live mainnet" can mean

The user-facing product may remove paper-trading/demo toggles and should not show fabricated data or pretend that quote estimates are executed P/L. A production live transaction can be submitted directly after a fresh chain-state validation, an exact route/loan/fee check, gas and L2 data-fee calculation, deadline and slippage limits, wallet authorization, and contract-level repayment/min-profit enforcement. These are not paper trades; they are necessary transaction-safety checks.

## Required production work before any mainnet transaction is enabled

- Replace the legacy Android calldata encoder with the exact deployed executor ABI and route data model.
- Complete and review adapters for each actual DEX venue and provider callback; verify fee/repayment semantics for every provider (Aave V3, ERC-3156, Morpho Blue, Balancer V2, plus any separate V2 flash-swap path).
- Populate only official chain-specific provider, token, router, quoter and adapter addresses; verify chain ID, deployed bytecode, runtime code hashes and token decimals against live RPC and official deployment registries.
- Deploy the executor and adapters with the owner-controlled deployer; record transaction hashes, addresses, chain IDs and runtime code hashes in release metadata.
- Keep a production signer separate from a user's primary wallet. For unattended automation use a dedicated, funded, least-privilege hot wallet with a secure remote signer/KMS or an explicitly designed local device signer; do not put a private key in the APK, GitHub or chat.
- Wire a real execution service with authenticated job submission, nonce serialization, idempotency, transaction replacement, receipt/finality tracking, P/L ledger and emergency pause/kill switch.
- Run a genuine independent smart-contract/mobile security review and validate the deployment bytecode matches the reviewed source. Unit CI alone is not that review.

## Current release decision

Do not change `EXECUTION_RELEASE_APPROVED` to `true`, do not set provider flags to true, and do not rename a quote to a completed trade until the blockers above are resolved. Doing so now would enable an unverified, ABI-mismatched transaction path and could send funds to an unrelated or malicious contract. Keep automated broadcast disabled; manual WalletConnect/local-wallet signing is also blocked by the same release gate in the current APK.
