#!/usr/bin/env python3
"""Remove arbitrary profit thresholds and force a continuous all-configured-market scan."""
from pathlib import Path

ROOT = Path("project/android")
APP = ROOT / "app/src/main/java/io/bullx/console"

def replace_once(path: Path, old: str, new: str, description: str) -> None:
    source = path.read_text(encoding="utf-8")
    count = source.count(old)
    if count != 1:
        raise SystemExit(f"Expected exactly one occurrence for {description}; found {count} in {path}")
    path.write_text(source.replace(old, new, 1), encoding="utf-8")
    print("PATCH_OK", description)

screen = APP / "SmartBotScreen.kt"
service = APP / "SmartBotMonitorService.kt"

replace_once(screen, "import androidx.compose.foundation.text.KeyboardOptions\n", "", "remove profit-threshold keyboard import")
replace_once(screen, "import androidx.compose.ui.text.input.KeyboardType\n", "", "remove profit-threshold keyboard type import")
replace_once(screen, '''    var allChains by remember { mutableStateOf(true) }
    var selected by remember { mutableStateOf(options.firstOrNull()?.id.orEmpty()) }
    var chainMenuExpanded by remember { mutableStateOf(false) }
    var minimumNet by remember { mutableStateOf("0.30") }
    var minimumNetUsd by remember { mutableStateOf("0.50") }
''', "", "remove manual chain selector and profit threshold state")
replace_once(screen, '''    LaunchedEffect(options) {
        if (options.isNotEmpty() && options.none { it.id == selected }) selected = options.first().id
    }
''', "", "remove single-chain selection effect")
replace_once(
    screen,
    'Text("اسکن جفت‌ارزها و اندازه‌های پیکربندی‌شده در شبکه‌های EVM؛ اعلان فقط بر اساس سود خالص تخمینی و آستانه‌های انتخابی.", color = BotMuted, fontSize = 10.sp, lineHeight = 16.sp)',
    'Text("پایش پیوستهٔ تمام شبکه‌های قابل اسکن، همهٔ جفت‌دارایی‌ها در هر دو جهت و تمام اندازه‌های مجاز؛ بدون حداقل سود ثابت. ارزیابی سود فقط وقتی معتبر است که هزینه‌های لازم قابل محاسبه باشند.", color = BotMuted, fontSize = 10.sp, lineHeight = 16.sp)',
    "describe complete autonomous scan cycle",
)
replace_once(
    screen,
    '''                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = allChains, onCheckedChange = { allChains = it }, enabled = !running)
                    Text("چرخش بین تمام شبکه‌های اسکن", color = BotText, fontSize = 12.sp)
                }
                Box {
                    OutlinedButton(onClick = { chainMenuExpanded = true }, enabled = !running && !allChains && options.isNotEmpty(), modifier = Modifier.fillMaxWidth()) {
                        Text(options.firstOrNull { it.id == selected }?.label ?: "انتخاب شبکه")
                    }
                    DropdownMenu(expanded = chainMenuExpanded, onDismissRequest = { chainMenuExpanded = false }) {
                        options.forEach { option ->
                            DropdownMenuItem(
                                text = { Text(option.label) },
                                onClick = { selected = option.id; chainMenuExpanded = false }
                            )
                        }
                    }
                }
''',
    '''                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = true, onCheckedChange = {}, enabled = false)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text("پایش اجباری تمام شبکه‌های قابل اسکن", color = BotText, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        Text("همهٔ جفت‌ها، هر دو جهت، تمام اندازه‌های مجاز و DEXهای تعریف‌شده", color = BotMuted, fontSize = 9.sp)
                    }
                }
                Surface(color = Color(0xFF17283A), shape = RoundedCornerShape(12.dp)) {
                    Text(
                        "شبکه‌های دارای قیمت‌گیری چند DEX و مدل هزینهٔ معتبر وارد چرخهٔ سودسنجی می‌شوند؛ شبکه‌های صرفاً Health/Quote-only تا تکمیل adapter اختصاصی، سود قابل‌اجرا اعلام نمی‌کنند.",
                        color = BotMuted, fontSize = 9.sp, lineHeight = 14.sp, modifier = Modifier.padding(11.dp)
                    )
                }
''',
    "force all configured chains and explain adapter coverage",
)
replace_once(
    screen,
    '''                OutlinedTextField(
                    value = minimumNet,
                    onValueChange = { minimumNet = it.filter { c -> c.isDigit() || c == '.' }.take(12) },
                    modifier = Modifier.fillMaxWidth(), singleLine = true, enabled = !running,
                    label = { Text("حداقل سود خالص تخمینی برای اعلان (%)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal)
                )
                OutlinedTextField(
                    value = minimumNetUsd,
                    onValueChange = { minimumNetUsd = it.filter { c -> c.isDigit() || c == '.' }.take(12) },
                    modifier = Modifier.fillMaxWidth(), singleLine = true, enabled = !running,
                    label = { Text("حداقل سود خالص تخمینی (USD)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal)
                )
''',
    "",
    "remove both minimum-profit fields",
)
replace_once(
    screen,
    '                                val selectedChain = selected.ifBlank { options.firstOrNull()?.id.orEmpty() }\n',
    "",
    "remove stale single-chain variable",
)
replace_once(screen, "SmartBotMonitorService.start(context, minimumNet, minimumNetUsd, allChains, selectedChain)", "SmartBotMonitorService.start(context)", "start unconditional full-cycle hunter")
replace_once(screen, 'status = "درخواست راه‌اندازی سرویس پایش پس‌زمینه ارسال شد…"', 'status = "درخواست راه‌اندازی چرخهٔ کامل پایش همهٔ شبکه‌ها ارسال شد…"', "update start status")

