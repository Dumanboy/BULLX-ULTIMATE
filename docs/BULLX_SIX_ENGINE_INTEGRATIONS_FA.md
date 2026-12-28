# BULLX Six External Trading Engine Integrations v1.19.0

## What was added

The Cloud Monitor now exposes a read-only integration registry for six external runtimes/tools:

| Integration | Type | BULLX connection |
|---|---|---|
| Hummingbot Condor | AI agent orchestrator | Optional operator-owned CONDOR_HEALTH_URL; Condor is deployed separately and controls Hummingbot API. |
| Hummingbot Gateway | DEX middleware | Existing Hummingbot API credentials; read-only GET /gateway/status and GET /gateway/connectors. |
| Freqtrade + FreqAI | Strategy / ML runtime | FREQTRADE_API_URL; only GET /api/v1/ping is called. FreqAI model readiness is not inferred from ping. |
| OctoBot | Trading automation node | OCTOBOT_NODE_URL; only GET / is used as a UI reachability check. This does not confirm live trading. |
| NautilusTrader | Python/Rust trading framework | Requires a separately deployed read-only health bridge at NAUTILUS_HEALTH_URL; NautilusTrader has no single generic REST endpoint. |
| CCXT | Exchange connectivity library | Requires a separately deployed bridge at CCXT_BRIDGE_HEALTH_URL; CCXT itself is a library, not a standalone server or agent. |

The registry intentionally distinguishes an integration being configured from a provider being reachable. A configured URL is not treated as proof of a running bot, valid exchange account, profitable strategy or successful order execution.

## Runtime environment variables

Set only the values applicable to services you have actually deployed. Never put secrets in Git, Android, Base44, logs or chat.

- Condor: CONDOR_HEALTH_URL (a private, operator-managed health-only endpoint; no trading/control endpoint is expected).
- Gateway: reuse HUMMINGBOT_API_URL, HUMMINGBOT_API_USER, HUMMINGBOT_API_PASS already used by the Hummingbot scout. Keep the Hummingbot API private (for example via Tailscale/private networking).
- Freqtrade: FREQTRADE_API_URL (base URL of its REST API). Optional FREQTRADE_API_USER and FREQTRADE_API_PASS are used only for the read-only ping request if the server accepts Basic Auth.
- OctoBot: OCTOBOT_NODE_URL (node UI base URL; root page reachability only).
- NautilusTrader: NAUTILUS_HEALTH_URL (custom read-only bridge endpoint returning JSON with ok:true, healthy:true or status:"ready").
- CCXT: CCXT_BRIDGE_HEALTH_URL (custom bridge endpoint returning JSON with ccxtAvailable:true when the CCXT runtime is loaded).

## API

- GET /engines performs bounded, read-only health probes and lists all six integrations.
- GET /integrations includes the same engine status along with existing seven-agent and flash-loan provider status.
- GET /health includes the configured engine count.
- Protected GET /status includes configuration-only engine states; it never includes secrets.

## Safety and execution boundaries

- Every probe uses HTTP GET only.
- BULLX does not call Hummingbot order/executor/DEX swap endpoints; no Gateway /swap/execute or /swap/execute-quote.
- BULLX does not call Freqtrade start, stop, stopbuy, forceenter, or other order/control endpoints.
- OctoBot is checked only at its node UI root. No strategy, account, order or automation is started.
- NautilusTrader and CCXT require external bridges; only their supplied health endpoint is probed.
- All entries return executionEnabled:false and canPlaceOrders:false.
- These integrations are not yet a unified execution fabric. Their individual runtime installations, exchange credentials, network permissions, strategies and limits remain separate setup tasks.
- Existing BULLX live execution remains blocked. No signing key, private key, wallet seed or trade command is introduced.

## Validation

Run npm run test:bot. The new tests assert all six entries, documented read-only probe paths, correct status degradation and no order/control API calls.
