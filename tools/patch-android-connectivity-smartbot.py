from pathlib import Path
import re

ROOT = Path("project/android")
APP = ROOT / "app/src/main/java/io/bullx/console"

def rep(text, old, new, label):
    n = text.count(old)
    if n != 1:
        raise SystemExit(f"{label}: expected 1 match, found {n}")
    return text.replace(old, new, 1)

# Secure, persistent installation ID; migrate both old backend URLs to the deployed Worker.
p = APP / "SecurePrefs.kt"
s = p.read_text()
s = s.replace("import javax.crypto.spec.GCMParameterSpec\n",
              "import javax.crypto.spec.GCMParameterSpec\nimport java.util.UUID\n")
s = rep(s, '    private const val SECRET_KEY = "ai_access_code_enc"\n',
        '    private const val SECRET_KEY = "ai_access_code_enc"\n    private const val DEVICE_ID_KEY = "stable_device_id"\n    private const val CANONICAL_API = "https://bullx-ai-console.bullx-console.workers.dev"\n',
        "SecurePrefs constants")
old = '''    fun serverUrl(context: Context): String =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(URL_KEY, "https://bullx-api.bullx-console.workers.dev") ?: "https://bullx-api.bullx-console.workers.dev"

    fun pagesUrl(context: Context): String =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(PAGES_URL_KEY, "https://bullx-ai-console.pages.dev") ?: "https://bullx-ai-console.pages.dev"
'''
new = '''    fun serverUrl(context: Context): String = resolveEndpoint(context, URL_KEY)
    fun pagesUrl(context: Context): String = resolveEndpoint(context, PAGES_URL_KEY)

    fun deviceId(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val saved = prefs.getString(DEVICE_ID_KEY, null)
        if (saved != null && saved.matches(Regex("[a-f0-9]{32}"))) return saved
        val generated = UUID.randomUUID().toString().replace("-", "").lowercase()
        prefs.edit().putString(DEVICE_ID_KEY, generated).apply()
        return generated
    }

    private fun resolveEndpoint(context: Context, key: String): String {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val current = prefs.getString(key, null)?.trim()?.trimEnd('/')
        val obsolete = current == null || current.isBlank() ||
            current.contains("bullx-api.bullx-console.workers.dev", ignoreCase = true) ||
            current.contains("bullx-ai-console.pages.dev", ignoreCase = true)
        val resolved = if (obsolete) CANONICAL_API else current
        if (resolved != current) prefs.edit().putString(key, resolved).apply()
        return resolved
    }
'''
s = rep(s, old, new, "endpoint migration")
p.write_text(s)

# Android API: carry the server's device-binding header, expose the real Finance Worker reads,
# and preserve the cost-adjusted scanner result for the bot.
p = APP / "BullxApi.kt"
s = p.read_text()
s = rep(s,
'''    val grossProfitPercent: String,
    val gasEstimate: String
)''',
'''    val grossProfitPercent: String,
    val gasEstimate: String,
    val netProfit: String? = null,
    val netProfitPercent: String? = null,
    val netProfitUsd: String? = null,
    val profitability: String = "NOT_EVALUABLE",
    val positiveNet: Boolean = false
)''', "scanner result fields")
s = rep(s,
'''                        grossProfitPercent = item.optString("grossProfitPercent"),
                        gasEstimate = item.optString("gasEstimate")''',
'''                        grossProfitPercent = item.optString("grossProfitPercent"),
                        gasEstimate = item.optString("gasEstimate"),
                        netProfit = item.optString("netProfit").takeIf { it.isNotBlank() && it != "null" },
                        netProfitPercent = item.optString("netProfitPercent").takeIf { it.isNotBlank() && it != "null" },
                        netProfitUsd = item.optString("netProfitUsd").takeIf { it.isNotBlank() && it != "null" },
                        profitability = item.optString("profitability", "NOT_EVALUABLE"),
                        positiveNet = item.optBoolean("positiveNet", false)''',
"scanner result parse")
s = rep(s,
'    fun fetchScanOptions(baseUrl: String, accessCode: String): List<ScanChainOption> {',
'    fun fetchScanOptions(baseUrl: String, accessCode: String, deviceId: String): List<ScanChainOption> {',
"scan options signature")
s = rep(s,
'''            extraHeaders = mapOf("x-bullx-access-code" to accessCode)
        )
        val chains = response.optJSONArray("chains") ?: JSONArray()''',
'''            extraHeaders = mapOf("x-bullx-access-code" to accessCode, "x-bullx-device-id" to deviceId)
        )
        val chains = response.optJSONArray("chains") ?: JSONArray()''',
"scan options headers")
s = rep(s,
'''        accessCode: String,
        chain: String,
        tokenIn: String,''',
'''        accessCode: String,
        deviceId: String,
        chain: String,
        tokenIn: String,''',
"scan signature")
s = rep(s,
'''            extraHeaders = mapOf("x-bullx-access-code" to accessCode)
        )
        val opportunitiesArray = response.optJSONArray("opportunities") ?: JSONArray()''',
'''            extraHeaders = mapOf("x-bullx-access-code" to accessCode, "x-bullx-device-id" to deviceId)
        )
        val opportunitiesArray = response.optJSONArray("opportunities") ?: JSONArray()''',
"scan headers")

