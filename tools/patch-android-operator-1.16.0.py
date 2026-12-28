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
ai_start = main.find("@Composable\nprivate fun AiScreen(")
scan_start = main.find("@Composable\nprivate fun ScanScreen(", ai_start)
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

# 1.16.1 cleanup: remove standalone Live Scan and WalletConnect/Reown entirely.
main = MAIN.read_text(encoding="utf-8")

def replace_once(text, old, new, label, count=1):
    found = text.count(old)
    if found != count:
        raise SystemExit(f"{label}: expected {count}, found {found}")
    return text.replace(old, new)

def match_kotlin_brace(text, open_pos):
    depth = 0
    i = open_pos
    state = "code"
    while i < len(text):
        ch = text[i]
        nxt = text[i + 1] if i + 1 < len(text) else ""
        if state == "code":
            if ch == "/" and nxt == "/":
                state = "line"; i += 2; continue
            if ch == "/" and nxt == "*":
                state = "comment"; i += 2; continue
            if ch == '"':
                if text.startswith('"""', i):
                    state = "triple"; i += 3; continue
                state = "string"; i += 1; continue
            if ch == "'":
                state = "char"; i += 1; continue
            if ch == "{": depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0: return i
        elif state == "line":
            if ch == "\n": state = "code"
        elif state == "comment":
            if ch == "*" and nxt == "/": state = "code"; i += 2; continue
        elif state == "string":
            if ch == "\\": i += 2; continue
            if ch == '"': state = "code"
        elif state == "triple":
            if text.startswith('"""', i): state = "code"; i += 3; continue
        elif state == "char":
            if ch == "\\": i += 2; continue
            if ch == "'": state = "code"
        i += 1
    raise SystemExit("Unclosed Kotlin brace while removing WalletConnect")

# Remove the menu item, route, manual scan-only state and ScanScreen. Keep scanner
# APIs and scanOptions because the background Smart Bot still uses them.
main = replace_once(main, 'SCAN("اسکن زنده"), ', '', "Page enum Live Scan")
main = replace_once(main, 'import androidx.navigation.NavHostController\n', '', "NavHostController import")
for wallet_import in (
    'import com.reown.appkit.client.AppKit\n',
    'import com.reown.appkit.client.models.Session\n',
    'import com.reown.appkit.client.models.request.Request\n',
    'import com.reown.appkit.ui.openAppKit\n',
):
    main = main.replace(wallet_import, "")
main = replace_once(main, 'fun BullxApp(navController: NavHostController) {', 'fun BullxApp() {', "BullxApp signature")
main = replace_once(main, 'BullxWalletHost()', 'BullxAppHost()', "App host")
main = replace_once(main, '                        navController = navController,\n', '', "Live trading navigation arg")
main = replace_once(main, '            listOf(Page.HOME, Page.FINANCE, Page.BOT, Page.LIVE, Page.SCAN, Page.WORKER, Page.SETTINGS)', '            listOf(Page.HOME, Page.FINANCE, Page.BOT, Page.LIVE, Page.WORKER, Page.SETTINGS)', "Bottom nav list")
main = replace_once(main, '                    Page.SCAN -> Icons.Filled.Search\n', '', "Bottom nav scan icon")
main = replace_once(main,
    '                QuickAction("اسکن فرصت‌ها", "V3 · Quote only", Icons.Filled.Search, Modifier.weight(1f)) { onGo(Page.SCAN) }\n                QuickAction("Finance Desk", "Aave · Morpho", Icons.Filled.AccountBalance, Modifier.weight(1f)) { onGo(Page.FINANCE) }',
    '                QuickAction("Finance Desk", "Aave · Morpho", Icons.Filled.AccountBalance, Modifier.fillMaxWidth()) { onGo(Page.FINANCE) }',
    "Dashboard scanner quick action")
