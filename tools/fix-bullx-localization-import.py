from pathlib import Path

p = Path("project/android/app/src/main/java/io/bullx/console/AppLocalization.kt")
s = p.read_text()
anchor = "import androidx.compose.material3.Text as Material3Text\n"
required = [
    "import androidx.compose.foundation.background\n",
    "import androidx.compose.foundation.layout.fillMaxSize\n",
    "import androidx.compose.foundation.layout.fillMaxWidth\n",
    "import androidx.compose.foundation.layout.padding\n",
    "import androidx.compose.ui.unit.dp\n",
]
if s.count(anchor) != 1:
    raise SystemExit("Localization import anchor not found exactly once.")
missing = [line for line in required if line not in s]
if missing:
    s = s.replace(anchor, "".join(missing) + anchor, 1)
    p.write_text(s)
print("BULLX_LOCALIZATION_COMPOSE_IMPORTS_OK", len(required))

# Use singleTop for safe deep-link delivery and preserve the existing callback handler.
manifest = Path("project/android/app/src/main/AndroidManifest.xml")
xml = manifest.read_text()
activity_start = xml.find('<activity\n            android:name=".MainActivity"')
if activity_start < 0:
    raise SystemExit("MainActivity manifest declaration not found.")
activity_end = xml.find(">", activity_start)
if activity_end < 0:
    raise SystemExit("MainActivity manifest declaration is malformed.")
activity = xml[activity_start:activity_end + 1]
if 'android:exported="true"' not in activity:
    raise SystemExit("Expected exported MainActivity; refusing to alter another activity.")
if 'android:launchMode="singleTask"' in activity:
    activity = activity.replace('android:launchMode="singleTask"', 'android:launchMode="singleInstance"', 1)
elif 'android:launchMode="singleTop"' in activity:
    activity = activity.replace('android:launchMode="singleTop"', 'android:launchMode="singleInstance"', 1)
elif 'android:launchMode="singleInstance"' not in activity:
    raise SystemExit("MainActivity launchMode is not singleTask, singleTop or singleInstance.")
if 'android:taskAffinity=""' not in activity:
    marker = '            android:exported="true"\n'
    if activity.count(marker) != 1:
        raise SystemExit("MainActivity exported attribute anchor not found exactly once.")
    activity = activity.replace(marker, marker + '            android:taskAffinity=""\n', 1)
xml = xml[:activity_start] + activity + xml[activity_end + 1:]
manifest.write_text(xml)
if 'android:launchMode="singleInstance"' not in activity or 'android:taskAffinity=""' not in activity:
    raise SystemExit("MainActivity singleInstance/taskAffinity hardening did not apply.")

main_activity = Path("project/android/app/src/main/java/io/bullx/console/MainActivity.kt").read_text()
if "override fun onNewIntent(intent: Intent)" not in main_activity:
    raise SystemExit("WalletConnect onNewIntent callback is missing.")
new_intent_block = main_activity.split("override fun onNewIntent(intent: Intent)", 1)[1].split("\n    }", 1)[0]
if "handleWalletDeepLink(intent)" not in new_intent_block:
    raise SystemExit("WalletConnect onNewIntent callback does not route deep links.")
print("BULLX_WALLET_DEEP_LINK_SINGLE_INSTANCE_HARDENED")
