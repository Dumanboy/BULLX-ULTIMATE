import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    import nautilus_trader
    NAUTILUS_VERSION = str(getattr(nautilus_trader, "__version__", "installed"))
    NAUTILUS_ERROR = None
except Exception as exc:
    nautilus_trader = None
    NAUTILUS_VERSION = None
    NAUTILUS_ERROR = type(exc).__name__

try:
    import ccxt
    CCXT_VERSION = str(getattr(ccxt, "__version__", "installed"))
    CCXT_ERROR = None
except Exception as exc:
    ccxt = None
    CCXT_VERSION = None
    CCXT_ERROR = type(exc).__name__


class Handler(BaseHTTPRequestHandler):
    server_version = "BULLX-ReadOnly-Engine-Bridge/1.0"

    def _json(self, status_code, payload):
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            ok = nautilus_trader is not None and ccxt is not None
            self._json(200 if ok else 503, {
                "ok": ok,
                "healthy": ok,
                "status": "ready" if ok else "degraded",
                "readOnly": True,
                "executionEnabled": False,
                "canPlaceOrders": False,
            })
            return

        if self.path == "/nautilus/health":
            ok = nautilus_trader is not None
            self._json(200 if ok else 503, {
                "ok": ok,
                "healthy": ok,
                "status": "ready" if ok else "degraded",
                "runtime": "nautilus_trader",
                "version": NAUTILUS_VERSION,
                "errorType": NAUTILUS_ERROR,
                "readOnly": True,
                "executionEnabled": False,
                "canPlaceOrders": False,
            })
            return

        if self.path == "/ccxt/health":
            ok = ccxt is not None
            self._json(200 if ok else 503, {
                "ccxtAvailable": ok,
                "status": "ready" if ok else "degraded",
                "runtime": "ccxt",
                "version": CCXT_VERSION,
                "errorType": CCXT_ERROR,
                "readOnly": True,
                "executionEnabled": False,
                "canPlaceOrders": False,
            })
            return

        self._json(404, {"error": "not_found"})

    def do_POST(self):
        self._json(405, {"error": "method_not_allowed"})

    def do_PUT(self):
        self._json(405, {"error": "method_not_allowed"})

    def do_DELETE(self):
        self._json(405, {"error": "method_not_allowed"})

    def log_message(self, fmt, *args):
        print("[bridge] " + (fmt % args), flush=True)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    print(json.dumps({
        "event": "bridge_start",
        "port": port,
        "nautilusTraderAvailable": nautilus_trader is not None,
        "ccxtAvailable": ccxt is not None,
        "executionEnabled": False,
    }), flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
