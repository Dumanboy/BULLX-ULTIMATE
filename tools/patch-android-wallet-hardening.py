from pathlib import Path
APP=Path("project/android/app/src/main/java/io/bullx/console")
p=APP/"LiveTradingScreen.kt"
s=p.read_text()

def rep(t,o,n,label):
    c=t.count(o)
    if c!=1:
        raise SystemExit(f"{label}: expected exactly one match, got {c}")
    return t.replace(o,n,1)

s=rep(s,"import androidx.compose.runtime.Composable\n",
      "import androidx.compose.runtime.Composable\nimport androidx.compose.runtime.LaunchedEffect\n",
      "LaunchedEffect import")
s=rep(s,
'''    var privateKeyDraft by remember { mutableStateOf("") }
    var storedPrivateKey by remember(context) { mutableStateOf(SecurePrefs.walletPrivateKey(context).orEmpty()) }
    var walletImportBusy by remember { mutableStateOf(false) }
''',
'''    var privateKeyDraft by remember { mutableStateOf("") }
    var localWalletAddress by remember { mutableStateOf<String?>(null) }
    var walletImportBusy by remember { mutableStateOf(false) }
''',"address-only local wallet state")
s=rep(s,
'''    val walletConnectAccount = rememberWalletAccount(chainId, isWalletConnected)
    val localWalletAddress = remember(storedPrivateKey) {
        runCatching { Credentials.create(storedPrivateKey).address }.getOrNull()
    }
    val account = walletConnectAccount ?: localWalletAddress
''',
'''    val walletConnectAccount = rememberWalletAccount(chainId, isWalletConnected)
    LaunchedEffect(context) {
        localWalletAddress = withContext(Dispatchers.IO) {
            SecurePrefs.walletPrivateKey(context)?.let { Credentials.create(it).address }
        }
    }
    val account = walletConnectAccount ?: localWalletAddress
''',"load only wallet address")
s=rep(s,
'''                                    val importedAddress = withContext(Dispatchers.IO) {
                                        require(Regex("^[0-9a-fA-F]{64}$").matches(clean)) {
                                            "کلید خصوصی باید ۶۴ رقم هگزادسیمال باشد."
                                        }
                                        Credentials.create(clean).address
                                    }
                                    SecurePrefs.saveWalletPrivateKey(context, clean)
                                    storedPrivateKey = clean.lowercase()
                                    privateKeyDraft = ""
''',
'''                                    val importedAddress = withContext(Dispatchers.IO) {
                                        require(Regex("^[0-9a-fA-F]{64}$").matches(clean)) {
                                            "کلید خصوصی باید ۶۴ رقم هگزادسیمال باشد."
                                        }
                                        val address = Credentials.create(clean).address
                                        SecurePrefs.saveWalletPrivateKey(context, clean)
                                        address
                                    }
                                    localWalletAddress = importedAddress
                                    privateKeyDraft = ""
''',"save without retaining plaintext state")
s=s.replace('if (storedPrivateKey.isBlank()) "واردسازی و ذخیره امن کیف پول" else "جایگزینی کیف پول محلی"',
            'if (localWalletAddress == null) "واردسازی و ذخیره امن کیف پول" else "جایگزینی کیف پول محلی"')
s=rep(s,"if (storedPrivateKey.isNotBlank()) {","if (localWalletAddress != null) {","local wallet remove visibility")
s=rep(s,"                            storedPrivateKey = \"\"\n","                            localWalletAddress = null\n","remove wallet address state")
s=rep(s,
'''                    "کلید خصوصی و عبارت بازیابی از کیف پول خارج نمی‌شود. BULLX فقط تراکنش را آماده می‌کند و امضای نهایی باید در کیف پول تأیید شود.",
''',
'''                    "در WalletConnect کلید در کیف پول خارجی می‌ماند؛ در روش محلی، کلید با Android Keystore روی همین دستگاه رمزگذاری می‌شود و امضا نیز محلی انجام می‌شود.",
''',"accurate wallet security copy")
s=rep(s,
'''                                val key = SecurePrefs.walletPrivateKey(context)
                                    ?: error("کیف پول محلی پیدا نشد؛ دوباره آن را وارد کن.")
                                val hash = withContext(Dispatchers.IO) {
                                    LocalWalletTransactionSender.signAndBroadcast(chainId, key, payload)
                                }
''',
'''                                val hash = withContext(Dispatchers.IO) {
                                    val key = SecurePrefs.walletPrivateKey(context)
                                        ?: error("کیف پول محلی پیدا نشد؛ دوباره آن را وارد کن.")
                                    LocalWalletTransactionSender.signAndBroadcast(chainId, key, payload)
                                }
''',"decrypt key only inside signing IO scope")
s=s.replace('CapabilityRow("WalletConnect", "فقط با تنظیم Reown", Warn)',
            'CapabilityRow("Wallet", "WalletConnect / کلید محلی", Good)')
p.write_text(s)

p=Path("project/android/app/build.gradle.kts")
g=p.read_text()
if g.count('versionCode = 26\n        versionName = "1.9.7"')!=1:
    raise SystemExit("Expected Android version 1.9.7 not found")
g=g.replace('versionCode = 26\n        versionName = "1.9.7"',
            'versionCode = 27\n        versionName = "1.9.8"',1)
p.write_text(g)
print("PATCH_OK: local key plaintext is no longer retained in Compose state; wallet copy clarified; version 1.9.8")