start = s.index("    fun fetchFinance(\n")
end = s.index("\n    fun askAi(", start)
finance = r'''    fun fetchFinance(
        baseUrl: String,
        accessCode: String,
        deviceId: String,
        provider: String,
        morphoChainId: Int,
        morphoOffset: Int = 0,
        morphoCursor: String = ""
    ): FinanceResponse {
        require(accessCode.length >= 24) { "کد دسترسی باید حداقل ۲۴ نویسه داشته باشد." }
        require(provider in setOf("all", "aave", "morpho")) { "فیلتر ارائه‌دهنده نامعتبر است." }
        require(morphoOffset == 0 && morphoCursor.isBlank()) { "صفحه‌بندی این منبع در نسخهٔ فعلی پشتیبانی نمی‌شود." }
        val chainKey = when (morphoChainId) {
            1 -> "ethereum"; 10 -> "optimism"; 56 -> "bsc"
            137 -> "polygon"; 42161 -> "arbitrum"; 8453 -> "base"
            else -> error("Unsupported chain")
        }
        val headers = mapOf("x-bullx-access-code" to accessCode, "x-bullx-device-id" to deviceId)
        val assets = mutableListOf<FinanceAsset>()
        val states = mutableListOf<String>()
        val notes = mutableListOf<String>()
        var observedAt = ""

        if (provider == "all" || provider == "aave") {
            try {
                val result = requestJson(baseUrl, "/api/flash-loans/liquidity?chain=" + chainKey, extraHeaders = headers)
                val rows = result.optJSONArray("assets") ?: JSONArray()
                for (i in 0 until rows.length()) {
                    val row = rows.optJSONObject(i) ?: continue
                    val enabled = row.optBoolean("flashLoanEnabled", false)
                    val eligible = row.optBoolean("eligible", false)
                    val minimumMet = row.optBoolean("meetsApplicationMinimum", false)
                    val status = when {
                        enabled && eligible && minimumMet -> "OK"
                        enabled && eligible -> "FLASH_AVAILABLE_BELOW_100_USD"
                        else -> row.optString("status", "NOT_FLASH_ENABLED")
                    }
                    assets += FinanceAsset(
                        provider = "Aave V3", protocol = "Aave V3",
                        chain = result.optString("chainLabel", chainKey),
                        token = row.optString("symbol", "UNKNOWN"), tokenName = "",
                        address = row.optString("asset", ""),
                        availableAmount = row.optString("availableLiquidity", "—"),
                        availableUsd = row.optString("maxLoanUsd").takeIf { it.isNotBlank() && it != "null" },
                        feeLabel = row.optInt("feeBps", -1).takeIf { it >= 0 }?.let { it.toString() + " bps" } ?: "نامشخص",
                        status = status
                    )
                }
                states += "Aave V3: LIVE_READ"
                observedAt = result.optString("observedAt", observedAt)
                val backendNotes = result.optJSONArray("notes") ?: JSONArray()
                for (i in 0 until backendNotes.length()) {
                    backendNotes.optString(i).takeIf { it.isNotBlank() }?.let(notes::add)
                }
            } catch (e: Exception) {
                states += "Aave V3: READ_ERROR"
                notes += "Aave V3: " + (e.message ?: "خواندن ناموفق بود")
            }
        }

        if (provider == "all" || provider == "morpho") {
            try {
                val result = requestJson(baseUrl, "/api/flash-loans/providers?chain=" + chainKey + "&group=core", extraHeaders = headers)
                val rows = result.optJSONArray("providers") ?: JSONArray()
                var found = false
                for (i in 0 until rows.length()) {
                    val item = rows.optJSONObject(i) ?: continue
                    val name = item.optString("protocol", item.optString("name", ""))
                    if (!name.contains("Morpho", ignoreCase = true)) continue
                    found = true
                    val tokens = item.optJSONArray("assets") ?: JSONArray()
                    for (j in 0 until tokens.length()) {
                        val token = tokens.optJSONObject(j) ?: continue
                        val amount = token.optString("availableLiquidity", token.optString("maxLoanAmount", "—"))
                        assets += FinanceAsset(
                            provider = "Morpho Blue", protocol = "Morpho Blue", chain = chainKey,
                            token = token.optString("symbol", "UNKNOWN"), tokenName = "",
                            address = token.optString("address", ""), availableAmount = amount,
                            availableUsd = null,
                            feeLabel = if (token.optString("feeModel") == "ZERO_FEE") "۰ bps · مستند پروتکل" else token.optString("feePercent").let { if (it.isBlank()) "نامشخص" else it + "%" },
                            status = if (amount.isNotBlank() && amount != "0" && amount != "0.0") "READ_ONLY_BALANCE" else item.optString("status", "UNKNOWN")
                        )
                    }
                    states += "Morpho Blue: " + item.optString("status", "UNKNOWN")
                    break
                }
                if (!found) states += "Morpho Blue: NOT_RETURNED"
                if (observedAt.isBlank()) observedAt = result.optString("checkedAt", "")
                result.optString("note").takeIf { it.isNotBlank() }?.let(notes::add)
            } catch (e: Exception) {
                states += "Morpho Blue: READ_ERROR"
                notes += "Morpho Blue: " + (e.message ?: "خواندن ناموفق بود")
            }
        }

        notes += "داده‌ها از Worker فعال خوانده می‌شوند؛ ظرفیت لحظه‌ای است و اجرای وام یا سود را تضمین نمی‌کند."
        notes += "موجودی قرارداد اصلی Morpho می‌تواند وثیقه و سایر موجودی‌ها را هم شامل شود؛ ظرفیت قطعی معامله نیست."
        return FinanceResponse(
            assets = assets, providersSummary = states.joinToString(" · "),
            morphoNextOffset = null, morphoNextCursor = null, morphoHasMore = false,
            notes = notes.distinct(),
            observedAt = observedAt.ifBlank { java.time.Instant.now().toString() }
        )
    }
'''
s = s[:start] + finance + s[end:]
s = rep(s,
'''        accessCode: String,
        messages: List<ChatMessage>,''',
'''        accessCode: String,
        deviceId: String,
        messages: List<ChatMessage>,''',
"AI signature")
s = rep(s,
'''            extraHeaders = mapOf("x-bullx-access-code" to accessCode)
        )
        return response.optString("answer")''',
'''            extraHeaders = mapOf("x-bullx-access-code" to accessCode, "x-bullx-device-id" to deviceId)
        )
        return response.optString("answer")''',
"AI headers")
p.write_text(s)

