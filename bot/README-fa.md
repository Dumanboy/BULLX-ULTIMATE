# BULLX Autonomous Scanner 1.12.0

این سرویس Node.js از اپ اندروید جداست. پس از Deploy روی یک میزبان persistent، می‌تواند بدون باز بودن اپ به‌صورت پیوسته Quoteهای API فعلی BULLX را بخواند، ظرفیت قابل‌تأیید Aave/Morpho را بررسی کند، تاریخچه بسازد و هشدار بدهد. این سورس در این تغییر Deploy نشده و هنوز در حال اجرا نیست.

## قابلیت‌های پیاده‌سازی‌شده

- دریافت تمام شبکه‌ها، توکن‌ها، جفت‌ها، جهت‌ها و اندازه‌هایی که API در GET /api/scan-options منتشر می‌کند؛ Universe هر ۱۵ دقیقه بازخوانی می‌شود و در خطای موقت، فهرست قبلی حفظ می‌شود.
- فیلتر whitelist/blacklist جفت‌ها با BOT_PAIR_WHITELIST و BOT_PAIR_BLACKLIST؛ مقادیر comma-separated مانند WETH/USDC یا arbitrum:WETH/USDC.
- اسکن Quote با حداقل فاصله ۱۵٫۵ ثانیه بین درخواست‌های اسکن، مطابق rate-limit فعلی Worker.
- طبقه‌بندی Cross-DEX و Fee-tier فقط وقتی metadata واقعی venue/pool/fee از API برگردد.
- حداقل پیش‌فرض فرصت برای هشدار: ۱ دلار سود خالص تخمینی و ۱٪؛ مقادیر قابل افزایش با Secretهای BOT_MIN_NET_PROFIT_USD و BOT_MIN_NET_PROFIT_PERCENT.
- بررسی ظرفیت Aave V3، Morpho Blue، Curve crvUSD و GHO FlashMinter فقط با فیلدهای منبع و نوع وام دقیق؛ موجودی Vault در Balancer به‌عنوان سقف تضمین‌شده پذیرفته نمی‌شود.
- ثبت تاریخچه Quote در JSONL با allowlist فیلدها؛ کلید API، activation code و wallet key ذخیره نمی‌شوند.
- گزارش /analytics شامل quote replay، pass-rate، mean/median/p95، بدترین Quote منفی و threshold heuristic با holdout زمانی ۷۰/۳۰.
- cooldown هشدار، سقف هشدار ساعتی، Telegram، توقف/ادامه کنترل‌شده و health/status endpoint.

## دامنه و وضعیت خودکارسازی

- موتور اسکن به‌صورت پیوسته همهٔ شبکه‌ها و دارایی‌هایی را که Worker در `/api/scan-options` منتشر می‌کند، با اندازه‌های اعلام‌شدهٔ همان API گردش می‌دهد و فهرست را هر ۱۵ دقیقه تازه می‌کند.
- «همهٔ توکن‌ها» به معنی همهٔ دارایی‌های ثبت‌شده در رجیستری BULLX است، نه کشف تمام قراردادهای ERC-20 در تمام زنجیره‌ها.
- حالت این نسخه `AUTONOMOUS_SCAN_ONLY` است. این مانیتور نمی‌تواند وام بگیرد، کلید را امضا کند یا تراکنش بفرستد؛ برای اجرای واقعی هنوز Executor مستقر و کدبایت تأییدشده، ABI سازگار، adapterهای تأییدشده، RPC و امضاکنندهٔ امن لازم است.
- معاملات بی‌نهایت، بدون سقف هر معامله و بدون حد زیان روزانه در طراحی امن این ربات وجود ندارد. هر موتور اجرای واقعی باید سقف معامله، حجم روزانه، تعداد معاملات، هزینه گس، لغزش و توقف اضطراری داشته باشد.

## وضعیت راهبردها

| راهبرد | وضعیت | توضیح |
|---|---|---|
| Cross-DEX | Quote-only؛ وابسته به پاسخ API | مقایسه venue/poolهای متفاوت در همان جفت و شبکه |
| Fee-tier | Quote-only؛ مشروط | همان DEX با fee tier متفاوت که باید صریح در پاسخ API باشد |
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


## اتصال Manuel Flash Arb (Arbitrum)

- منبع: https://github.com/manuelinfosec/flash-arb-bot ؛ نسخهٔ بررسی‌شده: dd89d1ccfefb4a7ec34d993ec3ee7fa27ac865f5 ؛ مجوز MIT.
- آداپتر BULLX فقط روی Arbitrum (Chain ID 42161)، مسیر دارای metadata صریح Uniswap V3 و SushiSwap V2، آدرس canonical هر دو Pool و fee tier پشتیبانی‌شدهٔ Uniswap V3 را طبقه‌بندی می‌کند.
- نامزد باید از فیلتر فعلی سود خالص BULLX عبور کند و ظرفیت قابل‌تأیید Aave V3 برای همان دارایی/مقدار را داشته باشد. سایر شبکه‌ها یا Quoteهای ناقص به این راهبرد نسبت داده نمی‌شوند.
- داده از API فعلی Quote در BULLX Worker می‌آید؛ این اتصال، موتور upstream را با کلید و signer خودش کپی یا اجرا نمی‌کند.
- حالت QUOTE_ONLY است. هیچ قرارداد upstream مستقر نشده، هیچ کلید خصوصی در Railway یا APK وجود ندارد و مسیر امضا/ارسال تراکنش همچنان hard-disabled است.
- endpoint عمومی GET /integrations وضعیت ماژول را گزارش می‌کند. برای خاموش‌کردن طبقه‌بندی، متغیر محیطی BOT_MANUEL_FLASH_ARB_ENABLED=false را تنظیم کنید.
- قرارداد upstream در README خودش unaudited معرفی شده و کنترل‌های per-asset limit، router/token allowlist و pause موردنیاز BULLX را ندارد؛ بنابراین قرارداد آن برای اجرای واقعی استفاده نمی‌شود.
