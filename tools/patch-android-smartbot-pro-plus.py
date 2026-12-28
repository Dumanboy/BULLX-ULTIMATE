from pathlib import Path
import re

ROOT = Path("project/android")
APP = ROOT / "app/src/main/java/io/bullx/console"
SCREEN = APP / "SmartBotScreen.kt"
GRADLE = ROOT / "app/build.gradle.kts"

def replace_once(source: str, old: str, new: str, label: str) -> str:
    count = source.count(old)
    if count != 1:
        raise SystemExit(f"{label}: expected exactly one matching block, found {count}")
    return source.replace(old, new, 1)

screen = SCREEN.read_text()
screen = replace_once(screen,
    '    var minimumNet by remember { mutableStateOf("0.30") }\n',
    '    var minimumNet by remember { mutableStateOf("0.30") }\n'
    '    var minimumNetUsd by remember { mutableStateOf("0.50") }\n'
    '    var scansCompleted by remember { mutableIntStateOf(0) }\n'
    '    var positiveCandidates by remember { mutableIntStateOf(0) }\n',
    "USD threshold and scan counters")

screen = replace_once(screen,
    '    LaunchedEffect(running, allChains, selected, minimumNet, options, accessCode, baseUrl, deviceId) {\n',
    '    LaunchedEffect(running, allChains, selected, minimumNet, minimumNetUsd, options, accessCode, baseUrl, deviceId) {\n',
    "USD threshold effect key")

screen = replace_once(screen,
    '        val threshold = minimumNet.toBigDecimalOrNull()?.takeIf { it >= BigDecimal.ZERO } ?: BigDecimal("0.30")\n',
    '        val threshold = minimumNet.toBigDecimalOrNull()?.takeIf { it >= BigDecimal.ZERO } ?: BigDecimal("0.30")\n'
    '        val thresholdUsd = minimumNetUsd.toBigDecimalOrNull()?.takeIf { it >= BigDecimal.ZERO } ?: BigDecimal("0.50")\n',
    "parse USD threshold")

screen = replace_once(screen,
    '''                val candidate = result.opportunities
                    .filter { it.positiveNet && it.profitability == "ESTIMATED_NET_PROFIT" &&
                        (it.netProfitPercent?.toBigDecimalOrNull() ?: BigDecimal.ZERO) >= threshold }
                    .maxByOrNull { it.netProfitPercent?.toBigDecimalOrNull() ?: BigDecimal.ZERO }
''',
    '''                scansCompleted += 1
                val candidate = result.opportunities
                    .filter { it.positiveNet && it.profitability == "ESTIMATED_NET_PROFIT" &&
                        (it.netProfitPercent?.toBigDecimalOrNull() ?: BigDecimal.ZERO) >= threshold &&
                        (it.netProfitUsd?.toBigDecimalOrNull() ?: BigDecimal.ZERO) >= thresholdUsd }
                    .maxByOrNull { it.netProfitUsd?.toBigDecimalOrNull() ?: BigDecimal.ZERO }
                if (candidate != null) positiveCandidates += 1
''',
    "filter by percent AND USD net profit")

screen = replace_once(screen,
    '''                OutlinedTextField(
                    value = minimumNet,
                    onValueChange = { minimumNet = it.filter { c -> c.isDigit() || c == '.' }.take(12) },
                    modifier = Modifier.fillMaxWidth(), singleLine = true,
                    label = { Text("حداقل سود خالص تخمینی برای اعلان (%)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal)
                )
''',
    '''                OutlinedTextField(
                    value = minimumNet,
                    onValueChange = { minimumNet = it.filter { c -> c.isDigit() || c == '.' }.take(12) },
                    modifier = Modifier.fillMaxWidth(), singleLine = true,
                    label = { Text("حداقل سود خالص تخمینی برای اعلان (%)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal)
                )
                OutlinedTextField(
                    value = minimumNetUsd,
                    onValueChange = { minimumNetUsd = it.filter { c -> c.isDigit() || c == '.' }.take(12) },
                    modifier = Modifier.fillMaxWidth(), singleLine = true,
                    label = { Text("حداقل سود خالص تخمینی (USD)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal)
                )
                Text(
                    "اسکن‌های تکمیل‌شده: $scansCompleted  ·  نامزدهای بالای هر دو آستانه: $positiveCandidates",
                    color = BotMuted, fontSize = 10.sp
                )
''',
    "USD threshold input and counters")

screen = replace_once(screen,
    '''        if (!accessReady) Button(onClick = onSettings, modifier = Modifier.fillMaxWidth()) { Text("تنظیمات و فعال‌سازی") }
''',
    '''        Card(colors = CardDefaults.cardColors(containerColor = BotPanel), border = BorderStroke(1.dp, Color(0xFF25485A))) {
            Column(Modifier.fillMaxWidth().padding(13.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                Text("استراتژی‌ها و وضعیت اتصال", color = BotMint, fontWeight = FontWeight.Bold)
                Text("Cross-DEX · مقایسهٔ دو DEX/استخر که API در پاسخ واقعی برمی‌گرداند", color = BotText, fontSize = 10.sp)
                Text("Fee-tier · فقط وقتی DEX یکسان و کارمزد دو مسیر متفاوت باشد", color = BotText, fontSize = 10.sp)
                Text("Triangular · غیرفعال؛ API فعلی سه Quote متوالی ارائه نمی‌کند", color = BotWarn, fontSize = 10.sp)
                Text("New-pool radar · غیرفعال؛ ایندکسر رویداد و کنترل Honeypot متصل نیست", color = BotWarn, fontSize = 10.sp)
                Text("Backtest / replay · در سرویس ابری از Quoteهای ذخیره‌شده انجام می‌شود؛ P/L واقعی معامله نیست", color = BotMuted, fontSize = 10.sp)
            }
        }
        if (!accessReady) Button(onClick = onSettings, modifier = Modifier.fillMaxWidth()) { Text("تنظیمات و فعال‌سازی") }
''',
    "strategy status disclosure")

SCREEN.write_text(screen)
gradle = GRADLE.read_text()
gradle, code_count = re.subn(r"versionCode\s*=\s*30", "versionCode = 32", gradle, count=1)
gradle, name_count = re.subn(r'versionName\s*=\s*"1\.10\.1"', 'versionName = "1.11.1"', gradle, count=1)
if code_count != 1 or name_count != 1:
    raise SystemExit("Android source must be version 1.10.1/code 30 before 1.11.1 upgrade")
GRADLE.write_text(gradle)

assert 'minimumNetUsd' in screen
assert 'netProfitUsd?.toBigDecimalOrNull()' in screen
assert 'Triangular · غیرفعال' in screen
assert 'New-pool radar · غیرفعال' in screen
assert 'versionCode = 32' in gradle and 'versionName = "1.11.1"' in gradle
print("ANDROID_SMARTBOT_PRO_PLUS_OK: USD+percent filters, counters, strategy disclosure, v1.11.1/code31")
