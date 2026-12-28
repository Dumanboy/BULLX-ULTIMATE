# BULLX read-only NautilusTrader / CCXT health bridge

This service installs the stable NautilusTrader 1.x Python package and the CCXT Python library, then exposes only three GET health routes:

- `GET /nautilus/health` confirms that the NautilusTrader module imports.
- `GET /ccxt/health` confirms that the CCXT module imports.
- `GET /health` reports both runtime imports.

All non-GET methods return HTTP 405. No exchange credentials are accepted, no exchange account is queried, and no market orders, wallet signatures, or transaction broadcasts are implemented.

A healthy response therefore means **the library runtime is installed and importable**, not that an exchange account, strategy, data feed, or live trading route is configured. The bridge exists only to support BULLX's documented read-only health probes. Live trading remains disabled.
