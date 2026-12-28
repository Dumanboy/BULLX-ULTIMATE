from pathlib import Path
ROOT=Path("project/android")
APP=ROOT/"app/src/main/java/io/bullx/console"
def rep(t,o,n,label):
 o=o.replace(chr(92)+chr(36), chr(36))
 n=n.replace(chr(92)+chr(36), chr(36))
 c=t.count(o)
 if c!=1: raise SystemExit(f"{label}: expected 1 match, got {c}")
 return t.replace(o,n,1)

p=APP/"SecurePrefs.kt"; s=p.read_text()
s=rep(s,'''    private const val DEVICE_ID_KEY = "stable_device_id"
    private const val CANONICAL_API = "https://bullx-ai-console.bullx-console.workers.dev"
''','''    private const val DEVICE_ID_KEY = "stable_device_id"
    private const val WALLET_KEY_ALIAS = "bullx_console_local_wallet_v1"
    private const val WALLET_PRIVATE_KEY_ENC = "wallet_private_key_enc"
    private const val CANONICAL_API = "https://bullx-ai-console.bullx-console.workers.dev"
''',"wallet constants")
old='''    fun clearAccessCode(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().remove(SECRET_KEY).apply()
    }

    private fun getOrCreateKey(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }
'''
new='''    fun clearAccessCode(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().remove(SECRET_KEY).apply()
    }

    fun saveWalletPrivateKey(context: Context, value: String) {
        val clean = value.trim().removePrefix("0x").removePrefix("0X")
        require(Regex("^[0-9a-fA-F]{64}$").matches(clean)) {
            "کلید خصوصی باید دقیقاً ۶۴ رقم هگزادسیمال باشد."
        }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey(WALLET_KEY_ALIAS))
        val encrypted = cipher.doFinal(clean.lowercase().toByteArray(Charsets.UTF_8))
        val encoded = Base64.encodeToString(cipher.iv + encrypted, Base64.NO_WRAP)
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString(WALLET_PRIVATE_KEY_ENC, encoded).apply()
    }

    fun walletPrivateKey(context: Context): String? {
        val encoded = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(WALLET_PRIVATE_KEY_ENC, null) ?: return null
        return try {
            val payload = Base64.decode(encoded, Base64.NO_WRAP)
            require(payload.size > 12)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(WALLET_KEY_ALIAS),
                GCMParameterSpec(128, payload.copyOfRange(0, 12)))
            String(cipher.doFinal(payload.copyOfRange(12, payload.size)), Charsets.UTF_8)
        } catch (_: Exception) {
            clearWalletPrivateKey(context)
            null
        }
    }

    fun clearWalletPrivateKey(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().remove(WALLET_PRIVATE_KEY_ENC).apply()
    }

    private fun getOrCreateKey(): SecretKey = getOrCreateKey(KEY_ALIAS)

    private fun getOrCreateKey(alias: String): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                alias,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }
'''
s=rep(s,old,new,"SecurePrefs methods"); p.write_text(s)

p=APP/"MainActivity.kt"; s=p.read_text()
s=rep(s,'''                    Page.LIVE -> if (WalletRuntime.isInitialized.value) {
                    LiveTradingScreen(
                        navController = navController,
                        accessReady = true,
                        statusText = null
                    )
                    } else {
                        Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            SectionTitle("اتصال کیف پول در دسترس نیست", "بخش‌های اصلی برنامه بدون WalletConnect فعال می‌مانند.")
                            InfoBanner("برای اتصال کیف پول، Secret معتبر REOWN_PROJECT_ID لازم است. نبود این مقدار نباید باعث بسته‌شدن برنامه شود.", Warn)
                        }
                    }
''','''                    Page.LIVE -> LiveTradingScreen(
                        navController = navController,
                        accessReady = accessCode.length >= 24,
                        statusText = null
                    )
''',"Live route"); p.write_text(s)

