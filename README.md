# BULLX Ultimate

Public source distribution for BULLX Ultimate core **v9.1.0** and Android console **v1.9.0** (Android versionCode 19).

## Android build

The **Actions → Build BULLX Android APK** workflow builds the Android app and uploads an installable debug APK artifact. It can also build a signed release APK when both repository secrets are configured:

- `REOWN_PROJECT_ID` — enables Reown AppKit / WalletConnect.
- `BULLX_ANDROID_SIGNING_BUNDLE` — JSON containing `keystoreBase64`, `storePassword`, `keyAlias`, and `keyPassword`.

Do not put private keys, seed phrases, keystores, or live wallet credentials in this repository or APK. Android transaction signing is intended to happen in the user's external wallet.

## Implemented scope and limitations

- Six configured EVM networks plus read-only quote/health adapters for non-EVM networks.
- Finance dashboard reads Aave V3 flash-loan-enabled reserves and Morpho Blue contract liquidity. Balancer is not connected in this release.
- The deployed executor currently performs inventory-backed two-leg V3 swaps; it does **not** implement a flash-loan callback.
- Android live transaction requests require an external WalletConnect wallet approval. No private key is embedded in the Android app.

See the bundled project documentation for configuration, safety gates, and deployment requirements.
