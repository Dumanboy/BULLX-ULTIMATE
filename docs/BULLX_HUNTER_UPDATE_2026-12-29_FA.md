# گزارش ارتقای BULLX Hunter — 2026-12-29

## تغییرات کد در این شاخه

- حداقل سود خالص دلاری به ۵ دلار تغییر کرد؛ سود خالص کمتر از ۵ دلار پذیرفته نمی‌شود.
- حداقل درصد سود صفر است؛ شرط مستقل و سختِ سود خالص ۵ دلار همچنان اعمال می‌شود.
- دروازهٔ سود خالص فقط فرصت کاملاً قابل‌ارزیابی با سود خالص **حداقل ۵ دلار** را می‌پذیرد؛ مقدار کمتر از ۵ دلار، سود صفر/منفی، Quote ناقص یا هزینهٔ محاسبه‌نشده رد می‌شود.
- متغیرهای `BOT_MIN_NET_PROFIT_USD` و `BOT_MIN_NET_PROFIT_PERCENT` می‌توانند آستانه را افزایش دهند؛ هیچ‌کدام اجازهٔ کاهش کف ۵ دلار را ندارند.
- آزمون‌ها آستانهٔ ۴٫۹۹ دلار (رد)، ۵ دلار (قبول) و جلوگیری از کاهش کف توسط override را پوشش می‌دهند.

این تغییر به معنی ارسال معامله نیست. موتور مانیتور همچنان quote-only است و `liveExecutionEnabled=false` باقی می‌ماند.

## وضعیت اتصال‌های بررسی‌شده

| اتصال | وضعیت مشاهده‌شده | نقش مناسب در BULLX |
|---|---|---|
| GitHub | متصل؛ دسترسی خواندن/نوشتن مخزن تأیید شد | سورس، PR، CI |
| Railway | متصل؛ پروژهٔ BULLX Cloud Monitor و ۴ سرویس live مشاهده شد | اجرای مانیتور و سرویس‌های پایدار |
| Cloudflare | حساب متصل و قابل‌شناسایی | Worker، API و D1 |
| Base44 | برنامهٔ Bullx Tracker با وضعیت ready | داشبورد و کنترل‌پلین؛ فعلاً Paper Mode |
| Data | ابزار تحلیلی در دسترس | گزارش KPI، کیفیت داده و کارایی اسکن |
| Firecrawl | ابزار جست‌وجو/استخراج وب در دسترس | بررسی مستندات عمومی و منابع پروتکل |
| Aave | ابزار پروتکل در دسترس | دادهٔ بازار و ظرفیت‌های Aave |
| CoinMarketCap | ابزار دادهٔ بازار در دسترس | قیمت/روایت/دادهٔ بازار؛ منبع Quote اجرایی نیست |
| Floot | ابزار ساخت و استقرار اپ در دسترس | جایگزین ساخت اپ، نه موتور معاملاتی |
| Termalin | ابزار موجود، اما دسترسی سرور مسدود است؛ دورهٔ Pro تمام شده | فعلاً هیچ VPS از این اتصال قابل بررسی/مدیریت نیست |
| Hummingbot Condor / Gateway | سرویس در محیط Railway این پروژه پیدا نشد | نیازمند استقرار جداگانه و اتصال خصوصی Hummingbot API |

وجود ابزار در ChatGPT به‌تنهایی به معنی اتصال credential آن به BULLX Cloud Monitor نیست. هر اتصال خارجی باید در سرویس سمت سرور با Secretهای خودش پیکربندی و سپس با درخواست واقعی health/read-only تأیید شود.

## وضعیت واقعی Railway

پروژهٔ `BULLX Cloud Monitor` در محیط production این سرویس‌ها را دارد:

- `bullx-cloud-monitor`
- `bullx-readonly-engine-bridge`
- `Freqtrade`
- `octobot`

هر چهار سرویس در inventory زنده بودند و deployment آخر هرکدام `SUCCESS` گزارش شد. در این محیط، سرویس مستقلی با نام Hummingbot API، Condor یا Gateway وجود ندارد. این بررسی اثبات نمی‌کند که نمونه‌ای خارج از این پروژه/حساب وجود ندارد.

## موتور Hunter و ایجنت‌ها

شاخهٔ مانیتور شامل شش متخصص موازی و یک BULLX AI Supervisor است:

1. Hummingbot Scout — فقط خواندن connector/ticker؛
2. 0x Quote Auditor — قیمت indicative برای همان chain/token/amount؛
3. GoPlus Security — بررسی ریسک قرارداد توکن؛
4. RPC Threat Watcher — رخدادهای مدیریتی و امنیتی اخیر؛
5. Tenderly Simulator — فقط وقتی payload کامل تراکنش موجود باشد؛
6. MEV Guardian — فشار کارمزد و priority fee؛
7. BULLX AI Supervisor — رأی قطعی REJECT / REVIEW / MONITOR_ONLY و توضیح اختیاری AI.

اسکنر از worker pool تطبیقی و backpressure برای کنترل نرخ درخواست‌ها استفاده می‌کند. تعداد workerها به‌صورت نامحدود بالا برده نمی‌شود؛ محدودیت ارائه‌دهنده، CPU، خطاهای 429/503 و رقابت منابع باید رعایت شوند.

