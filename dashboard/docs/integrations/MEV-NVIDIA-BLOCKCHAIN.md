# BULLX — MEV, Flash-Loan, NVIDIA NIM and Blockchain Integration

## Current release boundary

The Base44 dashboard is the control plane. It owns the watchlist, user/admin authorization, risk policy, signal journal, Paper Mode evaluation and operator UI. It is not the long-running MEV worker and must not hold or use wallet private keys.

The public claim endpoint is:

- `POST /api/public-routes/hunt/claim`
- Body: `{"signalId":"<active-signal-id>"}`
- Returns a single 60-second exclusive claim lease for an unexpired `armed` signal.
- The lease is coordinated by the service-only `ExecutionGate` actor namespace `public-signal`.
- Public output is a strict projection of discovery fields. It excludes raw `intent_json`, user IDs, signer data and private configuration.
- Claiming does not create an executable quote, authorize a wallet, sign a transaction or broadcast a transaction.

The claim route is deliberately public and bounded. It validates content type, request size and signal ID, checks that the signal is still armed and unexpired, and uses an actor reservation to serialize competing callers. The signal remains in its existing workflow state; the reservation expires after at most 60 seconds.

## Upstream repository review

### `mmarfinetz/arbitrage-bot`

MIT-licensed TypeScript/Hardhat MEV project. Its published README describes Ethereum-focused regular arbitrage, Flashbots bundles, MEV-Share, WebSocket monitoring, scanner services, gas management, circuit breakers and a React monitoring UI.

Recommended extraction candidates after file-level review:

- Scanner and market discovery concepts.
- Provider manager, batching/multicall and cache patterns.
- Gas price manager and circuit breaker.
- Flashbots / MEV-Share submission adapter for Ethereum only.

Do not transplant its whole repository into the Base44 Worker. It is a Node/TypeScript process with ethers v5 / Flashbots dependencies and persistent WebSocket operation. Keep it as a separate Node service and port only reviewed, isolated modules into the BULLX MEV engine.

### `NadirAliOfficial/flash-loan-arbitrage-bot`

MIT-licensed Aave/Hardhat example with an ethers v5 scanner and Solidity executor. It demonstrates a simple Aave flash-loan callback and DEX routes, but its package declares no real test script. It is a reference implementation, not a production-ready executor.

Important repository hygiene finding: its public Git tree contains `.env`, `backend/.env`, logs, compiled artifacts and RPC fork cache files. These files are excluded from BULLX. The repository owner should audit the public files and git history and rotate any credentials that may have been committed. Never copy those files or credentials into BULLX.

### Existing BULLX integration

BULLX already contains its own `flashloan/` implementation, including `BullxMultiProviderFlashExecutor.sol`, the Uniswap V3 adapter, provider probes, economics module, tests and an example provider registry. Extend and audit this implementation instead of blindly replacing it with a second, incompatible ethers v5 project.

## Target production topology

1. **Base44 control plane** — authenticated dashboard, watchlists, risk policy, public discovery claim, audit journal and admin-only controls.
2. **Persistent MEV engine** — isolated Node service for WebSocket/pending-transaction monitoring, scanner orchestration, caching, batching, gas estimation and Flashbots/MEV-Share. Do not run this as a long-lived loop inside a Base44 request handler.
3. **Flash-loan execution layer** — the existing BULLX multi-provider executor and chain-specific adapters. Aave is one provider, not the only possible provider. Every provider must have a verified chain-specific address, ABI, asset list, fee source and available liquidity check.
4. **Blockchain adapter layer** — explicit chain ID, RPC health, token decimals, router allowlists, executable quotes, pool/provider capacity, gas and L1 data fees, simulation and transaction receipt reconciliation. Never treat market-discovery prices as executable quotes.
5. **NVIDIA NIM AI layer** — optional server-to-server analysis/ranking service. NIM exposes OpenAI-compatible inference endpoints such as `/v1/chat/completions` and `/v1/models`. It may summarize market context, rank candidate routes and explain risk signals; it must not determine on-chain truth, override deterministic risk guards, create wallet permissions, sign transactions or decide that a transaction is profitable without verified quote and fee data.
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
| Base44 Night Terminal dashboard | Implemented on `bullx-server-executor` |
| Public signal claim API | Implemented; 60-second exclusive discovery lease |
| BULLX multi-provider Solidity source | Present in repository; requires independent audit and deployment verification |
| mmarfinetz MEV / Flashbots source | Reviewed at repository level; upstream is read-only to this GitHub connection; not yet ported or running |
| Nadir Aave sample | Reviewed; not copied; unsafe repository hygiene excludes its env/log/cache/artifact files |
| NVIDIA NIM | Integration contract designed; no NVIDIA ChatGPT plugin was available in plugin discovery; NIM endpoint and API credential not configured |
| Persistent scheduler / Node worker | Not deployed |
| Live transaction signing / broadcast | OFF / BLOCKED |

## Configuration names (placeholders only)

- `NVIDIA_NIM_BASE_URL`
- `NVIDIA_NIM_API_KEY`
- `NVIDIA_NIM_MODEL`
- `BULLX_SCHEDULER_HMAC_SECRET`
- `BULLX_RPC_ETHEREUM_URL`, `BULLX_RPC_BASE_URL`, `BULLX_RPC_ARBITRUM_URL`, `BULLX_RPC_BNB_URL`, `BULLX_RPC_POLYGON_URL`
- Per-chain dedicated signer keys and verified executor addresses, stored only in server secrets.

Do not send secret values in chat or commit them to GitHub. Configure them in Base44 Dashboard → Secrets and the selected Node service's secret manager.

## Source licenses and permissions

Both named upstream projects declare MIT licenses. Preserve their copyright and license notices if code is later copied. The current GitHub connection can read both upstream repositories but has no push permission there; changes can be integrated only into the user's own BULLX repository or submitted as a pull request if the upstream owners grant access.