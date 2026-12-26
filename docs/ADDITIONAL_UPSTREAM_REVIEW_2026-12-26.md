# Additional upstream review — 2026-12-26

This is a targeted source and license review of three additional repositories requested for BULLX. It is not a full security audit of any upstream or BULLX.

## 1. manuelinfosec/flash-arb-bot

- License: MIT (LICENSE inspected).
- Scope observed: an Arbitrum-focused Aave V3 flash-loan arbitrage bot, with an off-chain scanner and an atomic two-DEX swap executor.
- Its README defaults to DRY_RUN=true, requires the operator to deliberately opt into live execution, recommends a dedicated burner wallet, and explicitly says the contract is unaudited.
- BULLX disposition: use the architectural pattern of quote filtering plus a strict on-chain minimum-profit condition and simulation-first operations. BULLX already has a separate multi-provider executor source and quote monitor; no upstream code was copied or deployed in this review.

## 2. IBQ-SUP/Solana-Flash-loan-bot

- License: MIT (LICENSE inspected).
- Toolchain observed: Rust 2021, Solana SDK 1.18.x and Anchor 0.30.x.
- Targeted code inspection covered src/main.rs, src/transactions/create_transaction.rs, src/transactions/mod.rs, src/arbitrage/simulate.rs and src/arbitrage/calc_arb.rs.
- The inspected implementation constructs and simulates DEX swap instructions for Orca Whirlpools, Raydium and Meteora, with an optional Send path. I did not find a lending-provider CPI, a flash-loan borrow instruction, or a repayment callback in the inspected execution path. Therefore the repository README's flash-loan label is not sufficient evidence that the checked-in code implements a real Solana flash loan.
- The README's clone command points to a different repository, and src/main.rs contains a QuickNode WebSocket URL with an 'xxx' placeholder. This is not a production-ready RPC configuration.
- BULLX disposition: do not advertise Solana flash loans from this source. Treat its DEX route simulation and transaction-construction structure as research input only. A real Solana flash-loan integration requires a verified lending program/interface, exact CPI account constraints, atomic repayment validation, mainnet program IDs, and devnet/fork-equivalent integration tests. No source was copied or deployed.

## 3. deuteriumZzz/Wakefinder

- README describes separate Ethereum and Solana watcher/simulator/sender pipelines, independent strategy processes, wallet locking, kill-switch/drawdown controls, exposure checks, heartbeat, reconnect handling, and a testnet-first workflow.
- No explicit LICENSE file was present in the inspected repository root; the README labels the project personal/all-rights-reserved. Public visibility is not a license to copy or redistribute its implementation.
- BULLX disposition: use only general architecture ideas and implement any needed controls independently. BULLX's monitor already has health/status, pause/resume, cooldowns, hourly alert limits, persistent sanitized quote history and replay analytics. Its current execution path remains absent/disabled; Wakefinder's sender architecture was not copied.

## BULLX status after this review

- Railway service `bullx-cloud-monitor` is deployed and online with one replica and a persistent volume mounted at `/data`. Scan configuration is enabled, with a 16-second scan interval and 10-minute capacity refresh.
- The service still requires the existing owner-bound `BULLX_ACCESS_CODE` and matching `BULLX_DEVICE_ID` as Railway secrets before it can load scan options and begin polling. These are not present in the service's variable-name inventory at the time of this review. Do not paste either value into source control, APK assets, logs or chat.
- Finance remains a read-only capacity view for the providers wired to the current Worker API (Aave V3 and Morpho Blue). EIP-3156, Balancer V2 and V2 flash-swap source modules are not proof of a live Finance API adapter or a deployed provider.
- The EVM flash-loan and V2 flash-swap executors have not been deployed with verified production addresses. Flashbots bundle helpers build/sign relay payloads but do not authorize a BULLX transaction send.
- The Android transaction-send gate remains hard-disabled. No private-key broadcast path is enabled by this review.

## Release and execution gates

Before any real-money execution can be enabled: verify official chain-specific provider/factory/router addresses and runtime bytecode; complete per-chain fork tests for successful and reverting paths, forged/repeated callbacks, repayment/fee mismatches, malicious tokens, slippage and deadline failures; validate gas, L1 data fees and MEV-adjusted net profit; pin the reviewed executor bytecode hash; obtain an independent signed contract and mobile security audit; and perform a limited canary with a separately controlled signer. The current successful unit tests and APK build do not substitute for these gates.
