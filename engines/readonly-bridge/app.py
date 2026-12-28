import json
import os
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def import_probe(python, module):
    try:
        result = subprocess.run(
            [python, "-c", f"import {module}; print(getattr({module}, '__version__', 'installed'))"],
            check=False,
            capture_output=True,
            text=True,
            timeout=120,
        )
        if result.returncode == 0:
            lines = [line.strip() for line in result.stdout.splitlines() if line.strip()]
            return (lines[-1] if lines else "installed"), None
        detail = (result.stderr or result.stdout or "import_failed").strip()
        return None, detail[-240:]
    except Exception as exc:
        return None, type(exc).__name__


# The packages intentionally live in separate virtual environments because their
# current dependency sets require incompatible uvloop pins.
NAUTILUS_VERSION, NAUTILUS_ERROR = import_probe(
    "/opt/nautilus-venv/bin/python", "nautilus_trader"
)
CCXT_VERSION, CCXT_ERROR = import_probe(
    "/opt/ccxt-venv/bin/python", "ccxt"
)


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
            ok = NAUTILUS_VERSION is not None and CCXT_VERSION is not None
            self._json(200 if ok else 503, {
                "ok": ok,
                "healthy": ok,
                "status": "ready" if ok else "degraded",
                "nautilusTraderAvailable": NAUTILUS_VERSION is not None,
                "ccxtAvailable": CCXT_VERSION is not None,
                "readOnly": True,
                "executionEnabled": False,
                "canPlaceOrders": False,
            })
            return

        if self.path == "/nautilus/health":
            ok = NAUTILUS_VERSION is not None
            self._json(200 if ok else 503, {
                "ok": ok,
                "healthy": ok,
                "status": "ready" if ok else "degraded",
                "runtime": "nautilus_trader",
                "version": NAUTILUS_VERSION,
                "error": NAUTILUS_ERROR,
                "readOnly": True,
                "executionEnabled": False,
                "canPlaceOrders": False,
            })
            return

        if self.path == "/ccxt/health":
            ok = CCXT_VERSION is not None
            self._json(200 if ok else 503, {
                "ccxtAvailable": ok,
                "status": "ready" if ok else "degraded",
                "runtime": "ccxt",
                "version": CCXT_VERSION,
                "error": CCXT_ERROR,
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
        "nautilusTraderVersion": NAUTILUS_VERSION,
        "nautilusTraderError": NAUTILUS_ERROR,
        "ccxtVersion": CCXT_VERSION,
        "ccxtError": CCXT_ERROR,
        "executionEnabled": False,
    }), flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