# MainActivity: use the live Worker for Finance and all authenticated calls, and add bot navigation.
p = APP / "MainActivity.kt"
s = p.read_text()
s = rep(s, 'SCAN("اسکن زنده"), FINANCE("Finance"), LIVE("معاملات")',
        'SCAN("اسکن زنده"), FINANCE("Finance"), BOT("ربات"), LIVE("معاملات")', "navigation page")
s = rep(s, '    val context = LocalContext.current\n    val scope = rememberCoroutineScope()',
        '    val context = LocalContext.current\n    val deviceId = remember(context) { SecurePrefs.deviceId(context) }\n    val scope = rememberCoroutineScope()',
        "stable device ID")

# Pass the same persistent install ID to SettingsScreen.
settings_call = s.index("Page.SETTINGS -> SettingsScreen(")
settings_insert = settings_call + len("Page.SETTINGS -> SettingsScreen(")
s = s[:settings_insert] + "\n                        deviceId = deviceId," + s[settings_insert:]

s = rep(s,
'''    LaunchedEffect(page, serverUrl, accessCode) {
        if (page == Page.SCAN && accessCode.length >= 24 && scanOptions.isEmpty() && !scanOptionsLoading) {''',
'''    LaunchedEffect(page, serverUrl, accessCode, deviceId) {
        if ((page == Page.SCAN || page == Page.BOT) && accessCode.length >= 24 && scanOptions.isEmpty() && !scanOptionsLoading) {''',
"bot scan options")
s = s.replace("BullxApi.fetchScanOptions(serverUrl, accessCode)", "BullxApi.fetchScanOptions(serverUrl, accessCode, deviceId)")
s = rep(s,
'''    LaunchedEffect(page, accessCode, pagesUrl, financeProvider, financeChain, financeOffset, financeCursor, financeReloadKey) {''',
'''    LaunchedEffect(page, accessCode, serverUrl, deviceId, financeProvider, financeChain, financeOffset, financeCursor, financeReloadKey) {''',
"Finance effect")
s = rep(s,
'''                            pagesUrl, accessCode, financeProvider, financeChain.toInt(), financeOffset, financeCursor
''',
'''                            serverUrl, accessCode, deviceId, financeProvider, financeChain.toInt(), financeOffset, financeCursor
''',
"Finance Worker")
s = s.replace(
    "listOf(Page.HOME, Page.FINANCE, Page.LIVE, Page.SCAN, Page.AI, Page.SETTINGS)",
    "listOf(Page.HOME, Page.FINANCE, Page.BOT, Page.LIVE, Page.SCAN, Page.AI, Page.SETTINGS)")
