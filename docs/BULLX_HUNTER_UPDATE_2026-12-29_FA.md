# گزارش ارتقای BULLX Hunter — 2026-12-29

## سیاست سود شکارچی

- هیچ حداقل مبلغ دلاری یا درصدی برای سود تعیین نشده است.
- هر فرصت فقط وقتی واجد شرایط است که **سود خالص محاسبه‌شده بزرگ‌تر از صفر**، برچسب `ESTIMATED_NET_PROFIT` و مدل هزینه کامل باشد.
- سود صفر/منفی، دادهٔ ناقص، کارمزد یا گسِ محاسبه‌نشده و Quote غیرقابل‌ارزیابی رد می‌شود.
- متغیرهای قدیمی `BOT_MIN_NET_PROFIT_USD` و `BOT_MIN_NET_PROFIT_PERCENT` دیگر خوانده نمی‌شوند و در API/وضعیت نیز آستانهٔ عددی گزارش نمی‌شود.
- بازپخش تاریخچه نیز تمام Quoteهای خالص مثبت را بدون فیلتر مبلغ می‌شمارد؛ کالیبراسیون آستانه بخشی از مسیر فعال تصمیم‌گیری نیست.

این سیاست به معنی ارسال معامله نیست. موتور مانیتور همچنان quote-only است و `liveExecutionEnabled=false` باقی می‌ماند.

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

- کاتالوگ شامل Aave V3، Morpho Blue، DODO V2، SparkLend، Balancer V2، Curve crvUSD، Aave GHO FlashMinter، Uniswap V3 pool flash، Uniswap V2 flash swap و ERC-3156 است. در دروازهٔ ظرفیت، مسیرهای دارای شواهد کافی برای Aave V3، Morpho Blue، SparkLend، Curve crvUSD، GHO FlashMinter و Uniswap V3 با تطبیق دقیق آدرس توکن و timestamp تازه قابل ارزیابی‌اند. DODO V2 تا دریافت fee preview همان استخر و Balancer تا اثبات ظرفیت قابل‌اجرا از تصمیم سودآوری کنار گذاشته می‌شوند.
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
- یک Worker مستقل با شناسهٔ capacity-watcher-1 برای تازه‌سازی دوره‌ای ظرفیت Flash Loan در شبکه‌های پیکربندی‌شده اضافه شد. فاصلهٔ پیش‌فرض چرخه ۱۵ ثانیه و TTL پیش‌فرض snapshot برابر ۹۰ ثانیه و حداکثر سن مجاز داده در دروازهٔ ریسک ۱۸۰ ثانیه است.
- درخواست‌های Aave و snapshot ارائه‌دهندگان در صف‌های جداگانه با فاصلهٔ حداقل ۱۰٫۵ و ۱۲٫۵ ثانیه قرار می‌گیرند تا درخواست موازی باعث rate-limit سراسری API نشود.
- وضعیت Worker نقدینگی در endpointهای /health و /status شامل شمار چرخه‌ها، خطاها، آخرین شبکه و زمان آخرین به‌روزرسانی نمایش داده می‌شود.
- Worker جدید صرفاً پایش/خواندن داده و اسکن Quote انجام می‌دهد؛ هیچ امضای تراکنش یا ارسال معامله‌ای فعال نمی‌کند.

## سخت‌سازی جدید پس از ممیزی ۲۹ دسامبر

- taskهای اسکن اکنون آدرس واقعی قرارداد input/output را از scan-options دریافت می‌کنند و به connector می‌فرستند؛ نتیجهٔ scan با آدرس ورودی task غنی می‌شود تا تصمیم ظرفیت بر پایهٔ نماد تنها نباشد.
- تطبیق ظرفیت برای Aave و سایر providerها به آدرس ۲۰ بایتی توکن و نماد نیاز دارد. نبود آدرس یا اختلاف قرارداد موجب رد ظرفیت می‌شود.
- Aave از فیلد observedAt و کاتالوگ providerها از checkedAt ارزیابی می‌شوند. snapshot بدون timestamp، بیش‌ازحد قدیمی یا با timestamp آینده رد می‌شود. آستانهٔ پیش‌فرض تازگی ۱۸۰ ثانیه است.
- وضعیت /status جزئیات تازگی هر منبع به تفکیک شبکه را نشان می‌دهد؛ /health فقط شمار fresh/stale/error/missing را افشا می‌کند.
- ثبت quote-history در یک صف تک‌پردازه سری شده و فشرده‌سازی با فایل موقت و rename اتمیک انجام می‌شود تا appendهای هم‌زمان هنگام compact از بین نروند.
- Cloudflare Worker نسخهٔ ۸۰ منتشر شده است؛ endpoint scan-options آدرس قراردادهای عمومی پیکربندی‌شده را نیز برمی‌گرداند. Bindingهای قبلی AI، D1 و secret_text در نسخهٔ جدید حفظ شده‌اند.
- Commit کد: a783d9cf371b535df7e4c0ef2930e0df1b1bbde0. تست Cloud Monitor: ۱۰۰ از ۱۰۰ موفق. ساخت APK در زمان این گزارش هنوز در حال اجرا بود.


## Commit سیاست سود مثبت بدون حداقل مبلغ

- منطق ریسک و راهبرد، هر سود خالص مثبت را می‌پذیرد و هیچ مبلغ یا درصد حداقلی اعمال نمی‌کند.
- خلاصهٔ تاریخچه بدون مقدار حداقل محاسبه می‌شود و endpoint فعال دیگر خروجی پیشنهاد حداقل مبلغ را برنمی‌گرداند.
- تست‌های جدید سودهای ۰٫۰۱ دلار و ۰٫۰۰۰۰۰۱ دلار را می‌پذیرند و سود صفر/منفی را رد می‌کنند.
