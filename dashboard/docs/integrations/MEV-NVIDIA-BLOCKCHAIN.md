# BULLX — MEV, Flash-Loan, NVIDIA NIM and Blockchain Integration

## Current release boundary

The Base44 dashboard is the control plane. It owns the watchlist, user/admin authorization, risk policy, signal journal, Paper Mode evaluation and operator UI. It is not the long-running MEV worker and must not hold or use wallet private keys.

The public claim endpoint is deployed in Base44 production:

- `POST /api/public-routes/hunt/claim`
- Body: `{"signalId":"<active-signal-id>"}`
- Returns a single 60-second exclusive claim lease for an unexpired `armed` signal.
- The lease is coordinated by the service-only `ExecutionGate` actor namespace `public-signal`.
- Public output is a strict projection of discovery fields. It excludes raw `intent_json`, user IDs, signer data and private configuration.
- Claiming does not create an executable quote, authorize a wallet, sign a transaction or broadcast a transaction.

The claim route validates content type, request size and signal ID, checks that the signal is still armed and unexpired, and uses an actor reservation to serialize competing callers. The signal remains in its existing workflow state; the reservation expires after at most 60 seconds.

## Existing Railway Cloud Monitor

A persistent Railway service already exists:

- Project: `BULLX Cloud Monitor`
- Service: `bullx-cloud-monitor`
- Source branch: `feat/manuel-flash-arb-runtime-preserve-nadir`
- Start command: `npm start`
- Health path: `/health`
- Service domain: `bullx-cloud-monitor-production.up.railway.app`

This service is the long-running Node monitor, not the Base44 Worker. It scans the existing authenticated BULLX quote API, reads Aave/Morpho capacity snapshots, maintains a quote journal, and can send Telegram alerts. It remains monitor-only and has no wallet private-key variable, signer or transaction broadcast path.

## Upstream repository review and current integration

### `NadirAliOfficial/flash-loan-arbitrage-bot`

MIT-licensed Aave/Hardhat example with an ethers v5 scanner and Solidity executor. BULLX already contains `bot/src/nadir-arbitrage-adapter.mjs`, which maps its legacy DEX identifiers and route metadata into the authenticated BULLX quote-only pipeline. The upstream expected-profit estimate is not trusted as a quote, and its legacy signer and unaudited executor contract are deliberately excluded.

Important repository hygiene finding: its public Git tree contains `.env`, `backend/.env`, logs, compiled artifacts and RPC fork cache files. These files are excluded from BULLX. The repository owner should audit the public files and git history and rotate any credentials that may have been committed. Never copy those files or credentials into BULLX.

### `mmarfinetz/arbitrage-bot`

MIT-licensed TypeScript/Hardhat MEV project. Its published README describes Ethereum-focused regular arbitrage, Flashbots bundles, MEV-Share, WebSocket monitoring, scanner services, gas management, circuit breakers and a React monitoring UI.

BULLX already implements an independent `flashloan/src/flashbots-bundle.js` module that builds bounded `eth_sendBundle`, `eth_callBundle` and `mev_sendBundle` requests, signs the Flashbots authentication header, and restricts relay URLs to official Flashbots endpoints. The client accepts already-signed transaction bytes only; submission is disabled in the live monitor.

The upstream `mmarfinetz` WebSocket/event-stream monitor is not yet ported or connected. Recommended extraction candidates after file-level review are its provider/batching/cache patterns, scanner ideas, gas manager and circuit breaker. Do not transplant its whole repository into the Base44 Worker. Keep MEV monitoring in a persistent Node service and port only reviewed, isolated modules.

### Existing BULLX flash-loan layer

BULLX already contains its own `flashloan/` implementation, including `BullxMultiProviderFlashExecutor.sol`, the Uniswap V3 adapter, provider probes, economics module, Flashbots relay primitives, tests and example provider registry. Extend and audit this implementation instead of blindly replacing it with a second, incompatible ethers v5 executor.

## NVIDIA NIM

