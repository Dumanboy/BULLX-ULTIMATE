# BULLX Seven-Agent Hunter v1.21.0

## Purpose

Add six read-only specialist agents plus one deterministic BULLX AI Supervisor to the persistent Cloud Monitor. The agent team runs only after the existing strategy, positive-net estimate, supported route metadata, lender-capacity check, cooldown and hourly-alert guards have passed. Agents provide extra evidence; they do not replace the core quote/capacity gates.

## Agent roster and connection requirements

| Agent | Role | Connection / status |
|---|---|---|
| Hummingbot Scout | Compare cached bid/ask tickers across configured Hummingbot connectors | Requires a private Hummingbot API endpoint and Basic Auth credentials |
| 0x Quote Auditor | Independent indicative price for the exact chain, token addresses and input amount | Requires `ZEROX_API_KEY`; no taker address is required for indicative `/price` requests |
| GoPlus Security | Screen input/output token contracts for honeypot, blacklist, sell restrictions, ownership and tax risk flags | Uses GoPlus Token Security API; optional `GOPLUS_ACCESS_TOKEN` for plans requiring authorization |
| RPC Threat Watcher | Find recent ownership, role, pause and proxy-upgrade events for candidate token/pool contracts | Uses the existing public EVM JSON-RPC fallback; no account, API key or subscription required |
| Tenderly Simulator | Simulate a real transaction payload and report revert/error/gas result | Requires `TENDERLY_NODE_RPC_URL` or REST account/project/access key, plus exact `from`, `to` and calldata |
| MEV Guardian | Read EVM fee-history, median/p90 tips and identify unusually high priority-fee pressure | Uses BULLX public RPC fallback by default; optional `MEV_RPC_URL` or `MEV_RPC_URL_<CHAIN>` overrides |
| BULLX AI Supervisor | Combine deterministic specialist results, produce REJECT/REVIEW/MONITOR_ONLY, and request bounded Persian commentary | Uses existing BULLX AI Worker gateway; OpenAI Responses and NVIDIA NIM remain optional commentary fallbacks |

## Data flow

1. BULLX loads current chain, token-pair and allowed-size tasks from the authenticated Worker.
2. The existing monitor requests quotes, classifies supported route metadata, evaluates positive net economics and refreshes the exact lender-capacity snapshot.
3. Only a candidate passing those deterministic gates enters the agent team.
4. The six specialists run in parallel. Read-only market/security/fee results use bounded in-memory TTL caching; 0x remains scoped to the exact direction and amount. Tenderly is not cached because a simulation result is payload/state-specific.
5. The deterministic supervisor evaluates critical flags, high/medium warnings and missing evidence:
   - `REJECT`: critical GoPlus risk or Tenderly revert.
   - `REVIEW`: RPC ownership/role/upgrade events, GoPlus review flags, MEV fee pressure, incomplete data, missing credentials or missing transaction payload.
   - `MONITOR_ONLY`: all configured specialist evidence returned without review or critical flags. This is not authorization to trade.
6. OpenAI/NVIDIA/BULLX AI may write additional commentary. Model output cannot change the deterministic verdict, quote, capacity, economics or execution authorization.
7. BULLX records the evidence in the protected recent-opportunity/status payload and adds the supervisor's deterministic result to Telegram when Telegram delivery is configured.

## API surfaces

- `GET /agents`: public agent catalog, current configuration status, total runs, and rejected-by-risk-gate count. It does not reveal provider secrets or per-candidate sensitive context.
- `GET /health`: agent count and run/reject counters alongside monitor health.
- `GET /integrations`: agent status plus the flash-provider catalog.
- `GET /status`: protected full state and recent candidate records; requires `Authorization: Bearer BOT_CONTROL_TOKEN`.

## Server-side environment variables

Store these only in Railway → Service → Variables/Secrets. Never add keys to APK, GitHub source, Cloudflare client code, logs or chat.

### Optional specialist connections

