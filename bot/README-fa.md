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
