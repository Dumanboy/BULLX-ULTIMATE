# Flash Loan

Public GitHub project for the Flash Loan multi-chain DeFi console.

- Existing console/core baseline: **v9.1.0**
- Last previously verified legacy Android baseline: **v1.9.1** (versionCode **20**, debug-signed)
- Current flash-engine integration candidate: **0.1.0**
- Rebranded Android target: **Flash Loan v2.0.0** (versionCode **23**; not a release until the build workflow passes)
- Android compatibility baseline: **Android 8.0 (API 26) and newer**
- Repository: https://github.com/Dumanboy/BULLX-ULTIMATE

## Multi-provider flash-loan engine (integration candidate)

A new isolated `flashloan/` module adds the provider callbacks and execution interfaces for:

- **Aave V3** — `flashLoanSimple` / `executeOperation`
- **EIP-3156** — generic `maxFlashLoan`, `flashFee` and `onFlashLoan`
- **Morpho Blue** — native `flashLoan` / `onMorphoFlashLoan` callback
- **Balancer V2** — `flashLoan` / `receiveFlashLoan` callback
- **Uniswap V3-compatible swap adapter** — a separate allowlisted instance per reviewed router
- **Profit and capacity utilities** — integer-only calculations and read-only liquidity probes

The executor is designed around one atomic asset route, bounded route length, allowlisted providers/assets/adapters, callback authentication, per-leg minimum outputs, a fee ceiling, transaction deadline, daily volume/trade caps, cooldown, pause control and a fixed profit recipient.

**Important status:** this is a source-level execution framework. It has not been deployed to any chain, and no provider or router address is enabled in the example configuration. The Android app must not describe it as a live flash-loan trader until deployment addresses are verified, fork tests pass, transaction monitoring and kill-switches are operational, and an independent contract audit is complete. A successful Solidity compile is not a security audit.

See [the Persian integration guide](flashloan/README-fa.md) and [source provenance notice](flashloan/NOTICE.md).

## Scope of the four supplied GitHub links

- `samnang/flash-loan-examples` is an MIT-licensed educational repository. Its EIP-3156 interface and callback flow were used as a reference; its demo lender/minter contracts were not copied into the execution path.
- `AryaSingh22/The-Flash-Loan` is a Polygon V2 research/execution example. Its README calls the transactions unaudited; Flash Loan uses it as an architectural/research reference and does not copy its implementation.
- `topics/crypto-collateral-loans` is a GitHub topic page, not a software library. Collateral-backed borrowing is distinct from a same-transaction flash loan.
- `topics/flash-loan-btc` is also a topic page, not a BTC loan protocol. Search results included fake-wallet/fake-balance utilities; those are not integrated. Native Bitcoin flash loans are not an EVM flash-loan provider feature.

## Legacy Android 1.9.1 compatibility fixes

- Activation code is checked against the configured server using `x-bullx-access-code` and saved only after a valid response.
- The access code is stored locally using Android Keystore-backed AES/GCM encryption.
- Reown/WalletConnect initialization is skipped when `REOWN_PROJECT_ID` is missing or blank; wallet functions remain unavailable until configured.
- Wallet deep links are ignored while WalletConnect is unavailable.
- The Android debug APK is universal for Android 8.0+ (minimum SDK 26).

## Android build and download

Open **Actions → Build Flash Loan Android APK** to build the integration candidate. The workflow verifies package name, versionCode/versionName, minSdk/targetSdk metadata and APK signature before uploading the artifact. The Flash Loan 2.0.0 build adds a visible Flash Loan-screen status disclosure: the flash-loan engine is not yet deployed or enabled for real execution.

A successful workflow artifact is a debug-signed test build; it is not a Google Play release. The release workflow publishes the matching GitHub prerelease only after a successful build on `main`.

## Flash Loan Finance and transaction limits

