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