replace_once(service, "fun start(context: Context, minPercent: String, minUsd: String, allChains: Boolean, selectedChain: String) {", "fun start(context: Context) {", "simplify service start API")
replace_once(
    service,
    '''                putExtra("minPercent", minPercent)
                putExtra("minUsd", minUsd)
                putExtra("allChains", allChains)
                putExtra("selectedChain", selectedChain)
''',
    "",
    "remove stored threshold and chain selection extras",
)
replace_once(
    service,
    '''                .putString("minPercent", intent.getStringExtra("minPercent") ?: "0.30")
                .putString("minUsd", intent.getStringExtra("minUsd") ?: "0.50")
                .putBoolean("allChains", intent.getBooleanExtra("allChains", true))
                .putString("selectedChain", intent.getStringExtra("selectedChain") ?: "")
''',
    "",
    "remove legacy profit threshold preferences",
)
replace_once(
    service,
    '''    private fun buildTasks(options: List<ScanChainOption>, allChains: Boolean, selectedChain: String): List<Task> {
        val selected = if (allChains) options else options.filter { it.id == selectedChain }
        val output = mutableListOf<Task>()
        for (chain in selected) {
            for (i in 0 until chain.tokens.size) {
                for (j in i + 1 until chain.tokens.size) {
                    val a = chain.tokens[i]
                    val b = chain.tokens[j]
                    a.amounts.forEach { output += Task(chain, a.symbol, b.symbol, it) }
                    b.amounts.forEach { output += Task(chain, b.symbol, a.symbol, it) }
                }
            }
        }
        return output
    }
''',
    '''    private fun buildTasks(options: List<ScanChainOption>): List<Task> {
        val output = mutableListOf<Task>()
        for (chain in options) {
            for (i in 0 until chain.tokens.size) {
                for (j in i + 1 until chain.tokens.size) {
                    val a = chain.tokens[i]
                    val b = chain.tokens[j]
                    a.amounts.forEach { output += Task(chain, a.symbol, b.symbol, it) }
                    b.amounts.forEach { output += Task(chain, b.symbol, a.symbol, it) }
                }
            }
        }
        return output.distinctBy { it.chain.id + "|" + it.tokenIn + "|" + it.tokenOut + "|" + it.amount }
    }
''',
    "build complete deduplicated market-position queue",
)
replace_once(
    service,
    '''                val allChains = prefs.getBoolean("allChains", true)
                val selectedChain = prefs.getString("selectedChain", "").orEmpty()
                val tasks = buildTasks(options, allChains, selectedChain)
''',
    '''                val tasks = buildTasks(options)
''',
    "always scan every configured network",
)
replace_once(
    service,
    '''                    val minPercent = prefs.getString("minPercent", "0.30")?.toBigDecimalOrNull() ?: BigDecimal("0.30")
                    val minUsd = prefs.getString("minUsd", "0.50")?.toBigDecimalOrNull() ?: BigDecimal("0.50")
                    val candidate = result.opportunities
                        .filter { it.positiveNet && it.profitability == "ESTIMATED_NET_PROFIT" &&
                            (it.netProfitPercent?.toBigDecimalOrNull() ?: BigDecimal.ZERO) >= minPercent &&
                            (it.netProfitUsd?.toBigDecimalOrNull() ?: BigDecimal.ZERO) >= minUsd }
                        .maxByOrNull { it.netProfitUsd?.toBigDecimalOrNull() ?: BigDecimal.ZERO }
''',
    '''                    val candidate = result.opportunities
                        .filter { it.positiveNet && it.profitability == "ESTIMATED_NET_PROFIT" }
                        .maxByOrNull { it.netProfitUsd?.toBigDecimalOrNull() ?: BigDecimal.ZERO }
''',
    "remove arbitrary threshold filters; keep verified positive-net evaluation",
)
old_no_candidate = (
    '                    if (candidate == null) {\n'
    '                        publish("اسکن ' + chr(36) + '{task.chain.label} کامل شد؛ نامزد واجد هر دو آستانه پیدا نشد.", scans, positives)\n'
    '                    } else {\n'
)
new_no_candidate = '''                    if (candidate == null) {
                        val nonEvaluable = result.opportunities.count { it.profitability == "NOT_EVALUABLE" }
                        val noCandidateStatus = if (nonEvaluable > 0) {
                            "بعضی مسیرها به‌دلیل نبود دادهٔ هزینه قابل قضاوت سود نیستند."
                        } else {
                            "در این مسیر سود خالص تخمینی مثبت تأیید نشد."
                        }
                        publish(noCandidateStatus, scans, positives)
                    } else {
'''
replace_once(service, old_no_candidate, new_no_candidate, "report non-evaluable markets without inventing profit")

gradle = ROOT / "app/build.gradle.kts"
replace_once(gradle, "versionCode = 39", "versionCode = 40", "bump Android versionCode")
replace_once(gradle, 'versionName = "1.14.0"', 'versionName = "1.15.0"', "bump Android versionName")

for path in (screen, service):
    source = path.read_text(encoding="utf-8")
    for forbidden in ("minPercent", "minUsd", "حداقل سود خالص تخمینی"):
        if forbidden in source:
            raise SystemExit(f"Forbidden legacy threshold remains: {forbidden} in {path}")
if "buildTasks(options)" not in service.read_text(encoding="utf-8"):
    raise SystemExit("Full-network task queue verification failed")
print("BULLX_AUTONOMOUS_HUNTER_1_15_0_PATCH_OK")
