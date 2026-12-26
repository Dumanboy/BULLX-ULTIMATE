#!/usr/bin/env python3
import os
import unittest
import sys
from pathlib import Path

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else os.environ.get("BULLX_SOURCE_ROOT", "/mnt/data/BULLX-Android-Source-1.14.0"))
if len(sys.argv) > 1 and not sys.argv[1].startswith("-"):
    sys.argv.pop(1)
API = ROOT / "app/src/main/java/io/bullx/console/BullxApi.kt"
UI = ROOT / "app/src/main/java/io/bullx/console/MainActivity.kt"

class FinanceLivePatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.api = API.read_text()
        cls.ui = UI.read_text()

    def test_android_reads_all_live_provider_groups(self):
        self.assertIn('group=all', self.api)
        self.assertNotIn('group=core', self.api)

    def test_android_parses_nested_provider_assets_and_block_metadata(self):
        self.assertIn('providerRow.optJSONArray("assets")', self.api)
        self.assertIn('blockNumber', self.api)
        self.assertIn('capacitySemantics', self.api)
        self.assertIn('borrowType', self.api)

    def test_finance_ui_exposes_balancer_erc3156_and_dex_filters(self):
        self.assertIn('"balancer" to "Balancer V2"', self.ui)
        self.assertIn('"erc3156" to "ERC-3156"', self.ui)
        self.assertIn('"dex" to "V3 AMM"', self.ui)
        self.assertNotIn('Balancer هنوز متصل نیست', self.ui)

    def test_finance_ui_explains_live_data_and_keeps_execution_guarded(self):
        self.assertIn('ظرفیت زنده', self.ui)
        self.assertIn('قرارداد اجرایی تأییدشده', self.ui)
        self.assertNotIn('isVerifiedRead', self.ui)
        trading = (ROOT / "app/src/main/java/io/bullx/console/LiveTradingScreen.kt").read_text()
        self.assertIn('private const val EXECUTION_RELEASE_APPROVED = false', trading)

if __name__ == "__main__":
    unittest.main(verbosity=2)