main = replace_once(main, '                    CapabilityRow("WalletConnect", "نیازمند تنظیم Reown Project ID", Warn)\n', '', "WalletConnect capability row")
main = replace_once(main, 'if ((page == Page.SCAN || page == Page.BOT) &&', 'if (page == Page.BOT &&', "scan options load condition")
main = replace_once(main,
    '                scanOptions = loaded\n                val first = loaded.first()\n                selectedScanChain = first.id\n                selectedTokenIn = first.defaultPair[0]\n                selectedTokenOut = first.defaultPair[1]\n                selectedScanAmount = first.tokens.firstOrNull { it.symbol == first.defaultPair[0] }?.amounts?.firstOrNull { it == first.defaultAmount }\n                    ?: first.tokens.first { it.symbol == first.defaultPair[0] }.amounts.first()\n',
    '                scanOptions = loaded\n',
    "manual scan initial selections")
for state in (
    '    var scanLoading by remember { mutableStateOf(false) }\n',
    '    var scanResult by remember { mutableStateOf<ScanResponse?>(null) }\n',
    '    var selectedScanChain by remember { mutableStateOf("bsc") }\n',
    '    var selectedTokenIn by remember { mutableStateOf("USDT") }\n',
    '    var selectedTokenOut by remember { mutableStateOf("USDC") }\n',
    '    var selectedScanAmount by remember { mutableStateOf("100") }\n',
):
    main = replace_once(main, state, "", "manual Live Scan state")
route_start = main.find('                    Page.SCAN -> ScanScreen(')
route_end = main.find('                    Page.REPORTS -> ReportsScreen(', route_start)
if route_start < 0 or route_end < 0:
    raise SystemExit("Live Scan route boundaries missing")
main = main[:route_start] + main[route_end:]
scan_start = main.find('@Composable\nprivate fun ScanScreen(')
finance_start = main.find('@Composable\nprivate fun FinanceScreen(', scan_start)
if scan_start < 0 or finance_start < 0:
    raise SystemExit("ScanScreen composable boundaries missing")
main = main[:scan_start] + main[finance_start:]
main = main.replace('        handleWalletDeepLink(intent)\n', '')
start = main.find('    override fun onNewIntent(intent: Intent) {')
end_marker = '    }\n}\n\n@Composable\nprivate fun BullxTheme'
end = main.find(end_marker, start)
if start < 0 or end < 0:
    raise SystemExit("WalletConnect deep-link methods missing")
main = main[:start] + '}\n\n@Composable\nprivate fun BullxTheme' + main[end + len(end_marker):]
main = main.replace('import androidx.compose.material.icons.filled.Search\n', '') if 'Icons.Filled.Search' not in main else main
if 'Icons.Filled.Search' in main and 'import androidx.compose.material.icons.filled.Search\n' not in main:
    main = main.replace('import androidx.compose.material.icons.filled.Security\n', 'import androidx.compose.material.icons.filled.Security\nimport androidx.compose.material.icons.filled.Search\n')
if 'Page.SCAN' in main or 'private fun ScanScreen(' in main:
    raise SystemExit("Standalone Live Scan still referenced after cleanup")
MAIN.write_text(main, encoding="utf-8")

# Remove WalletConnect/Reown from the local transaction screen; retain only the
# existing Android Keystore local wallet flow in Smart Bot.
LIVE = ROOT / "LiveTradingScreen.kt"
live = LIVE.read_text(encoding="utf-8")
for wallet_import in (
    'import androidx.navigation.NavHostController\n',
    'import com.reown.appkit.client.AppKit\n',
    'import com.reown.appkit.client.models.Session\n',
    'import com.reown.appkit.client.models.request.Request\n',
    'import com.reown.appkit.ui.openAppKit\n',
    'import com.reown.appkit.ui.components.button.rememberAppKitState\n',
    'import androidx.compose.runtime.collectAsState\n',
):
    live = live.replace(wallet_import, "")
live = replace_once(live,
    'fun LiveTradingScreen(navController: NavHostController, accessReady: Boolean, statusText: String?) {',
    'fun LiveTradingScreen(accessReady: Boolean, statusText: String?) {',
    "LiveTradingScreen signature")
live = replace_once(live,
    '    var reownProjectId by remember(context) { mutableStateOf(SecurePrefs.reownProjectId(context).ifBlank { BuildConfig.REOWN_PROJECT_ID }) }\n',
    '', "Reown Project ID state")
