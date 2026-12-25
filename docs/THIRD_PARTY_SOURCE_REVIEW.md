# Third-party source review

Reviewed references:
- https://github.com/samnang/flash-loan-examples
- https://github.com/AryaSingh22/The-Flash-Loan
- https://github.com/topics/crypto-collateral-loans
- https://github.com/topics/flash-loan-btc

## Findings

### samnang/flash-loan-examples
The README describes examples for EIP-3156, Aave, MakerDAO and Uniswap. It states MIT licensing. Its package manifest uses ethers v5, OpenZeppelin 4.x and an older Hardhat toolchain. This is not a drop-in dependency for BULLX's ethers v6 / OpenZeppelin 5 stack. Reuse should be selective, with upstream copyright and license notices retained.

### AryaSingh22/The-Flash-Loan
The README describes Polygon V2 quote research and two flash-swap strategies using QuickSwap V2 and SushiSwap V2. It documents quote journaling, replay and risk checks. It also explicitly labels the software unaudited, describes Polygon-specific assumptions, and states there is no unattended signing loop. Its package manifest states MIT. Any port must preserve attribution and independently verify contracts, addresses, oracle assumptions and execution behavior.

### GitHub topic pages
Topic pages are discovery indexes, not repositories, contracts, lending markets or proof of a BTC flash-loan facility. The current crypto-collateral-loans topic includes explanatory repositories, not a unified protocol API. A topic tag called flash-loan-btc is not evidence that native BTC supports EVM-style atomic flash loans.

## Required controls
- Pin upstream commit SHAs before importing code.
- Record SPDX/license for every imported file.
- Do not copy code with unknown or incompatible licenses.
- Run static analysis, dependency audit, unit tests, fuzzing and chain fork tests.
- Verify every deployed address from official protocol documentation.
- Treat unaudited upstream contracts as untrusted until independently reviewed.
