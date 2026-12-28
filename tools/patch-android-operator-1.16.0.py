from pathlib import Path

ROOT = Path("project/android/app/src/main/java/io/bullx/console")
TOOLS = Path("tools/android-operator")
MAIN = ROOT / "MainActivity.kt"
if not MAIN.is_file():
    raise SystemExit("Android source root is missing; refusing to patch the wrong project.")

for name in ("WorkerApi.kt", "WorkerOperatorScreen.kt"):
    source = TOOLS / name
    if not source.is_file():
        raise SystemExit("Missing operator source file: " + str(source))
    (ROOT / name).write_text(source.read_text(encoding="utf-8"), encoding="utf-8")

main = MAIN.read_text(encoding="utf-8")
enum_old = 'AI("دستیار AI")'
if main.count(enum_old) != 1:
    raise SystemExit("Expected the old AI page enum exactly once")
main = main.replace(enum_old, 'WORKER("اپراتور")', 1)

main = main.replace("Page.AI", "Page.WORKER")

# The AI conversation screen and its private-provider-key controls are removed from the Android UI.
ai_start = main.find("@Composable\\nprivate fun AiScreen(")
scan_start = main.find("@Composable\\nprivate fun ScanScreen(", ai_start)
if ai_start < 0 or scan_start < 0:
    raise SystemExit("AI composable boundaries were not found")
main = main[:ai_start] + main[scan_start:]

ai_state = '''    val messages = remember { mutableStateListOf<ChatMessage>() }
    var chatInput by remember { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var selectedAiProvider by remember(context) { mutableStateOf(SecurePrefs.selectedAiProvider(context)) }
    var aiApiKeyDraft by remember(selectedAiProvider) { mutableStateOf("") }
    var aiApiKeyConfigured by remember(context, selectedAiProvider) {
        mutableStateOf(selectedAiProvider != "BULLX" && SecurePrefs.aiProviderKey(context, selectedAiProvider).isNotBlank())
    }
'''
if main.count(ai_state) != 1:
    raise SystemExit("AI-only local state block was not found exactly once")
main = main.replace(ai_state, "", 1)

main = main.replace("تحلیل با BULLX AI", "ارسال گزارش به اپراتور عمومی")
main = main.replace("خلاصهٔ محدودشده برای تحلیل AI ارسال خواهد شد", "خلاصهٔ محدودشده برای تحلیل اپراتور ارسال خواهد شد")
main = main.replace('MetricTile("AI Service"', 'MetricTile("موتور اپراتور"')

report_nav = 'onAnalyze = { page = Page.WORKER }'
if report_nav not in main:
    raise SystemExit("Reports analysis navigation did not migrate to Worker")

old_home = 'QuickAction("دستیار AI", if (aiReady) "تحلیل و ریسک" else "نیازمند تنظیم سرویس", Icons.Filled.SmartToy, Modifier.weight(1f)) { onGo(Page.WORKER) }'
if main.count(old_home) != 1:
    raise SystemExit("Expected exactly one old AI dashboard shortcut")
main = main.replace(
    old_home,
    'QuickAction("اپراتور عمومی", "اجرای وظایف و پیگیری نتیجه", Icons.Filled.SmartToy, Modifier.weight(1f)) { onGo(Page.WORKER) }',
    1
)

route_start = main.find("                    Page.WORKER -> AiScreen(")
if route_start < 0:
    raise SystemExit("Legacy AI screen route not found")
settings_start = main.find("                    Page.SETTINGS -> SettingsScreen(", route_start)
if settings_start < 0:
    raise SystemExit("Settings screen route not found after AI route")
worker_route = '''                    Page.WORKER -> WorkerOperatorScreen(
                        baseUrl = serverUrl,
                        accessCode = accessCode,
                        deviceId = deviceId,
                        accessReady = accessCode.length >= 24,
                        reportContext = report?.context
                    )
'''
main = main[:route_start] + worker_route + main[settings_start:]

if "private fun AiScreen(" in main:
    raise SystemExit("Legacy AI screen composable remains")
if "Page.AI" in main:
    raise SystemExit("Legacy AI navigation reference remains")
if "Page.WORKER -> Icons.Filled.SmartToy" not in main:
    raise SystemExit("Bottom navigation Worker icon mapping is missing")
if "Page.AI" in main:
    raise SystemExit("Legacy AI navigation reference remains")
MAIN.write_text(main, encoding="utf-8")
print("BULLX_GENERAL_OPERATOR_ANDROID_PATCH_OK")
