# BULLX — Remaining live-execution gates

This branch is intentionally released in **Paper Mode only**. Build success and passing unit tests do not authorize signing or broadcasting.

## Current implementation state

- Server-owned execution policy defaults to `mode=paper`, `kill_switch=true`, and `live_armed=false`.
- Hunt tick and signal-queue routes require a signed-in admin. The public `?claim=1` path has been removed.
- `HuntWatch` and `HuntSignal` read access is admin-only. Execution-control and execution-run writes are server-only.
- New signals are journaled as Paper Mode decisions. DexScreener discovery prices are rejected as non-executable quotes.
- No transaction signer, RPC quote adapter, provider-capacity adapter, deployed executor registry, or scheduler has been enabled.

## Required Base44 Secret Manager entries

Add secrets only in the app's **Dashboard → Secrets**. Do not enter values in a browser form, code file, entity, APK, issue tracker, or ChatGPT conversation.

### Public claim API

The public endpoint `POST /api/public-routes/hunt/claim` accepts a bounded opaque signal ID and grants a **60-second exclusive discovery lease** through the durable Base44 Actor reservation. It is intentionally public for external queue consumers, but it returns only a sanitized discovery summary. It never returns `intent_json`, authorizes a wallet, signs a transaction, or broadcasts a trade. A claim is not a trade execution permission. Keep the 60-second lease and the actor's replay/idempotency behavior; do not replace it with a public arbitrary `?claim=1` query parameter.

### Scheduler

| Secret name | Purpose |
| --- | --- |
| `BULLX_SCHEDULER_HMAC_SECRET` | Random high-entropy shared secret used to authenticate the Cloudflare Cron Worker to the Base44 scheduler ingress. |

The same value must be configured as a Cloudflare Worker secret. The Worker must not hold any wallet key. Generate a unique random secret for this app and rotate it if exposed.

### EVM RPC endpoints

| Secret name | Network |
| --- | --- |
| `BULLX_RPC_ETHEREUM_URL` | Ethereum |
| `BULLX_RPC_BASE_URL` | Base |
| `BULLX_RPC_ARBITRUM_URL` | Arbitrum |
| `BULLX_RPC_BNB_URL` | BNB Chain |
| `BULLX_RPC_POLYGON_URL` | Polygon |

Use authenticated RPC endpoints from providers you control. Never include wallet credentials in an RPC URL unless that provider specifically requires it and Base44 Secrets is used.

### Dedicated signer keys

| Secret name | Network |
| --- | --- |
| `BULLX_SIGNER_ETHEREUM_PRIVATE_KEY` | Ethereum |
| `BULLX_SIGNER_BASE_PRIVATE_KEY` | Base |
| `BULLX_SIGNER_ARBITRUM_PRIVATE_KEY` | Arbitrum |
| `BULLX_SIGNER_BNB_PRIVATE_KEY` | BNB Chain |
| `BULLX_SIGNER_POLYGON_PRIVATE_KEY` | Polygon |

Use separate, dedicated hot wallets with limited working balances. Do not use a primary wallet, seed phrase or main account key. Add keys only after the signer code, key-rotation procedure, permissions and incident-recovery process have been reviewed.

## Contract and route verification required per network

Before any signer is implemented or live mode can be armed, provide and independently verify:

1. Deployed executor address, chain ID, ABI and runtime bytecode hash.
2. Approved flash-loan provider addresses and provider interfaces.
3. Approved router/quoter addresses and token allowlists.
4. Executor callback authentication, atomic repayment and on-contract minimum-profit enforcement.
5. Fork-based test evidence for success, revert, liquidity failure, wrong callback, stale quote, nonce collision, reorg and kill switch.

An address copied from a chat or scanner result is not proof of a verified deployment.

## Scheduler release gates

The Cloudflare Worker must:
- invoke one fixed Base44 endpoint, not choose arbitrary operations;
- sign timestamp, unique request ID and exact request body with HMAC-SHA256;
- reject stale, malformed, invalid-signature and replayed requests;
- use a durable replay reservation;
- never read, store or transmit wallet keys.

The Worker is not yet deployed. The Base44 scheduler secret is not currently configured.

## Signing dependency gate

The user has requested no global notional, per-chain notional, daily loss or daily trade-count ceilings. In execution policy, zero now means unlimited for these four fields; the service migrates previously stored positive values to zero. Available on-chain loan/liquidity capacity remains the hard amount ceiling. Gas, slippage, positive net-profit, quote freshness, allowlist and kill-switch checks remain active.

The current app has no EVM signing package installed. Before adding one, select and approve a specific maintained package/version and document:
- key parsing and address derivation behavior;
- transaction serialization and chain-ID enforcement;
- EIP-1559 fee handling;
- signing API and test strategy;
- supply-chain and version-pinning plan.

No package was added and no wallet signing code is included in this branch.

## Final release gate

Live execution remains OFF until:
- all required Secret names are present and validated server-side;
- contracts, bytecode, routers, tokens and provider pools are allowlisted;
- executable quote and capacity adapters return fresh on-chain data;
- exact calldata simulation and nonce locking are tested;
- signing dependency and threat model are reviewed;
- all chain-specific fork tests pass;
- the owner separately approves a small-cap live release.

Solana requires a separate signer and transaction adapter. TRON and TON are not part of this app's current chain selector and remain out of scope for this EVM release.