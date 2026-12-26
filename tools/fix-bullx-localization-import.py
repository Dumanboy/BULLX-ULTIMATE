from pathlib import Path

p = Path("project/android/app/src/main/java/io/bullx/console/AppLocalization.kt")
s = p.read_text()
anchor = "import androidx.compose.material3.Text as Material3Text\n"
required = "import androidx.compose.foundation.layout.fillMaxSize\n"
if required not in s:
    if s.count(anchor) != 1:
        raise SystemExit("Localization import anchor not found exactly once.")
    s = s.replace(anchor, required + anchor, 1)
    p.write_text(s)
print("BULLX_LOCALIZATION_LAYOUT_IMPORT_OK")