live = replace_once(live, '    var walletSetupMessage by remember { mutableStateOf<String?>(null) }\n', '', "WalletConnect setup state")
live = replace_once(live,
    '    var message by remember { mutableStateOf(statusText ?: "ابتدا کیف پول را متصل و قرارداد Atomic Executor خودت را وارد کن.") }',
    '    var message by remember { mutableStateOf(statusText ?: "ابتدا کیف پول محلی را در Smart Bot وارد کن و قرارداد Atomic Executor را تنظیم کن.") }',
    "Local wallet initial state")
old_connection = '''    val isWalletConnected = if (WalletRuntime.isInitialized.value) {
        val appKitState = rememberAppKitState(navController = navController)
        val connected by appKitState.isConnected.collectAsState()
        connected
    } else false
    val walletConnectAccount = rememberWalletAccount(chainId, isWalletConnected)
'''
if old_connection not in live:
    raise SystemExit("WalletConnect state block missing")
live = live.replace(old_connection, "", 1)
live = replace_once(live, '    val account = walletConnectAccount ?: localWalletAddress\n    val usingLocalWallet = walletConnectAccount == null && localWalletAddress != null',
                    '    val account = localWalletAddress', "Local-only account state")
card_start = live.find('        Card(\n            colors = CardDefaults.cardColors(containerColor = Color(0xFF142238))')
card_end = live.find('        Text("۱. شبکه و قرارداد"', card_start)
if card_start < 0 or card_end < 0:
    raise SystemExit("Mixed local/WalletConnect status card missing")
local_card = '''        Card(
            colors = CardDefaults.cardColors(containerColor = Color(0xFF142238)),
            shape = RoundedCornerShape(24.dp),
            border = BorderStroke(1.dp, Color(0xFF55E6C1).copy(alpha = 0.18f))
        ) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Security, contentDescription = null, tint = Color(0xFF55E6C1))
                    Spacer(Modifier.width(8.dp))
                    Text("LOCAL WALLET SIGNING", color = Color(0xFF55E6C1), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
                Text("این صفحه فقط کیف پول محلیِ رمزگذاری‌شده با Android Keystore را می‌شناسد.", color = Color(0xFFF4F7FC), fontSize = 12.sp)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.AccountBalanceWallet, contentDescription = null, tint = Color(0xFF93A3B8))
                    Spacer(Modifier.width(8.dp))
                    Text(account ?: "کیف پول محلی وارد نشده", color = if (account == null) Color(0xFFE5C48D) else Color(0xFF62DDB5), fontSize = 12.sp)
                }
                Text("برای واردکردن یا مدیریت کیف پول محلی، به بخش Smart Bot برو.", color = Color(0xFF93A3B8), fontSize = 11.sp)
            }
        }

'''
live = live[:card_start] + local_card + live[card_end:]
live = replace_once(live,
    'val connected = account ?: throw IllegalStateException("ابتدا کیف پول را متصل کن و شبکهٔ انتخاب‌شده را در AppKit فعال کن.")',
    'val connected = account ?: throw IllegalStateException("ابتدا کیف پول محلی را در Smart Bot وارد کن.")',
    "Local-only preflight")
branch_start = live.find('                    if (walletConnectAccount != null) {')
if branch_start < 0:
    raise SystemExit("WalletConnect transaction request branch missing")
branch_open = live.find('{', branch_start)
branch_close = match_kotlin_brace(live, branch_open)
else_pos = live.find('else {', branch_close)
if else_pos < 0 or else_pos - branch_close > 40:
    raise SystemExit("Local-wallet confirmation branch missing")
else_open = live.find('{', else_pos)
else_close = match_kotlin_brace(live, else_open)
local_body = live[else_open + 1:else_close]
live = live[:branch_start] + local_body + live[else_close + 1:]
live = replace_once(live,
    '                }) { Text(if (!EXECUTION_RELEASE_APPROVED) "ارسال قفل است · در انتظار ممیزی" else if (walletConnectAccount != null) "ارسال به WalletConnect" else "امضای محلی و ارسال تراکنش") }',
    '                }) { Text(if (!EXECUTION_RELEASE_APPROVED) "ارسال قفل است · در انتظار ممیزی" else "امضای محلی و ارسال تراکنش") }',
    "Local-only confirmation label")
