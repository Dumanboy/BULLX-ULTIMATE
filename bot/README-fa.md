# BULLX Cloud Monitor 1.11.0

این سرویس Node.js از اپ اندروید جداست. پس از Deploy روی یک میزبان persistent، می‌تواند بدون باز بودن اپ به‌صورت پیوسته Quoteهای API فعلی BULLX را بخواند، ظرفیت قابل‌تأیید Aave/Morpho را بررسی کند، تاریخچه بسازد و هشدار بدهد. این سورس در این تغییر Deploy نشده و هنوز در حال اجرا نیست.

## قابلیت‌های پیاده‌سازی‌شده

- دریافت شش شبکه EVM و همه جفت‌ها، جهت‌ها و اندازه‌هایی که API در GET /api/scan-options منتشر می‌کند.
- فیلتر whitelist/blacklist جفت‌ها با BOT_PAIR_WHITELIST و BOT_PAIR_BLACKLIST؛ مقادیر comma-separated مانند WETH/USDC یا arbitrum:WETH/USDC.
- اسکن Quote با حداقل فاصله ۱۵٫۵ ثانیه بین درخواست‌های اسکن، مطابق rate-limit فعلی Worker.
- طبقه‌بندی Cross-DEX و Fee-tier فقط وقتی metadata واقعی venue/pool/fee از API برگردد.
- فیلتر سود خالص برحسب USD و درصد؛ تأیید ظرفیت وام فقط بر اساس شاهد صریح API برای Aave V3 یا Morpho Blue Flash Loan.
- ثبت تاریخچه Quote در JSONL با allowlist فیلدها؛ کلید API، activation code و wallet key ذخیره نمی‌شوند.
- گزارش /analytics شامل quote replay، pass-rate، mean/median/p95، بدترین Quote منفی و threshold heuristic با holdout زمانی ۷۰/۳۰.
- cooldown هشدار، سقف هشدار ساعتی، Telegram، توقف/ادامه کنترل‌شده و health/status endpoint.
- اتصال adapter مخزن NadirAliOfficial به نام‌های DEX و metadata مسیرهای BULLX؛ فقط Quoteهای Worker پذیرفته می‌شوند و تخمین سود مخزن قدیمی منبع حقیقت نیست.

## وضعیت راهبردها

| راهبرد | وضعیت | توضیح |
|---|---|---|
| Cross-DEX | Quote-only؛ وابسته به پاسخ API | مقایسه venue/poolهای متفاوت در همان جفت و شبکه |
| Fee-tier | Quote-only؛ مشروط | همان DEX با fee tier متفاوت که باید صریح در پاسخ API باشد |
| NadirAliOfficial adapter | متصل به Quote Pipeline؛ فقط‌خواندنی | نگاشت Uniswap V2/V3، SushiSwap، Balancer، Curve و DODO؛ قرارداد/امضاکننده قدیمی وارد BULLX نشده است |
| Triangular | خاموش | API فعلی سه Quote پیوسته و خروجی هر مرحله را ارائه نمی‌کند |
| New-pool radar | خاموش | ایندکسر رویداد Factory و کنترل honeypot/sell-test متصل نیست |
| Historical replay | فعال روی نمونه‌های ذخیره‌شده | بازپخش Quote است؛ Fill یا P/L تحقق‌یافته نیست |
| Parameter calibration | heuristic | پیشنهاد آستانه از داده holdout؛ به‌صورت خودکار پارامتر live را تغییر نمی‌دهد |

## ظرفیت فلش‌لون و وضعیت Finance

Worker مالی موجود فقط Aave V3 و Morpho Blue را به‌صورت read-only می‌خواند. کدهای Balancer V2، EIP-3156 و V2 Flash Swap در ماژول flashloan موجودند اما هنوز به API زنده، اسکنر ابری یا صفحه Finance وصل نشده‌اند. برای تأیید ظرفیت باید adapter زنده، chain/address/fee و fork test اضافه شود. Flashbots وام‌دهنده نیست؛ در این نسخه هیچ bundle یا تراکنشی ارسال نمی‌شود.

## Endpointها

