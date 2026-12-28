# معماری یکپارچهٔ پلاگین‌ها و زیرساخت BULLX

**هدف:** تجمیع منابع بلاکچین، نقدینگی، دادهٔ بازار، هوش مصنوعی، کنترل ریسک و زیرساخت در یک معماری قابل‌ردیابی. این سند وضعیت اتصال واقعی را از ابزارهای صرفاً پژوهشی/توسعه‌ای جدا می‌کند.

## ۱) لایهٔ زیرساخت و استقرار

| سرویس | نقش در BULLX | وضعیت |
|---|---|---|
| GitHub | مخزن اصلی، Pull Request، تست و Build APK | متصل؛ دسترسی نوشتن تأیید شده |
| Cloudflare Workers | API، اسکن Quote، Finance read layer، AI binding | متصل؛ Workerهای BULLX فعال |
| Cloudflare D1 | مجوزها و داده‌های عملیاتی | متصل به Worker |
| Railway | Cloud Monitor پیوسته، اسکن پس‌زمینه، Telegram و API کنترل | متصل؛ سرویس BULLX موجود |
| Base44 | Bullx Tracker، داشبورد وب و AI review | متصل؛ برنامهٔ Bullx Tracker موجود |
| Android | رابط موبایل، نمایش وضعیت و کنترل کاربر | مصرف‌کنندهٔ APIهای سمت سرور |

کلیدهای سرویس باید فقط در Secret/Variables همان سرویس قرار بگیرند؛ نه در APK، GitHub source، لاگ یا چت. اتصال ابزار ChatGPT به حساب، به‌تنهایی به APK اجازهٔ فراخوانی آن ابزار را نمی‌دهد.

## ۲) رجیستری منابع Flash Loan / Flash Swap

API مالی Worker در مسیر `GET /api/flash-loans/providers` گروه‌های زیر را به‌صورت خواندنی بررسی می‌کند:

| گروه | منابع | معنا و محدودیت داده |
|---|---|---|
| core | Morpho Blue، DODO V2 | موجودی Singleton مورفو ظرفیت هر بازار نیست؛ poolهای DODO به‌صورت read-only کشف می‌شوند |
| lending | SparkLend، Balancer V2، Curve crvUSD FlashLender، Aave GHO FlashMinter | Spark فقط Ethereum؛ موجودی Vault بالانسر upper bound است؛ ERC-3156 نیازمند lender ثبت‌شده است |
| dex | Uniswap V3 / PancakeSwap V3 | موجودی Pool upper bound است، نه تضمین نقدینگی قابل‌اجرا |
| direct | Aave V3 | مسیر جداگانهٔ `GET /api/flash-loans/liquidity` و خواندن Reserve/eligibility |

فایل `flashloan/src/provider-catalog.js` مرجع واحد نوع منبع، callback، read API، شیوهٔ سنجش ظرفیت و وضعیت اجرای آن است. endpoint جدید Railway یعنی `GET /providers` همین رجیستری را به‌شکل read-only منتشر می‌کند. این کاتالوگ با snapshot ظرفیت زنده یکی نیست؛ برای مبلغ واقعی باید endpoint مالی همان شبکه و دارایی فراخوانی و دوباره تازه‌سازی شود.

**تفکیک ضروری:** ERC-3156 یک استاندارد callback است، نه یک lender جهانی. Uniswap V2/V3 flash swap/pool flash با lender عمومی ERC-3156 یکسان نیست. DeFi Saver یک orchestrator است نه lender مستقل. dYdX Solo قدیمی و Furucombo عمومی به‌عنوان قابلیت اجرایی پشتیبانی نمی‌شوند.

## ۳) منابع دادهٔ بازار و سیگنال

| منبع | چه چیزی می‌دهد | اتصال به خود برنامه |
|---|---|---|
| CoinMarketCap | قیمت، ارزش بازار، حجم، تکنیکال، رویداد و خبر | کد endpointهای بازار/DEX در Worker وجود دارد؛ Secret اختصاصی CMC در تنظیمات فعلی Worker دیده نشد، پس پاسخ زندهٔ این مسیر هنوز باید با API رسمی و اعتبارنامهٔ معتبر تأیید شود |
| Aave | بازارها، reserveها، نرخ‌ها، سقف‌ها و نقدینگی | پلاگین Aave برای پژوهش همین گفتگو متصل است؛ Worker نیز خواندن on-chain Aave V3 دارد |
| CoinMarketCal | رویدادها، لیستینگ‌ها و تغییرات پروتکل | پلاگین ChatGPT متصل و سهمیهٔ فعلی آن قابل‌مشاهده است؛ برای مصرف مستقیم اپ باید API credential در Secret سرور و adapter مستقل اضافه شود |
| copy.top | smart-money flow، wallet/trader signal و hot index | برای تحلیل در ChatGPT قابل‌استفاده است؛ هنوز منبع مستقیم BULLX Worker نیست |
| LedgerBrain KYT | غربالگری آدرس و تراکنش، exposure و risk alert | ابزار KYT متصل است و ممکن است credit مصرف کند؛ اجرای screening در اپ به API/account integration جداگانه نیاز دارد |
| Ethskills | روش ممیزی قرارداد و رجیستری آدرس‌های شناخته‌شده | برای توسعه و بازبینی کد استفاده می‌شود؛ جایگزین fork test یا ممیزی انسانی نیست |

