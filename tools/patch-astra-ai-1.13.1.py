from pathlib import Path

ROOT = Path('project/android')
MAIN = ROOT / 'app/src/main/java/io/bullx/console/MainActivity.kt'
GRADLE = ROOT / 'app/build.gradle.kts'

if not MAIN.is_file() or not GRADLE.is_file():
    raise SystemExit('Android source root is missing; refusing to patch the wrong project.')

main = MAIN.read_text(encoding='utf-8')
replacements = [
    (
        'aiAvailable = dashboard?.service?.aiAvailable == true,\\n                        report = report,',
        'aiAvailable = dashboard?.service?.aiAvailable == true,\\n                        aiModel = dashboard?.service?.model ?: "—",\\n                        report = report,',
    ),
    (
        '    aiAvailable: Boolean,\\n    report: ImportedReport?,',
        '    aiAvailable: Boolean,\\n    aiModel: String,\\n    report: ImportedReport?,',
    ),
    (
        'Text("Gemma · Cloud AI · Read-only", color = TextMuted, fontSize = 10.sp)',
        '''Text(
                    if (aiModel == "openai/gpt-6.3-astra") "GPT-6.3 Astra · Vercel AI Gateway · Read-only"
                    else "Cloudflare AI fallback · Read-only",
                    color = TextMuted,
                    fontSize = 10.sp
                )''',
    ),
]
for old, new in replacements:
    count = main.count(old)
    if count != 1:
        raise SystemExit(f'Expected exactly one Android anchor, found {count}: {old[:90]!r}')
    main = main.replace(old, new, 1)
MAIN.write_text(main, encoding='utf-8')

gradle = GRADLE.read_text(encoding='utf-8')
for old, new in [('versionCode = 37', 'versionCode = 38'), ('versionName = "1.13.0"', 'versionName = "1.13.1"')]:
    if gradle.count(old) != 1:
        raise SystemExit(f'Expected exactly one Gradle anchor: {old}')
    gradle = gradle.replace(old, new, 1)
GRADLE.write_text(gradle, encoding='utf-8')
print('BULLX_ASTRA_ANDROID_PATCH_OK version=1.13.1 code=38')
