# BULLX Ultimate

Public multi-chain DEX scanner, guarded EVM execution framework and Android console.

- Console/core baseline: **v9.1.0**
- Latest previously verified Android build: **v1.9.4** (versionCode 22, universal debug-signed APK)
- Current integration candidate: **flashloan engine 0.2.0**
- Android integration candidate: **v1.14.0** (per-user AI providers, local encrypted API keys, and Smart Bot AI alert summaries; release only after GitHub Actions checks pass)
- Android compatibility baseline: **Android 8.0 (API 26) and newer**
- Repository: https://github.com/Dumanboy/BULLX-ULTIMATE

## Source modules in this integration candidate

The isolated `flashloan/` module contains source-level primitives for:

- **Aave V3** — `flashLoanSimple` / `executeOperation`.
- **EIP-3156** — generic `maxFlashLoan`, `flashFee` and `onFlashLoan`.
- **Morpho Blue** — `flashLoan` / `onMorphoFlashLoan`.
- **Balancer V2** — `flashLoan` / `receiveFlashLoan`.
- **Uniswap V3-style adapter** — allowlisted single-leg adapter.
- **Uniswap V2-style flash swap** — a separate `BullxUniswapV2FlashSwapExecutor.sol`, canonical factory/pair validation, authenticated callback, per-factory fee ratio, two allowlisted swap routers, per-leg minimum outputs, fixed profit recipient, operator controls and pause.
- **Flashbots relay primitives** — `eth_sendBundle`, `eth_callBundle`, and `mev_sendBundle` payload builders, dedicated EIP-191 auth signature, and an opt-in relay client that accepts already-signed transactions only.
- **Integer-only quote/economics utilities** — V2 reserve math, pair-fee-aware same-token repayment, loan limits and net-profit cost deductions.
- **NadirAliOfficial/flash-loan-arbitrage-bot compatibility adapter** — maps its six legacy DEX identifiers into BULLX's authenticated Worker quote pipeline; does not import the upstream private-key signer or unaudited execution contract.

The V2 flash-swap route is distinct from a lender's atomic flash loan: it borrows from an AMM pair and has to restore the pair's invariant during the callback. Flashbots is private transaction orderflow infrastructure, **not** a lender, liquidity source, or guarantee of inclusion.

## Review of the ten source references supplied so far

Six new source repositories were inspected for code structure, maintenance state and licenses; four prior references were reviewed in the earlier integration step.

| Source | Findings and disposition |
|---|---|
| `manuelinfosec/flash-arb-bot` | MIT / Aave V3 / Solidity 0.8.20. Architecture reference; no verbatim source copied. |
| `AleRapchan/flash-swap-arbitrage-bot` | AGPL-3.0, unmaintained proof-of-concept. No code copied or vendored. |
| `Haehnchen/uniswap-arbitrage-flash-swap` | MIT / old Solidity 0.6 V2 callbacks. Mechanics reference; modern implementation written separately. |
| `pedrobergamini/flashloaner-contract` | No top-level LICENSE found in inspected repository. Technical reference only; no source copied. |
| `johngrantuk/aaveFlashLoan` | MIT / 2018 Aave V1 and Solidity 0.5. Historical flow reference only; no source copied. |
| `flashbots/simple-arbitrage` | No top-level LICENSE found in inspected repository. Bundle/searcher architecture reference only; no source copied. |
| `samnang/flash-loan-examples` | MIT educational examples; callback/interface reference only. |
| `AryaSingh22/The-Flash-Loan` | Polygon V2 research reference; README describes code as unaudited; implementation not copied. |
| `NadirAliOfficial/flash-loan-arbitrage-bot` | MIT / legacy ethers-v5 Ethereum-only bot. Its DEX route metadata is mapped into the BULLX quote-only pipeline; legacy signer/contract are excluded after security review. | 
| `topics/crypto-collateral-loans` | GitHub discovery topic, not a lender SDK or protocol. |
| `topics/flash-loan-btc` | GitHub discovery topic, not a BTC loan protocol. |

Absence of an explicit license is not permission to copy or redistribute source. The AGPL repository was not vendored, and BULLX has not accepted its AGPL obligations through this integration. Detailed provenance is documented in [THIRD_PARTY_INTEGRATION_REVIEW_2026-12-25.md](docs/THIRD_PARTY_INTEGRATION_REVIEW_2026-12-25.md), [NOTICE.md](flashloan/NOTICE.md), and the [Persian technical guide](flashloan/README-fa.md).

## Execution and deployment status — important

**The new V2 Flash Swap executor and Flashbots client are source-level integration candidates only.** They are not deployed to any chain and they are not connected to the Cloudflare Finance API or Android transaction workflow. All new V2 factories/routers/assets and Flashbots submission settings remain disabled in the example configuration. The Android app must not describe source-level support as live borrowing, live liquidity, or live trading.

The Android Finance API currently reads **Aave V3 and Morpho Blue only**. The Nadir Ali compatibility adapter is connected to Railway's existing BULLX Worker quote feed; it does not add a separate Ethereum-only scanner or execute transactions. EIP-3156 and Balancer probes/callbacks exist in source but are not yet integrated with live Finance data. The V2 pair probe returns a pair reserve upper bound, not a guaranteed executable loan amount. Flashbots bundle sending requires an external operator to provide signed transactions; no private key is embedded in the Android app.

Before any production use, BULLX still needs:

1. Official deployment registry lookups for each chain, runtime bytecode verification and current per-factory V2 swap-fee verification.
2. Fork tests for each provider/factory/chain, including callback spoofing/replay, router failure, fee mismatch, slippage loss, malformed tokens and emergency pause.
3. Finance API integration with block number, source timestamp, token decimals, stale-data handling and provider-specific fee/eligibility.
4. Bundle simulation at the target state/block and net-profit calculations including gas, L1 data, flash fee, slippage and MEV reserve.
5. Independent contract audit, manual deployment review and limited canary testing.

A successful Solidity compile or unit test is not a security audit. No contract deployment, wallet signing, or real transaction was performed as part of this source integration.

## Android activation and settings update (v1.9.5 candidate)

- The Settings page is vertically scrollable, so its actions cannot be clipped below the visible screen on smaller phones.
- Activation now has a dedicated **Confirm and activate** button. It validates the entered code against the configured server before writing it to Android Keystore; it does not silently reuse a previously saved code when the new field is blank.
- Connection URLs have a separate Save action, apart from code activation.
- The Settings page includes the official Telegram support contact **@teltel** with a direct link to `https://t.me/teltel`.
- Activation reports progress and success/failure status on screen.


## Per-user AI keys and free model providers

Android 1.14.0 adds a provider selector in the AI screen. Users can choose the existing BULLX Astra/Cloudflare route or connect their own API key for OpenRouter Free Models Router (`openrouter/free`), Groq (`openai/gpt-oss-20b`), and Google Gemini (`gemini-3.8-flash`).

Each user supplies their own provider key. The key is encrypted locally with AES-GCM using a dedicated Android Keystore key. It is not uploaded to the BULLX Worker, Cloudflare secrets, or the Git repository; the app sends it over HTTPS only to the selected provider endpoint. The Android Smart Bot uses the selected provider to add an optional explanation to candidate alerts; if the AI request fails, the original alert is still delivered.

Free plans have provider-defined quotas, changing model availability, and rate limits; they are not unlimited or guaranteed to stay free. A funded account or selection of paid models/usage may incur charges. Prompts and any selected report context are sent to the chosen provider under that provider's data terms. Users should not submit wallet private keys, seed phrases, or other secrets.

## Android build and download

The Android workflow downloads the previously verified 1.9.1 source snapshot, applies the console and Finance status changes, builds a universal debug APK, and verifies package name, version code/name, Android SDK metadata and APK signature. The new candidate build is **v1.9.4**. Branch builds upload a GitHub Actions artifact; a GitHub prerelease is created only after the matching build runs successfully on `main`.

A debug-signed APK is for testing and is not a Google Play production release. The release signing bundle must never be committed to this repository. A production-signed package requires a separately managed Android signing secret.

## Existing Android safety baseline

- Activation code is checked against the configured server using `x-bullx-access-code` and saved only after a valid response.
- The access code is stored locally using Android Keystore-backed AES/GCM encryption.
- Reown/WalletConnect initialization is skipped when `REOWN_PROJECT_ID` is missing or blank; wallet functions remain unavailable until configured.
- Wallet deep links are ignored while WalletConnect is unavailable.
- The APK is universal for Android 8.0+ (minimum SDK 26).

## Local validation

```bash
cd flashloan
npm install
npm test
npm run compile
```

Unit tests and compilation do not replace fork testing, a manual security review or an independent professional audit.


## Android 1.10.1 — Smart Bot notification reliability

- The Smart Bot scans the configured chain options sequentially while its screen is open, at a minimum 16-second interval per request. It is not a guaranteed background service.
- Alerts are candidate signals from the configured scanner API, filtered by positive estimated net profit after the costs returned by that API. They are not execution simulations or profit guarantees.
- Notification delivery is now checked against both Android 13+ runtime permission and the system notification setting/channel. The UI distinguishes a detected candidate from a notification actually delivered; it no longer claims an alert was sent when Android blocks it.
- Repeated route alerts are throttled for 90 seconds.
- Automated trading and flash-loan execution remain disabled: the repository has no verified deployed Executor address/code hash and the example provider/router allowlists are empty. No live-trading release is claimed.

This build candidate is debug-signed. An independent third-party mobile/contract audit and production signing are still pending.


## BULLX 1.11.0 — quote analytics and Smart Bot upgrade

This candidate adds a standalone Node.js monitor source, all configured token size/direction scheduling, pair filters, Cross-DEX/Fee-tier classification where API metadata supports it, sanitized quote history, historical quote replay, and a time-ordered threshold heuristic. The Android Smart Bot now has both minimum USD and percentage net-profit thresholds, scan counters and an accurate strategy readiness panel.

Important: the cloud runner is source code only and has not been deployed to Railway. The current Android Smart Bot remains a foreground screen-based scanner. Neither component signs, broadcasts, or submits transactions. The live Finance Worker remains read-only for Aave V3 / Morpho Blue; Balancer V2, EIP-3156, V2 Flash Swap and Flashbots source files are not proof of live API integration. Triangular and new-pool discovery remain disabled.

See [the six-project architecture and license review](docs/BOT_UPSTREAM_REVIEW_2026-12-26.md) and [cloud-monitor setup](bot/README-fa.md). CI tests are available through the BULLX Cloud Monitor workflow. The APK produced by CI is a debug-signed test build, not a Play production-signed package. No third-party security audit is claimed.
