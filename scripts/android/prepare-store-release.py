#!/usr/bin/env python3
"""Prepare the audited Flash Loan Android source tree for store builds."""

from pathlib import Path
import base64
import os
import re
import xml.etree.ElementTree as ET

ROOT = Path("project/android")
ANDROID_NS = "{http://schemas.android.com/apk/res/android}"


def replace_once(text: str, old: str, new: str, label: str) -> str:
    if old not in text:
        raise SystemExit(f"Required source marker missing: {label}")
    return text.replace(old, new, 1)


def prepare_source() -> None:
    gradle_file = ROOT / "app/build.gradle.kts"
    gradle = gradle_file.read_text()
    if 'versionName = "2.0.0"' not in gradle or "versionCode = 23" not in gradle:
        raise SystemExit("Unexpected Android source baseline; expected 2.0.0 / versionCode 23")
    gradle = gradle.replace("versionCode = 23", "versionCode = 26", 1)
    gradle = gradle.replace('versionName = "2.0.0"', 'versionName = "2.1.2"', 1)
    app_id_marker = '        applicationId = "io.bullx.console"'
    if app_id_marker not in gradle:
        raise SystemExit("Android application ID marker missing")
    gradle = gradle.replace(
        app_id_marker,
        '        buildConfigField("String", "EXPECTED_SIGNING_CERT_SHA256", "\\"49ee5a86b1da67aee1846237cc906141870b8245c93d574cded0a34b73abb8ca\\"")\n' + app_id_marker,
        1,
    )
    gradle = replace_once(
        gradle,
        '''        getByName("release") {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = false
        }''',
        '''        getByName("release") {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }''',
        "release bytecode obfuscation and resource shrinking",
    )
    (ROOT / "app/proguard-rules.pro").write_text(
        "# Minimal keep-attributes only; app classes remain eligible for R8 obfuscation and shrinking.\n"
        "-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod\n"
        "-renamesourcefileattribute SourceFile\n"
    )
    if "targetSdk = 36" not in gradle:
        raise SystemExit("targetSdk must remain API 36 or newer")
    flavors = """    flavorDimensions += "distribution"
    productFlavors {
        create("googlePlay") {
            dimension = "distribution"
            buildConfigField("boolean", "ENABLE_WALLET_TRADING", "false")
        }
        create("alternativeStores") {
            dimension = "distribution"
            buildConfigField("boolean", "ENABLE_WALLET_TRADING", "false")
        }
    }

"""
    gradle = replace_once(gradle, "    signingConfigs {\n", flavors + "    signingConfigs {\n", "store distribution flavors")
    gradle_file.write_text(gradle)

    manifest_file = ROOT / "app/src/main/AndroidManifest.xml"
    manifest_text = manifest_file.read_text()
    manifest_text = manifest_text.replace(
        'android:icon="@drawable/bullx_icon"', 'android:icon="@mipmap/ic_launcher"'
    )
    manifest_text = manifest_text.replace(
        'android:roundIcon="@drawable/bullx_icon"', 'android:roundIcon="@mipmap/ic_launcher_round"'
    )
    manifest_text = manifest_text.replace("@style/Theme.Bullx", "@style/Theme.FlashLoan")
    manifest_file.write_text(manifest_text)

    # Both variants are read-only; remove WalletConnect deep links from both.
    read_only_manifest = """<manifest xmlns:android="http://schemas.android.com/apk/res/android"
        xmlns:tools="http://schemas.android.com/tools">
        <application>
            <activity android:name=".MainActivity" android:exported="true">
                <intent-filter tools:node="remove">
                    <action android:name="android.intent.action.VIEW" />
                    <category android:name="android.intent.category.DEFAULT" />
                    <category android:name="android.intent.category.BROWSABLE" />
                    <data android:scheme="bullx" android:host="wc" />
                </intent-filter>
            </activity>
        </application>
    </manifest>
    """
    for flavor in ("googlePlay", "alternativeStores"):
        overlay = ROOT / f"app/src/{flavor}/AndroidManifest.xml"
        overlay.parent.mkdir(parents=True, exist_ok=True)
        overlay.write_text(read_only_manifest)

    manifest_xml = ET.parse(manifest_file).getroot()
    app = manifest_xml.find("application")
    if app is None:
        raise SystemExit("Android application node is missing")
    if app.get(ANDROID_NS + "allowBackup") != "false":
        raise SystemExit("allowBackup must remain false")
    if app.get(ANDROID_NS + "usesCleartextTraffic") != "false":
        raise SystemExit("cleartext traffic must remain disabled")
    permissions = {p.get(ANDROID_NS + "name") for p in manifest_xml.findall("uses-permission")}
    allowed = {"android.permission.INTERNET", "android.permission.ACCESS_NETWORK_STATE"}
    if permissions != allowed:
        raise SystemExit("Unexpected manifest permissions: " + repr(sorted(permissions)))

    styles_file = ROOT / "app/src/main/res/values/styles.xml"
    styles = styles_file.read_text()
    styles = styles.replace('name="Theme.Bullx"', 'name="Theme.FlashLoan"')
    if 'name="Theme.FlashLoan"' not in styles:
        raise SystemExit("Flash Loan Android theme missing")
    styles_file.write_text(styles)

    res = ROOT / "app/src/main/res"
    foreground = """<vector xmlns:android="http://schemas.android.com/apk/res/android"
        android:width="108dp" android:height="108dp"
        android:viewportWidth="108" android:viewportHeight="108">
        <path android:fillColor="#00000000" android:strokeColor="#159BDA"
            android:strokeWidth="6" android:strokeLineCap="round"
            android:pathData="M16,42 C20,20 39,18 55,30 L91,58 C104,68 93,89 77,84 C72,82 67,78 62,74 L20,44 C11,37 12,28 20,22 C28,16 40,18 55,30" />
        <path android:fillColor="#00000000" android:strokeColor="#31E8DE"
            android:strokeWidth="5" android:strokeLineCap="round"
            android:pathData="M92,42 C88,20 69,18 53,30 L17,58 C4,68 15,89 31,84 C36,82 41,78 46,74 L88,44 C97,37 96,28 88,22 C80,16 68,18 53,30" />
        <path android:fillColor="#BFFF4C" android:pathData="M59,8 L34,54 L52,54 L44,99 L76,44 L57,44 L68,8 Z" />
    </vector>
    """
    (res / "drawable").mkdir(parents=True, exist_ok=True)
    (res / "drawable/flash_loan_foreground.xml").write_text(foreground)
    (res / "values/colors.xml").write_text(
        '<resources><color name="flash_loan_icon_background">#071321</color></resources>\n'
    )
    adaptive = """<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
        <background android:drawable="@color/flash_loan_icon_background" />
        <foreground android:drawable="@drawable/flash_loan_foreground" />
    </adaptive-icon>
    """
    mipmap = res / "mipmap-anydpi-v26"
    mipmap.mkdir(parents=True, exist_ok=True)
    (mipmap / "ic_launcher.xml").write_text(adaptive)
    (mipmap / "ic_launcher_round.xml").write_text(adaptive)

    app_file = ROOT / "app/src/main/java/io/bullx/console/BullxApplication.kt"
    app_code = app_file.read_text()
    app_code = replace_once(app_code, 'name = "BULLX Ultimate"', 'name = "Flash Loan"', "Reown app name")
    app_code = replace_once(app_code, "object WalletRuntime { val isInitialized = mutableStateOf(false) }", "object WalletRuntime { val isInitialized = mutableStateOf(false); val isTrusted = mutableStateOf(false) }", "wallet integrity state")
    app_code = replace_once(
        app_code,
        "        WalletRuntime.isInitialized.value = false\n        val projectId = BuildConfig.REOWN_PROJECT_ID.trim()",
        "        WalletRuntime.isInitialized.value = false\n        WalletRuntime.isTrusted.value = AppIntegrity.verify(this)\n        if (!WalletRuntime.isTrusted.value) {\n            Log.e(\"Flash Loan\", \"Signing certificate mismatch; WalletConnect disabled.\")\n            return\n        }\n        if (!BuildConfig.ENABLE_WALLET_TRADING) return\n        val projectId = BuildConfig.REOWN_PROJECT_ID.trim()",
        "wallet runtime signature verification",
    )
    app_code = app_code.replace(
        'description = "Multi-chain DEX execution console"',
        'description = "Read-only multi-chain DeFi market insights and flash-loan capacity monitor"',
        1,
    )
    app_code = app_code.replace('Log.w("BULLX",', 'Log.w("Flash Loan",')
    app_code = app_code.replace('Log.e("BULLX",', 'Log.e("Flash Loan",')
    app_file.write_text(app_code)

    integrity_file = ROOT / "app/src/main/java/io/bullx/console/AppIntegrity.kt"
    integrity_file.write_text("""package io.bullx.console

import android.content.Context
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.os.Build
import java.security.MessageDigest

/** Best-effort signature pinning: deters re-signed/tampered builds, not a hard DRM boundary. */
internal object AppIntegrity {
    fun verify(context: Context): Boolean {
        return try {
            val expected = BuildConfig.EXPECTED_SIGNING_CERT_SHA256.lowercase()
            if (!expected.matches(Regex("^[a-f0-9]{64}$"))) {
                false
            } else {
                signatures(context).any { signature ->
                    val digest = MessageDigest.getInstance("SHA-256").digest(signature.toByteArray())
                    val actual = digest.joinToString("") { byte -> (byte.toInt() and 0xff).toString(16).padStart(2, '0') }
                    MessageDigest.isEqual(actual.toByteArray(Charsets.US_ASCII), expected.toByteArray(Charsets.US_ASCII))
                }
            }
        } catch (_: Exception) {
            false
        }
    }

    @Suppress("DEPRECATION")
    private fun signatures(context: Context): Array<Signature> {
        val manager = context.packageManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val info = manager.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
            info.signingInfo?.apkContentsSigners ?: emptyArray()
        } else {
            val info = manager.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES)
            info.signatures ?: emptyArray()
        }
    }
}
""")


    live_file = ROOT / "app/src/main/java/io/bullx/console/LiveTradingScreen.kt"
    if not live_file.exists():
        raise SystemExit("Expected legacy LiveTradingScreen source is missing")
    live_file.unlink()

    main_file = ROOT / "app/src/main/java/io/bullx/console/MainActivity.kt"
    main = main_file.read_text()

    main = replace_once(
        main,
        "        if (!WalletRuntime.isInitialized.value) return",
        "        if (!BuildConfig.ENABLE_WALLET_TRADING || !WalletRuntime.isTrusted.value || !WalletRuntime.isInitialized.value) return",
        "WalletConnect deep-link guard",
    )

    # Remove the Transactions/LIVE page completely from enum, navigation and route.
    main = replace_once(main, 'LIVE("معاملات"), ', "", "Transactions page enum")
    main = replace_once(
        main,
        "                    listOf(Page.HOME, Page.FINANCE, Page.LIVE, Page.SCAN, Page.AI, Page.SETTINGS).forEach { item ->",
        "                    listOf(Page.HOME, Page.FINANCE, Page.SCAN, Page.AI, Page.SETTINGS).forEach { item ->",
        "navigation list without Transactions",
    )
    main = replace_once(
        main,
        "                            Page.LIVE -> Icons.Filled.Bolt\n",
        "",
        "Transactions navigation icon",
    )
    live_route = re.search(r"(?m)^(\s*)Page\.LIVE ->.*?(?=^\1Page\.|\Z)", main, flags=re.S)
    if live_route is None:
        raise SystemExit("Could not locate the full Transactions page route")
    main = main[:live_route.start()] + main[live_route.end():]
    main = replace_once(
        main,
        "                        onOpenWebsite = {\n                            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(pagesUrl))) }\n                        },\n                        onGo = { page = it }",
        "                        onOpenWebsite = {\n                            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(pagesUrl))) }\n                        },\n                        showExternalWebsite = true,\n                        onGo = { page = it }",
        "home website shortcut gate",
    )
    main = replace_once(
        main,
        """                        onOpenWebsite = {
                            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(pagesUrl))) }
                        },
              onOpenPurchase = {
                  runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(serverUrl.removeSuffix("/") + "/buy"))) }
              }
                    )""",
        """                        onOpenWebsite = {
                            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(pagesUrl))) }
                        },
                        showWebsiteLink = true,
              onOpenPurchase = {
                  runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(serverUrl.removeSuffix("/") + "/buy"))) }
              }
                    )""",
        "settings website link gate",
    )
    main = main.replace(
        'Text("LIVE", color = Mint, fontWeight = FontWeight.Black, fontSize = 10.sp, modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp))',
        'Text(if (BuildConfig.ENABLE_WALLET_TRADING) "LIVE" else "READ ONLY", color = Mint, fontWeight = FontWeight.Black, fontSize = 10.sp, modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp))',
        1,
    )
    main = main.replace(
        'CapabilityRow("WalletConnect", "فقط با تنظیم Reown", Warn)',
        'CapabilityRow("WalletConnect", "در این نسخه غیرفعال", TextMuted)',
        1,
    )
    main = main.replace(
        "Page.LIVE -> if (WalletRuntime.isInitialized.value)",
        "Page.LIVE -> if (BuildConfig.ENABLE_WALLET_TRADING && WalletRuntime.isTrusted.value && WalletRuntime.isInitialized.value)",
        1,
    )
    main = main.replace(
        'SectionTitle("اتصال کیف پول در دسترس نیست", "بخش‌های اصلی برنامه بدون WalletConnect فعال می‌مانند.")',
        'SectionTitle("نسخهٔ فقط‌خواندنی", "اتصال کیف پول و درخواست تراکنش در این نسخه غیرفعال است.")',
        1,
    )
    main = main.replace(
        'InfoBanner("برای اتصال کیف پول، Secret معتبر REOWN_PROJECT_ID لازم است. نبود این مقدار نباید باعث بسته‌شدن برنامه شود.", Warn)',
        'InfoBanner("نسخه Google Play فقط ابزارهای تحلیل و داده‌های خواندنی را ارائه می‌کند؛ اتصال کیف پول و ارسال درخواست امضا در این نسخه فعال نیست.", Warn)',
        1,
    )

    home_sig = """    onRefresh: () -> Unit,
    onOpenWebsite: () -> Unit,
    onGo: (Page) -> Unit"""
    main = replace_once(
        main,
        home_sig,
        """    onRefresh: () -> Unit,
    onOpenWebsite: () -> Unit,
    showExternalWebsite: Boolean,
    onGo: (Page) -> Unit""",
        "HomeScreen signature",
    )
    quick_link = '''        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                QuickAction("گزارش‌ها", if (report != null) "${report.opportunityCount} مسیر" else "ورود گزارش JSON", Icons.Filled.UploadFile, Modifier.weight(1f)) { onGo(Page.REPORTS) }
                QuickAction("Markets + DEX", "بازار و توکن‌ها", Icons.Filled.Language, Modifier.weight(1f), onOpenWebsite)
            }
        }
'''
    quick_link_new = '''        item {
            if (showExternalWebsite) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    QuickAction("گزارش‌ها", if (report != null) "${report.opportunityCount} مسیر" else "ورود گزارش JSON", Icons.Filled.UploadFile, Modifier.weight(1f)) { onGo(Page.REPORTS) }
                    QuickAction("Markets + DEX", "بازار و توکن‌ها", Icons.Filled.Language, Modifier.weight(1f), onOpenWebsite)
                }
            } else {
                QuickAction("گزارش‌ها", if (report != null) "${report.opportunityCount} مسیر" else "ورود گزارش JSON", Icons.Filled.UploadFile, Modifier.fillMaxWidth()) { onGo(Page.REPORTS) }
            }
        }
'''
    main = replace_once(main, quick_link, quick_link_new, "HomeScreen external website tile")
    settings_sig = """    onClearCode: () -> Unit,
    onOpenWebsite: () -> Unit,
    onOpenPurchase: () -> Unit
) {"""
    main = replace_once(
        main,
        settings_sig,
        """    onClearCode: () -> Unit,
    onOpenWebsite: () -> Unit,
    showWebsiteLink: Boolean,
    onOpenPurchase: () -> Unit
) {""",
        "SettingsScreen signature",
    )
    website_button = '''                TextButton(onClick = onOpenWebsite, modifier = Modifier.align(Alignment.CenterHorizontally)) {
                    Icon(Icons.Filled.Language, contentDescription = null)
                    Spacer(Modifier.width(5.dp))
                    Text("باز کردن وب‌سایت")
                }
'''
    telegram_button = '''                TextButton(
                    onClick = {
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://t.me/TelTel"))) }
                    },
                    modifier = Modifier.align(Alignment.CenterHorizontally)
                ) {
                    Text("پشتیبانی تلگرام · @TelTel")
                }
'''
    main = replace_once(
        main,
        website_button,
        "                if (showWebsiteLink) {\n" + website_button + telegram_button + "                }\n",
        "SettingsScreen website and Telegram support buttons",
    )
    for old, new in (
        ("دریافت دادهٔ Finance ابتدا", "دریافت دادهٔ وام آنی ابتدا"),
        ("دریافت دادهٔ Finance ناموفق بود", "دریافت دادهٔ وام آنی ناموفق بود"),
        ("برای استفاده از اسکن و Finance", "برای استفاده از اسکن و وام آنی"),
        ("Markets و Finance (Pages)", "Markets و وام آنی (Pages)"),
        ("Pages مسیرهای Markets، DEX و Finance را", "Pages مسیرهای Markets، DEX و وام آنی را"),
    ):
        main = main.replace(old, new)

    marker = '                Text("کد در Android Keystore با AES/GCM رمزنگاری می‌شود و به‌صورت متن ساده ذخیره نمی‌شود.", color = TextMuted, fontSize = 10.sp)\n'
    # Google Play consumption-only variant: no in-app external checkout or USDT purchase link.
    main, purchase_call_count = re.subn(
        r",\s*onOpenPurchase\s*=\s*\{.*?\n\s*\}",
        "",
        main,
        count=1,
        flags=re.S,
    )
    if purchase_call_count != 1:
        raise SystemExit("External license-purchase callback was not found or was ambiguous")
    main = main.replace(
        "    showWebsiteLink: Boolean,\n    onOpenPurchase: () -> Unit",
        "    showWebsiteLink: Boolean",
        1,
    )
    main, purchase_button_count = re.subn(
        r"\n\s*OutlinedButton\(onClick = onOpenPurchase,.*?\n\s*\}",
        "",
        main,
        count=1,
        flags=re.S,
    )
    if purchase_button_count != 1:
        raise SystemExit("External purchase button was not found or was ambiguous")
    main = replace_once(main, marker, marker + """                Text("کد دسترسی را فقط برای API مورداعتماد خود وارد کنید؛ کد به دامنهٔ API تنظیم‌شده ارسال می‌شود.", color = Warn, fontSize = 10.sp)
                Text("در این نسخه خرید درون‌برنامه‌ای یا پیوند پرداخت خارجی ارائه نمی‌شود؛ کد دسترسی باید از قبل تهیه شده باشد.", color = TextMuted, fontSize = 10.sp)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.Center
                ) {
                    TextButton(onClick = {
                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://github.com/Dumanboy/BULLX-ULTIMATE/blob/main/legal/PRIVACY-POLICY.md")))
                    }) { Text("حریم خصوصی") }
                    TextButton(onClick = {
                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://github.com/Dumanboy/BULLX-ULTIMATE/blob/main/legal/TERMS-OF-USE.md")))
                    }) { Text("شرایط استفاده") }
                }
""", "Settings privacy links")

    settings_start = main.find("private fun SettingsScreen(")
    settings_body = main.find(") {\n    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {", settings_start)
    if settings_start < 0 or settings_body < 0:
        raise SystemExit("SettingsScreen body marker missing")
    main = main[:settings_body] + main[settings_body:].replace(
        ") {\n    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {",
        ") {\n    val context = LocalContext.current\n    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {",
        1,
    )
    if "import androidx.compose.ui.platform.LocalContext" not in main:
        main = main.replace(
            "import androidx.compose.ui.Alignment",
            "import androidx.compose.ui.Alignment\nimport androidx.compose.ui.platform.LocalContext",
            1,
        )
    main_file.write_text(main)

    remaining_live_refs = []
    for source in (ROOT / "app/src/main/java").rglob("*.kt"):
        source_text = source.read_text(encoding="utf-8")
        if "Page.LIVE" in source_text or "LiveTradingScreen" in source_text or 'LIVE("معاملات")' in source_text:
            remaining_live_refs.append(str(source.relative_to(ROOT)))
    if remaining_live_refs:
        raise SystemExit("Transactions UI references remain: " + ", ".join(remaining_live_refs))

    readme_file = ROOT / "README-FA.md"
    readme = readme_file.read_text()
    readme = readme.replace("نسخه 2.0.0", "نسخه 2.1.2")
    readme = readme.replace("صفحه معاملات", "صفحه معاملات حذف شده است؛ پشتیبانی از طریق تلگرام @TelTel")
    readme = readme.replace("پشتیبانی: GitHub", "پشتیبانی: تلگرام @TelTel")
    readme = readme.replace("Gradle 9.9.4", "Gradle 9.8.1")
    readme = readme.replace("Android Gradle Plugin 9.6.0", "Android Gradle Plugin 9.4.1")
    readme = readme.replace(
        "در GitHub به **Actions → Build Flash Loan Android APK** بروید و Artifact نسخه 2.0.0 را دریافت کنید.",
        "در GitHub به **Actions → Prepare Flash Loan multi-store release** بروید. در صورت تنظیم کلید انتشار، Artifact شامل APK امضاشده برای بازار/مایکت و AAB امضاشده برای گوگل‌پلی خواهد بود.",
    )
    if "BULLX_ANDROID_SIGNING_BUNDLE" not in readme:
        readme += "\n\nکلید انتشار باید در GitHub Actions Secret با نام `BULLX_ANDROID_SIGNING_BUNDLE` تنظیم شود. هیچ‌گاه فایل keystore یا رمز آن را داخل مخزن قرار ندهید.\n"
    readme_file.write_text(readme)


