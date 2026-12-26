# NadirAliOfficial Flash-Loan Arbitrage Bot — BULLX integration

## Integration target

- Upstream repository: https://github.com/NadirAliOfficial/flash-loan-arbitrage-bot
- Upstream license: MIT
- Upstream default branch: main
- BULLX integration: bot/src/nadir-arbitrage-adapter.mjs

## What is connected

The upstream project's DEX route vocabulary is mapped into the BULLX monitor:

| Upstream DEX ID | Venue |
|---:|---|
| 0 | Uniswap V2 |
| 1 | Uniswap V3 |
| 2 | SushiSwap |
| 3 | Balancer V2 |
| 4 | Curve |
| 5 | DODO |

The Railway monitor continues to obtain chain/token combinations and fresh opportunity quotes from the authenticated BULLX Worker API. It then maps venue metadata through the adapter, applies BULLX net-profit thresholds, verifies supported flash-loan liquidity from the Worker snapshots, records the signal, and can send Telegram/Astra explanations. The /strategies, /integrations, /status, and /health views expose the connection status.

This means the upstream bot's route model is connected to BULLX's cloud pipeline; it is not an independent Ethereum-only process running beside the BULLX service. BULLX remains the source of truth for configured chains, tokens, fresh quotes, net-cost estimates, and flash-loan capacity.

## Deliberately not copied or run

The upstream repository contains tracked .env and backend/.env files. Their contents are not copied into BULLX. The upstream arbitrageBot.js also loads a wallet private key directly from environment variables, and its contract callback does not validate initiator == address(this). Its execution flow uses a 3% slippage allowance and a fixed-gas retry path. The source also comments that gas-to-USD conversion is not implemented. Those behaviors are not suitable for direct deployment into the BULLX monitor.

The adapter does not treat the upstream expectedProfit estimate as a trusted quote. A route is compatible only when the BULLX API supplies both venues, distinct pool metadata, a coherent optional token/chain cycle, and explicit positive net-quote fields. The upstream project's Curve and DODO IDs are retained for recognition, but the BULLX Executor currently does not implement those venue adapters.

## Execution and deployment status

- BULLX Worker API connection: existing authenticated service-token path.
- Railway monitor: quote-only; no wallet signer or private key required.
- Upstream bot's own signer/contract: not imported.
- BULLX Executor: source code compiled and address book verified, but the BULLX Executor itself has not been deployed.
- Live transaction execution: disabled.

Real execution still requires a deployed BULLX Executor, audited and tested provider/router adapters, explicit per-asset limits and allowlists, and a separate approved signer. The integration does not make the legacy upstream contract production-safe and does not claim that any trade has executed.

## Security / credential note

Because the upstream repository has .env files tracked in Git, any real credentials that were ever placed in those files should be considered exposed and rotated with their respective providers/wallets. BULLX does not import these files or their values.
