# BULLX source integration review — 2026-12-25

## Executive result

The six supplied repositories were inspected for source structure, currentness, licensing and transaction-safety assumptions. BULLX does **not** indiscriminately vendor all six repositories. Their code targets different protocol generations and compiler/toolchain versions, and some repositories do not grant an explicit reuse license. Instead, BULLX adds independent V2 flash-swap and Flashbots relay modules, retains its existing Aave V3 / EIP-3156 / Morpho Blue / Balancer V2 flash-loan framework, and documents each source's role and limitations.

## Repository-by-repository review

| Source | License / state observed | BULLX disposition |
|---|---|---|
| [manuelinfosec/flash-arb-bot](https://github.com/manuelinfosec/flash-arb-bot) | MIT; Solidity 0.8.20; Aave V3; Arbitrum-oriented; DRY_RUN-first scanner and explicit owner execution | Reviewed as a modern Aave V3 architecture reference. BULLX already has a multi-provider Aave V3 callback path. No contract or bot source is copied verbatim. |
| [AleRapchan/flash-swap-arbitrage-bot](https://github.com/AleRapchan/flash-swap-arbitrage-bot) | AGPL-3.0; README says unmaintained and POC; legacy Truffle/Aave-era code | Reviewed for product flow only. No code copied or linked into BULLX because its copyleft/network-source obligations and old proof-of-concept stack are not part of this integration. |
| [Haehnchen/uniswap-arbitrage-flash-swap](https://github.com/Haehnchen/uniswap-arbitrage-flash-swap) | MIT; Solidity 0.6.x; old Web3/Truffle setup; V2 fork callback aliases | Reviewed for V2 flash-swap mechanics and fork callback naming. No old contract copied; the new BULLX callback verifies its expected canonical pair, sender, factory, plan hash and configured fee. |
| [pedrobergamini/flashloaner-contract](https://github.com/pedrobergamini/flashloaner-contract) | No top-level LICENSE file was found in the inspected repository; Solidity 0.8.26 / Foundry | Used only as a public technical reference for the V2 pair callback and quote/repayment flow. No code copied. Absence of a LICENSE is not permission to relicense or redistribute its source. |
| [johngrantuk/aaveFlashLoan](https://github.com/johngrantuk/aaveFlashLoan) | MIT; 2018; Solidity 0.5.0; Aave V1-era LendingPool and hard-coded legacy/testnet contracts | Reviewed as historical Aave flash-loan flow only. No code copied into the current Aave V3 implementation. |
| [flashbots/simple-arbitrage](https://github.com/flashbots/simple-arbitrage) | No top-level LICENSE file found in the inspected repository; older Solidity 0.6.12 and inventory-backed WETH executor | Reviewed as a searcher/bundle example only. No source copied. BULLX implements its own relay request builder from Flashbots' current public RPC documentation. |

## New BULLX implementation

### V2 flash swaps

- flashloan/contracts/BullxUniswapV2FlashSwapExecutor.sol is a new V2-style flash-swap executor with canonical-pair checks, a callback plan hash, a single expected callback, allowlisted factories/routers/assets, configurable per-factory fee ratios, bounded deadlines, explicit minimum outputs, fixed profit recipient, operator controls and pause.
- It borrows one asset from an allowlisted pair, performs an asset → intermediate → asset route through two separately allowlisted V2 routers, repays the same asset plus the configured pair fee, and transfers only the remainder to the fixed recipient.
- flashloan/src/v2-flash-swap.js contains BigInt quote math and reserve/fee calculations. probeUniswapV2Pair reports a reserve upper bound, **not** a promise of executable liquidity.
- Factory fee ratios are not guessed. They must be populated from verified pair math, e.g. the Uniswap V2 ratio differs from some V2 forks.

### Flashbots private relay

- flashloan/src/flashbots-bundle.js builds eth_sendBundle, eth_callBundle and mev_sendBundle payloads; bounds transaction count/bytes; restricts relay URLs to the official Ethereum mainnet and Sepolia relays; and signs the exact JSON request hash for X-Flashbots-Signature using a dedicated authentication key.
- The relay module accepts already-signed transaction bytes. It does not derive or store a user's wallet private key and it does not activate transaction submission from the Android app.
- A bundle must be simulated against an explicit state/target block and checked for net profit after gas, L1 data, flash fees, slippage and MEV reserves before any operator elects to submit it.

## Important architecture boundaries

- V2 flash swaps are not the same facility as Aave/EIP-3156/Morpho/Balancer flash loans. They are a callback on an AMM pair, and repayment may be in the borrowed token or the other pair token.
- Flashbots is a transaction-orderflow relay, not a lender or liquidity provider. It does not create borrowing capacity or guarantee inclusion.
- The Android APK remains a console and must not display code-level support as live deployment or connected liquidity. The current Android Finance API reads Aave V3 and Morpho Blue only; the new V2, EIP-3156, Balancer and Flashbots source modules are not yet wired to live Finance API data.
- No provider/factory/router addresses are enabled in the example configuration. No contract deployment, wallet signing, or real transaction was performed.
- Do not put user private keys, seed phrases, keystores or Android signing bundles in source, app assets, logs or chat.

## Required production gates

1. Populate each chain's provider/factory/router addresses only from official deployment registries and independently verify chain ID and runtime bytecode.
2. Add fork tests per chain and fork: normal success, empty reserves, bad pair/factory, forged/repeated callbacks, fee mismatch, slippage failure, malicious token, router failure, deadline expiry and emergency pause.
3. Connect Finance API read probes with source block number, timestamp, decimals, token identity, staleness and provider status. Never call reserve balances a guaranteed flash-loan limit.
4. Add EIP-1559 fee simulation, L1 data fee, net profit, max notional, daily limits, cooldown and MEV/private-relay simulation.
5. Have the contracts independently audited and deploy only after a manual deployment review and limited canary testing.

## Protocol references

- [Uniswap V2 flash-swap guide](https://developers.uniswap.org/docs/protocols/v2/guides/flash-swaps): callback validation, repayment and 0.3009% effective same-token fee for the standard 0.3% pair.
- [Flashbots JSON-RPC endpoint documentation](https://docs.flashbots.net/flashbots-auction/advanced/rpc-endpoint): eth_sendBundle, mev_sendBundle, eth_callBundle, limits and EIP-191 relay authentication.
