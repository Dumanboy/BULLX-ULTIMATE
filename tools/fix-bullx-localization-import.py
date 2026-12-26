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

# Preserve WalletConnect's singleTask deep-link delivery while removing task affinity.
manifest = Path("project/android/app/src/main/AndroidManifest.xml")
xml = manifest.read_text()
activity_start = xml.find('<activity\n            android:name=".MainActivity"')
if activity_start < 0:
    raise SystemExit("MainActivity manifest declaration not found.")
activity_end = xml.find(">", activity_start)
if activity_end < 0:
    raise SystemExit("MainActivity manifest declaration is malformed.")
activity = xml[activity_start:activity_end + 1]
if 'android:exported="true"' not in activity or 'android:launchMode="singleTask"' not in activity:
    raise SystemExit("Expected exported singleTask MainActivity; refusing to alter another activity.")
if 'android:taskAffinity=""' not in activity:
    marker = '            android:exported="true"\n'
    if activity.count(marker) != 1:
        raise SystemExit("MainActivity exported attribute anchor not found exactly once.")
    activity = activity.replace(marker, marker + '            android:taskAffinity=""\n', 1)
    xml = xml[:activity_start] + activity + xml[activity_end + 1:]
    manifest.write_text(xml)
if 'android:taskAffinity=""' not in activity:
    raise SystemExit("MainActivity taskAffinity hardening did not apply.")
print("BULLX_MAIN_ACTIVITY_TASK_AFFINITY_HARDENED")
