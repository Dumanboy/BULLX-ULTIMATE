# BULLX Finance & Flash Engine — Integration Architecture

Status: foundation/design branch. This document does not claim that external protocols have been integrated or that live trading is enabled.

## Source review

| Source | What it contributes | Integration decision |
|---|---|---|
| samnang/flash-loan-examples | Educational implementations of EIP-3156, Aave, Maker flash mint and Uniswap patterns; MIT stated in its README; uses an older ethers v5 / OpenZeppelin 4 / Hardhat 2 stack | Port concepts and selected tests only. Do not copy its dependency tree into the current ethers v6 / OZ 5 stack. Preserve MIT notice for any copied code. |
| AryaSingh22/The-Flash-Loan | Polygon V2 flash-swap arbitrage research, quote journaling, replay, risk bounds and optional owner-gated executor; README explicitly says unaudited and documents a Polygon-only implementation | Treat as a separate Polygon V2 adapter/reference implementation, not a universal flash-loan provider. Preserve MIT attribution. Port only after contract-by-contract review and adapting dependencies. |
| github.com/topics/crypto-collateral-loans | A changing GitHub topic page, not a software project or protocol specification | Use only as a discovery index. Integrate actual lending protocols through independently verified protocol adapters, not topic-page code. |
| github.com/topics/flash-loan-btc | A changing topic page, not a loan provider or a single implementation | Do not interpret “flash-loan BTC” as native Bitcoin atomic flash borrowing. BTC-backed credit normally involves collateral custody, LTV, interest, liquidation and counterparty/bridge risk. A separate risk model is required. |
| Dumanboy/BULLX-ULTIMATE | Existing BULLX scanner, guarded EVM execution and Android console | Keep existing scanner/executor as the host; add provider adapters behind explicit interfaces. |

## Target modules

1. **Provider registry** — chain, protocol, asset, decimals, borrow mode, fee model, capacity source, callback standard, pause state, deployment addresses and last verified block.
2. **Flash liquidity adapters** — Aave V3, EIP-3156 lenders, Maker flash-mint and DEX flash swaps. Each adapter must report exact available liquidity and repayment amount at a block.
3. **Collateral lending adapters** — protocol-specific supply/borrow positions, collateral factors, oracle source, LTV, liquidation threshold, accrued interest and health factor. Never label collateral borrowing as a flash loan.
4. **BTC-backed credit** — separate adapter category for wrapped/bridged BTC and custodial BTC-backed products. Explicitly expose bridge, custodian, redemption and liquidation assumptions.
5. **Opportunity engine** — route graph and sizing by token decimals, pool depth, gas, lender premium, DEX fees, slippage, MEV/private orderflow cost and repayment constraints.
6. **Risk engine** — allowlists, chain/protocol allowlists, max notional, max daily loss, per-trade loss, minimum net profit, max slippage, oracle staleness, deadline, nonce/replay protection and emergency pause.
7. **Execution state machine** — DISCOVERED → QUOTED → SIMULATED → APPROVED → SUBMITTED → CONFIRMED / REVERTED. No unattended execution until audit, fork tests and explicit user enablement.
8. **Finance API and Android Finance Desk** — separate dashboards for each protocol, asset, chain and borrowing mode. The UI must display source block/time and distinguish available liquidity from user-specific borrow capacity.

## Required interfaces

- `getMarkets(chainId)`
- `getBorrowableAssets(chainId)`
- `getLiquidity(asset, blockTag)`
- `quoteBorrow(asset, amount, mode, blockTag)`
- `quoteRepayment(asset, amount, mode, blockTag)`
- `getCollateralPosition(account, asset, blockTag)`
- `simulate(plan, blockTag)`
- `execute(plan, policy)`

Every response must include provider, chainId, blockNumber, timestamp, asset address, decimals, raw amount, normalized amount, fee/rate, source and staleness. Missing values are unknown, never zero.

## Live-trading gate

The engine remains read-only/paper by default. Live execution is blocked unless all of these are true:
- verified chain and protocol deployment addresses;
- fresh oracle and liquidity data;
- successful fork simulation against current deployed contracts;
- net profit remains positive after premium, gas, DEX fees, slippage and safety margin;
- configured trade, daily loss and gas caps pass;
- transaction simulation succeeds;
- user has explicitly enabled live mode;
- emergency pause is available and tested.

Never embed private keys, seed phrases, signing bundles or RPC secrets in the APK, source tree, build logs or GitHub Actions artifacts. Use a separate signer or hardware-backed wallet approval. Do not expose an unattended private key in an Android app.

## Acceptance tests before release

- provider enumeration and per-asset capacity tests;
- decimal/rounding and fee calculations for 6/8/18-decimal assets;
- stale oracle, zero liquidity, paused market and unsupported token rejection;
- repayment + premium invariant;
- callback initiator, lender and reentrancy validation;
- fork tests for each deployed adapter and chain;
- fuzz/invariant tests for solvency, profit floor, max volume and pause;
- replay protection and deadline expiry;
- Android Finance UI shows source and freshness, handles API errors, and never fabricates a capacity;
- APK metadata/signature verification and install smoke test.

## Current limitations

This branch is a documented integration foundation. It does not yet contain production adapters for every named provider, collateralized BTC lending, an audited universal executor, or a verified release APK. The external repositories are reference material and require license and security review before code is ported.