s = rep(s,
'''                            Page.FINANCE -> Icons.Filled.AccountBalance
                            Page.LIVE -> Icons.Filled.Bolt''',
'''                            Page.FINANCE -> Icons.Filled.AccountBalance
                            Page.BOT -> Icons.Filled.AutoAwesome
                            Page.LIVE -> Icons.Filled.Bolt''',
"bot nav icon")
marker = "                    Page.LIVE -> if (WalletRuntime.isInitialized.value) {"
bot_route = '''                    Page.BOT -> SmartBotScreen(
                        options = scanOptions,
                        optionsLoading = scanOptionsLoading,
                        error = scanError,
                        baseUrl = serverUrl,
                        accessCode = accessCode,
                        deviceId = deviceId,
                        accessReady = accessCode.length >= 24,
                        onSettings = { page = Page.SETTINGS },
                        onOpenExecution = { page = Page.LIVE }
                    )
'''
s = rep(s, marker, bot_route + marker, "bot screen route")
s = s.replace("BullxApi.runScan(serverUrl, accessCode, selectedScanChain, selectedTokenIn, selectedTokenOut, selectedScanAmount)",
              "BullxApi.runScan(serverUrl, accessCode, deviceId, selectedScanChain, selectedTokenIn, selectedTokenOut, selectedScanAmount)")
s = s.replace("BullxApi.askAi(serverUrl, accessCode, messages.toList(), report?.context)",
              "BullxApi.askAi(serverUrl, accessCode, deviceId, messages.toList(), report?.context)")
s = s.replace("BullxApi.fetchScanOptions(validated, candidateCode)",
              "BullxApi.fetchScanOptions(validated, candidateCode, deviceId)")
s = s.replace('Text("آدرس داشبورد Markets و Finance (Pages)",', 'Text("آدرس داشبورد وب و Finance (Worker فعال)",')
s = s.replace('Text("https://bullx-ai-console.pages.dev")', 'Text("https://bullx-ai-console.bullx-console.workers.dev")')
s = s.replace('listOf("1" to "Ethereum", "10" to "Optimism", "137" to "Polygon", "42161" to "Arbitrum", "8453" to "Base")',
              'listOf("1" to "Ethereum", "56" to "BNB Chain", "10" to "Optimism", "137" to "Polygon", "42161" to "Arbitrum", "8453" to "Base")')