def prepare_signing() -> bool:
    bundle_json = os.environ.get("SIGNING_BUNDLE", "").strip()
    if not bundle_json:
        return False
    import json
    bundle = json.loads(bundle_json)
    required = ("keystoreBase64", "storePassword", "keyAlias", "keyPassword")
    missing = [key for key in required if not bundle.get(key)]
    if missing:
        raise SystemExit("Signing bundle is missing fields: " + ", ".join(missing))
    raw = base64.b64decode(bundle["keystoreBase64"], validate=True)
    if len(raw) < 1024:
        raise SystemExit("Decoded keystore is unexpectedly small")
    path = Path(os.environ["RUNNER_TEMP"]) / "flash-loan-upload-key.jks"
    path.write_bytes(raw)
    os.chmod(path, 0o600)
    env_values = {
        "BULLX_KEYSTORE_FILE": str(path),
        "BULLX_KEYSTORE_PASSWORD": bundle["storePassword"],
        "BULLX_KEY_ALIAS": bundle["keyAlias"],
        "BULLX_KEY_PASSWORD": bundle["keyPassword"],
    }
    with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as handle:
        for key, value in env_values.items():
            # Values derived from a GitHub Secret are not automatically masked.
            # Register each one before persisting it in GITHUB_ENV.
            print(f"::add-mask::{value}")
            handle.write(f"{key}={value}\n")
    return True


if __name__ == "__main__":
    prepare_source()
    configured = prepare_signing()
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as handle:
        handle.write(f"configured={'true' if configured else 'false'}\n")
    print("SOURCE_PREPARED")
    print("RELEASE_SIGNING_CONFIGURED=" + str(configured).lower())
