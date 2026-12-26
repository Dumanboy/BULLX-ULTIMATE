# Manuel Flash Arb integration in BULLX

Date: 2026-12-26

## Source review

- Upstream repository: https://github.com/manuelinfosec/flash-arb-bot
- Reviewed upstream commit: dd89d1ccfefb4a7ec34d993ec3ee7fa27ac865f5
- License: MIT (upstream LICENSE identifies Fiona Kobayashi, 2020).
- Scope: Arbitrum One (42161), Aave V3, Uniswap V3 and SushiSwap V2.

The upstream repository is a small Hardhat/ethers project with an off-chain pair scanner, an Aave V3 FlashArbExecutor and an optional signer path. Its README says DRY_RUN defaults to true, a wallet with native gas is required for live submission, and the contract has not been professionally audited. The upstream deploy and scan GitHub Actions are not copied.

## BULLX implementation

BULLX adds an independent adapter module at bot/src/manuel-flash-arb.mjs. It classifies BULLX Worker quote responses only when all of the following hold:

1. Chain is Arbitrum One / 42161.
2. Both buy and sell venues are explicit.
3. One side identifies Uniswap with a canonical V3 fee tier (100, 500, 3000 or 10000).
4. The other side explicitly identifies SushiSwap V2.
5. Both pool identifiers are canonical 20-byte EVM addresses and are distinct.
6. The opportunity passes BULLX's existing positive net-profit and data-completeness filters.
7. Aave V3 read-only capacity confirms that the indicated input asset and amount are eligible.

The adapter does not independently create an RPC wallet or send transactions. Its quote source is the BULLX Worker scan endpoint. Missing/ambiguous venue metadata is rejected rather than guessed.

## API and Android

- GET /integrations reports the adapter state without exposing secrets.
- GET /strategies includes the strategy as quote-only.
- The Finance Desk screen in the Android build workflow includes the Arbitrum/Aave/DEX scope and the execution limitation.
- BOT_MANUEL_FLASH_ARB_ENABLED=false disables the adapter classifier.

## Explicit non-goals / remaining work

- No upstream Solidity executor code is copied or deployed.
- No upstream private key, .env, GitHub Actions secret or scheduled deploy workflow is imported.
- No live transaction path is enabled. BULLX's global liveExecutionGate() remains hard-disabled.
- No guarantee is made that the Worker currently returns sufficient Uniswap V3/SushiSwap V2 pool metadata on Arbitrum; missing metadata is rejected.
- Before a live route could be considered, BULLX needs its own audited executor, per-token caps and daily quotas, router/token allowlists, chain-specific fork tests, a secure remote signer, realistic MEV/gas simulation, monitoring and independent audit.

## Validation

The branch CI runs the existing bot test suite plus new positive/negative adapter tests. Android build workflow is also triggered by bot and documentation paths. A successful build artifact is reported only after GitHub Actions confirms the workflow and artifact exist.