live = replace_once(live,
    '                    Text("این تأیید فقط درخواست را به کیف پول ارسال می‌کند؛ تأیید نهایی با کیف پول است.", color = Color(0xFFE5C48D))',
    '                    Text("در نسخهٔ فعلی ارسال واقعی تا تأیید ممیزی مستقل قرارداد قفل است.", color = Color(0xFFE5C48D))',
    "Local-only confirmation disclosure")
helper_start = live.find('@Composable\nprivate fun rememberWalletAccount(')
helper_end = live.find('internal fun authenticateWalletOperationWindow(', helper_start)
if helper_start < 0 or helper_end < 0:
    raise SystemExit("WalletConnect session account helper missing")
live = live[:helper_start] + live[helper_end:]
if any(token in live for token in ('walletConnectAccount', 'WalletRuntime', 'AppKit', 'Reown', 'WalletConnect', 'navController')):
    raise SystemExit("WalletConnect references remain in LiveTradingScreen")
LIVE.write_text(live, encoding="utf-8")

# Replace the modal/navigation host with a simple app host and remove the Reown runtime.
HOST = ROOT / "WalletHost.kt"
HOST.write_text('''package io.bullx.console

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection

@Composable
fun BullxAppHost() {
    val context = LocalContext.current
    var selectedLanguage by remember { mutableStateOf(SecurePrefs.appLanguage(context)) }
    if (selectedLanguage.isBlank()) {
        LanguagePickerScreen { language ->
            SecurePrefs.saveAppLanguage(context, language)
            selectedLanguage = language
        }
        return
    }
    CompositionLocalProvider(
        LocalBullxLanguage provides selectedLanguage,
        LocalLayoutDirection provides if (selectedLanguage == "fa" || selectedLanguage == "ar") LayoutDirection.Rtl else LayoutDirection.Ltr
    ) {
        BullxApp()
    }
}
''', encoding="utf-8")
APP = ROOT / "BullxApplication.kt"
APP.write_text('''package io.bullx.console

import android.app.Application

class BullxApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        BotNotifications.createChannel(this)
    }
}
''', encoding="utf-8")

# Remove Reown ID storage and app configuration.
PREFS = ROOT / "SecurePrefs.kt"
prefs = PREFS.read_text(encoding="utf-8")
prefs = replace_once(prefs, '    private const val REOWN_PROJECT_ID_KEY = "reown_project_id_public"\n', "", "Reown preference constant")
pref_start = prefs.find('    /** Reown Project IDs are public application identifiers, not wallet secrets. */')
pref_end = prefs.find('    fun deviceId(context: Context): String {', pref_start)
if pref_start < 0 or pref_end < 0:
    raise SystemExit("Reown preference accessors missing")
prefs = prefs[:pref_start] + prefs[pref_end:]
prefs = replace_once(prefs,
    'این دستگاه کلید سخت‌افزاری Android Keystore ارائه نکرد؛ برای ورود کلید محلی از WalletConnect استفاده کن.',
    'این دستگاه کلید سخت‌افزاری Android Keystore ارائه نکرد؛ قابلیت ورود امن کلید محلی روی این دستگاه در دسترس نیست.',
    "WalletConnect hardware fallback text")
PREFS.write_text(prefs, encoding="utf-8")

BUILD = Path("project/android/app/build.gradle.kts")
build = BUILD.read_text(encoding="utf-8")
reown_start = build.find('        val reownProjectId = providers.gradleProperty("REOWN_PROJECT_ID")')
reown_end = build.find('        applicationId = "io.bullx.console"', reown_start)
if reown_start < 0 or reown_end < 0:
    raise SystemExit("Reown BuildConfig block missing")
build = build[:reown_start] + build[reown_end:]
for dependency in (
    '    implementation("androidx.navigation:navigation-compose:2.9.8")\n',
    '    implementation("androidx.compose.material:material-navigation")\n',
    '    implementation("androidx.compose.material:material")\n',
    '    implementation(platform("com.reown:android-bom:1.6.19"))\n',
    '    implementation("com.reown:android-core")\n',
    '    implementation("com.reown:appkit")\n',
):
    build = build.replace(dependency, "")
BUILD.write_text(build, encoding="utf-8")