## شکاف‌های فنی که هنوز باید بسته شوند

- کاتالوگ Flash Loan شامل Aave V3، Morpho Blue، DODO V2، Spark, Balancer V2، Curve crvUSD، Aave GHO FlashMinter، Uniswap V3 pool flash، Uniswap V2 flash swap و ERC-3156 است؛ اما در دروازهٔ ظرفیت فعلی مانیتور، تأیید قابل‌قبول فقط برای Aave V3 و Morpho Blue پیاده‌سازی شده است. سایر نام‌ها در کاتالوگ، به معنی ظرفیت قابل‌استفاده یا تأیید وام نیستند.
- برای هر provider جدید باید منبع ظرفیت دقیق، token decimals، fee واقعی، callback، chain ID، آدرس و bytecode، fork test و allowlist مستقل وجود داشته باشد. موجودی Vault یا pool به‌تنهایی تضمین ظرفیت قابل‌وام نیست.
- Hummingbot API/Condor/Gateway هنوز روی Railway این پروژه مستقر نیستند؛ Hummingbot Scout با credentialهای API فقط read-only کار می‌کند. برای Gateway، معماری رسمی جدید مسیر را از Hummingbot API عبور می‌دهد؛ Condor مستقیماً Gateway را کنترل نمی‌کند.
- شاخهٔ حاضر با هفت ایجنت مستقرشده در Railway یکسان نیست تا وقتی PR ادغام و deployment موفق تأیید شود.
- نسخه‌های ثبت‌شده در مستندات نیاز به یکسان‌سازی دارند: root package برابر 1.15.0 است، درحالی‌که مستند معماری هفت‌ایجنت برچسب v1.21.0 دارد و README اصلی baseline کنسول 9.1.0 را ذکر می‌کند.

## Hummingbot به‌روز تا تاریخ گزارش

طبق Release Notes رسمی، Hummingbot Client و Gateway نسخهٔ 2.18.0 در 20 نوامبر 2026 منتشر شدند. Condor و Hummingbot API از انتشار پیوسته استفاده می‌کنند و نسخهٔ ثابت ندارند. این نسخه Agent Hub و ارتقای MCP 2.x / pydantic-ai 2.x را برای Condor ذکر می‌کند. Gateway نیز بهبودهای امنیتی ارسال Solana و redaction کلیدهای RPC را دارد.

- Release notes: https://hummingbot.org/release-notes/2.18.0/
- Condor architecture: https://hummingbot.org/blog/introducing-condor-the-open-source-harness-for-trading-agents/
- Gateway API: https://github.com/hummingbot/condor-docs/blob/main/api-reference/gateway.mdx

## موانع انتشار معاملهٔ واقعی

هیچ‌یک از تغییرات این شاخه live execution را فعال نمی‌کند. پیش از هر انتشار واقعی لازم است: آدرس Executor تأییدشده و مستقر، ABI/bytecode همسان، fork tests، شبیه‌سازی دقیق payload، signer ایزوله و محدود، kill switch، سقف ریسک و ممیزی مستقل کامل باشند. کلید خصوصی یا seed phrase نباید وارد چت، APK یا GitHub شود.

## آزمون

Workflow مربوط به `bot/**` روی push و pull request اجرا می‌شود و `npm run test:bot` و `node --check` را اجرا می‌کند. وضعیت قبولی باید از GitHub Actions همین شاخه/PR خوانده شود؛ ایجاد تغییر کد به‌تنهایی اثبات اجرای موفق تست نیست.

## Workerهای اضافه‌شده در به‌روزرسانی جدید

- یک اسلات اضافهٔ اسکن موازی به مقدار پیش‌فرض استخر افزوده شد (BOT_SCAN_WORKER_BONUS=1). تعداد Workerهای اسکن همچنان به تعداد وظایف واقعی محدود است و با پاسخ‌های 429/503 به‌صورت تطبیقی کاهش می‌یابد.
- یک Worker مستقل با شناسهٔ capacity-watcher-1 برای تازه‌سازی دوره‌ای ظرفیت Flash Loan در شبکه‌های پیکربندی‌شده اضافه شد. فاصلهٔ پیش‌فرض چرخه ۱۵ ثانیه و TTL پیش‌فرض snapshot برابر ۱۲۰ ثانیه است.
- درخواست‌های Aave و snapshot ارائه‌دهندگان در صف‌های جداگانه با فاصلهٔ حداقل ۱۰٫۵ و ۱۲٫۵ ثانیه قرار می‌گیرند تا درخواست موازی باعث rate-limit سراسری API نشود.
- وضعیت Worker نقدینگی در endpointهای /health و /status شامل شمار چرخه‌ها، خطاها، آخرین شبکه و زمان آخرین به‌روزرسانی نمایش داده می‌شود.
- Worker جدید صرفاً پایش/خواندن داده و اسکن Quote انجام می‌دهد؛ هیچ امضای تراکنش یا ارسال معامله‌ای فعال نمی‌کند.