p=APP/"LiveTradingScreen.kt"; s=p.read_text()
s=rep(s,"import androidx.compose.ui.text.input.KeyboardType\n",
'''import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.platform.LocalContext
''',"UI imports")
s=rep(s,"import org.web3j.crypto.Hash\n",
'''import org.web3j.crypto.Hash
import org.web3j.crypto.Credentials
import org.web3j.crypto.RawTransaction
import org.web3j.crypto.TransactionEncoder
import org.web3j.utils.Numeric
''',"signing imports")
s=rep(s,'''    val scope = rememberCoroutineScope()
    var chainId by remember { mutableStateOf("56") }
''','''    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var privateKeyDraft by remember { mutableStateOf("") }
    var storedPrivateKey by remember(context) { mutableStateOf(SecurePrefs.walletPrivateKey(context).orEmpty()) }
    var walletImportBusy by remember { mutableStateOf(false) }
    var chainId by remember { mutableStateOf("56") }
''',"wallet state")
s=rep(s,'''    val appKitState = rememberAppKitState(navController = navController)
    val isWalletConnected by appKitState.isConnected.collectAsState()
    val account = rememberWalletAccount(chainId, isWalletConnected)
''','''    val isWalletConnected = if (WalletRuntime.isInitialized.value) {
        val appKitState = rememberAppKitState(navController = navController)
        val connected by appKitState.isConnected.collectAsState()
        connected
    } else false
    val walletConnectAccount = rememberWalletAccount(chainId, isWalletConnected)
    val localWalletAddress = remember(storedPrivateKey) {
        runCatching { Credentials.create(storedPrivateKey).address }.getOrNull()
    }
    val account = walletConnectAccount ?: localWalletAddress
    val usingLocalWallet = walletConnectAccount == null && localWalletAddress != null
''',"wallet source")
old='''                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.AccountBalanceWallet, contentDescription = null, tint = Color(0xFF91A6B8))
                    Spacer(Modifier.width(8.dp))
                    Text(account ?: "کیف پول متصل نیست", color = if (account == null) Color(0xFFF2BB62) else Color(0xFF56D6A0), fontSize = 12.sp)
                }
                Button(
                    onClick = { navController.openAppKit() },
                    enabled = BuildConfig.REOWN_PROJECT_ID.isNotBlank(),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF45E2CF), contentColor = Color(0xFF07111E)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Filled.AccountBalanceWallet, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text(if (account == null) "اتصال کیف پول" else "مدیریت اتصال کیف پول")
                }
                if (BuildConfig.REOWN_PROJECT_ID.isBlank()) {
                    Text("اتصال کیف پول تا زمانی که Secret گیت‌هاب REOWN_PROJECT_ID تنظیم نشود، غیرفعال است.", color = Color(0xFFF2BB62), fontSize = 11.sp)
                }
'''
new='''                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.AccountBalanceWallet, contentDescription = null, tint = Color(0xFF91A6B8))
                    Spacer(Modifier.width(8.dp))
                    Text(account ?: "کیف پول متصل نیست", color = if (account == null) Color(0xFFF2BB62) else Color(0xFF56D6A0), fontSize = 12.sp)
                }
                Text(
                    when {
                        walletConnectAccount != null -> "روش اتصال: WalletConnect · تأیید تراکنش داخل کیف پول"
                        usingLocalWallet -> "روش اتصال: کیف پول محلی · کلید رمزگذاری‌شده روی همین دستگاه"
                        else -> "یکی از دو روش زیر را برای اتصال کیف پول انتخاب کن."
                    }, color = Color(0xFF91A6B8), fontSize = 11.sp
                )
                Button(
                    onClick = { navController.openAppKit() },
                    enabled = WalletRuntime.isInitialized.value && BuildConfig.REOWN_PROJECT_ID.isNotBlank(),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF45E2CF), contentColor = Color(0xFF07111E)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Filled.AccountBalanceWallet, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text(if (walletConnectAccount == null) "اتصال با WalletConnect" else "مدیریت اتصال WalletConnect")
                }
                if (!WalletRuntime.isInitialized.value || BuildConfig.REOWN_PROJECT_ID.isBlank()) {
                    Text("WalletConnect به Project ID معتبر Reown نیاز دارد؛ در نبود آن می‌توانی از کیف پول محلی استفاده کنی.", color = Color(0xFFF2BB62), fontSize = 11.sp)
                }
                OutlinedTextField(
                    value = privateKeyDraft,
                    onValueChange = { privateKeyDraft = it.filterNot { ch -> ch.isWhitespace() }.take(66) },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    label = { Text("کلید خصوصی EVM (۶۴ رقم هگزادسیمال)") },
                    placeholder = { Text("کلید خصوصی فقط روی این گوشی وارد شود") },
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
                        keyboardType = KeyboardType.Password, autoCorrect = false
                    )
                )
                Button(
                    onClick = {
                        if (!walletImportBusy) {
                            walletImportBusy = true
                            scope.launch {
                                try {
                                    val clean = privateKeyDraft.trim().removePrefix("0x").removePrefix("0X")
                                    val importedAddress = withContext(Dispatchers.IO) {
                                        require(Regex("^[0-9a-fA-F]{64}$").matches(clean)) {
                                            "کلید خصوصی باید ۶۴ رقم هگزادسیمال باشد."
                                        }
                                        Credentials.create(clean).address
                                    }
                                    SecurePrefs.saveWalletPrivateKey(context, clean)
                                    storedPrivateKey = clean.lowercase()
                                    privateKeyDraft = ""
                                    message = "کیف پول محلی اضافه شد: $importedAddress · کلید با Android Keystore رمزگذاری شد."
                                } catch (error: Exception) {
                                    message = "ورود کیف پول ناموفق بود: \${error.message ?: "کلید نامعتبر است."}"
                                } finally {
                                    walletImportBusy = false
                                }
                            }
                        }
                    },
                    enabled = !walletImportBusy && privateKeyDraft.isNotBlank(),
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF45E2CF), contentColor = Color(0xFF07111E))
                ) {
                    if (walletImportBusy) CircularProgressIndicator(Modifier.width(18.dp).height(18.dp), color = Color(0xFF07111E), strokeWidth = 2.dp)
                    else Icon(Icons.Filled.Lock, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text(if (walletImportBusy) "در حال اعتبارسنجی و ذخیره امن…" else if (storedPrivateKey.isBlank()) "واردسازی و ذخیره امن کیف پول" else "جایگزینی کیف پول محلی")
                }
                if (storedPrivateKey.isNotBlank()) {
                    OutlinedButton(
                        onClick = {
                            SecurePrefs.clearWalletPrivateKey(context)
                            storedPrivateKey = ""
                            privateKeyDraft = ""
                            message = "کلید خصوصی رمزگذاری‌شده از این دستگاه حذف شد."
                        }, modifier = Modifier.fillMaxWidth()
                    ) { Text("حذف کیف پول محلی از این دستگاه") }
                }
                Text(
                    "هشدار امنیتی: کلید خصوصی را فقط در همین فیلد داخل برنامه وارد کن؛ هرگز در چت، تلگرام، سایت یا فرم پشتیبانی نفرست. BULLX آن را به سرور ارسال نمی‌کند.",
                    color = Color(0xFFF2BB62), fontSize = 10.sp
                )
'''
s=rep(s,old,new,"dual wallet UI")
s=rep(s,'''            enabled = !busy && account != null && BuildConfig.REOWN_PROJECT_ID.isNotBlank(),
''','''            enabled = !busy && account != null,
''',"enable local signer")
old='''                TextButton(onClick = {
                    showConfirm = false
                    val request = Request(
                        method = "eth_sendTransaction",
                        params = JSONArray().put(
                            JSONObject().apply {
                                put("from", payload.from)
                                put("to", payload.to)
                                put("data", payload.data)
                                put("value", "0x0")
                                put("gas", payload.gasHex)
                                put("gasPrice", payload.gasPriceHex)
                            }
                        ).toString(),
                        chainId = "eip155:$chainId"
                    )
                    message = "درخواست امضا به کیف پول ارسال شد؛ تأیید نهایی را داخل کیف پول انجام بده."
                    AppKit.request(request,
                        onSuccess = { sent ->
                            message = "درخواست تراکنش به کیف پول ارسال شد. تأیید نهایی را در کیف پول انجام بده و وضعیت تراکنش را در مرورگر شبکه بررسی کن."
                        },
                        onError = { error -> message = "ارسال درخواست امضا ناموفق بود: \${error.message ?: "خطای WalletConnect"}" }
                    )
                    pendingPayload = null
                }) { Text("ارسال به کیف پول") }
'''
new='''                TextButton(onClick = {
                    showConfirm = false
                    if (walletConnectAccount != null) {
                        val request = Request(
                            method = "eth_sendTransaction",
                            params = JSONArray().put(
                                JSONObject().apply {
                                    put("from", payload.from)
                                    put("to", payload.to)
                                    put("data", payload.data)
                                    put("value", "0x0")
                                    put("gas", payload.gasHex)
                                    put("gasPrice", payload.gasPriceHex)
                                }
                            ).toString(),
                            chainId = "eip155:$chainId"
                        )
                        message = "درخواست امضا به کیف پول ارسال شد؛ تأیید نهایی را داخل کیف پول انجام بده."
                        AppKit.request(request,
                            onSuccess = { sent ->
                                message = "درخواست تراکنش به کیف پول ارسال شد. وضعیت تراکنش را در مرورگر شبکه بررسی کن."
                            },
                            onError = { error -> message = "ارسال درخواست امضا ناموفق بود: \${error.message ?: "خطای WalletConnect"}" }
                        )
                        pendingPayload = null
                    } else {
                        scope.launch {
                            busy = true
                            message = "در حال امضای محلی؛ کلید خصوصی از دستگاه خارج نمی‌شود…"
                            try {
                                val key = SecurePrefs.walletPrivateKey(context)
                                    ?: error("کیف پول محلی پیدا نشد؛ دوباره آن را وارد کن.")
                                val hash = withContext(Dispatchers.IO) {
                                    LocalWalletTransactionSender.signAndBroadcast(chainId, key, payload)
                                }
                                message = "تراکنش با امضای محلی ارسال شد. Hash: $hash · وضعیت را در مرورگر شبکه بررسی کن."
                            } catch (error: Exception) {
                                message = "ارسال امن متوقف شد: \${error.message ?: "امضای محلی ناموفق بود."}"
                            } finally {
                                busy = false
                                pendingPayload = null
                            }
                        }
                    }
                }) { Text(if (walletConnectAccount != null) "ارسال به WalletConnect" else "امضای محلی و ارسال تراکنش") }
'''
s=rep(s,old,new,"local signing confirmation")
marker="private data class PreparedWalletTransaction(\n"
sender='''private object LocalWalletTransactionSender {
    fun signAndBroadcast(chainId: String, privateKey: String, payload: PreparedWalletTransaction): String {
        val rpc = LiveRpcByChain[chainId] ?: error("شبکه EVM پشتیبانی نمی‌شود.")
        val chain = chainId.toLongOrNull() ?: error("Chain ID نامعتبر است.")
        val credentials = Credentials.create(privateKey)
        require(credentials.address.equals(payload.from, ignoreCase = true)) {
            "آدرس مشتق‌شده از کلید خصوصی با کیف پول انتخاب‌شده مطابقت ندارد."
        }
        val liveChain = LiveRpc.call(rpc, "eth_chainId", JSONArray()).removePrefix("0x").toBigInteger(16)
        require(liveChain == BigInteger.valueOf(chain)) { "RPC به شبکهٔ انتخاب‌شده متصل نیست." }
        val nonce = LiveRpc.call(rpc, "eth_getTransactionCount", JSONArray().put(payload.from).put("pending"))
            .removePrefix("0x").toBigInteger(16)
        val gasPrice = payload.gasPriceHex.removePrefix("0x").toBigInteger(16)
        val gasLimit = payload.gasHex.removePrefix("0x").toBigInteger(16)
        val transaction = RawTransaction.createTransaction(
            nonce, gasPrice, gasLimit, payload.to, BigInteger.ZERO, payload.data
        )
        val signedBytes = TransactionEncoder.signMessage(transaction, chain, credentials)
        val signedHex = Numeric.toHexString(signedBytes)
        val txHash = LiveRpc.call(rpc, "eth_sendRawTransaction", JSONArray().put(signedHex))
        require(Regex("^0x[0-9a-fA-F]{64}$").matches(txHash)) { "RPC هش تراکنش معتبر برنگرداند." }
        return txHash
    }
}

'''
s=rep(s,marker,sender+marker,"local tx signer")
s=s.replace(chr(92) + chr(36) + "{", chr(36) + "{")
p.write_text(s)

p=ROOT/"app/build.gradle.kts"; s=p.read_text()
s=rep(s,'        versionCode = 25\n        versionName = "1.9.6"',
        '        versionCode = 26\n        versionName = "1.9.7"',"version")
p.write_text(s)

secure=(APP/"SecurePrefs.kt").read_text(); live=(APP/"LiveTradingScreen.kt").read_text(); main=(APP/"MainActivity.kt").read_text()
assert "saveWalletPrivateKey" in secure and "getOrCreateKey(WALLET_KEY_ALIAS)" in secure
assert "TransactionEncoder.signMessage" in live and "eth_sendRawTransaction" in live
assert "Page.LIVE -> LiveTradingScreen(" in main
assert "walletPrivateKey(context)" in live and "PasswordVisualTransformation()" in live
assert "x-bullx-access-code" not in live
assert 'versionName = "1.9.7"' in (ROOT/"app/build.gradle.kts").read_text()
print("PATCH_OK: dual wallet connection, Android Keystore encrypted key storage, on-device EVM signing, 1.9.7")
