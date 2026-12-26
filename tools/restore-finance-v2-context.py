from pathlib import Path

path = Path("project/android/app/src/main/java/io/bullx/console/MainActivity.kt")
source = path.read_text(encoding="utf-8")

old = (
    '        item {\n'
    '            InfoBanner("منابع متصل و خواندنی: Aave V3 با فلگ flashLoanEnabled در Reserve و Morpho Blue با حداکثر فلش‌لون مبتنی بر موجودی توکن قرارداد اصلی. EIP-3156 و Balancer V2 هنوز منبع زندهٔ متصل در Finance نیستند. این صفحه فقط ظرفیت خواندنی را نمایش می‌دهد و وام یا معامله ارسال نمی‌کند.", Warn)\n'
    '        }\n'
)
new = old + (
    '        item {\n'
    '            InfoBanner("V2 Flash Swap و Flashbots نیز به‌صورت کد منبع مستقل اضافه شده‌اند؛ هنوز Deploy، Fork-test و به API مالی Cloudflare متصل نیستند. ارسال Private Bundle در این نسخه خاموش است و هیچ معامله‌ای از این قابلیت‌ها انجام نمی‌شود.", Warn)\n'
    '        }\n'
)

if source.count(old) != 1:
    raise SystemExit("Expected the existing Finance provider disclosure exactly once")
source = source.replace(old, new, 1)
path.write_text(source, encoding="utf-8")
print("BULLX_FINANCE_CONTEXT_RESTORED")
