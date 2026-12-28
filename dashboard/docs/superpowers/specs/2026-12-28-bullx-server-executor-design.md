# BULLX Server-Signed Autonomous Execution — Design

**Date:** 2026-12-28  
**Application:** Bullx Tracker (Base44 app `6b30d5cd75832d0002a377aa`)  
**Status:** Proposed design — awaiting owner approval; no live-execution code or key has been installed.

## Intent

Move BULLX from quote-only signals to a cloud-hosted, server-signed execution system that can continue operating while the phone is offline. The server holds a dedicated, limited hot-wallet key; it validates every opportunity and submits transactions automatically only while the owner has explicitly armed live mode and all preconditions pass.

## Findings from the current application

- The app is a TanStack Start / React 19 application.
- The scanner currently discovers markets through DexScreener and subtracts fixed fee and cost estimates. Those figures are not authoritative executable quotes.
- `src/lib/execution.js` emits `mode: "quote_only"`; it does not sign or submit transactions.
- The current chain selector lists Ethereum, Base, Arbitrum, BNB Chain, Polygon and Solana. The current app does not yet include TRON or TON execution adapters.
- `/api/public-routes/hunt/tick` and `/api/public-routes/hunt/next` currently live under the public-routes prefix. They use service-role access; `next` can expose queued signal data and claim it without caller authentication. These must be secured before they can be used as execution infrastructure.
- Base44 reports `workflows: false`; its existing “Hunt Tick” workflow is inactive and rejected because Workflows require the Builder plan or higher. The design must not assume Base44 Workflows are available.

## Approaches considered

1. **Non-custodial signing by the user:** safer key custody, but does not meet the owner's selected requirement for server-side autonomous signing.
2. **Base44 Workflows as the scheduler:** not currently available on this workspace plan; the existing scheduled workflow is rejected.
3. **Selected — external cloud scheduler + protected Base44 execution service:** a Cloudflare Cron Worker wakes the service on a schedule and sends a signed request. The Base44 server validates the request, reads signing keys only from Base44 Secret Manager, and owns all quote validation, signing, submission and accounting. The scheduler stores only a scheduler-authentication secret, never a wallet key.

## Architecture

### 1. Cloud scheduling and authenticated ingress

- Use a separate Cloudflare Worker with a scheduled trigger to call a dedicated Base44 server endpoint.
- Authenticate each scheduler request with HMAC-SHA256, timestamp and a unique request ID; reject invalid signatures, stale timestamps and replayed IDs.
- Do not use the existing unauthenticated public tick/claim flow for trading. Retire or lock down public reads and claims; return only non-sensitive status to unauthenticated callers.
- The scheduler has no wallet key, cannot select arbitrary routers or tokens, and cannot submit raw transactions.

### 2. Server-only signing and secrets

- Store chain-specific hot-wallet private keys and authenticated RPC credentials in Base44 Secret Manager. Never put them in React code, local storage, entity records, API responses, logs, screenshots or the APK.
- Read secrets only inside server-side handlers. Do not accept private keys from a browser or mobile client.
- Use separate, dedicated hot wallets with limited working balances; do not use a primary personal wallet or seed phrase.
- Provide key rotation and a key-readiness check that reports only configured/not-configured, never the secret value.
- Live execution remains OFF when any required secret, signer, RPC, contract address or policy is missing.

### 3. Execution pipeline

1. Discover candidates; treat DexScreener only as a discovery feed, never as the final executable quote.
2. Validate chain ID, token addresses, decimals, pool/router/provider addresses and allowlists against trusted chain-specific configuration.
3. Fetch fresh on-chain swap quotes and provider flash-loan capacity/fees at the latest safe block.
4. Calculate conservative expected P&L after swap fees, flash-loan premium, gas, L1 data fees where relevant, price impact, slippage and a configurable MEV/uncertainty buffer.
5. Reject expired, stale, illiquid, duplicate or unprofitable opportunities.
6. Simulate the exact calldata against the target chain before signing. Require the expected asset balance and minimum-profit conditions in the executor contract itself.
7. Acquire a per-chain nonce/transaction lock, apply an idempotency key, sign on the server and broadcast only through the approved RPC.
8. Track confirmations and receipt status. Reconcile realized profit/loss from token balance deltas and actual gas paid; persist transaction hash, block, status, failure reason and realized P&L.

### 4. Risk and operating controls

- Hard server-side kill switch, default OFF; the browser toggle is not authoritative.
- Explicit owner-controlled LIVE arm state; when armed, eligible trades execute without per-trade prompts but remain within configured limits.
- Per-chain maximum notional, daily loss limit, daily trade count, maximum gas, maximum slippage, minimum net profit, liquidity/depth floor and cooldown.
- Reject any unverified contract, unsupported chain, token outside allowlist, unexpected chain ID, stale quote, nonce conflict, failed simulation or RPC inconsistency.
- Automatic pause after repeated reverts, abnormal gas, provider/RPC faults or realized-loss threshold breaches.
- No unlimited “pool-capacity only” sizing. The executable amount is bounded by the lowest of provider capacity, usable pool depth, wallet/contract constraints and the owner-set risk cap.

### 5. Chain rollout

- Build the signer/executor interface as chain adapters, not one generic signer.
- Initial adapter set: the five EVM networks already present in the app (Ethereum, Base, Arbitrum, BNB Chain and Polygon).
- Solana requires its own signer, transaction builder and audited program/route adapter; it must not reuse EVM signing logic.
- TRON and TON are separate future adapters because they are not currently present in this Base44 app's chain selector or execution code.
- Each chain stays disabled until its RPC, key, deployed executor/router addresses, bytecode and fork/simulation tests are verified.

## Goals

- Cloud execution independent of the phone.
- Server-side custody of dedicated hot-wallet keys.
- Accurate live quotes, capacity and realized P&L.
- Automated execution within strict owner-configured limits.
- Auditable transaction history and a reliable emergency stop.

## Non-goals

- No claim that a flash loan or arbitrage opportunity is guaranteed profitable.
- No arbitrary contract calls or arbitrary token/router execution.
- No storing user seed phrases or primary wallet keys.
- No activation of live trading based only on a successful build or a market-data spread.
- No live deployment to networks without verified executor contracts and explicit configuration.

## Required owner-provided configuration before live trading

- Dedicated hot-wallet keys, entered only through Base44 Secret Manager (never pasted into chat).
- RPC endpoints/credentials where public endpoints are insufficient.
- Verified deployed executor and approved router/provider addresses per chain, including audited bytecode/ABI.
- Per-chain maximum trade amount, daily notional/loss caps and minimum net-profit threshold.
- Cloudflare scheduled Worker access and the shared scheduler HMAC secret configured separately in Cloudflare and Base44.

## Verification and release gates

1. Unit tests for P&L math, fee accounting, decimal handling, allowlists, idempotency and risk checks.
2. Security tests proving unauthenticated callers cannot run ticks, claim signals, inspect private signals or trigger execution.
3. Fork/simulation tests on each enabled chain for success, revert, stale price, insufficient liquidity, bad callback, fake provider, nonce race and kill switch.
4. Paper mode with no signing or broadcast; reconcile expected versus simulated outcomes.
5. Enable live mode only after contract and security review, then start with a small owner-set cap and gradually raise limits.
6. Re-run lint, build and the complete test suite; create a Base44 checkpoint before any live-capable release.

## Approval boundary

This document approves the selected architecture only when the owner explicitly approves this design. Approval does not supply or authorize disclosure of private keys, invent contract addresses, deploy contracts with funds, or arm live trading. Those remain separate configuration/release gates.