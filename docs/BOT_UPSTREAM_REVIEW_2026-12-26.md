# BULLX upstream bot review — 2026-12-26

Scope: review the six supplied GitHub references, identify useful architecture/product ideas and license constraints, and implement compatible independent capabilities in BULLX. No source was copied from these repositories.

| Upstream | License checked | Useful ideas | BULLX treatment |
|---|---|---|---|
| manuelinfosec/flash-arb-bot | MIT | Aave V3 atomic route, off-chain quote filtering, dry-run default, strict on-chain minimum-profit condition, explicit gas/risk notes | Added a strict BULLX quote adapter for Arbitrum, Aave V3 capacity, Uniswap V3 and SushiSwap V2 metadata. No upstream code, signer or deployment workflow copied. The upstream executor remains unaudited and is not used for live execution. |
| freqtrade/freqtrade | GPL-3.0-only | Dry-run, persistence, backtesting, hyperparameter search, pair whitelist/blacklist, Telegram, fiat P/L and performance status | GPL implementation is not vendored/embedded. Independently added quote journal, read-only replay statistics, time-ordered holdout threshold heuristic, pair filters and Telegram alerts. This is not a FreqAI model or a trade P/L ledger. |
| hummingbot/hummingbot | Apache-2.0 | Connector abstraction, strategy/controller boundaries, lifecycle/health/risk controls and DEX/CEX connector concepts | Independently added a small adapter boundary for existing BULLX Worker APIs. BULLX has not gained Hummingbot exchange connectors, order lifecycle or a CEX execution engine. |
| 0x0sid/ethereum-arbitrage-bot | MIT | Python mempool monitor plus Solidity execution architecture | Likely interpretation of the supplied malformed path deuteriumZzz/Wakefinder0x0sid/ethereum-arbitrage-bot. Search did not find that exact owner/repository path; 0x0sid/ethereum-arbitrage-bot was found and reviewed. No source copied. Private mempool and tx execution are not implemented. |
| NadirAliOfficial/flash-loan-arbitrage-bot | MIT | DEX quote comparison, price validation, profit-recipient concept, deploy/test network workflow and logging | Reference only. Its package uses ethers v5-era dependencies and npm test is a placeholder that exits with “no test specified”; no old dependencies or source copied into BULLX ethers v6 architecture. |
| Abdou293/Flash-loan-with-arbitrage- | MIT | Multiple strategy modules, Balancer V2 / Uniswap V4 zero-fee lender concepts, Multicall batching, risk configuration, replay/backtest, liquidation monitors and dashboard | Closest architecture reference. Its README explicitly states shadow/dry-run only, no transaction-send path, and reports no profitable sampled Arbitrum route after costs in its cited measurement. BULLX independently adds strategy classification and quote-history analytics; no source copied. |

## What BULLX now implements

- Strategy classification for Cross-DEX and conditional Fee-tier, using metadata actually returned by the current BULLX API.
- Triangular and New-pool entries are visible but remain disabled because the API does not provide three-leg quotes or a pool-event indexer/honeypot workflow.
- Exact-decimal quote thresholds, Aave/Morpho flash-capacity evidence gate, cooldown and hourly alert cap.
- Sanitized JSONL persistence, quote replay statistics, and a 70/30 chronological holdout heuristic with a minimum observation threshold.
- Pair whitelist/blacklist filters and an adapter boundary around existing BULLX Worker endpoints.
- Android Smart Bot now exposes both percentage and USD minimum-net filters, scan counters and an honest strategy status panel.

## Important non-features / release gates

- No transaction-signing or broadcasting route was added. liveExecutionGate() remains hard-disabled.
- The current live Finance API is still read-only Aave V3 / Morpho Blue. Balancer V2, EIP-3156, V2 flash swap and Flashbots source files are not proof of live provider/API integration.
- The cloud service source is not deployed to Railway by this change. Continuous operation requires a persistent service, secrets, and (for long-term journal durability) a mounted volume.
- APK is a debug-signed test build, not a Play production-signed release.
- Unit tests and MobSFScan are not an independent security audit. No contract or mobile third-party audit is represented as completed.
