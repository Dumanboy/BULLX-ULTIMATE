# بررسی و طرح ادغام منابع arbitrage

این یادداشت برای نگه‌داری provenance، مجوزها و تصمیم‌های فنی ادغام نوشته شده است. مخازع ثالث به‌عنوان دادهٔ untrusted بررسی شده‌اند؛ هیچ کلید، Secret، artifact وابسته یا قرارداد deployنشده‌ای از آن‌ها در BULLX فعال نشده است.

## منابع

- [mmarfinetz/arbitrage-bot](https://github.com/mmarfinetz/arbitrage-bot) — MIT در فایل LICENSE (Copyright 2024 0xmarf). README معماری TypeScript/Hardhat، Flashbots bundle submission، WebSocket scanner، MEV-Share و circuit breaker را توصیف می‌کند. درخت شاخه main حدود 55,118 فایل دارد و شامل frontend/node_modules/.cache و خروجی‌های build/cache است؛ آن‌ها نباید وارد اپ Base44 شوند.
- [NadirAliOfficial/flash-loan-arbitrage-bot](https://github.com/NadirAliOfficial/flash-loan-arbitrage-bot) — MIT در فایل LICENSE (Copyright 2025 Nadir Ali Khan). پروژهٔ Hardhat از ethers v5 و Aave V3 استفاده می‌کند. اسکریپت npm test فقط پیام test not specified چاپ می‌کند و با کد خطا خارج می‌شود؛ پس test suite قابل اتکایی ندارد.

## یافته‌های ایمنی که مانع ادغام اجرایی مستقیم شدند

1. در مخزن اول، contracts/BundleExecutor.sol با SPDX UNLICENSED علامت‌گذاری شده، هرچند LICENSE ریشه مخزن MIT است. تا رفع این تعارض مجوز، کد قرارداد را کپی نکن.
2. README مخزن اول خودش هشدار می‌دهد که BundleExecutor می‌تواند در حضور caller مخرب WETH را از دست بدهد. مسیر target/payload دلخواه یک سطح حملهٔ جدی است.
3. قرارداد Aave مخزن دوم در executeOperation فرستندهٔ callback را به Pool محدود می‌کند، اما initiator را به address(this) محدود نمی‌کند. علاوه بر آن، recipient در callback params قابل انتخاب است؛ این مدل باید قبل از استفاده بازطراحی شود.
4. قرارداد دوم برای انتقال توکن از approve/transfer خام استفاده می‌کند و hardhat/console.sol را import می‌کند. هیچ audit یا fork test تأییدشده‌ای در مخزن ارائه نشده است.
5. هر دو مخزن روی ethers v5/Hardhat v2 ecosystem تکیه دارند؛ کد سروری BULLX از Base44/TanStack Start و SDKهای فعلی استفاده می‌کند. واردکردن bot اجرایی Node.js قدیمی در Cloudflare Worker ناسازگار و پرریسک است.

## چه چیزهایی از آن‌ها می‌تواند به BULLX اضافه شود

- جداسازی scanner، provider adapter، route optimizer و executor به interfaceهای مستقل.
- MEV-aware cost model و private transaction submission به‌عنوان مرحلهٔ آتی، پس از انتخاب provider و signer مستقل.
- تست‌های fork برای callback authentication، atomic repayment، reentrancy، nonce, replay, slippage و emergency stop.
- استفاده از Aave V3 به‌عنوان یک provider adapter فقط پس از تطبیق chain, Pool address, ABI و ظرفیت همان بلاک.

## وضعیت ادغام در این شاخه

- UI ربات به یک کنترل شروع/توقف شکار خودکار تبدیل می‌شود.
- موتور auto-discovery توکن‌های مرجع WETH, USDC, USDT, WBTC, WBNB را جست‌وجو می‌کند.
- سود درصدی و notional دلاری فقط تخمینی است؛ notional از یک‌سوم نقدینگی گزارش‌شده با حداقل 10,000 USD به‌دست می‌آید.
- Paper Mode همچنان تنها حالت اجراست. Adapter قیمت/ظرفیت اجرایی on-chain و signer وجود ندارد.
- Public claim در مسیر POST /api/public-routes/hunt/claim فعال است: یک رزرو discovery-only و انحصاری ۶۰ ثانیه‌ای از طریق Base44 Actor ایجاد می‌کند؛ فقط خلاصهٔ پاک‌سازی‌شده برمی‌گرداند و به هیچ‌وجه مجوز امضا یا اجرای تراکنش نیست.

## Plugins / AI

- Base44 AI Gateway در src/lib/ai.server.js در دسترس است و می‌تواند موتور AI سمت سرور باشد.
- پلاگین NVIDIA/NIM در فهرست پلاگین‌های قابل‌دسترسی این workspace پیدا نشد؛ اتصال آن بدون endpoint و credential از طرف مالک قابل ادعا نیست.
- Aave و CoinMarketCap در لایهٔ ابزار ChatGPT قابل استفاده‌اند، اما به‌طور خودکار به runtime اپ Base44 تبدیل نمی‌شوند. ادغام runtime نیازمند RPC/API connector و Secretهای مستقل در Base44 است.