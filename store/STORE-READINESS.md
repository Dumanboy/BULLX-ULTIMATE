# Flash Loan — Multi-store publication checklist

**Current baseline reviewed:** Android 2.0.0, package `io.bullx.console`, versionCode 23, targetSdk 36.  
**Next hardened release target:** Android 2.1.2, versionCode 26.  
**Status:** Not yet store-ready until release signing, privacy/legal fields and financial-service declarations are completed.

## Verified technical baseline

- `minSdk=26`, `targetSdk=36`, `compileSdk=37`.
- Only `INTERNET` and `ACCESS_NETWORK_STATE` appear in the Android source manifest.
- `android:usesCleartextTraffic=false`.
- `android:allowBackup=false`.
- The access code is encrypted with AES/GCM using Android Keystore.
- Wallet signing occurs in an external wallet through Reown AppKit / WalletConnect.
- Package ID is `io.bullx.console`; do not change it after the first store publication.
- The 2.0.0 artifact is a **debug-signed APK**, not a production release.

## Required build outputs
The workflow now prepares two deliberately different Android distributions. **Google Play:** a read-only AAB (`googlePlay` flavor) with WalletConnect initialization, deep links, Live Trading navigation and external dashboard checkout/linking disabled. **Cafe Bazaar / Myket:** a signed APK (`alternativeStores` flavor) retaining the optional external-wallet transaction workflow. Do not upload the wallet-enabled APK to Google Play unless the publisher has completed legal classification and every applicable crypto-exchange / software-wallet authorization and declaration.


| Store / channel | Required artifact | Signing |
|---|---|---|
| Google Play | `.aab` Android App Bundle | Upload key; enroll in Play App Signing |
| Cafe Bazaar | Signed release `.apk` | Stable private release key |
| Myket | Signed release `.apk` | The same stable release key |
| Direct download / other APK stores | Signed release `.apk` | The same stable release key |

The 2.1.2 workflow builds signed read-only APKs and an AAB only when the GitHub Actions secret `BULLX_ANDROID_SIGNING_BUNDLE` is configured. The secret is a JSON object with `keystoreBase64`, `storePassword`, `keyAlias` and `keyPassword`. Add it in GitHub → Repository Settings → Secrets and variables → Actions. Do not put the keystore, passwords or JSON bundle in the repository or chat.

For Google Play, decide whether to provide the same app-signing key used for the APK stores or accept a Google-managed app-signing key. If Google signs Play installs with a different certificate, an APK installed from another store generally cannot update that Play installation in place. Keep the package ID and signing strategy consistent before the first production rollout.

