from pathlib import Path
main = Path('project/android/app/src/main/java/io/bullx/console/MainActivity.kt').read_text(encoding='utf-8')
gradle = Path('project/android/app/build.gradle.kts').read_text(encoding='utf-8')
checks = {
    'model status is dynamic': 'aiModel = dashboard?.service?.model ?: "—"' in main,
    'Astra provider label is present': 'GPT-6.3 Astra · Vercel AI Gateway · Read-only' in main,
    'fallback is explicit': 'Cloudflare AI fallback · Read-only' in main,
    'versionCode 38': 'versionCode = 38' in gradle,
    'versionName 1.13.1': 'versionName = "1.13.1"' in gradle,
}
for label, passed in checks.items():
    print(('OK ' if passed else 'FAIL ') + label)
if not all(checks.values()):
    raise SystemExit('BULLX Astra UI verification failed')
print('BULLX_ASTRA_ANDROID_VERIFY_OK')
