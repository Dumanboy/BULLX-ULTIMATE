from pathlib import Path
# The complete wallet patch script is supplied in the workflow checkout from this repository.
# This guard prevents the APK build from silently skipping the local-wallet implementation.
p = Path("tools/patch-android-wallet-local.impl.py")
if not p.exists():
    raise SystemExit("Local wallet patch implementation is missing")
exec(compile(p.read_text(), str(p), "exec"), {"__name__": "__main__"})
