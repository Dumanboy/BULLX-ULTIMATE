# BULLX Ultimate

Public GitHub project for the BULLX multi-chain console.

- Core package: **v9.1.0**
- Android app: **v1.9.1** (versionCode **20**)
- Android compatibility: **Android 8.0 (API 26) and newer**
- APK artifact: [BULLX Android build #24](https://github.com/Dumanboy/BULLX-ULTIMATE/actions/runs/51632323099)

## Android 1.9.1 fixes

- Activation code is no longer stored just because it has at least 24 characters. The app checks the code against the configured server using `x-bullx-access-code` and only saves it after the server returns a valid scan-options response.
- The access code is stored locally using Android Keystore-backed AES/GCM encryption.
- Reown/WalletConnect initialization is skipped when `REOWN_PROJECT_ID` is missing or blank. Wallet navigation is mounted only after successful initialization, so the main console can still open without a configured wallet project.
- Wallet deep links are ignored while WalletConnect is unavailable.
- The Android debug APK is universal for the stated minimum SDK; it is not split into device-specific APKs.

## Build and download

Open **Actions → Build BULLX Android APK** and download the latest `BULLX-Android-v1.9.1` artifact. The workflow verifies the package name, versionCode/versionName, minSdk/targetSdk metadata, and APK signature before uploading.

The latest successful run is [Build #24](https://github.com/Dumanboy/BULLX-ULTIMATE/actions/runs/51632323099). The build's source snapshot is also uploaded as a short-lived GitHub Actions artifact.

## Required configuration and limits

- `REOWN_PROJECT_ID`: repository Actions secret required to enable Reown AppKit / WalletConnect. When absent, wallet functions remain disabled rather than starting in an invalid state.
- The Worker currently validates the activation key against the shared server-side `BULLX_ACCESS_CODE` secret. This release does not provide per-user key issuance or a licensing database.
- Do not put private keys, seed phrases, keystores, or live wallet credentials in this repository or APK. Android transaction signing is intended to happen in the user's external wallet.
- Finance currently reads Aave V3 flash-loan-enabled reserves and Morpho Blue contract liquidity. Balancer is not connected in this release.
- The deployed executor currently performs inventory-backed two-leg V3 swaps; it does **not** implement a flash-loan callback.
- WalletConnect transaction requests require an external wallet approval. No private key is embedded in the Android app.

## Signing status

The currently published APK artifact is a verified **debug-signed** APK for testing. A release-signed APK requires the private signing bundle to be configured as the repository secret `BULLX_ANDROID_SIGNING_BUNDLE`. Do not send that secret to anyone or commit it to source control.