An optional server-side adapter is prepared on GitHub branch `feat/bullx-nvidia-nim-provider` (draft PR #10). It calls NVIDIA NIM's OpenAI-compatible `/v1/chat/completions` endpoint for sanitized Telegram opportunity explanations, prefers NIM when configured, and falls back to the existing BULLX Worker AI endpoint when NIM is unconfigured or unavailable.

It is not merged into the Railway service branch and no NVIDIA credentials are configured. The ChatGPT plugin search did not surface a dedicated NVIDIA plugin; NIM is integrated through its server API, not a ChatGPT plugin. NIM must remain analysis-only: it cannot supply executable quotes, prove lender capacity, override deterministic risk checks, authorize wallets, sign transactions or broadcast.

Required Railway secret variables:

- `NVIDIA_NIM_BASE_URL`
- `NVIDIA_NIM_API_KEY`
- `NVIDIA_NIM_MODEL`

## Target production topology

1. **Base44 control plane** — authenticated dashboard, watchlists, risk policy, public discovery claim, audit journal and admin-only controls.
2. **Persistent MEV engine** — isolated Node service for WebSocket/pending-transaction monitoring, scanner orchestration, caching, batching, gas estimation and Flashbots/MEV-Share. Do not run this as a long-lived loop inside a Base44 request handler.
3. **Flash-loan execution layer** — the existing BULLX multi-provider executor and chain-specific adapters. Aave is one provider, not the only possible provider. Every provider must have a verified chain-specific address, ABI, asset list, fee source and available liquidity check.
4. **Blockchain adapter layer** — explicit chain ID, RPC health, token decimals, router allowlists, executable quotes, pool/provider capacity, gas and L1 data fees, simulation and transaction receipt reconciliation. Never treat market-discovery prices as executable quotes.
5. **NVIDIA NIM AI layer** — optional server-to-server analysis/ranking service. It may summarize market context, rank candidate routes and explain risk signals; it must not determine on-chain truth or execute transactions.
6. **Observability** — structured redacted logs, request IDs, health probes, latency/error metrics, transaction status and realized P&L. Never log secrets, raw authorization headers, private keys or seed phrases.

## Required server-to-server boundary

- Use HMAC-SHA256 signed requests with timestamp, unique request ID, body digest and replay protection between the scheduler/MEV service and Base44.
- Keep scheduler HMAC secret, RPC credentials, NVIDIA API key and dedicated signer keys in their respective server-side secret managers only.
- Each transaction candidate must pass deterministic checks: chain and contract allowlist, fresh quote, actual lender/pool capacity, exact transaction simulation, repayment plus fees, strictly positive net P&L, gas and slippage ceilings, kill-switch and nonce/idempotency lock.
- Separate a public discovery claim from any privileged execution request. A public claim never becomes an execution capability.
- Live signing and broadcast remain disabled until deployed verified executor bytecode/ABI, per-chain dedicated signer, RPC, fork tests, audit and explicit owner release are complete.

## Integration status

| Component | Status |
| --- | --- |
| Base44 Night Terminal dashboard | Deployed |
| Public signal claim API | Deployed; 60-second exclusive discovery lease |
| Railway Cloud Monitor | Existing service live; monitor-only |
| Nadir Aave compatibility adapter | Connected to BULLX quote pipeline; quote-only |
| BULLX Flashbots relay builders | Source and unit tests present; relay submission disabled |
| mmarfinetz WebSocket/event-stream monitor | Reviewed; not yet ported or connected |
| NVIDIA NIM adapter | Prepared in draft PR #10; not merged or configured |
| BULLX multi-provider Solidity source | Present; requires independent audit and deployment verification |
| Live transaction signing / broadcast | OFF / BLOCKED |

## Source licenses and permissions

Both named upstream projects declare MIT licenses. Preserve their copyright and license notices if code is later copied. The current GitHub connection can read both upstream repositories but has no push permission there; changes can be integrated only into the user's own BULLX repository or submitted as a pull request if the upstream owners grant access.