# موتور فلش‌لون چندارائه‌دهنده Flash Loan

این ماژول، لایهٔ مستقل اجرای اتمیک فلش‌لون برای مخزن Flash Loan است. فایل‌های قبلی اسکنر، اپ اندروید و Cloudflare را جایگزین نمی‌کند.

## وضعیت ادغام

| ارائه‌دهنده | callback در قرارداد | ظرفیت خواندنی | محدودیت |
|---|---|---|---|
| Aave V3 | `executeOperation` / `flashLoanSimple` | اتصال به دادهٔ Reserve موجود در Finance | فلش‌لون فقط برای Reserve فعال و مجاز |
| EIP-3156 | `onFlashLoan` | `maxFlashLoan` و `flashFee` | هر lender باید جداگانه ثبت و تأیید شود |
| Morpho Blue | `onMorphoFlashLoan` | موجودی واقعی توکن در Singleton | ظرفیت بازار و موجودی Singleton یکی نیستند؛ کارمزد callback فعلی صفر است |
| Balancer V2 | `receiveFlashLoan` | موجودی توکن در Vault | fee واقعی از callback همان تراکنش دریافت می‌شود |

در حال حاضر این کد **در مخزن ثبت شده ولی روی هیچ شبکه‌ای deploy نشده است**. آدرس‌های Provider عمداً خالی‌اند. APK این مرحله فقط وضعیت/ظرفیت‌های خواندنی را نمایش می‌دهد؛ تا پیش از استقرار و آزمون، ارسال فلش‌لون واقعی فعال نیست.

## معماری

- `BullxMultiProviderFlashExecutor.sol`: دریافت یک دارایی، دریافت callback از Provider مجاز، اجرای مسیر حداکثر پنج مرحله‌ای از طریق Adapterهای allowlist شده، کنترل خروجی هر مرحله و تضمین بازپرداخت + حداقل سود on-chain.
- `BullxUniswapV3Adapter.sol`: Adapter تک‌مرحله‌ای Uniswap-V3-style؛ برای هر Router تأییدشده یک نمونهٔ جدا deploy می‌شود.
- `src/provider-probes.js`: خواندن ظرفیت EIP-3156، موجودی Morpho Singleton، موجودی Balancer Vault و اطلاعات Aave Reserve/fee.
- `src/economics.js`: محاسبهٔ سود خالص با BigInt. هزینهٔ گس، L1، اسلیپیج و MEV باید به واحد پایهٔ دارایی وام تبدیل شوند.
- `config/providers.example.json`: الگوی خاموش و بدون آدرس قرارداد؛ آدرس را حدس نمی‌زند.

## کنترل‌های ایمنی

- حالت پیش‌فرض فقط مشاهده است؛ کلید خصوصی در مخزن، APK یا فایل نمونه وجود ندارد.
- فقط Provider، دارایی و Adapter با allowlist قابل استفاده‌اند.
- callback با Provider، initiator، asset، amount و hash دادهٔ همان درخواست تطبیق داده می‌شود.
- هر مسیر باید در همان دارایی وام شروع و تمام شود.
- حداقل خروجی هر leg، سقف fee، deadline، سقف هر معامله، حجم روزانه، تعداد معاملات روزانه و cooldown کنترل می‌شوند.
- قرارداد بدون callback معتبر، با callback تکراری یا با سود ناکافی revert می‌کند.
- سود به آدرس immutable تعیین‌شده هنگام deploy پرداخت می‌شود.
- pause و انتقال مالکیت دو مرحله‌ای وجود دارد.
- این قرارداد generic-call یا arbitrary target ندارد؛ Adapterهای از پیش allowlist شده تنها مرز اجرای سواپ‌اند.

## نکتهٔ مهم دربارهٔ سود

`minProfit` داخل قرارداد، سود توکنی پس از تسویهٔ اصل وام و fee را کنترل می‌کند؛ قرارداد هزینهٔ گس، هزینهٔ L1، MEV، مالیات، تأخیر و ریسک قیمت را به‌طور خودکار به USD تبدیل نمی‌کند. ربات باید همهٔ این هزینه‌ها را پیش از ساخت Plan محاسبه کند و `minProfit` را با حاشیهٔ کافی تعیین کند. مثبت‌بودن یک quote تضمین سود نیست.

## توسعه و تست

نیازمند Node.js 20+ است:

```bash
cd flashloan
npm install
npm test
npm run compile
```

تست‌های فعلی، محاسبات و قواعد پایه را بررسی می‌کنند. موفقیت کامپایل یا unit test به معنای audit، fork test، بررسی آدرس‌های شبکه یا آمادگی تولید نیست.

## چک‌لیست پیش از هر اجرای واقعی

1. آدرس Pool/Vault/Singleton را فقط از deployment registry رسمی دریافت و chain ID و bytecode را تأیید کنید.
2. Reserve فعال، flashLoanEnabled، نقدینگی، decimals و fee را همان بلاک اجرای تراکنش بخوانید.
3. آدرس‌های Adapter/Router/Quoter را با منابع رسمی و bytecode بررسی و allowlist کنید.
4. روی fork همان شبکه، مسیر موفق، مسیر زیان‌ده، fee زیاد، callback جعلی، callback تکراری، توکن نامتعارف، اسلیپیج و توقف اضطراری را تست کنید.
5. ممیزی انسانی مستقل و تست canary با سقف بسیار کوچک انجام دهید.
6. کلید اجرای سرور را در secret manager محلی/سرور نگه دارید؛ نه در GitHub، APK، Cloudflare Worker یا چت. کیف پول موبایل باید فقط امضای موردنیاز را با تأیید صریح کاربر بفرستد.

## ارزیابی منابع ارسالی

- `samnang/flash-loan-examples`: مخزن MIT آموزشی با نمونه‌های ERC-3156 و mock lender/minter. از آن به‌عنوان منبع فهم interface و callback pattern استفاده شد؛ mock lender آموزشی آن مسیر تولید Flash Loan نیست.
- `AryaSingh22/The-Flash-Loan`: راهنمای معماری Polygon V2، replay/backtest و کنترل‌های محدود؛ در مخزن بررسی‌شده فایل LICENSE مستقل وجود نداشت، بنابراین کد آن کپی نشده و منطق این ماژول مستقل نوشته شده است. README خودش اجرای تراکنش را unaudited توصیف می‌کند.
- `topics/crypto-collateral-loans`: صفحهٔ دسته‌بندی GitHub است، نه یک کتابخانهٔ قابل merge؛ برای تفکیک وام وثیقه‌ای از flash loan استفاده شد.
- `topics/flash-loan-btc`: موضوع GitHub است، نه یک پروتکل. نتایج مرتبطِ پیدا شده شامل ابزارهای fake-balance/fake-transaction بود؛ عمداً وارد Flash Loan نشده‌اند. BTC بومی را نباید با WBTC یا BTC-token در یک شبکهٔ EVM یکی دانست.

## سلب مسئولیت فنی

این پیاده‌سازی یک پایهٔ توسعه است، نه نرم‌افزار ممیزی‌شده یا توصیهٔ سرمایه‌گذاری. قرارداد را با سرمایهٔ واقعی اجرا نکنید تا زمانی که تست fork، بررسی کد، بررسی deploymentها و ممیزی مستقل کامل شده باشند.
