# BULLX Cloud Monitor 1.12.0

این سرویس Node.js از اپ اندروید جداست. پس از Deploy روی یک میزبان persistent، می‌تواند بدون باز بودن اپ به‌صورت پیوسته Quoteهای API فعلی BULLX را بخواند، ظرفیت قابل‌تأیید Aave/Morpho را بررسی کند، تاریخچه بسازد و هشدار بدهد.

## قابلیت‌های پیاده‌سازی‌شده

- دریافت شش شبکه EVM و همه جفت‌ها، جهت‌ها و اندازه‌هایی که API در GET /api/scan-options منتشر می‌کند.
- فیلتر whitelist/blacklist جفت‌ها با BOT_PAIR_WHITELIST و BOT_PAIR_BLACKLIST.
- اسکن Quote با حداقل فاصله ۱۵٫۵ ثانیه بین درخواست‌های اسکن، مطابق rate-limit فعلی Worker.
- طبقه‌بندی Cross-DEX و Fee-tier فقط وقتی metadata واقعی venue/pool/fee از API برگردد.
- فیلتر سود خالص برحسب USD و درصد؛ تأیید ظرفیت وام فقط بر اساس شاهد صریح API برای Aave V3 یا Morpho Blue Flash Loan.
- ثبت تاریخچه Quote در JSONL با allowlist فیلدها؛ کلید API، activation code و wallet key ذخیره نمی‌شوند.
- گزارش /analytics شامل quote replay، pass-rate، mean/median/p95، بدترین Quote منفی و threshold heuristic با holdout زمانی ۷۰/۳۰.
- cooldown هشدار، سقف هشدار ساعتی، Telegram، توقف/ادامه کنترل‌شده و health/status endpoint.
- اتصال adapter مخزن NadirAliOfficial به نام‌های DEX و metadata مسیرهای BULLX؛ فقط Quoteهای Worker پذیرفته می‌شوند و تخمین سود مخزن قدیمی منبع حقیقت نیست.
- Flashbots relay primitives در ماژول flashloan شامل eth_callBundle، eth_sendBundle و mev_sendBundle؛ در وضعیت فعلی فقط تراکنش خام از قبل امضاشده را می‌پذیرند و ارسال خاموش است.

## هوش شکارچی: OpenAI Developers + NVIDIA NIM

موتور امتیازدهی قطعی، کیفیت شواهد هر نامزد را در بازهٔ ۰ تا ۱۰۰ رتبه‌بندی می‌کند: حاشیهٔ سود خالص تخمینی، تأیید ظرفیت دقیق وام‌دهنده برای همان دارایی/مقدار، پشتیبانی راهبرد، تفاوت venue/pool، کامل بودن مقدار/نماد و شفافیت مدل هزینه. امتیاز، احتمال سود یا مجوز اجرا نیست و نمی‌تواند از کنترل‌های قطعی عبور کند.

تحلیلگر OpenAI به‌صورت اختیاری از Responses API و خروجی JSON Schema استفاده می‌کند. فراخوانی فقط پس از عبور نامزد از کنترل سود خالص، طبقه‌بندی راهبرد و ظرفیت وام انجام می‌شود و فقط metadata محدود بازار را می‌فرستد؛ هیچ private key، wallet credential، activation code یا intent خام ارسال نمی‌شود. درخواست‌ها با store=false هستند. خروجی AI صرفاً توضیح ریسک/کمبود داده است و حق تغییر score، quote، ظرفیت یا مجوز اجرا ندارد.

ترتیب انتخاب ارائه‌دهنده:
1. OpenAI Responses در صورت وجود OPENAI_API_KEY
2. NVIDIA NIM در صورت تنظیم کامل سه متغیر خودش
3. BULLX Worker AI به‌عنوان fallback

