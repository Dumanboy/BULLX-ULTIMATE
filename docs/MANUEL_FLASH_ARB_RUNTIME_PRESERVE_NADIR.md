# Manuel Flash Arb runtime integration alongside Nadir

The currently deployed Railway branch already runs the Nadir compatibility adapter. This branch is based on that runtime branch, preserving:
- the Nadir adapter and its six DEX identifier map,
- worker-auth header behavior,
- Nadir-compatible candidate counter and Telegram event metadata,
- the existing /integrations response.

Manuel support is additive:
- Arbitrum One / 42161 only
- Aave V3 read-only capacity check
- explicit Uniswap V3 fee tier and SushiSwap V2 metadata
- two distinct canonical pool addresses
- BULLX positive net profit filter
- GET /integrations and /health report both integrations
- BOT_MANUEL_FLASH_ARB_ENABLED=false disables Manuel classification

Both integrations remain QUOTE_ONLY. No contract from either upstream repository is deployed and BULLX's transaction signing/broadcast gate remains disabled.
