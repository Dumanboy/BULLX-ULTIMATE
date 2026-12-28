# BULLX Ultimate

Public multi-chain DEX scanner, guarded EVM execution framework and Android console.

- Console/core baseline: **v9.1.0**
- Current integration candidate: **flashloan engine 0.2.0**
- Cloud Monitor: persistent Node.js service on Railway, connected to the BULLX quote/capacity API.
- Public dashboard and source: https://github.com/Dumanboy/BULLX-ULTIMATE

## Public Claim

The Base44 dashboard exposes a public 60-second exclusive claim lease for active discovery signals at `POST /api/public-routes/hunt/claim`. The response contains only sanitized market-discovery fields. Claiming is not an executable quote, wallet authorization or transaction permission.

## Existing upstream integration status

- `NadirAliOfficial/flash-loan-arbitrage-bot`: compatibility adapter already maps its legacy DEX identifiers and route metadata into the authenticated BULLX quote-only pipeline. Its legacy signer and unaudited executor are intentionally excluded.
- `mmarfinetz/arbitrage-bot`: BULLX's separate `flashloan/src/flashbots-bundle.js` already implements bounded `eth_callBundle`, `eth_sendBundle` and `mev_sendBundle` request construction plus Flashbots auth signing. This is an independent BULLX implementation, not a verbatim copy of the upstream repository. The persistent monitor still does not consume the upstream repo's websocket/event stream and bundle submission remains disabled.
- Both upstream repositories declare MIT licenses. Preserve notices if any source is later copied. The Nadir repository tree also contains committed `.env` and `backend/.env` files; BULLX excludes those files, logs, artifacts and cache data.

## AI Hunter Intelligence v1.12.0

- Deterministic 0–100 opportunity evidence ranking is computed after strategy and exact supported lender-capacity checks.
- OpenAI Responses API provides optional structured Persian risk analysis for high-scoring candidates; provider fallback is NVIDIA NIM, then the existing BULLX Worker AI endpoint.
- AI receives bounded market metadata only, cannot modify deterministic eligibility/quotes/capacity, and has no signer or transaction execution tools.
- Configure `OPENAI_API_KEY` only as a Railway service secret. Optional `OPENAI_MODEL`, `OPENAI_BASE_URL` and `BOT_AI_MIN_SCORE` are server environment settings.
- The Base44 console adds deterministic hunt-quality badges and an admin-only AI review action using its server-side AI gateway.

## NVIDIA NIM

The optional Node service integration uses NVIDIA NIM's OpenAI-compatible `/v1/chat/completions` API for sanitized Telegram explanations. It falls back to the existing BULLX AI endpoint when NIM is unconfigured or unavailable. Configure `NVIDIA_NIM_BASE_URL`, `NVIDIA_NIM_API_KEY` and `NVIDIA_NIM_MODEL` only in Railway Secrets. AI is advisory and cannot authorize or execute trades.

## Safety and execution status

The Cloud Monitor remains monitor-only. It reads quote/capacity snapshots, computes estimated net profit and can send alerts. It has no wallet private-key variable, signing implementation or transaction broadcast path. The Flashbots relay module accepts already-signed transactions but its submission feature is disabled. The public claim endpoint never authorizes execution.

Live trading requires verified deployed executor bytecode/ABI, chain-specific RPC and dedicated signer secrets, exact executable quotes, actual lender/pool capacity, fork tests, independent security review and a separate owner release. A compile or unit test is not a contract audit.
 
## BULLX Plugin & Infrastructure Integration Hub (1.13.0)

The Persian integration map is in [docs/PLUGIN_INTEGRATION_ARCHITECTURE_FA.md](docs/PLUGIN_INTEGRATION_ARCHITECTURE_FA.md).

- The persistent Cloud Monitor now exposes `GET /providers`, with a canonical provider catalog, read API/group mapping and explicit read-only/unsupported/orchestrator states.
- `/status` and `/integrations` include the same provider catalog. The catalog is metadata only; per-chain capacity still comes from the authenticated Cloudflare Finance API.
- Provider classes cover Aave V3, Morpho Blue, DODO V2, SparkLend, Balancer V2, Curve crvUSD, Aave GHO FlashMinter, ERC-3156 registered lenders, Uniswap/PancakeSwap V3 pool flash and V2 flash swap.
- All provider entries keep `liveExecutionEnabled=false`. A read API or source-level callback is not proof of executable lender capacity, a deployed BULLX executor, or a successful transaction.
- ChatGPT connectors such as Aave, CoinMarketCap, CoinMarketCal, copy.top and LedgerBrain can support research and reviews in this workspace. They are not imported as app runtime SDKs; direct app use requires the provider's own API contract and server-side credentials.

## BULLX Seven-Agent Hunter (Cloud Monitor 1.14.0)

The Persian implementation guide is in [docs/BULLX_SEVEN_AGENT_ARCHITECTURE_FA.md](docs/BULLX_SEVEN_AGENT_ARCHITECTURE_FA.md).

- Hummingbot Scout, 0x Quote Auditor, GoPlus Security, Forta Watcher, Tenderly Simulator and MEV Guardian run as separate read-only specialists.
- BULLX AI Supervisor returns a deterministic `REJECT`, `REVIEW` or `MONITOR_ONLY` verdict, then optionally appends sanitized Persian commentary from the BULLX AI gateway / OpenAI Responses / NVIDIA NIM.
- `GET /agents` exposes the seven agent connection statuses and counters. `/health`, `/integrations` and protected `/status` include agent-team status.
- Hummingbot, 0x, Forta and Tenderly require provider credentials; Forta GraphQL alert API requires an active subscription or trial and an API key. GoPlus and MEV Guardian have read-only public-source paths subject to provider availability.
- Each service secret must be set in Railway Variables/Secrets. Never put API credentials in Android, GitHub source, logs or chat.
- The agents do not place orders or sign/submit transactions. Tenderly only simulates a supplied transaction payload; MEV Guardian only reads fee history. The deterministic supervisor never lets AI override a risk verdict.

