from pathlib import Path

MAIN = Path("project/android/app/src/main/java/io/bullx/console/MainActivity.kt")
source = MAIN.read_text(encoding="utf-8")
start = source.index("@Composable\nprivate fun SettingsScreen(")
end = source.index("\n}\n\n@Composable", start)
section = source[start:end]

settings_marker = '        SectionTitle("تنظیمات BULLX"'
if section.count(settings_marker) != 1:
    raise SystemExit("Settings header marker must exist exactly once")
section = section.replace(settings_marker, "        if (codeLength < 24) {\n" + settings_marker, 1)

support_title = 'Text("۳. پشتیبانی و ارتباط"'
if section.count(support_title) != 1:
    raise SystemExit("Support card marker must exist exactly once")
support_at = section.index(support_title)
support_card_start = section.rfind("        Card(", 0, support_at)
if support_card_start < 0:
    raise SystemExit("Support card start not found")
section = section[:support_card_start] + "        }\n\n" + section[support_card_start:]
section = section.replace('Text("۳. پشتیبانی و ارتباط",', 'Text("پشتیبانی BULLX",', 1)

website_button = '''                OutlinedButton(onClick = onOpenWebsite, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Filled.Language, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("باز کردن وب‌سایت BULLX")
                }
'''
if section.count(website_button) != 1:
    raise SystemExit("Support website button block must exist exactly once")
section = section.replace(website_button, "", 1)

info_marker = '        InfoBanner(\n            "کد فقط پس از پاسخ معتبر سرور'
if section.count(info_marker) != 1:
    raise SystemExit("Settings informational notice block not found")
info_at = section.index(info_marker)
body_close = section.rfind("\n    }\n}", info_at)
if body_close < 0:
    raise SystemExit("Settings composable closing boundary not found")
section = section[:info_at] + "        if (codeLength < 24) {\n" + section[info_at:body_close] + "\n        }" + section[body_close:]

purchase_old = 'Uri.parse(serverUrl.removeSuffix("/") + "/buy")'
purchase_new = 'Uri.parse(serverUrl.removeSuffix("/") + "/buy").buildUpon().appendQueryParameter("deviceId", deviceId).build()'
if source.count(purchase_old) != 1:
    raise SystemExit("Purchase URL expression must exist exactly once")
source = source.replace(purchase_old, purchase_new, 1)
source = source[:start] + section + source[end:]
MAIN.write_text(source, encoding="utf-8")

# Fail closed if a later change accidentally exposes settings after activation.
check = MAIN.read_text(encoding="utf-8")
assert 'if (codeLength < 24) {' in check[check.index("private fun SettingsScreen("):]
assert 'Text("پشتیبانی BULLX"' in check
assert 'appendQueryParameter("deviceId", deviceId)' in check
assert 'Text("خرید مجوز و دریافت کد · ۱۰۰ USDT"' in check
print("BULLX_ACTIVATION_SUPPORT_ONLY_AND_DEVICE_BOUND_PURCHASE_OK")