## Google Play payment model
**Crypto policy checkpoint (updated October 2026):** if a submitted binary is classified as a cryptocurrency exchange or software wallet, Play requires the corresponding Financial Features declaration and may require country-specific authorizations. For Belgium and other listed EU member states, cryptocurrency exchanges require CASP authorization under MiCA. Google lists an additional declaration option for a genuinely non-custodial software wallet; do not select it unless the app and legal structure actually qualify. The Play variant is deliberately read-only to remove the in-app wallet/transaction functionality, but Google makes the final classification. See the [official exchange/software-wallet policy](https://support.google.com/googleplay/android-developer/answer/16329703).


The Play candidate is prepared as a consumption-only client: it accepts an access code that the user already has, but does not sell a license, link to an external checkout, or expose the previous USDT purchase button inside the app. Do not add an external payment CTA to the Play build. If the publisher later wants to sell digital access inside the Play app, implement Google Play Billing or enroll in an applicable alternative-billing / external-offers program and update the app, backend purchase verification, store declarations and legal terms. The Bazaar/Myket and Play store variants may differ only where each store's current policies expressly allow it.


- Upload the signed AAB; new Play apps use Android App Bundles and Play App Signing.
- Verify the Play Console package registration and developer identity status.
- Complete the Data safety form based on the actual production backend, AI and WalletConnect integrations.
- Publish a public, non-editable privacy-policy URL and link it both in the store listing and inside the app.
- Complete the Financial features declaration separately for the exact Play binary. The Google Play AAB is read-only and does not connect a wallet or prepare/broadcast a transaction; it still displays cryptocurrency market and flash-loan capacity information, so do not mark “no financial features” without a policy determination. The alternative-store APK enables external-wallet transaction requests and requires a separate crypto wallet/exchange classification review.
- Obtain legal review of the crypto-exchange / software-wallet classification and the countries selected for distribution. Google Play's policy lists EU jurisdictions, including Belgium and the Netherlands, for which a CASP authorization under MiCA may be required if the app's actual service falls within the covered crypto-asset service category.
- Add a clear disclosure that the current Flash Loan provider-capacity view is read-only and does not execute a flash loan.
- Complete content rating, app access instructions, developer contact, store listing, screenshots and review notes.

## Cafe Bazaar and Myket

- Upload the production-signed APK, not the debug APK or source ZIP.
- Keep package ID, versionCode and signing certificate stable for updates.
- Provide accurate Persian description, category, screenshots, support contact and privacy policy.
- Disclose external wallet connection and user-approved transaction requests.
- Submit through each store's developer dashboard and follow its current review feedback. Store-specific acceptance cannot be guaranteed by a build.

## Google Play Protect and Android developer verification

- Do not ask users to disable Play Protect, ignore scan prompts or sideload an unsigned/debug APK.
- A first-time "App scan recommended" prompt can appear for an app Play Protect has not seen before. It is not necessarily a malware verdict. Distribution through Google Play, a verified developer identity, a consistent signing certificate and a clean, reviewable binary reduce avoidable trust friction; they cannot guarantee that no scan prompt or warning will ever appear.
- For distribution outside Google Play, register the verified developer identity and package name in Android Developer Console where applicable. Google says developer-verification protections began on 30 September 2026 in Brazil, Indonesia, Singapore and Thailand, with broader rollout planned for 2027.

## Legal and operational blockers to close

- [ ] Replace every bracketed field in `legal/PRIVACY-POLICY.md` and `legal/TERMS-OF-USE.md`.
- [ ] Confirm API, Cloudflare, AI provider, Reown and RPC data flows and retention periods.
- [ ] Confirm whether the app creates a user account or only validates an access code; implement account/data deletion if required.
- [ ] Obtain jurisdiction-specific legal review of crypto transaction functionality and CASP / financial-service requirements.
- [ ] Complete the Play Financial features and Data safety declarations.
- [ ] Add final localized screenshots and store artwork captured from the release build.
- [ ] Test install, update and uninstall on clean Android 8–17 devices and on devices with Play Protect enabled.
- [ ] Verify release APK certificate and AAB upload signature fingerprints; archive the keystore securely and maintain tested backups.

### Signing-secret validation

After replacing `BULLX_ANDROID_SIGNING_BUNDLE`, run **Prepare Flash Loan multi-store release** from Actions. A valid configuration must report signing configured, pass `keytool -list` for the expected alias, build the release APK/AAB, and pass APK/AAB signature verification. Confirm the signing certificate SHA-256 fingerprint matches the archived release certificate. Never print or upload the bundle, passwords, or keystore contents in logs or artifacts.


## Source, binary and repository hardening

- Android release variants enable R8 code shrinking/obfuscation and resource shrinking. The build must retain and inspect each variant's R8 mapping file.
- The app pins the release signing-certificate SHA-256 digest. If the installed app is re-signed with a different certificate, WalletConnect initialization and the LIVE transaction-request path remain disabled.
- The release workflow checks both APK certificate digests against the approved fingerprint and does not upload source archives or an unsigned source bundle as an Actions artifact.
- Legacy workflows that published Android source archives are retired. Old source-named release assets and source-bearing Actions artifacts are scheduled for deletion by the repository cleanup workflow.
- **Required repository setting:** change this repository to **Private**. A public Git repository, public release assets, and public Actions artifacts are all copyable. Removing source archives does not hide source in public Git history.
- **Required branch rule:** protect `main` with a ruleset. Require pull requests, block force pushes and branch deletion, require CodeQL checks, and prevent administrators from bypassing the rule unless emergency recovery is needed. The `.github/CODEOWNERS` file identifies the owner for protected paths; it is only enforced when the branch rule requires code-owner review.
- Keep API secrets, signing material, provider credentials and execution authority on the server. An APK must not contain private API keys, wallet keys, backend master tokens or contract-owner credentials.
- No client-side technique can make an APK impossible to copy or reverse engineer. R8 and signature pinning are deterrents; for access control use server-side license validation, device limits and server-verified Play Integrity or equivalent attestation. Do not rely on a client-only check for authorization.


## Android 2.1.2 stable read-only release

- The native Transactions/LIVE screen and its navigation route are removed from the Android app.
- WalletConnect initialization, callback deep links and external transaction requests are disabled in both Android distribution flavors.
- The Bazaar/Myket APK and Google Play APK/AAB are all read-only. They do not connect wallets, create signed transactions, or broadcast on-chain operations.
- The Finance/Flash Loan information screen remains available as a read-only provider-capacity and market-data view. It must not be described as a live flash-loan executor.
- Support contact in Settings: Telegram @TelTel (https://t.me/TelTel).
- Version: 2.1.2, versionCode 26, same applicationId and approved release certificate as earlier builds.
- Release notes and checksums are published in GitHub Release v2.1.2; no Android source archive is attached to the release.

Do not switch either flavor back to wallet-enabled mode without a separate approved release that has verified signer infrastructure, chain-specific executable quotes, deployed executor addresses, fork/simulation tests, nonce/idempotency controls and formal review.
