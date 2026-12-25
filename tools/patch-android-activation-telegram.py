from pathlib import Path
import re

root = Path("project/android")
main_file = root / "app/src/main/java/io/bullx/console/MainActivity.kt"
main = main_file.read_text()

def replace_once(source, old, new, label):
    if old not in source:
        raise SystemExit("Required Android source anchor missing: " + label)
    return source.replace(old, new, 1)

# A settings page with several fields and actions must scroll on short phone screens.
import_anchor = "import androidx.compose.foundation.shape.RoundedCornerShape"
if "import androidx.compose.foundation.verticalScroll" not in main:
    main = replace_once(
        main,
        import_anchor,
        import_anchor + "\nimport androidx.compose.foundation.rememberScrollState\nimport androidx.compose.foundation.verticalScroll",
        "scroll imports"
    )

# Explicit activation state and a visible status message.
state_anchor = '    var draftCode by remember { mutableStateOf("") }'
if "var activationBusy by remember" not in main:
    main = replace_once(
        main,
        state_anchor,
        state_anchor + '\n    var activationBusy by remember { mutableStateOf(false) }\n    var activationStatus by remember { mutableStateOf<String?>(null) }',
        "activation state"
    )

# Activation has its own action. A blank draft must not silently reuse the old key.
settings_call = main.index("Page.SETTINGS -> SettingsScreen(")
save_start = main.index("                        onSave = {", settings_call)
clear_start = main.index("                        onClearCode = {", save_start)
activation_actions = '''                        isActivating = activationBusy,
                        activationStatus = activationStatus,
                        onActivate = {
                            if (!activationBusy) {
                                scope.launch {
                                    activationBusy = true
                                    activationStatus = "در حال بررسی کد فعال‌سازی با سرور..."
                                    try {
                                        val validated = BullxApi.validateBaseUrl(draftUrl)
                                        val validatedPages = BullxApi.validateBaseUrl(draftPagesUrl)
                                        val candidateCode = draftCode.trim()
                                        require(candidateCode.isNotBlank()) { "ابتدا کد فعال‌سازی را وارد کنید." }
                                        require(candidateCode.length >= 24) { "کد دسترسی باید حداقل ۲۴ نویسه داشته باشد." }
                                        val verifiedOptions = withContext(Dispatchers.IO) {
                                            BullxApi.fetchScanOptions(validated, candidateCode)
                                        }
                                        require(verifiedOptions.isNotEmpty()) { "سرور هیچ شبکهٔ قابل اسکن برنگرداند." }
                                        serverUrl = validated
                                        draftUrl = validated
                                        pagesUrl = validatedPages
                                        draftPagesUrl = validatedPages
                                        SecurePrefs.saveServerUrl(context, validated)
                                        SecurePrefs.savePagesUrl(context, validatedPages)
                                        SecurePrefs.saveAccessCode(context, candidateCode)
                                        accessCode = candidateCode
                                        draftCode = ""
                                        scanOptions = verifiedOptions
                                        activationStatus = "کد با موفقیت توسط سرور تأیید و در Android Keystore ذخیره شد."
                                        toastText = activationStatus
                                        refresh()
                                    } catch (error: Exception) {
                                        activationStatus = error.message ?: "تأیید کد فعال‌سازی ناموفق بود."
                                        toastText = activationStatus
                                    } finally {
                                        activationBusy = false
                                    }
                                }
                            }
                        },
                        onSaveUrls = {
                            scope.launch {
                                try {
                                    val validated = BullxApi.validateBaseUrl(draftUrl)
                                    val validatedPages = BullxApi.validateBaseUrl(draftPagesUrl)
                                    serverUrl = validated
                                    draftUrl = validated
                                    pagesUrl = validatedPages
                                    draftPagesUrl = validatedPages
                                    SecurePrefs.saveServerUrl(context, validated)
                                    SecurePrefs.savePagesUrl(context, validatedPages)
                                    activationStatus = "آدرس‌های اتصال با موفقیت ذخیره شدند."
                                    toastText = activationStatus
                                    refresh()
                                } catch (error: Exception) {
                                    activationStatus = error.message ?: "ذخیرهٔ آدرس‌ها ناموفق بود."
                                    toastText = activationStatus
                                }
                            }
                        },
'''
main = main[:save_start] + activation_actions + main[clear_start:]