داده‌های ChatGPT plugin مستقیماً از داخل APK قابل‌فراخوانی نیستند. برای هر منبعی که باید در پس‌زمینهٔ اپ اجرا شود، API رسمی ارائه‌دهنده، مجوز استفاده، rate-limit و کلید سروری لازم است.

## ۴) لایهٔ توسعه و هوش مصنوعی

- **Superpowers:** روش کار plan → TDD → implementation → validation.
- **OpenAI Developers:** قراردادهای API، Responses و طراحی ایمن AI.
- **Context7:** مستندات به‌روز کتابخانه‌ها و SDK.
- **Code Generator:** type/schema و قراردادهای ورودی/خروجی.
- **Ethskills audit:** چک‌لیست‌های تخصصی EVM برای flash loan، AMM، access control، oracle و arithmetic.
- **Cloudflare Workers AI:** AI binding سمت Worker.
- **NVIDIA NIM:** adapter در Cloud Monitor وجود دارد، اما تا زمانی که سه مقدار `NVIDIA_NIM_BASE_URL`، `NVIDIA_NIM_API_KEY` و `NVIDIA_NIM_MODEL` در Railway Secret ثبت نشوند فعال نیست.
- **OpenAI Responses در Railway:** کد پشتیبانی دارد؛ `OPENAI_API_KEY` در متغیرهای فعلی Railway ثبت نشده است. Base44 AI Gateway مسیر مستقلی برای داشبورد است.

خروجی AI فقط تحلیل/توضیح ریسک است. AI اجازهٔ تغییر عدد Quote، ظرفیت واقعی lender، محدودیت‌های قطعی یا مجوز امضا ندارد.

## ۵) مسیر داده

1. Android و Base44 درخواست را به API امن Cloudflare می‌فرستند.
2. Cloudflare زنجیره، بلاک، pool، قیمت، fee و ظرفیت read-only را از منابع سروری می‌خواند.
3. Railway همهٔ جفت‌ها و اندازه‌های پیکربندی‌شده را پایش، Quoteها را ثبت و فقط فرصت‌های واجد شروط قطعی را امتیازدهی می‌کند.
4. Provider Registry نوع lender و سطح شواهد هر منبع را مشخص می‌کند.
5. Risk Engine هزینه‌ها، staleness، ظرفیت، strategy metadata و عدم قطعیت را بررسی می‌کند.
6. AI صرفاً توضیح محدود و sanitized ارائه می‌کند.
7. UI، منبع، شبکه، بلاک، زمان مشاهده و نوع شواهد را نشان می‌دهد.

## ۶) کنترل‌های اجباری

- منبع، chainId، بلاک، زمان مشاهده، آدرس دارایی، decimals، مبلغ خام و نرمال‌شده و مدل fee باید همراه هر پاسخ نگهداری شوند.
- مقدار ناموجود برابر صفر فرض نمی‌شود؛ «نامعلوم» و «عدم پوشش» وضعیت‌های جداگانه‌اند.
- balance یک Vault/Pool به‌تنهایی ظرفیت قابل‌اجرا نیست.
- قبل از هر اجرای واقعی باید quote دقیق، ظرفیت همان asset/amount، gas، L1 data fee، lender premium، slippage، MEV، deadline و simulation در یک state تازه بررسی شوند.
- تمام فلگ‌های اجرای زنده در کاتالوگ خاموش‌اند. این تغییر فقط رجیستری و observability را بهبود می‌دهد؛ Executor را deploy یا فعال نمی‌کند.

## ۷) دسترسی‌های اضافی لازم برای فاز بعد

برای فاز اول رجیستری و endpoint وضعیت، دسترسی جدیدی لازم نیست. برای توسعهٔ منابع اختیاری به runtime:
- CoinMarketCap API key را در Cloudflare Worker Secret ثبت کن تا پاسخ زندهٔ endpointهای CMC قابل تأیید شود.
- CoinMarketCal API credential را در Cloudflare Secret ثبت کن تا رویدادها داخل اپ هم قابل‌مصرف شوند.
- در صورت نیاز به simulation مستقل، حساب و API key رسمی Tenderly یا سرویس معادل را در Secret سمت سرور فراهم کن.
- برای RPC اختصاصی، Alchemy یا QuickNode account/project و endpointهای chain را فقط در Railway/Cloudflare Secret ثبت کن.
- برای فعال‌شدن NVIDIA NIM، سه مقدار ذکرشده را در Railway Secret ثبت کن.

هیچ‌کدام از کلیدها را در پیام چت ارسال نکن؛ از صفحهٔ Secrets/Variables همان سرویس استفاده کن.