- Hummingbot: `HUMMINGBOT_API_URL`, `HUMMINGBOT_API_USER`, `HUMMINGBOT_API_PASS`; optional `HUMMINGBOT_CONNECTORS`. The API should be privately reachable (e.g. Tailscale/private network), not exposed to the public internet.
- 0x: `ZEROX_API_KEY`; optional `ZEROX_TAKER_ADDRESS` (indicative pricing only; if specified it must be a valid EVM address).
- GoPlus: optional `GOPLUS_ACCESS_TOKEN`; optional `GOPLUS_ENABLED=false` to disable screening.
- RPC Threat Watcher: no credentials required. Optional `RPC_THREAT_RPC_URL` or chain-specific `RPC_THREAT_RPC_URL_<CHAIN>` overrides the public fallback; `RPC_THREAT_MAX_BLOCKS` is clamped to 50–2,000 (default 500).
- Tenderly: either `TENDERLY_NODE_RPC_URL`, or all of `TENDERLY_ACCOUNT_SLUG`, `TENDERLY_PROJECT_SLUG`, `TENDERLY_ACCESS_KEY`.
- MEV Guardian: optional `MEV_RPC_URL` and/or chain-specific `MEV_RPC_URL_ETHEREUM`, `MEV_RPC_URL_BSC`, `MEV_RPC_URL_ARBITRUM`, `MEV_RPC_URL_BASE`, `MEV_RPC_URL_OPTIMISM`, `MEV_RPC_URL_POLYGON`.
- Token metadata overrides/additions: optional `BULLX_AGENT_TOKEN_REGISTRY_JSON`. Format is a JSON object keyed by chain ID, then upper-case token symbol with `address` and `decimals`, e.g. `{"1":{"USDC":{"address":"0x...","decimals":6}}}`. Built-in defaults currently cover the six configured EVM networks and current BULLX scan tokens.

### AI commentary providers

- OpenAI: `OPENAI_API_KEY`, optional `OPENAI_MODEL`, `OPENAI_BASE_URL`.
- NVIDIA NIM: `NVIDIA_NIM_BASE_URL`, `NVIDIA_NIM_API_KEY`, `NVIDIA_NIM_MODEL`.
- Existing Worker AI fallback uses the BULLX scoped internal service token.

## Expected configuration in a fresh Railway environment

Without new secrets:
- Ready through current BULLX infrastructure: GoPlus public token-security adapter (subject to provider availability), MEV Guardian using BULLX public RPC endpoints, and the deterministic/Worker-AI Supervisor.
- `NOT_CONFIGURED`: Hummingbot, 0x and Tenderly. RPC Threat Watcher runs from the public EVM RPC fallback without provider credentials.
- Tenderly also returns `AWAITING_EXECUTION_PAYLOAD` when no exact transaction payload exists. Current quote scanner results are not silently upgraded to a transaction simulation.
- The status catalog is not proof that an external provider credential is active. The first successful per-candidate response is the evidence of a working connection.

## Safety and execution boundaries

- Every agent result includes `executionEnabled: false`; whole team includes `executionAuthorized: false`.
- Hummingbot only calls connector list and cached ticker endpoints; it does not call any order/execute endpoint.
- 0x only calls indicative `/price`; it does not create an order or return a transaction for broadcast.
- GoPlus and RPC Threat Watcher provide security evidence, not proof that a token or contract is safe. The RPC watcher examines only a bounded recent-block window and may miss older or unindexed events.
- Tenderly only simulates a supplied payload; it does not sign, submit, persist or broadcast a transaction.
- MEV Guardian only reads `eth_feeHistory`. Flashbots `eth_callBundle` is not executed because it requires a properly signed bundle and relay authentication.
- AI commentary is untrusted explanatory text and cannot alter the deterministic verdict or execution controls.
- `MONITOR_ONLY` means the specialists returned no review flags on the evidence seen. It is not a safety certification, profit guarantee or permission to trade.
- Live trading remains disabled until independently verified deployed executor bytecode/ABI, audited contracts, lender/pool allowlists, exact transaction simulation, fork tests, signer isolation and a separate owner-approved release are completed.

## Validation

- Cloud Monitor test suite: `npm run test:bot`.
- Syntax check: `for file in bot/src/*.mjs bot/test/*.mjs; do node --check "$file"; done`.
- Test harness mocks provider responses; it verifies request shape and guard behavior without submitting transactions or depending on external paid credentials.


## Android Start trigger

The Android Smart Bot Start service continues to issue authenticated POST /api/scan requests. Cloudflare forwards only the best opportunity marked positiveNet=true and profitability=ESTIMATED_NET_PROFIT to the private Railway POST /analyze route, using the server-side BOT_INTERNAL_SERVICE_TOKEN. The Railway route validates that token and the sanitized candidate before invoking the full specialist team. Stop ceases new mobile scan requests; an analysis already in flight may finish. Telegram notification cooldown does not throttle agent evaluation. See docs/BULLX_ANDROID_START_AGENT_BRIDGE_FA.md.