# The activation patch creates SettingsScreen; expose and copy the very same UUID
# used in the authenticated x-bullx-device-id header.
settings_start = s.index("@Composable\\nprivate fun SettingsScreen(")
settings_end = s.index("@Composable\\nprivate fun MetricTile(", settings_start)
settings_ui = s[settings_start:settings_end]
if settings_ui.count("    currentUrl: String,\\n") != 1:
    raise SystemExit("SettingsScreen currentUrl parameter was not unique")
settings_ui = settings_ui.replace(
    "    currentUrl: String,\\n",
    "    currentUrl: String,\\n    deviceId: String,\\n",
    1
)
if settings_ui.count('        SectionTitle("تنظیمات BULLX", "مدیریت اتصال‌ها، فعال‌سازی و ارتباط با پشتیبانی")\\n\\n') != 1:
    raise SystemExit("SettingsScreen title anchor was not unique")
settings_ui = settings_ui.replace(
    '        SectionTitle("تنظیمات BULLX", "مدیریت اتصال‌ها، فعال‌سازی و ارتباط با پشتیبانی")\\n\\n',
    '''        SectionTitle("تنظیمات BULLX", "مدیریت اتصال‌ها، فعال‌سازی و ارتباط با پشتیبانی")

        Card(
            colors = CardDefaults.cardColors(containerColor = Panel),
            shape = RoundedCornerShape(20.dp),
            border = BorderStroke(1.dp, Color(0xFF20384D))
        ) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Text("شناسه نصب این دستگاه", color = Mint, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                Text(deviceId, color = TextMain, fontSize = 11.sp)
                Text("این شناسه مخصوص نصب BULLX است، IMEI نیست و با حفظ اطلاعات برنامه پس از به‌روزرسانی ثابت می‌ماند.", color = TextMuted, fontSize = 10.sp, lineHeight = 16.sp)
                OutlinedButton(
                    onClick = {
                        val clipboard = context.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                        clipboard.setPrimaryClip(android.content.ClipData.newPlainText("BULLX Device ID", deviceId))
                        android.widget.Toast.makeText(context, "شناسه دستگاه کپی شد", android.widget.Toast.LENGTH_SHORT).show()
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("کپی شناسه دستگاه")
                }
            }
        }

''',
    1
)
if "val context = LocalContext.current" not in settings_ui:
    settings_ui = settings_ui.replace(
        ") {\\n    Column(",
        ") {\\n    val context = LocalContext.current\\n    Column(",
        1
    )
    if "val context = LocalContext.current" not in settings_ui:
        raise SystemExit("Could not add SettingsScreen clipboard context")
s = s[:settings_start] + settings_ui + s[settings_end:]

p.write_text(s)

api = (APP / "BullxApi.kt").read_text()
main = (APP / "MainActivity.kt").read_text()
assert "x-bullx-device-id" in api
assert "deviceId = deviceId" in main
assert "شناسه نصب این دستگاه" in main
assert "BULLX Device ID" in main
assert "serverUrl, accessCode, deviceId, financeProvider" in main
assert "SmartBotScreen(" in main
assert 'https://bullx-ai-console.pages.dev' not in (APP / "SecurePrefs.kt").read_text()
assert "POST_NOTIFICATIONS" in (ROOT / "app/src/main/AndroidManifest.xml").read_text()
print("PATCH_OK: Worker endpoint migration, device binding, visible/copyable stable install ID, live read-only Finance and Smart Bot.");

# Notification channel and Android 13+ permission.
p = APP / "BullxApplication.kt"
s = p.read_text()
s = rep(s, "        super.onCreate()\n        WalletRuntime.isInitialized.value = false",
        "        super.onCreate()\n        BotNotifications.createChannel(this)\n        WalletRuntime.isInitialized.value = false", "notification channel")
p.write_text(s)
p = ROOT / "app/src/main/AndroidManifest.xml"
s = p.read_text()
s = rep(s, '    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
        '    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />\n    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
        "notification permission")
p.write_text(s)

# Keep the wallet Project ID public-to-the-app only via the Gradle environment variable.
p = ROOT / "app/build.gradle.kts"
s = p.read_text()
s = rep(s, '        versionCode = 24\n        versionName = "1.9.5"',
        '        versionCode = 25\n        versionName = "1.9.6"', "Android version")