- The previously deployed Finance API reads Aave V3 flash-loan-enabled reserves and Morpho Blue contract liquidity. Balancer/EIP-3156 adapters are new source modules and are not yet connected to the deployed Finance API.
- The existing deployed executor performs inventory-backed two-leg V3 swaps; it does **not** implement a flash-loan callback. The new isolated flash executor is not deployed.
- WalletConnect transaction requests require an external wallet approval. No private key is embedded in the Android app.
- A shown reserve balance is not a guarantee of loan availability, route profitability or transaction inclusion.
- Gross spread is not net profit. Gas, L1 data fees, provider fees, slippage, MEV, delay and reverted transaction cost must be included.

## Required configuration and signing

- `REOWN_PROJECT_ID`: repository Actions secret required to enable Reown AppKit / WalletConnect. Without it, wallet functions remain disabled.
- The Worker currently validates the activation key against the shared server-side `BULLX_ACCESS_CODE` secret. This baseline does not provide per-user key issuance or a licensing database.
- Do not put private keys, seed phrases, keystores, signing bundles or live wallet credentials in this repository, APK, public build logs or chat.
- The currently verified APK baseline is debug-signed. A release-signed APK requires the private Android signing bundle to be configured as the repository secret `BULLX_ANDROID_SIGNING_BUNDLE`; never commit or share the secret.

## Local validation

```bash
cd flashloan
npm install
npm test
npm run compile
```

Unit tests and compilation do not replace fork testing, a manual security review or an independent professional audit.


## Base44 web dashboard source

The complete Base44-managed TanStack Start dashboard is published in [`dashboard/`](dashboard/). It includes the shared Night Terminal interface, all console routes, Base44 entities and actor source, server functions/routes, tests, and operational documentation. The buildable app is self-contained in that directory.

To validate it, run from `dashboard/`:

```bash
npm install
npm run lint
npm test
npm run build
```

The dashboard is currently **Paper Mode only**; live signing and transaction broadcast remain blocked until the documented contract, quote/capacity, signer, simulation and security-release gates are complete. No wallet secrets or private keys are included.


## Public Claim and MEV / AI integration

The Base44 dashboard now includes a public 60-second exclusive signal-claim API (discovery-only; no transaction authorization). The complete integration architecture and upstream security review are in [`dashboard/docs/integrations/MEV-NVIDIA-BLOCKCHAIN.md`](dashboard/docs/integrations/MEV-NVIDIA-BLOCKCHAIN.md). NVIDIA NIM is specified as an optional analysis-only service; persistent MEV/Flashbots execution remains a separate Node worker and live transaction signing remains blocked.


## Existing Railway Cloud Monitor and upstream adapters

The persistent Railway service `bullx-cloud-monitor` currently runs from [`feat/manuel-flash-arb-runtime-preserve-nadir`](https://github.com/Dumanboy/BULLX-ULTIMATE/tree/feat/manuel-flash-arb-runtime-preserve-nadir). That branch already contains the Nadir compatibility adapter (quote-only) and Flash Loan's independent Flashbots `eth_sendBundle` / `eth_callBundle` / `mev_sendBundle` builders. The mmarfinetz upstream WebSocket/event-stream monitor is not yet ported.

An optional NVIDIA NIM Telegram explanation adapter is prepared in [draft PR #10](https://github.com/Dumanboy/BULLX-ULTIMATE/pull/10) on `feat/bullx-nvidia-nim-provider`; it is not merged or deployed to Railway. It uses NIM's OpenAI-compatible API and falls back to the existing Flash Loan AI route. Set `NVIDIA_NIM_BASE_URL`, `NVIDIA_NIM_API_KEY`, and `NVIDIA_NIM_MODEL` only in Railway Secrets after review.

The full updated architecture and security review are in [`dashboard/docs/integrations/MEV-NVIDIA-BLOCKCHAIN.md`](dashboard/docs/integrations/MEV-NVIDIA-BLOCKCHAIN.md). Live transaction signing and broadcast remain disabled.