MANIFEST = Path("project/android/app/src/main/AndroidManifest.xml")
manifest = MANIFEST.read_text(encoding="utf-8")
q_start = manifest.find('    <queries>')
q_end = manifest.find('    </queries>', q_start)
if q_start < 0 or q_end < 0:
    raise SystemExit("Android wallet package queries missing")
manifest = manifest[:q_start] + manifest[q_end + len('    </queries>\n'):]
deep_link = '''            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="bullx" android:host="wc" />
            </intent-filter>
'''
manifest = replace_once(manifest, deep_link, "", "WalletConnect deep link filter")
MANIFEST.write_text(manifest, encoding="utf-8")

# Remove dead labels from all translated page maps.
import re
LOC = ROOT / "src/main/java/io/bullx/console/AppLocalization.kt"
if LOC.exists():
    loc = LOC.read_text(encoding="utf-8")
    pair = re.compile(r'"((?:\\\\.|[^"\\\\])*)"\\s*to\\s*"((?:\\\\.|[^"\\\\])*)"\\s*,?')
    obsolete = ("WalletConnect", "Reown", "اسکن زنده", "اسکن فرصت‌ها", "اسکن زندهٔ V3")
    def keep_label(match):
        left, right = match.group(1), match.group(2)
        return "" if any(term in left or term in right for term in obsolete) else match.group(0)
    LOC.write_text(pair.sub(keep_label, loc), encoding="utf-8")

# Replace the old Android source README with the 1.16.1 feature inventory.
README = Path("project/android/README-FA.md")
if README.exists():
    README.write_text("""# BULLX Android 1.16.1

نسخهٔ بومی Kotlin و Jetpack Compose برای داشبورد چندشبکه‌ای BULLX.

## امکانات
- داشبورد و سلامت RPC شبکه‌های EVM پشتیبانی‌شده.
- Finance Desk برای مشاهدهٔ داده‌های بازارهای وام و فلش‌لون.
- Smart Bot برای پایش و Quoteهای پس‌زمینه؛ این قابلیت برای حفظ پایش ربات باقی مانده است.
- صفحهٔ معاملات با کیف پول محلی رمزگذاری‌شده از طریق Android Keystore.
- اپراتور عمومی برای دریافت دستور، انجام وظایف مجاز و ثبت نتیجه.
- ورود گزارش JSON و ارسال خلاصهٔ محدودشده برای تحلیل اپراتور.

صفحهٔ مستقل Live Scan از منو و داشبورد حذف شده است. اسکن Quote داخلی Smart Bot همچنان باقی است و به‌تنهایی مجوز اجرای معامله نیست.

## امنیت معاملات
ارسال واقعی تراکنش تا ممیزی و تأیید مستقل قرارداد Executor قفل است. کلید خصوصی نباید داخل APK، مخزن یا فایل‌های قابل اشتراک قرار گیرد. کیف پول محلی با Android Keystore محافظت می‌شود.

## ساخت
پیش‌نیازها: JDK 17، Android SDK Platform 37، Build Tools 37.0.0، Android Gradle Plugin 9.6.0، Gradle 9.9.4 و Kotlin Compose plugin 2.5.0.

برای ساخت Release امضاشده در GitHub Actions، Secret مربوط به BULLX_ANDROID_SIGNING_BUNDLE لازم است. پس از ساخت، metadata نسخه، امضای Release و SHA-256 باید بررسی شوند.
""", encoding="utf-8")

if any(token in LIVE.read_text(encoding="utf-8") for token in ("WalletConnect", "Reown", "AppKit", "WalletRuntime", "navController")):
    raise SystemExit("WalletConnect still appears in the live trading source")
if "Page.SCAN" in MAIN.read_text(encoding="utf-8") or "private fun ScanScreen(" in MAIN.read_text(encoding="utf-8"):
    raise SystemExit("Standalone Live Scan source still exists")
if "com.reown:" in BUILD.read_text(encoding="utf-8"):
    raise SystemExit("Reown dependency remains in Gradle")
print("BULLX_REMOVE_WALLETCONNECT_AND_LIVE_SCAN_OK")

print("BULLX_GENERAL_OPERATOR_ANDROID_PATCH_OK")
