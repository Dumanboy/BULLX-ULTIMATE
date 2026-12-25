# Source provenance and third-party notices

BULLX's new V2 flash-swap executor, integer quote helpers, and Flashbots relay request builder are independent implementations based on public protocol interfaces and documentation. No source code was copied verbatim from the six repositories listed below.

| Repository | License observed | Use in BULLX |
|---|---|---|
| https://github.com/manuelinfosec/flash-arb-bot | MIT | Aave V3 architecture reference; no code copied. |
| https://github.com/AleRapchan/flash-swap-arbitrage-bot | AGPL-3.0 | Conceptual reference only; old unmaintained POC code not copied. |
| https://github.com/Haehnchen/uniswap-arbitrage-flash-swap | MIT | V2 fork/callback naming reference; old implementation not copied. |
| https://github.com/pedrobergamini/flashloaner-contract | No top-level LICENSE found | Technical reference only; no code copied. |
| https://github.com/johngrantuk/aaveFlashLoan | MIT | Aave V1 historical flow reference; no code copied. |
| https://github.com/flashbots/simple-arbitrage | No top-level LICENSE found | Searcher/bundle architecture reference only; no code copied. |

The absence of a license does not grant permission to copy, modify or redistribute repository code. The AGPL-3.0 project was not vendored, and BULLX has not accepted its copyleft obligations through this integration.

Protocol documentation used for independent implementation:

- Uniswap V2 flash swaps: https://developers.uniswap.org/docs/protocols/v2/guides/flash-swaps
- Flashbots JSON-RPC relay: https://docs.flashbots.net/flashbots-auction/advanced/rpc-endpoint
- ERC-3156: https://eips.ethereum.org/EIPS/eip-3156

Protocol names and trademarks remain the property of their respective owners. New BULLX contract source is marked MIT; no third-party contract was assumed audited. This notice is provenance documentation, not legal advice.