- GET /health: سلامت سبک Railway؛ اطلاعات حساس ندارد.
- GET /status: وضعیت و شمارنده‌ها؛ نیازمند Authorization: Bearer BOT_CONTROL_TOKEN.
- GET /analytics?limit=5000: گزارش replay و calibration؛ نیازمند همان توکن.
- GET /strategies: رجیستری راهبردها و وضعیت واقعی؛ اطلاعات حساس ندارد.
- GET /integrations: وضعیت adapter مخزن NadirAliOfficial و حالت اتصال Quote-only؛ اطلاعات حساس ندارد.
- POST /control/pause و /control/resume: نیازمند توکن کنترل.

برای حفظ تاریخچه بعد از redeploy، Railway Volume را به /data متصل و BOT_DATA_DIR=/data تنظیم کنید. بدون volume، فایل‌های runtime ممکن است با جایگزینی کانتینر از بین بروند.

## متغیرهای محیطی

BULLX_API_BASE_URL, BULLX_ACCESS_CODE, BULLX_DEVICE_ID, BOT_AI_TELEGRAM_BRIEF, BOT_ENABLED, BOT_SCAN_INTERVAL_MS, BOT_CAPACITY_REFRESH_MS, BOT_MIN_NET_PROFIT_USD, BOT_MIN_NET_PROFIT_PERCENT, BOT_ALERT_COOLDOWN_MS, BOT_MAX_ALERTS_PER_HOUR, BOT_CONTROL_TOKEN, BOT_DATA_DIR, BOT_PAIR_WHITELIST, BOT_PAIR_BLACKLIST, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.

کد فعال‌سازی/شناسه دستگاه و کلید Telegram را فقط به‌صورت Secret در محیط سرویس قرار دهید. کلید خصوصی کیف پول اصلاً برای این سرویس لازم نیست؛ این پروژه متغیر PRIVATE_KEY یا مسیر امضا ندارد.

## راه‌اندازی Railway

1. Repository Dumanboy/BULLX-ULTIMATE را به‌عنوان Persistent Service از شاخه موردنظر Deploy کنید.
2. BULLX_ACCESS_CODE و BULLX_DEVICE_ID را فقط در Secretهای سرویس ثبت کنید؛ آنها را در Chat یا Source کنترل نسخه قرار ندهید.
3. BOT_CONTROL_TOKEN قوی بسازید؛ BOT_ENABLED=true قرار دهید؛ برای نگهداری تاریخچه Volume را به /data متصل کنید.
4. پس از تأیید /health و /status، Telegram token و chat ID خودتان را در Secretها قرار دهید.
5. سرویس را در MONITOR_ONLY نگه دارید؛ هیچ مسیر امضا یا ارسال تراکنش در این کد وجود ندارد.

Railway deployment از این مکالمه انجام نشده است. APK نیز اسکن پس‌زمینه مستقل را اجرا نمی‌کند؛ ۲۴ساعته شدن سرویس نیازمند Deploy جداگانه و تنظیم Secretها در محیط هاست است.

## آزمون

npm ci
npm run test:bot

هر Quote یک تخمین است. رقابت، گس و هزینه L1، اسلیپیج واقعی، MEV، تغییر state، latency و revert می‌توانند نتیجه را تغییر دهند. این ماژول ممیزی امنیتی یا توصیه مالی نیست.


## گزارش تلگرام با Astra

- برای هر نامزد واجدشرایط، مانیتور می‌تواند از مسیر احراز هویت‌شدهٔ `/api/ai` یک خلاصهٔ فارسی کوتاه بگیرد و به همان پیام تلگرام اضافه کند.
- مسیر AI از Worker فعال استفاده می‌کند؛ پس `AI_GATEWAY_API_KEY` فقط باید به‌صورت Secret در Cloudflare Worker با نام `AI_GATEWAY_API_KEY` ثبت شود. کلید را در Android، GitHub یا متن پیام تلگرام قرار ندهید.
- برای خاموش‌کردن خلاصه‌سازی AI پیام‌های تلگرام، `BOT_AI_TELEGRAM_BRIEF=false` را در محیط سرویس قرار دهید. فراخوانی فقط پس از عبور نامزد از فیلترهای سود خالص و ظرفیت تأییدشده انجام می‌شود.
- این خلاصه‌سازی توضیحی است؛ مانیتور همچنان `MONITOR_ONLY` می‌ماند و امضا یا ارسال معامله انجام نمی‌دهد.
