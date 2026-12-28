from pathlib import Path
import re

ROOT = Path("project/android")
APP = ROOT / "app/src/main/java/io/bullx/console"

def once(src, old, new, name):
    count = src.count(old)
    if count != 1:
        raise SystemExit(name + ": expected 1 anchor, found " + str(count))
    return src.replace(old, new, 1)

# Android uses the existing BULLX license/activation code as its one unified code.
api_file = APP / "BullxApi.kt"
api = api_file.read_text(encoding="utf-8")
model = """
data class EngineIntegrationStatus(
    val id: String,
    val name: String,
    val status: String,
    val configured: Boolean,
    val role: String = "",
    val limitation: String = ""
)
"""
if "data class EngineIntegrationStatus(" not in api:
    api = once(api, "\nobject BullxApi {", "\n" + model + "\nobject BullxApi {", "engine status model")

method = """
    fun fetchEngineIntegrations(baseUrl: String, accessCode: String, deviceId: String): List<EngineIntegrationStatus> {
        require(accessCode.length >= 24) { "ابتدا کد واحد فعال‌سازی و اتصال BULLX را وارد کنید." }
        require(deviceId.matches(Regex("[a-f0-9]{32}"))) { "شناسه نصب BULLX معتبر نیست." }
        val response = requestJson(
            baseUrl,
            "/api/engine-integrations",
            extraHeaders = mapOf(
                "x-bullx-access-code" to accessCode,
                "x-bullx-device-id" to deviceId
            )
        )
        val rows = response.optJSONArray("engines") ?: JSONArray()
        return buildList {
            for (index in 0 until rows.length()) {
                val row = rows.optJSONObject(index) ?: continue
                val id = row.optString("id").takeIf { it.isNotBlank() } ?: continue
                add(EngineIntegrationStatus(
                    id = id,
                    name = row.optString("name", id),
                    status = row.optString("status", "UNKNOWN"),
                    configured = row.optBoolean("configured", false),
                    role = row.optString("role", ""),
                    limitation = row.optString("limitation", "")
                ))
            }
        }.also {
            require(it.size == 6) { "پاسخ درگاه مرکزی کامل نیست؛ تعداد اتصال‌های دریافت‌شده از ۶ کمتر است." }
        }
    }

"""
if "fun fetchEngineIntegrations(" not in api:
    api = once(api, "\n    fun askAi(", "\n" + method + "\n    fun askAi(", "engine API method")
api_file.write_text(api, encoding="utf-8")

main_file = APP / "MainActivity.kt"
main = main_file.read_text(encoding="utf-8")
if "BULLX_UNIFIED_ENGINE_LINK" in main:
    raise SystemExit("Unified engine panel already exists")

# State shared by the single connection button and its result list.
state_anchor = '    var activationStatus by remember { mutableStateOf<String?>(null) }'
state_new = state_anchor + """
    var engineStatuses by remember { mutableStateOf<List<EngineIntegrationStatus>>(emptyList()) }
    var engineCheckBusy by remember { mutableStateOf(false) }
    var engineCheckMessage by remember { mutableStateOf<String?>(null) }"""
main = once(main, state_anchor, state_new, "engine state")

# Expose the integration list through the existing SettingsScreen route.
settings_call = main.index("Page.SETTINGS -> SettingsScreen(")
call_match = re.search(r"\n[ \t]*\)\n", main[settings_call:])
if call_match is None:
    raise SystemExit("SettingsScreen invocation closing parenthesis missing")
call_end = settings_call + call_match.start()
if "onCheckEngines =" in main[settings_call:call_end]:
    raise SystemExit("SettingsScreen callback already exists")
args = r''',
                        engineStatuses = engineStatuses,
                        engineChecking = engineCheckBusy,
                        engineMessage = engineCheckMessage,
                        onCheckEngines = {
                            if (accessCode.length < 24) {
                                engineCheckMessage = "ابتدا همین کد واحد BULLX را فعال کن."
                            } else if (!engineCheckBusy) {
                                scope.launch {
                                    engineCheckBusy = true
                                    engineCheckMessage = "در حال بررسی شش اتصال با کد واحد BULLX..."
                                    try {
                                        engineStatuses = withContext(Dispatchers.IO) {
                                            BullxApi.fetchEngineIntegrations(serverUrl, accessCode, deviceId)
                                        }
                                        engineCheckMessage = "بررسی تمام شد؛ وضعیت شش ابزار در پایین نمایش داده می‌شود."
                                    } catch (error: Exception) {
                                        engineStatuses = emptyList()
                                        engineCheckMessage = error.message ?: "بررسی اتصال‌ها ناموفق بود."
                                    } finally {
                                        engineCheckBusy = false
                                    }
                                }
                            }
                        }'''
main = main[:call_end] + args + main[call_end:]

# Add engine panel parameters to SettingsScreen.
sig = "    activationStatus: String?,\n"
sig_new = sig + """    engineStatuses: List<EngineIntegrationStatus>,
    engineChecking: Boolean,
    engineMessage: String?,
    onCheckEngines: () -> Unit,
"""
main = once(main, sig, sig_new, "SettingsScreen parameters")

# Rename the existing activation-code field to make clear that it is the one code.
main = main.replace('Text("۲. فعال‌سازی کد دسترسی",', 'Text("۲. کد واحد فعال‌سازی و اتصال BULLX",', 1)
main = main.replace('placeholder = { Text("کد فعال‌سازی BULLX را وارد کنید") }',
                    'placeholder = { Text("کد واحد BULLX را وارد کنید") }', 1)
main = main.replace('label = { Text("کد فعال‌سازی") }',
                    'label = { Text("کد واحد BULLX") }', 1)

