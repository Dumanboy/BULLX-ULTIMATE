# BULLX Unified Engine Connection Code v1.20.0

## One client code

BULLX Android uses the existing BULLX activation/license code as its one unified connection code. The app does not ask the user to enter six provider API keys. The same saved license code and this installation's stable device ID are sent to the Cloudflare Worker using `x-bullx-access-code` and `x-bullx-device-id`.

The Worker validates the license against the D1 license store, including expiry/revocation and device binding, then proxies the read-only engine catalog from the Railway Cloud Monitor through `GET /api/engine-integrations`. A request without a valid license is rejected before the upstream status endpoint is called.

## What appears in Android

Settings now labels the existing activation input as the BULLX unified activation/connection code. After verifying and saving the code, use “بررسی اتصال هر شش ابزار” to show the current statuses of:
- Hummingbot Condor
- Hummingbot Gateway
- Freqtrade + FreqAI
- OctoBot
- NautilusTrader
- CCXT bridge

No additional connection code is generated or required. This is intentionally the existing license key, not a second secret.

## Provider credentials remain server-side

The unified code authenticates the BULLX user/device to the app's API gateway. It does not magically create external provider accounts or API keys. Install each external service separately, then enter its provider credentials only in the appropriate Railway service Secrets:
- Condor health bridge: `CONDOR_HEALTH_URL`.
- Hummingbot/Gateway: existing `HUMMINGBOT_API_URL`, `HUMMINGBOT_API_USER`, `HUMMINGBOT_API_PASS`.
- Freqtrade: `FREQTRADE_API_URL` and optional `FREQTRADE_API_USER` / `FREQTRADE_API_PASS`.
- OctoBot: `OCTOBOT_NODE_URL`.
- NautilusTrader bridge: `NAUTILUS_HEALTH_URL`.
- CCXT bridge: `CCXT_BRIDGE_HEALTH_URL`.

Never put those provider credentials in the Android app, a QR code, GitHub source, or chat. The mobile app receives only sanitized status metadata.

## API route

`GET /api/engine-integrations`:
1. Requires a valid `x-bullx-access-code` and `x-bullx-device-id`.
2. Uses the Worker D1 license authority.
3. Proxies the read-only Railway `/engines` catalog.
4. Returns no provider secret values.
5. Never signs, submits, or broadcasts an order or transaction.

The status `READY` means that the relevant API/bridge answered its health probe. It does not mean that a strategy is running, a real order was placed, or a flash-loan transaction is executable.

## Android release

The build pipeline increments to BULLX Android 1.15.1 / versionCode 41. The new APK only adds the unified connection UI and read-only status check. Existing live execution remains blocked.