متغیرهای OpenAI:
- OPENAI_API_KEY (اجباری برای فعال‌سازی)
- OPENAI_MODEL (اختیاری؛ پیش‌فرض gpt-6.3-astra)
- OPENAI_BASE_URL (اختیاری؛ پیش‌فرض https://api.openai.com/v1)
- BOT_AI_MIN_SCORE (اختیاری؛ حداقل امتیاز برای ارسال درخواست AI، پیش‌فرض 70)

کلید را در OpenAI Developers بساز و فقط در Railway → Service → Variables/Secrets ثبت کن؛ در GitHub، Base44، Android یا Chat قرار نده.

## NVIDIA NIM (اختیاری)

سرویس خلاصه‌سازی تلگرام در صورت نبود OpenAI یا دسترس‌نبودن آن، در صورت وجود هر سه متغیر زیر از NVIDIA NIM با API سازگار OpenAI استفاده می‌کند:

- NVIDIA_NIM_BASE_URL
- NVIDIA_NIM_API_KEY
- NVIDIA_NIM_MODEL

اگر هرکدام تنظیم نشده باشد یا NIM در دسترس نباشد، خلاصه‌ساز فعلی BULLX Worker استفاده می‌شود. هیچ کلید NVIDIA به Base44، Android، log یا GitHub ارسال/ذخیره نمی‌شود؛ فقط در Railway → Service → Variables/Secrets ثبت شود. NIM صرفاً توضیح و رتبه‌بندی دادهٔ sanitized را انجام می‌دهد؛ منبع قیمت/ظرفیت نیست و هیچ مجوز امضا یا اجرای معامله ندارد.

## وضعیت راهبردها

| راهبرد | وضعیت | توضیح |
|---|---|---|
| Cross-DEX | Quote-only؛ وابسته به پاسخ API | مقایسه venue/poolهای متفاوت در همان جفت و شبکه |
| Fee-tier | Quote-only؛ مشروط | همان DEX با fee tier متفاوت که باید صریح در پاسخ API باشد |
| NadirAliOfficial adapter | متصل به Quote Pipeline؛ فقط‌خوانی | نگاشت Uniswap V2/V3، SushiSwap، Balancer، Curve و DODO؛ قرارداد/امضاکننده قدیمی وارد BULLX نشده است |
| Flashbots / MEV-Share | Source-level relay builders | شبیه‌سازی و ساخت payload موجود؛ ارسال و event-stream listener هنوز فعال نیست |
| Triangular | خاموش | API فعلی سه Quote پیوسته و خروجی هر مرحله را ارائه نمی‌کند |
| New-pool radar | خاموش | ایندکسر رویداد Factory و کنترل honeypot/sell-test متصل نیست |
| Historical replay | فعال روی نمونه‌های ذخیره‌شده | بازپخش Quote است؛ Fill یا P/L تحقق‌یافته نیست |

## تیم هفت‌ایجنتی شکارچی BULLX 1.18.0

موتور Cloud Monitor برای نامزدهایی اجرا می‌شود که ابتدا از فیلترهای قطعی موجود عبور کرده‌اند: راهبرد/metadata معتبر، سود خالص تخمینی مثبت و ظرفیت تأییدشدهٔ وام‌دهنده. سپس شش متخصص موازی + مدیر مرکزی نتیجه را بررسی می‌کنند.

| ایجنت | وظیفه | نیاز اتصال |
|---|---|---|
| Hummingbot Scout | مقایسهٔ bid/ask کش‌شده در Connectorهای Hummingbot | `HUMMINGBOT_API_URL`, `HUMMINGBOT_API_USER`, `HUMMINGBOT_API_PASS` |
| 0x Quote Auditor | قیمت مستقل indicative برای chain/token/amount دقیق | `ZEROX_API_KEY` |
| GoPlus Security | Honeypot، blacklist، فروش، مالکیت و tax | API عمومی GoPlus؛ `GOPLUS_ACCESS_TOKEN` اختیاری |
| RPC Threat Watcher | پایش رویدادهای تغییر مالکیت، نقش‌ها، pause و ارتقای proxy در بازهٔ اخیر بلاک‌ها | RPC عمومی رایگان BULLX؛ بدون API Key یا اشتراک |
| Tenderly Simulator | شبیه‌سازی transaction payload واقعی | `TENDERLY_NODE_RPC_URL` یا account/project/access key؛ payload واقعی نیز لازم است |
| MEV Guardian | base fee، tip median و p90 از `eth_feeHistory` | RPC عمومی BULLX به‌عنوان fallback؛ RPC اختصاصی اختیاری |
| BULLX AI Supervisor | جمع‌بندی قطعی و توضیح فارسی توسط AI | BULLX Worker AI؛ OpenAI و NVIDIA NIM اختیاری |

نتیجهٔ deterministic supervisor:
- `REJECT`: GoPlus با پرچم بحرانی یا Tenderly Revert. رویدادهای امنیتی RPC باعث `REVIEW` می‌شوند، نه رد قطعی خودکار.
- `REVIEW`: هشدار متوسط/بالا، GoPlus Review، فشار بالای MEV، داده ناقص، اعتبارنامهٔ مفقود یا نبود transaction payload.
- `MONITOR_ONLY`: هیچ هشدار/شکاف فعالی در شواهد برگشتی دیده نشده؛ این نتیجه مجوز معامله یا گواهی امنیت نیست.

تمام Agentها و Supervisor با `executionEnabled=false` و `executionAuthorized=false` خروجی می‌دهند. Hummingbot فقط connector/ticker می‌خواند، 0x فقط /price indicative را صدا می‌زند، RPC Threat Watcher رویدادهای امنیتی را فقط از RPC عمومی می‌خواند، GoPlus فقط دادهٔ ریسک توکن را می‌خواند، Tenderly فقط payload داده‌شده را simulate می‌کند، و MEV Guardian فقط fee history را می‌خواند. هیچ Agent سفارش، bundle، تراکنش یا کلید خصوصی را امضا/ارسال نمی‌کند.

پیکربندی‌ها را فقط در Railway → Service → Variables/Secrets ثبت کن:
- Hummingbot: `HUMMINGBOT_API_URL`, `HUMMINGBOT_API_USER`, `HUMMINGBOT_API_PASS`; اختیاری `HUMMINGBOT_CONNECTORS`. API را از طریق Tailscale/private networking در دسترس نگه دار.
- 0x: `ZEROX_API_KEY`; اختیاری `ZEROX_TAKER_ADDRESS` (برای indicative price لازم نیست).
- GoPlus: `GOPLUS_ACCESS_TOKEN` اختیاری؛ `GOPLUS_ENABLED=false` برای غیرفعالسازی.
- RPC Threat Watcher: بدون Secret یا API Key؛ در صورت نیاز `RPC_THREAT_RPC_URL` یا `RPC_THREAT_RPC_URL_<CHAIN>` برای override کردن RPC عمومی. `RPC_THREAT_MAX_BLOCKS` بازهٔ بررسی را بین ۵۰ تا ۲۰۰۰ بلاک تنظیم می‌کند (پیش‌فرض ۵۰۰).
- Tenderly: `TENDERLY_NODE_RPC_URL` یا سه مقدار `TENDERLY_ACCOUNT_SLUG`, `TENDERLY_PROJECT_SLUG`, `TENDERLY_ACCESS_KEY`.
- MEV: `MEV_RPC_URL` یا overrideهای `MEV_RPC_URL_ETHEREUM`, `MEV_RPC_URL_BSC`, `MEV_RPC_URL_ARBITRUM`, `MEV_RPC_URL_BASE`, `MEV_RPC_URL_OPTIMISM`, `MEV_RPC_URL_POLYGON`.
- Token metadata اضافی: `BULLX_AGENT_TOKEN_REGISTRY_JSON` با ساختار chainId → symbol → address/decimals. شش شبکهٔ فعلی و tokenهای فعلی BULLX در کد پیش‌فرض تعریف شده‌اند.

وضعیت فعلی در محیط تازه:
- GoPlus، MEV Guardian و Supervisor از مسیرهای موجود BULLX/عمومی آمادهٔ اجرا هستند؛ نتیجهٔ واقعی هر درخواست همچنان به دسترس‌پذیری provider وابسته است.
- RPC Threat Watcher، GoPlus و MEV Guardian از fallback عمومی بدون کلید استفاده می‌کنند؛ Hummingbot، 0x و Tenderly به Secret/دسترسی بیرونی نیاز دارند.
- Tenderly بدون calldata معتبر `AWAITING_EXECUTION_PAYLOAD` می‌دهد؛ Quote هرگز به‌عنوان Transaction simulation جا زده نمی‌شود.

API:
- `GET /agents`: وضعیت فعلی هفت Agent و شمارندهٔ run/reject.
- `GET /health`: شمارندهٔ agentCount/agentRuns/agentRejected.
- `GET /integrations`: agentTeam و provider registry.
- `GET /status`: وضعیت کامل و آخرین فرصت‌ها؛ فقط با BOT_CONTROL_TOKEN.

## رجیستری یکپارچهٔ ارائه‌دهندگان

رجیستری `flashloan/src/provider-catalog.js` منبع مرجع برای نوع پروتکل، callback، read API، گروه endpoint، معنای ظرفیت و وضعیت deployment/audit است. Cloud Monitor آن را از `bot/src/flashloan-provider-status.mjs` مصرف می‌کند. API جدید `GET /providers` و پاسخ‌های `/status` و `/integrations` همین رجیستری را نمایش می‌دهند.

منابع Worker که به‌صورت read-only در حال probe هستند:
- Aave V3 از endpoint مستقیم `/api/flash-loans/liquidity`.
- Morpho Blue و DODO V2 در گروه `core`.
- SparkLend (Ethereum)، Balancer V2، Curve crvUSD و Aave GHO FlashMinter در گروه `lending`.
- Uniswap V3 / PancakeSwap V3 pool flash در گروه `dex`.

این لیست، catalog است و با snapshot ظرفیت زنده یکی نیست. برای تصمیم‌گیری باید همان asset و chain در endpoint مالی تازه‌سازی شوند. ERC-3156 صرفاً استاندارد است و هر lender باید جداگانه ثبت و probe شود. ظرفیت Singleton Morpho و موجودی Vault/Pool upper bound هستند و نباید به‌عنوان سقف وام قطعی نمایش داده شوند.

## ظرفیت فلش‌لون و وضعیت Finance

Worker مالی موجود فقط Aave V3 و Morpho Blue را به‌صورت read-only می‌خواند. کدهای Balancer V2، EIP-3156 و V2 Flash Swap در ماژول flashloan موجودند اما هنوز به API زنده، اسکنر ابری یا صفحه Finance وصل نشده‌اند. برای تأیید ظرفیت باید adapter زنده، chain/address/fee و fork test اضافه شود. Flashbots وام‌دهنده نیست؛ در این نسخه هیچ bundle یا تراکنشی ارسال نمی‌شود.

## Endpointها

- GET /health: سلامت سبک Railway؛ اطلاعات حساس ندارد.
- GET /status: وضعیت و شمارنده‌ها؛ نیازمند Authorization: Bearer BOT_CONTROL_TOKEN.
- GET /analytics?limit=5000: گزارش replay و calibration؛ نیازمند همان توکن.
- GET /strategies: رجیستری راهبردها و وضعیت واقعی؛ اطلاعات حساس ندارد.
- GET /integrations: وضعیت adapter مخزن NadirAliOfficial و حالت اتصال Quote-only؛ اطلاعات حساس ندارد.
- GET /providers: رجیستری یکپارچهٔ کلاس‌های Flash Loan/Flash Swap، read API/group و وضعیت unsupported/source-only؛ فقط‌خوانی و بدون اسرار.
- POST /control/pause و /control/resume: نیازمند توکن کنترل.

## متغیرهای محیطی

BULLX_API_BASE_URL, BULLX_ACCESS_CODE, BULLX_DEVICE_ID, OPENAI_API_KEY, OPENAI_MODEL, OPENAI_BASE_URL, BOT_AI_MIN_SCORE, NVIDIA_NIM_BASE_URL, NVIDIA_NIM_API_KEY, NVIDIA_NIM_MODEL, BOT_AI_TELEGRAM_BRIEF, BOT_ENABLED, BOT_SCAN_INTERVAL_MS, BOT_CAPACITY_REFRESH_MS, BOT_MIN_NET_PROFIT_USD, BOT_MIN_NET_PROFIT_PERCENT, BOT_ALERT_COOLDOWN_MS, BOT_MAX_ALERTS_PER_HOUR, BOT_CONTROL_TOKEN, BOT_DATA_DIR, BOT_PAIR_WHITELIST, BOT_PAIR_BLACKLIST, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.

کد فعال‌سازی/شناسه دستگاه، کلید OpenAI، کلید NVIDIA و کلید Telegram را فقط به‌صورت Secret در محیط سرویس قرار دهید. کلید خصوصی کیف پول اصلاً برای این سرویس لازم نیست؛ این پروژه متغیر PRIVATE_KEY یا مسیر امضا ندارد.

## راه‌اندازی Railway

1. سرویس persistent موجود را از شاخهٔ موردنظر Deploy کنید.
2. BULLX_ACCESS_CODE و BULLX_DEVICE_ID را فقط در Secretهای سرویس ثبت کنید؛ آنها را در Chat یا Source کنترل نسخه قرار ندهید.
3. NVIDIA_NIM_BASE_URL، NVIDIA_NIM_API_KEY و NVIDIA_NIM_MODEL را در صورت استفاده در Railway Variables/Secrets ثبت کنید.
4. BOT_CONTROL_TOKEN قوی بسازید؛ BOT_ENABLED=true قرار دهید؛ برای نگهداری تاریخچه Volume را به /data متصل کنید.
5. پس از تأیید /health و /status، Telegram token و chat ID خودتان را در Secretها قرار دهید.
6. سرویس را در MONITOR_ONLY نگه دارید؛ هیچ مسیر امضا یا ارسال تراکنش در این کد وجود ندارد.

## آزمون

npm run test:bot

هر Quote یک تخمین است. رقابت، گس و هزینه L1، اسلیپیج واقعی، MEV، تغییر state، latency و revert می‌توانند نتیجه را تغییر دهند.


## اتصال شش موتور معاملاتی خارجی BULLX 1.19.0

رجیستری جدید در مسیر GET /engines شش اتصال خارجی را جدا از هفت ایجنت تحلیل/امنیت قبلی نمایش می‌دهد: Hummingbot Condor، Hummingbot Gateway، Freqtrade/FreqAI، OctoBot، NautilusTrader و CCXT. این‌ها همگی «ایجنت مستقل» نیستند؛ Gateway میان‌افزار DEX و CCXT کتابخانهٔ اتصال است. وضعیت تنظیم‌شده با اتصال سالم و اجرای واقعی معامله یکسان نیست.

متغیرهای اختیاری Railway:
- CONDOR_HEALTH_URL: endpoint خصوصی health برای نصب مستقل Condor.
- Gateway: متغیرهای قبلی HUMMINGBOT_API_URL، HUMMINGBOT_API_USER و HUMMINGBOT_API_PASS.
- FREQTRADE_API_URL و در صورت نیاز FREQTRADE_API_USER / FREQTRADE_API_PASS.
- OCTOBOT_NODE_URL: آدرس نود OctoBot؛ فقط صفحهٔ ریشه بررسی می‌شود.
- NAUTILUS_HEALTH_URL: endpoint سلامت bridge اختصاصی NautilusTrader.
- CCXT_BRIDGE_HEALTH_URL: endpoint سلامت bridge اختصاصی CCXT که باید ccxtAvailable:true برگرداند.

BULLX فقط GETهای مستندشده/health را صدا می‌زند. Condor، NautilusTrader و CCXT به سرویس/bridge جداگانه نیاز دارند. برای FreqAI، پاسخ ping سلامت API را ثابت می‌کند، نه بارگذاری یا کیفیت مدل. برای OctoBot، پاسخ صفحهٔ نود اجرای automation را ثابت نمی‌کند.

تمام اتصال‌ها با executionEnabled=false و canPlaceOrders=false گزارش می‌شوند. BULLX هیچ سفارش، swap، استراتژی یا ربات خارجی را شروع نمی‌کند و کلید خصوصی دریافت نمی‌کند. راهنمای کامل: docs/BULLX_SIX_ENGINE_INTEGRATIONS_FA.md


## کد اتصال واحد BULLX برای شش موتور

در Android فقط همان کد فعال‌سازی/مجوز BULLX وارد می‌شود؛ کد جداگانه‌ای برای هر موتور لازم نیست. برنامه پس از تأیید مجوز، همان کد و شناسه نصب را به Cloudflare Worker می‌دهد. Worker کد را با D1 و اتصال دستگاه اعتبارسنجی می‌کند و سپس وضعیت شش موتور را از مسیر `GET /api/engine-integrations` دریافت می‌کند.

کلیدهای خارجی موتورهای معاملاتی همچنان باید در Railway → Service → Variables/Secrets ذخیره شوند. کد مجوز BULLX جایگزین API Keyهای Hummingbot/Freqtrade یا URL سرویس‌های Condor/OctoBot/Nautilus/CCXT نیست؛ فقط درگاه واحد و مجاز داخل اپ را فراهم می‌کند. مستند کامل: `docs/BULLX_UNIFIED_ENGINE_CONNECTION_FA.md`.


## اجرای عامل‌ها با دکمه Start اندروید

سرویس Smart Bot در اپ با Start درخواست‌های /api/scan را ارسال می‌کند. Cloudflare Worker پس از هر اسکن فقط بهترین فرصت دارای positiveNet=true و profitability=ESTIMATED_NET_PROFIT را به endpoint داخلی POST /analyze در Railway می‌فرستد. این endpoint با Secret مشترک داخلی احراز هویت می‌شود و شش متخصص + Supervisor را اجرا می‌کند. توکن سرور در APK قرار نمی‌گیرد. راهنمای کامل در docs/BULLX_ANDROID_START_AGENT_BRIDGE_FA.md قرار دارد.


## استخر موازی اسکن BULLX (v1.23.0)

حلقهٔ ترتیبی اسکن با صف چندزنجیره‌ای و workerهای موازی جایگزین شده است. تعداد اولیه به‌طور پیش‌فرض حداقل ۲۴ است و با تعداد CPU و متغیر BOT_SCAN_WORKERS قابل تنظیم است؛ سقف ثابت ۸ وجود ندارد و pool می‌تواند تا تعداد وظایف یکتای صف گسترش پیدا کند. چند جفت‌ارز/جهت/اندازه از یک شبکه نیز می‌توانند هم‌زمان بررسی شوند.

- BOT_SCAN_WORKERS: تعداد اولیهٔ workerها؛ پیش‌فرض از CPU و تعداد وظایف محاسبه می‌شود.
- BOT_SCAN_WORKERS_PER_CPU: ضریب worker بر اساس CPU؛ پیش‌فرض ۱۲.
- BOT_SCAN_INTERVAL_MS: مکث هر worker؛ پیش‌فرض ۷۵۰ میلی‌ثانیه و حداقل ۲۵۰.
- BOT_SCAN_SCALE_UP_AFTER: تعداد اسکن موفق قبل از افزایش یک worker؛ پیش‌فرض ۲۰.
- BOT_SCAN_BACKOFF_MS: مکث پایه پس از خطای ظرفیت/RPC؛ پیش‌فرض ۲ ثانیه.
- BOT_SCAN_WORKERS_MIN: حداقل worker در وضعیت backpressure؛ پیش‌فرض ۱.

در خطای 429/503، تعداد worker فعال نصف و پس از موفقیت‌ها به‌تدریج بازیابی می‌شود. Cloudflare نیز به‌جای انتظار ثابت ۱۵ ثانیه، برای هر نصب مجاز burst برابر ۳۲ و نرخ بازیابی ۴ اسکن در ثانیه دارد. این سقف worker ثابت نیست؛ ظرفیت عملی همچنان به تعداد وظایف، CPU/RAM و سهمیهٔ RPC عمومی وابسته است.
