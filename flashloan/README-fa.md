# موتور مالی و اجرای BULLX

این ماژول توسعه‌ای، اسکن و محاسبات چندارائه‌دهنده را از اجرای روی زنجیره جدا نگه می‌دارد. صرف وجود کد یا موفقیت کامپایل به معنی فعال بودن وام، وجود نقدینگی، سودآوری یا آمادگی تولید نیست.

## قابلیت‌های منبع

| قابلیت | پیاده‌سازی | وضعیت اتصال |
|---|---|---|
| Aave V3 | flashLoanSimple / executeOperation | چارچوب callback و خواندن Reserve موجود؛ بدون قرارداد Deploy‌شده |
| EIP-3156 | maxFlashLoan، flashFee و onFlashLoan | probe و callback موجود؛ هر lender باید جداگانه بررسی شود |
| Morpho Blue | flashLoan / onMorphoFlashLoan | خواندن موجودی Singleton؛ موجودی Singleton سقف وام هر بازار نیست |
| Balancer V2 | flashLoan / receiveFlashLoan | callback و probe موجود؛ fee واقعی از callback همان تراکنش است |
| Uniswap V2-style Flash Swap | uniswapV2Call و pancakeCall | قرارداد جدا و محاسبات BigInt اضافه شده؛ هنوز Deploy نشده و API/اپ به آن وصل نیست |
| Flashbots | eth_sendBundle، eth_callBundle و mev_sendBundle | سازندهٔ درخواست، امضای Auth و relay client اضافه شده؛ ارسال از اپ خاموش است |
| Uniswap V3 | Adapter جداگانه و allowlist | در موتور فلش‌لون موجود؛ فقط قراردادها/آدرس‌های تأییدشده باید ثبت شوند |

## V2 Flash Swap

- قرارداد BullxUniswapV2FlashSwapExecutor.sol یک دارایی را از Pair مجاز دریافت می‌کند، با دو Router مجاز مسیر asset → intermediate → asset را اجرا می‌کند، سپس همان دارایی را با کارمزد Pair بازمی‌گرداند.
- Pair باید با Factory مجاز تطبیق داده شود؛ callback فقط از Pair مورد انتظار و با sender خود قرارداد، دادهٔ دقیق Plan، مقدار و جهت توکن مورد انتظار پذیرفته می‌شود.
- نسبت کارمزد برای هر Factory جداگانه تنظیم می‌شود؛ 997/1000 را برای Pancake یا سایر فورک‌ها بدون بررسی به‌کار نبرید.
- v2-flash-swap.js صرفاً محاسبات reserve/fee/quote را با BigInt انجام می‌دهد. خروجی quote شبیه‌سازی اجرای واقعی نیست.

## Flashbots

- relay رسمی Ethereum Mainnet: https://relay.flashbots.net
- relay رسمی Sepolia: https://relay-sepolia.flashbots.net
- احراز هویت با کلید مستقل Auth و هدر X-Flashbots-Signature انجام می‌شود؛ این کلید نباید کلید کیف پول عملیاتی یا دارای دارایی باشد.
- کد relay فقط تراکنش خامِ از قبل امضاشده را می‌پذیرد. هیچ کلید خصوصی در این کتابخانه، APK یا فایل نمونه نگهداری نمی‌شود.
- قبل از ارسال Bundle، آن را با eth_callBundle روی state و target block مشخص شبیه‌سازی کنید؛ قیمت گس، L1 data، fee و slippage باید در همان بلاک برآورد و سود خالص پس از حاشیهٔ MEV مثبت باشد.

## منابع ارسالی و مجوز

جزئیات بررسی شش مخزن در docs/THIRD_PARTY_INTEGRATION_REVIEW_2026-12-25.md آمده است. دو مخزن فاقد فایل مجوز صریح و یک پروژه AGPL قدیمی را کپی نکردیم. مخازن قدیمی Aave V1 و V2 Solidity 0.6 نیز با معماری فعلی ethers v6 / Solidity 0.8 ادغام مستقیم نشده‌اند. بخش‌های جدید BULLX با تکیه بر رابط‌های پروتکل و مستندات رسمی مستقل نوشته شده‌اند.

## تنظیم پیش‌فرض

providers.example.json در حالت observe باقی می‌ماند. آدرس‌های رسمی Aave V3، Balancer V2 و Uniswap V2 با بررسی runtime code در شش شبکه تکمیل شده‌اند؛ read-only probe/quote قابل استفاده است، اما همهٔ فلگ‌های اجرایی lender/factory/router خاموش و assets/adapters/operators خالی‌اند. قبل از استفاده باید آدرس رسمی هر شبکه، chain ID، bytecode، fee و دارایی‌های استاندارد به شکل مستقل تأیید شوند.

## تست و کامپایل

نیازمند Node.js 20+ است:

```bash
cd flashloan
npm install
npm test
npm run compile
```