p.write_text(s)

(APP / "BotNotifications.kt").write_text(r'''package io.bullx.console

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build

object BotNotifications {
    private const val CHANNEL_ID = "bullx_opportunity_alerts"

    fun createChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(CHANNEL_ID, "BULLX opportunity alerts", NotificationManager.IMPORTANCE_HIGH)
            channel.description = "Cost-adjusted positive opportunity alerts from BULLX scanner."
            context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    fun hasPermission(context: Context): Boolean =
        Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    fun sendOpportunity(context: Context, title: String, detail: String) {
        if (!hasPermission(context)) return
        createChannel(context)
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val pending = launch?.let {
            PendingIntent.getActivity(context, 8601, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(context, CHANNEL_ID) else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
        }
        builder.setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("BULLX · نامزد آربیتراژ")
            .setContentText(title)
            .setStyle(Notification.BigTextStyle().bigText(detail))
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_EVENT)
        if (pending != null) builder.setContentIntent(pending)
        context.getSystemService(NotificationManager::class.java).notify(8601, builder.build())
    }
}
''')

(APP / "SmartBotScreen.kt").write_text(r'''package io.bullx.console

import android.Manifest
import android.app.Activity
import android.os.Build
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.math.BigDecimal

private val BotMint = Color(0xFF55F0D2)
private val BotPanel = Color(0xFF0D1A2B)
private val BotText = Color(0xFFF1F7FF)
private val BotMuted = Color(0xFF8FA7C0)
private val BotWarn = Color(0xFFF2BB62)

@Composable
fun SmartBotScreen(
    options: List<ScanChainOption>,
    optionsLoading: Boolean,
    error: String?,
    baseUrl: String,
    accessCode: String,
    deviceId: String,
    accessReady: Boolean,
    onSettings: () -> Unit,
    onOpenExecution: () -> Unit
) {
    val context = LocalContext.current
    var running by remember { mutableStateOf(false) }
    var allChains by remember { mutableStateOf(true) }
    var selected by remember { mutableStateOf(options.firstOrNull()?.id.orEmpty()) }
    var minimumNet by remember { mutableStateOf("0.30") }
    var status by remember { mutableStateOf("ربات متوقف است.") }
    var busy by remember { mutableStateOf(false) }
    var last by remember { mutableStateOf<Pair<String, ScanOpportunity>?>(null) }
    var lastKey by remember { mutableStateOf("") }
    var lastAlertAt by remember { mutableStateOf(0L) }
    var menu by remember { mutableStateOf(false) }

    LaunchedEffect(options) {
        if (options.isNotEmpty() && options.none { it.id == selected }) selected = options.first().id
    }

    LaunchedEffect(running, allChains, selected, minimumNet, options, accessCode, baseUrl, deviceId) {
        if (!running) return@LaunchedEffect
        if (!accessReady || options.isEmpty()) {
            status = "ابتدا کد مالک را فعال و فهرست شبکه‌ها را دریافت کن."
            running = false
            return@LaunchedEffect
        }
        val threshold = minimumNet.toBigDecimalOrNull()?.takeIf { it >= BigDecimal.ZERO } ?: BigDecimal("0.30")
        var cursor = options.indexOfFirst { it.id == selected }.coerceAtLeast(0)
        status = "پایش فعال است؛ فاصلهٔ بین درخواست‌ها حداقل ۱۶ ثانیه است."
        while (true) {
            val chain = if (allChains) options[cursor % options.size] else options.firstOrNull { it.id == selected } ?: options.first()
            try {
                busy = true
                status = "در حال اسکن " + chain.label + " · " + chain.defaultPair.joinToString("/")
                val result = withContext(Dispatchers.IO) {
                    BullxApi.runScan(baseUrl, accessCode, deviceId, chain.id, chain.defaultPair[0], chain.defaultPair[1], chain.defaultAmount)
                }
                val candidate = result.opportunities
                    .filter { it.positiveNet && it.profitability == "ESTIMATED_NET_PROFIT" &&
                        (it.netProfitPercent?.toBigDecimalOrNull() ?: BigDecimal.ZERO) >= threshold }
                    .maxByOrNull { it.netProfitPercent?.toBigDecimalOrNull() ?: BigDecimal.ZERO }
                if (candidate == null) {
                    val gross = result.opportunities.any { (it.grossProfitPercent.toBigDecimalOrNull() ?: BigDecimal.ZERO) >= threshold }
                    status = if (gross) "اسپرد ناخالص دیده شد، اما سود خالص مثبت/قابل ارزیابی نبود؛ اعلان معاملاتی صادر نشد."
                        else "سود خالص تخمینی بالاتر از آستانه پیدا نشد · " + chain.label
                } else {
                    last = chain.label to candidate
                    val routeKey = chain.id + "|" + candidate.pair + "|" + candidate.buy.pool + "|" + candidate.sell.pool
                    val now = System.currentTimeMillis()
                    if (routeKey != lastKey || now - lastAlertAt >= 90_000L) {
                        val title = chain.label + " · " + candidate.pair + " · " + candidate.netProfitPercent + "%"
                        val detail = "خرید: " + candidate.buy.dex + " → فروش: " + candidate.sell.dex +
                            "\nسود ناخالص: " + candidate.grossProfit + " (" + candidate.grossProfitPercent + "%)" +
                            "\nسود خالص تخمینی: " + (candidate.netProfitUsd ?: candidate.netProfit ?: "نامشخص") +
                            " (" + candidate.netProfitPercent + "%)" +
                            "\nاین برآورد تضمین اجرا یا سود نیست؛ شبیه‌سازی نهایی و تأیید کیف پول لازم است."
                        BotNotifications.sendOpportunity(context, title, detail)
                        lastKey = routeKey
                        lastAlertAt = now
                    }
                    status = "نامزد دارای سود خالص تخمینی مثبت پیدا شد؛ اعلان ارسال شد."
                }
            } catch (e: Exception) {
                status = "خطای اسکن " + chain.label + ": " + (e.message ?: "پاسخ نامعتبر")
            } finally {
                busy = false
            }
            if (allChains) cursor = (cursor + 1) % options.size
            delay(16_000L)
        }
    }

    val notificationAllowed = BotNotifications.hasPermission(context)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("BULLX SMART BOT", color = BotMint, fontWeight = FontWeight.Black, fontSize = 12.sp)
        Text("پایش فرصت‌های آربیتراژ و اعلان سریع", color = BotText, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Text("اعلان فقط برای نامزدهای دارای برآورد مثبت پس از ذخیرهٔ هزینه‌ها صادر می‌شود.", color = BotMuted, fontSize = 10.sp)

        Card(colors = CardDefaults.cardColors(containerColor = BotPanel), border = BorderStroke(1.dp, Color(0xFF25485A))) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Bolt, null, tint = BotMint)
                    Spacer(Modifier.width(8.dp))
                    Text(if (running) "ربات فعال" else "ربات متوقف", color = if (running) BotMint else BotWarn, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.weight(1f))
                    Text(if (busy) "SCANNING" else options.size.toString() + " CHAINS", color = BotMuted, fontSize = 9.sp)
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = allChains, onCheckedChange = { allChains = it }, enabled = !running)
                    Text("چرخش بین تمام شبکه‌های اسکن", color = BotText, fontSize = 12.sp)
                }
                Box {
                    OutlinedButton(onClick = { menu = true }, enabled = !running, modifier = Modifier.fillMaxWidth()) {
                        Text(options.firstOrNull { it.id == selected }?.label ?: "انتخاب شبکه")
                    }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        options.forEach { option ->
                            DropdownMenuItem(text = { Text(option.label) }, onClick = { selected = option.id; menu = false })
                        }
                    }
                }
                OutlinedTextField(
                    value = minimumNet,
                    onValueChange = { minimumNet = it.filter { c -> c.isDigit() || c == '.' }.take(12) },
                    modifier = Modifier.fillMaxWidth(), singleLine = true,
                    label = { Text("حداقل سود خالص تخمینی برای اعلان (%)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal)
                )
                if (running) {
                    OutlinedButton(onClick = { running = false; status = "ربات متوقف شد." }, modifier = Modifier.fillMaxWidth()) {
                        Icon(Icons.Filled.Stop, null); Spacer(Modifier.width(8.dp)); Text("توقف پایش")
                    }
                } else {
                    Button(
                        onClick = {
                            if (Build.VERSION.SDK_INT >= 33 && !notificationAllowed) {
                                (context as? Activity)?.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 8602)
                            }
                            running = true
                        },
                        enabled = accessReady && options.isNotEmpty() && !optionsLoading && !busy,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = BotMint, contentColor = Color(0xFF07111E))
                    ) {
                        Icon(Icons.Filled.PlayArrow, null); Spacer(Modifier.width(8.dp)); Text("شروع پایش و اعلان", fontWeight = FontWeight.Black)
                    }
                }
                Text(status, color = if (status.contains("خطا")) BotWarn else BotMuted, fontSize = 10.sp)
                if (!notificationAllowed) Text("برای اعلان، مجوز Notifications را به BULLX بده.", color = BotWarn, fontSize = 10.sp)
            }
        }

        if (!accessReady) Button(onClick = onSettings, modifier = Modifier.fillMaxWidth()) { Text("تنظیمات و فعال‌سازی") }
        if (optionsLoading) Text("در حال دریافت فهرست شبکه‌ها…", color = BotMuted)
        if (!error.isNullOrBlank()) Text(error, color = BotWarn, fontSize = 10.sp)

        last?.let { item ->
            val chainLabel = item.first
            val opportunity = item.second
            Card(colors = CardDefaults.cardColors(containerColor = BotPanel), border = BorderStroke(1.dp, BotMint.copy(alpha = 0.55f))) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    Text("آخرین نامزد شناسایی‌شده", color = BotMint, fontWeight = FontWeight.Bold)
                    Text(chainLabel + " · " + opportunity.pair, color = BotText, fontWeight = FontWeight.Bold)
                    Text("سود خالص تخمینی: " + (opportunity.netProfitUsd ?: opportunity.netProfit ?: "نامشخص") +
                        " · " + (opportunity.netProfitPercent ?: "—") + "%", color = BotText, fontSize = 12.sp)
                    Text("خرید: " + opportunity.buy.dex + " → فروش: " + opportunity.sell.dex, color = BotMuted, fontSize = 10.sp)
                    Text("این برآورد تضمین اجرا یا سود نیست؛ شبیه‌سازی نهایی و تأیید کیف پول لازم است.", color = BotWarn, fontSize = 10.sp)
                    OutlinedButton(onClick = onOpenExecution, modifier = Modifier.fillMaxWidth()) {
                        Icon(Icons.Filled.Security, null); Spacer(Modifier.width(8.dp)); Text("باز کردن اجرای کنترل‌شده با کیف پول")
                    }
                }
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = BotPanel), border = BorderStroke(1.dp, BotWarn.copy(alpha = 0.4f))) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Notifications, null, tint = BotWarn)
                    Spacer(Modifier.width(8.dp)); Text("معاملهٔ خودکار غیرفعال است", color = BotWarn, fontWeight = FontWeight.Bold)
                }
                Text("قرارداد اجرایی فلش‌لون هنوز Deploy و Fork-test نشده و اتصال کیف پول هم به تأیید Reown نیاز دارد. این ربات پایش و اعلان می‌کند؛ سفارش واقعی فقط پس از تکمیل اجرای امن و تأیید کیف پول مجاز است.", color = BotMuted, fontSize = 10.sp)
            }
        }
        Text("پایش فقط تا وقتی این صفحه باز و برنامه فعال است ادامه دارد. اجرای پس‌زمینهٔ تضمین‌شده و دسترسی به مم‌پول خصوصی وجود ندارد.", color = BotMuted, fontSize = 9.sp)
    }
}
''')

api = (APP / "BullxApi.kt").read_text()
main = (APP / "MainActivity.kt").read_text()
assert "x-bullx-device-id" in api
assert "serverUrl, accessCode, deviceId, financeProvider" in main
assert "SmartBotScreen(" in main
assert 'https://bullx-ai-console.pages.dev' not in (APP / "SecurePrefs.kt").read_text()
assert "POST_NOTIFICATIONS" in (ROOT / "app/src/main/AndroidManifest.xml").read_text()
print("PATCH_OK: Worker endpoint migration, device binding, live Aave/Morpho Finance, Smart Bot monitor and notifications.")