# Show configuration and connection state for all six engines after the Settings heading.
title = '        SectionTitle("تنظیمات BULLX", "مدیریت اتصال‌ها، فعال‌سازی و ارتباط با پشتیبانی")\n'
if main.count(title) != 1:
    raise SystemExit("SettingsScreen heading anchor missing or ambiguous")
panel = r'''

        // BULLX_UNIFIED_ENGINE_LINK: the existing activation code is reused for every engine.
        Card(
            colors = CardDefaults.cardColors(containerColor = Panel),
            shape = RoundedCornerShape(20.dp),
            border = BorderStroke(1.dp, Color(0xFF2A5365))
        ) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("اتصال یکپارچهٔ شش موتور", color = Mint, fontWeight = FontWeight.Black, fontSize = 14.sp)
                Text(
                    "فقط همان کد واحد فعال‌سازی BULLX را یک‌بار وارد و تأیید کن. با همان کد و شناسهٔ همین نصب، وضعیت هر شش ابزار از درگاه مرکزی دریافت می‌شود؛ شش کد جداگانه لازم نیست.",
                    color = TextMuted, fontSize = 10.sp, lineHeight = 17.sp
                )
                Text(
                    "کلیدهای اختصاصی Hummingbot، Freqtrade و سرویس‌های دیگر فقط در Secrets سرور تنظیم می‌شوند؛ آن‌ها را در اپ وارد نکن.",
                    color = Warn, fontSize = 10.sp, lineHeight = 16.sp
                )
                Button(
                    onClick = onCheckEngines,
                    enabled = !engineChecking,
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Mint)
                ) {
                    if (engineChecking) {
                        CircularProgressIndicator(Modifier.size(18.dp), color = Night, strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text("در حال بررسی...", color = Night, fontWeight = FontWeight.Bold)
                    } else {
                        Icon(Icons.Filled.CloudSync, contentDescription = null, tint = Night)
                        Spacer(Modifier.width(8.dp))
                        Text("بررسی اتصال هر شش ابزار", color = Night, fontWeight = FontWeight.Black)
                    }
                }
                if (engineMessage != null) {
                    InfoBanner(engineMessage, if (engineStatuses.size == 6) Good else TextMuted)
                }
                if (engineStatuses.isEmpty()) {
                    Text("پس از تأیید کد واحد، دکمهٔ بررسی را بزن.", color = TextMuted, fontSize = 10.sp)
                } else {
                    engineStatuses.forEach { engine ->
                        val label = when (engine.status) {
                            "NOT_CONFIGURED" -> "در سرور تنظیم نشده"
                            "CONFIGURED_UNVERIFIED" -> "تنظیم شده؛ هنوز بررسی نشده"
                            "HEALTHY_EXTERNAL_HARNESS" -> "سرویس متصل"
                            "GATEWAY_READY" -> "Gateway آماده"
                            "API_CONNECTED" -> "API متصل"
                            "NODE_UI_REACHABLE" -> "نود در دسترس"
                            "BRIDGE_HEALTHY" -> "Bridge متصل"
                            "CCXT_BRIDGE_HEALTHY" -> "CCXT Bridge متصل"
                            "DEGRADED" -> "خطا در اتصال"
                            "API_CONNECTED_GATEWAY_STATE_UNCONFIRMED" -> "API متصل؛ وضعیت Gateway نامشخص"
                            else -> engine.status
                        }
                        val good = engine.status in setOf(
                            "HEALTHY_EXTERNAL_HARNESS", "GATEWAY_READY", "API_CONNECTED",
                            "NODE_UI_REACHABLE", "BRIDGE_HEALTHY", "CCXT_BRIDGE_HEALTHY"
                        )
                        Divider(color = Color(0xFF20384D))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                Text(engine.name, color = TextMain, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                Text(label, color = if (good) Good else Warn, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
                            }
                            Surface(
                                color = if (good) Color(0xFF12352F) else Color(0xFF3A3020),
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Text(
                                    if (good) "READY" else "CHECK",
                                    color = if (good) Good else Warn,
                                    fontSize = 8.sp,
                                    fontWeight = FontWeight.Black,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp)
                                )
                            }
                        }
                    }
                }
                InfoBanner("وضعیت READY فقط اتصال API را نشان می‌دهد، نه اجرای استراتژی یا معاملهٔ واقعی. این پنل هیچ سفارش یا تراکنشی ارسال نمی‌کند.", TextMuted)
            }
        }
'''
main = main.replace(title, title + panel, 1)
main = main.replace(
    'Text("پس از فشردن دکمه، کد به سرور ارسال و اعتبار آن بررسی می‌شود. فقط در صورت تأیید سرور ذخیره خواهد شد.",',
    'Text("این همان کد واحد اتصال به سرویس‌های BULLX است و پس از تأیید سرور برای اسکن، AI و وضعیت شش موتور استفاده می‌شود.",',
    1
)
main_file.write_text(main, encoding="utf-8")

# One incremental Android release build.
gradle_file = ROOT / "app/build.gradle.kts"
gradle = gradle_file.read_text(encoding="utf-8")
gradle = once(gradle, "versionCode = 40", "versionCode = 41", "Android version code")
gradle = once(gradle, 'versionName = "1.15.0"', 'versionName = "1.15.1"', "Android version name")
gradle_file.write_text(gradle, encoding="utf-8")

# Static checks used by this workflow.
api = api_file.read_text(encoding="utf-8")
main = main_file.read_text(encoding="utf-8")
assert '"/api/engine-integrations"' in api
assert '"x-bullx-access-code" to accessCode' in api
assert '"x-bullx-device-id" to deviceId' in api
assert "BULLX_UNIFIED_ENGINE_LINK" in main
assert "engineStatuses = engineStatuses" in main
assert "onCheckEngines =" in main
print("BULLX_UNIFIED_ENGINE_CODE_OK")
