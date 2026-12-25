# BULLX Android Mobile Security Review — 2026-12-25

## Status

**INTERNAL HARDENING APPLIED — INDEPENDENT THIRD-PARTY AUDIT PENDING**

This document records code changes and automated checks performed for Android 1.9.9. It is not a penetration-test certificate, a security certification, or an independent auditor's report. No external auditor has been engaged for this build.

## Scope reviewed

- Android private-key import, encryption at rest, decryption and signing path.
- Android Keystore key configuration and biometric authentication.
- API and JSON-RPC network destinations and response handling.
- Transaction preflight and final confirmation.
- Screenshot/recents protection around the trading screen.
- Application logging and Android backup/network security settings.

## Controls added

1. **Local key encryption:** private key data is encrypted with AES-GCM. The AES key is generated in Android Keystore and is required to be hardware-backed; the app fails closed if this property is unavailable.
2. **Per-operation strong biometric:** encryption and decryption ciphers are passed through AndroidX BiometricPrompt as a CryptoObject. The app does not silently decrypt the local wallet when the screen opens.
3. **Device binding:** the Keystore key requires the device to be unlocked and is invalidated on biometric enrolment changes. An invalidated key requires wallet recovery/re-import; the app must not try to bypass this condition.
4. **Short-lived key buffers:** the import/signing path uses mutable character buffers and wipes app-owned character/byte buffers after use. Java cryptographic objects (for example BigInteger/ECKeyPair) may retain internal copies until garbage collection; this cannot be represented as guaranteed memory zeroization.
5. **No private-key API flow:** private keys and seed phrases are not included in Worker/API requests. Only public wallet addresses and ordinary application metadata are used in API calls.
6. **Trusted API origin:** authenticated BULLX API requests are restricted to the canonical HTTPS Worker host; arbitrary user-entered hosts are rejected.
7. **RPC hardening:** HTTPS is required; redirects and caching are disabled; request/response sizes are bounded; JSON-RPC version, id, HTTP status, and result/error envelopes are checked.
8. **Transaction preflight:** the selected chain is checked, contract bytecode is checked, the configured Executor's standard `owner()` must equal the wallet, and the EVM call, gas estimate and gas price are rechecked before a signing path.
9. **Transaction send locked:** the application release gate is set to `false`. The confirm/send control is disabled and the local sender checks the same gate. A real transaction cannot be broadcast from this build through this execution screen.
10. **UI exposure reduction:** the trading screen sets Android `FLAG_SECURE` while active to block screenshots and recent-app snapshots.
11. **Platform defaults:** application backup remains disabled and cleartext HTTP remains disabled.
12. **Logging:** wallet SDK exception objects are not passed to app logs; only exception class names are recorded.

## Automated validation in CI

- Static regression checks cover the controls above.
- Android Gradle compilation and `lintDebug` are run.
- GitHub CodeQL Java/Kotlin analysis is configured for the build.
- APK package/version metadata and APK signature are verified.

These tests only establish that configured automated checks completed. They do not prove the absence of vulnerabilities.

## Known limitations and residual risks

- **No independent review has been completed.** A qualified mobile-security firm must review the exact source commit and release APK, provide a signed report, and retest any fixes.
- The private key must exist briefly in process memory for EVM signing. Android Keystore protects the encrypted value at rest; this is not equivalent to a hardware wallet or a non-exportable secp256k1 signing key.
- TLS certificate pinning is not implemented. Network security therefore relies on Android's TLS stack and the configured HTTPS endpoints.
- The executor address and ABI have not been independently reconciled against an audited, deployed implementation. An `owner()` match is not proof that the contract's bytecode is safe.
- The current Executor release gate stays closed until an independent auditor has reviewed the exact deployed contract and its code hash is pinned/approved in a controlled release.
- The Android package built by this workflow is debug-signed. Production signing and a reproducible signed release process require a separately controlled signing configuration.
- No flash-loan contract or automated flash-loan transaction is authorized by this review.

## Required independent audit deliverables

The external auditor must receive the exact source commit, generated Android source snapshot, APK, dependency lock/graph, and deployment metadata. The engagement must include:

- MASVS-based mobile application review and threat model.
- Static and manual review of key custody, biometric/Keystore use, process memory, logs, backups, clipboard, screenshots and exported Android components.
- Dynamic testing on supported Android versions and representative devices.
- Network/API/TLS and RPC redirection/proxy testing.
- WalletConnect session, chain-switch, address substitution and transaction-intent review.
- Executor contract source/bytecode match, owner/role controls, router/quoter allowlists, token approvals, reentrancy, replay/deadline, slippage and failure recovery review.
- Signed findings report with severity, evidence, reproduction steps, remediation and retest results.

## Release decision

**Do not enable real transaction submission or describe this application as independently audited until the external report is received, critical/high findings are fixed and retested, and the exact reviewed APK and Executor code hash are pinned to the release.**