# Add the direct Telegram action to the SettingsScreen invocation.
settings_call = main.index("Page.SETTINGS -> SettingsScreen(")
call_match = re.search(r"\n[ \t]*\)\n", main[settings_call:])
if call_match is None:
    raise SystemExit("SettingsScreen invocation closing parenthesis missing")
call_end = settings_call + call_match.start()
call_text = main[settings_call:call_end]
if "onOpenTelegram =" not in call_text:
    main = main[:call_end] + ''',
                        onOpenTelegram = {
                            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://t.me/teltel"))) }
                        }''' + main[call_end:]

# Rebuild the Settings page in clear sections and keep it vertically scrollable.
fn_start = main.index("@Composable\nprivate fun SettingsScreen(")
fn_end = main.index("@Composable\nprivate fun MetricTile(", fn_start)
settings_ui = r'''@Composable
private fun SettingsScreen(
    currentUrl: String,
    pagesUrl: String,
    codeLength: Int,
    codeInput: String,
    isActivating: Boolean,
    activationStatus: String?,
    onUrl: (String) -> Unit,
    onPagesUrl: (String) -> Unit,
    onCode: (String) -> Unit,
    onActivate: () -> Unit,
    onSaveUrls: () -> Unit,
    onClearCode: () -> Unit,
    onOpenWebsite: () -> Unit,
    onOpenPurchase: () -> Unit,
    onOpenTelegram: () -> Unit
) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        SectionTitle("تنظیمات BULLX", "مدیریت اتصال‌ها، فعال‌سازی و ارتباط با پشتیبانی")

        Card(
            colors = CardDefaults.cardColors(containerColor = Panel),
            shape = RoundedCornerShape(20.dp),
            border = BorderStroke(1.dp, Color(0xFF20384D))
        ) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("۱. اتصال به سرویس‌ها", color = Mint, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                Text("آدرس API اسکنر و هوش مصنوعی (Worker)", color = TextMain, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                OutlinedTextField(
                    value = currentUrl,
                    onValueChange = onUrl,
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    placeholder = { Text("https://bullx-api.bullx-console.workers.dev") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri)
                )
                Text("آدرس داشبورد Markets و Finance (Pages)", color = TextMain, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                OutlinedTextField(
                    value = pagesUrl,
                    onValueChange = onPagesUrl,
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    placeholder = { Text("https://bullx-ai-console.pages.dev") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri)
                )
                OutlinedButton(
                    onClick = onSaveUrls,
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                    border = BorderStroke(1.dp, Mint)
                ) {
                    Icon(Icons.Filled.Language, contentDescription = null, tint = Mint)
                    Spacer(Modifier.width(8.dp))
                    Text("ذخیره آدرس‌های اتصال", color = Mint, fontWeight = FontWeight.Bold)
                }
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = Panel),
            shape = RoundedCornerShape(20.dp),
            border = BorderStroke(1.dp, Color(0xFF20384D))
        ) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text("۲. فعال‌سازی کد دسترسی", color = Mint, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text(
                            if (codeLength >= 24) "کد فعال ذخیره شده است · " + codeLength.toString() + " نویسه"
                            else "برای بازشدن قابلیت‌های محافظت‌شده، کد را وارد و تأیید کنید.",
                            color = if (codeLength >= 24) Good else Warn,
                            fontSize = 10.sp
                        )
                    }
                    Icon(Icons.Filled.Security, contentDescription = null, tint = Mint)
                }
                OutlinedTextField(
                    value = codeInput,
                    onValueChange = onCode,
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    placeholder = { Text("کد فعال‌سازی BULLX را وارد کنید") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    label = { Text("کد فعال‌سازی") }
                )
                Text(
                    "پس از فشردن دکمه، کد به سرور ارسال و اعتبار آن بررسی می‌شود. فقط در صورت تأیید سرور ذخیره خواهد شد.",
                    color = TextMuted,
                    fontSize = 10.sp,
                    lineHeight = 16.sp
                )
                Button(
                    onClick = onActivate,
                    enabled = !isActivating,
                    modifier = Modifier.fillMaxWidth().height(54.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Mint,
                        disabledContainerColor = PanelRaised
                    )
                ) {
                    if (isActivating) {
                        CircularProgressIndicator(Modifier.size(19.dp), color = Night, strokeWidth = 2.dp)
                        Spacer(Modifier.width(9.dp))
                        Text("در حال تأیید کد...", color = Night, fontWeight = FontWeight.Bold)
                    } else {
                        Icon(Icons.Filled.Security, contentDescription = null, tint = Night)
                        Spacer(Modifier.width(8.dp))
                        Text("تأیید و فعال‌سازی کد", color = Night, fontWeight = FontWeight.Black)
                    }
                }
                if (activationStatus != null) {
                    InfoBanner(
                        activationStatus,
                        if (activationStatus.contains("موفق")) Good else Warn
                    )
                }
                OutlinedButton(onClick = onClearCode, modifier = Modifier.fillMaxWidth()) {
                    Text("پاک کردن کد ذخیره‌شده")
                }
                OutlinedButton(
                    onClick = onOpenPurchase,
                    modifier = Modifier.fillMaxWidth(),
                    border = BorderStroke(1.dp, Mint)
                ) {
                    Icon(Icons.Filled.Security, contentDescription = null, tint = Mint)
                    Spacer(Modifier.width(8.dp))
                    Text("خرید مجوز و دریافت کد · ۱۰۰ USDT", color = Mint, fontWeight = FontWeight.Bold)
                }
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = Panel),
            shape = RoundedCornerShape(20.dp),
            border = BorderStroke(1.dp, Color(0xFF20384D))
        ) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("۳. پشتیبانی و ارتباط", color = Mint, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                Text("پشتیبانی رسمی تلگرام", color = TextMain, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Text("@teltel", color = Mint, fontSize = 19.sp, fontWeight = FontWeight.Black)
                Text(
                    "برای راهنمایی فعال‌سازی، مشکلات برنامه و پشتیبانی فنی از طریق تلگرام پیام دهید.",
                    color = TextMuted,
                    fontSize = 10.sp,
                    lineHeight = 16.sp
                )
                Button(
                    onClick = onOpenTelegram,
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF229ED9))
                ) {
                    Text("باز کردن پشتیبانی تلگرام", color = Color.White, fontWeight = FontWeight.Bold)
                }
                OutlinedButton(onClick = onOpenWebsite, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Filled.Language, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("باز کردن وب‌سایت BULLX")
                }
            }
        }

        InfoBanner(
            "کد فقط پس از پاسخ معتبر سرور ذخیره می‌شود و در Android Keystore با AES/GCM رمزنگاری می‌شود. کلید خصوصی کیف پول را در این صفحه وارد نکنید.",
            TextMuted
        )
        InfoBanner(
            "Worker سرویس‌های اسکن و AI را میزبانی می‌کند؛ Pages داشبورد Markets و Finance را. اگر آدرس‌ها را تغییر می‌دهید، هر دو سرویس باید در دسترس باشند.",
            Warn
        )
    }
}

'''
main = main[:fn_start] + settings_ui + main[fn_end:]
main_file.write_text(main)

# Bump Android version after the existing v1.9.4 integration patch.
gradle_file = root / "app/build.gradle.kts"
gradle = gradle_file.read_text()
if 'versionName = "1.9.4"' not in gradle or "versionCode = 23" not in gradle:
    raise SystemExit("Expected Android v1.9.4 / code 23 before settings fix")
gradle = gradle.replace("versionCode = 23", "versionCode = 24", 1)
gradle = gradle.replace('versionName = "1.9.4"', 'versionName = "1.9.5"', 1)
gradle_file.write_text(gradle)

print("Activation and Settings UI patched; Telegram support is configured.")
