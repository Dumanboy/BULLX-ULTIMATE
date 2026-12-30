# Flash Loan — Atomic Liquidity Web Console

A Persian-first, responsive multi-chain DeFi and flash-liquidity console built with **TanStack Start**, **React 19**, Tailwind CSS and Base44.

The interface uses the Flash Loan visual system: midnight navy surfaces, a subtle technical grid, phosphor-lime and cyan accents, monospaced market data, sharp panel edges, and a compact terminal status/navigation layer shared by every console screen.

## Screens

| Route | Purpose |
| --- | --- |
| `/` | Overview, console capabilities and system status |
| `/scanner` | Multi-chain pair discovery and estimated net-spread analysis |
| `/bot` | Watchlist management, public signal claim and Paper Mode evaluation |
| `/finance` | Risk-policy settings, provider readiness and estimated P&L |
| `/journal` | Browser-local scan history |
| `/guardrails` | Execution readiness, security controls and release checklist |

## Public signal claim

`POST /api/public-routes/hunt/claim` accepts `{"signalId":"<active-signal-id>"}` and reserves an active signal for one public caller for up to 60 seconds. The claim is exclusive and coordinated by the service-only ExecutionGate actor. It returns a sanitized discovery-only projection, never raw execution intent, signer data or a transaction. Claim does not authorize or send a trade.

## Run and validate

```bash
npm install
npm run lint
npm test
npm run build
```

The generated TanStack route tree and Wrangler build output are intentionally not committed. The build regenerates them.

## MEV, NVIDIA NIM and blockchain integrations

See [the integration architecture and upstream audit](docs/integrations/MEV-NVIDIA-BLOCKCHAIN.md). The design keeps Base44 as the control plane, the MEV/Flashbots worker as a separate persistent Node service, the existing Flash Loan multi-provider engine as the execution layer, and NVIDIA NIM as an optional analysis-only model endpoint. No NVIDIA ChatGPT plugin was available in plugin discovery; NIM requires its own endpoint and server-side API credential.

## Execution status and safety

**Paper Mode only — live execution is blocked.** This project does not currently sign or broadcast real transactions. A complete live release still requires verified deployed executor contracts, fresh on-chain executable quote and capacity adapters, exact transaction simulation, dedicated signer/RPC secrets, nonce and replay protection, fork testing, and a separate owner release.

The Finance policy accepts `0` as “no configured application-level ceiling” for the selected global, per-chain and daily caps. It does **not** create liquidity or bypass the actual on-chain provider/pool capacity, quote freshness, gas, slippage, allowlist, kill-switch, or strictly-positive-net-profit checks.

## Secrets

Do not commit private keys, seed phrases, wallet files, API secrets, signing bundles, or live RPC credentials. Configure server-only secrets through the Base44 Dashboard → Secrets. The repository contains source code and operational documentation only; it is not a wallet or key store.

## Project structure

- `src/routes/`: TanStack Start pages and authenticated server routes.
- `src/components/`: console, landing, bot, auth, and shared UI components.
- `src/lib/`: market discovery, Paper Mode execution guards, server functions, and tests.
- `base44/entities/`: Base44 data schemas.
- `base44/actors/`: idempotency and public claim reservations.
- `docs/operations/`: remaining live-release gates.
- `docs/integrations/`: MEV, NVIDIA NIM and blockchain integration architecture.
- `docs/superpowers/`: design and implementation plans.