تست unit و compile جایگزین fork test، بررسی امنیتی انسانی یا ممیزی مستقل نیستند.

## رجیستری آدرس و استقرار Executor

- `config/providers.verified-addresses.json` آدرس‌های Aave V3، Balancer V2 و Uniswap V2 را از رجیستری‌های رسمی نگه می‌دارد. این یک رجیستری آدرس برای probe/quote است؛ مقدار `runtimeCodeVerified` عمداً false می‌ماند تا بررسی RPC انجام شود.
- `npm run verify:addresses` برای هر شبکه `RPC_<CHAIN_ID>` را می‌خواند، chainId را تطبیق می‌دهد و برای هر قرارداد `eth_getCode` و hash کد اجرا را ثبت می‌کند. خروجی غیر از `RUNTIME_CODE_PRESENT` به معنی توقف است.
- هر دو Executor اکنون در زمان deploy در حالت paused شروع می‌شوند و تا تنظیم محدودیت مستقل هر دارایی و allowlist نمی‌توانند معامله کنند. سقف‌های هر دارایی باید با واحد پایهٔ همان توکن تعریف شوند.
- `npm run deploy:paused` فقط از محیط محلی استفاده می‌کند. `DEPLOYER_PRIVATE_KEY` را در Termux/سیستم محلی و نه در Chat، GitHub source، APK یا Railway وارد کنید. ابتدا dry-run را بخوانید؛ فقط پس از تطبیق شبکه، آدرس دریافت سود و هزینه گس، `BULLX_CONFIRM_DEPLOY=YES` را در همان shell محلی تنظیم کنید. قرارداد صرفاً paused deploy می‌شود و lender/asset/adapter/operator را allowlist نمی‌کند.
- اسکریپت deploy از یک شبکه در هر اجرا پشتیبانی می‌کند. هیچ آدرسی برای Executor در رجیستری ثبت نشده تا زمانی که تراکنش واقعی و runtime bytecode از RPC تأیید شود.

## توسعهٔ تکمیلی V3 و طبقه‌بندی ارائه‌دهنده‌ها

- قرارداد Multi-Provider مسیر مستقل `UNISWAP_V3_POOL` و callback `uniswapV3FlashCallback(fee0, fee1, data)` دارد. Pool باید از قبل به‌عنوان provider مجاز ثبت شود و دارایی وام باید دقیقاً `token0` یا `token1` آن Pool باشد.
- `src/uniswap-v3-flash.js` کارمزد را با مخرج 1,000,000 و گردکردن رو به بالا محاسبه می‌کند. `probeUniswapV3FlashPool` مقدار `token0`، `token1`، fee، نقدینگی فعال، موجودی توکن و شماره بلاک را هم‌زمان می‌خواند؛ موجودی توکن فقط upper bound است، نه ظرفیت قطعی قابل اجرا.
- `src/provider-catalog.js` نوع و وضعیت تمام منابع را در سطح ربات مشخص می‌کند. Aave V3، Balancer V2، Morpho Blue و lenderهای جداگانهٔ ERC-3156 مسیر callback متفاوت دارند؛ Uniswap V2/V3 نیز primitiveهای Flash Swap/Pool Flash هستند و lender عمومی ERC-3156 نیستند.
- ERC-3156 صرفاً استاندارد است و بدون lender مشخص، آدرس معتبر، `maxFlashLoan`، `flashFee` و تست callback نباید منبع نقدینگی محسوب شود.
- dYdX Solo در فهرست providerهای قابل اجرای BULLX پشتیبانی نمی‌شود؛ Furucombo عمومی بازنشسته شده و اجرای عمومی آن فعال نیست؛ DeFi Saver یک Recipe/Smart Wallet orchestrator است نه lender مستقل، و adapter مستقیم BULLX برای آن وجود ندارد.
- Spark، Curve crvUSD و Aave GHO FlashMinter تا وقتی adapter/fee/chain deployment و fork-test مستقل ثبت نشده‌اند صرفاً در کاتالوگ یا منابع خواندنی باقی می‌مانند.

## چک‌لیست پیش از اجرای واقعی

1. آدرس‌ها و fee هر شبکه را فقط از منابع رسمی دریافت و runtime bytecode را تأیید کنید.
2. Fork test برای callback جعلی/تکراری، fee اشتباه، مسیر زیان‌ده، slippage، reserve تغییرکرده، توکن نامتعارف و توقف اضطراری اجرا کنید.
3. روی دادهٔ Finance، block number، زمان برداشت، decimals و مبدأ داده را نشان دهید؛ Reserve/TVL را تضمین وام ندانید.
4. گس، L1، کارمزد وام، MEV، slippage، max notional، سقف روزانه و cooldown را اعمال کنید.
5. ممیزی مستقل و canary محدود انجام دهید. تا آن زمان هیچ‌یک از قراردادهای جدید را با سرمایهٔ واقعی Deploy یا اجرا نکنید.
