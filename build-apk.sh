#!/usr/bin/env bash
# Shown - manual build-tools pipeline (produces the signed release APK).
# Uses the official Android build-tools directly, the proven path on this
# desk (the Gradle daemon does not survive the build VM; the Gradle project
# files are included and work on a normal machine — see README.md).
set -euo pipefail
cd "$(dirname "$0")"

JAVA_HOME="${JAVA_HOME:?set JAVA_HOME to a JDK 17}"
ANDROID_HOME="${ANDROID_HOME:?set ANDROID_HOME to the Android SDK}"
export PATH="$JAVA_HOME/bin:$PATH"
BT="$ANDROID_HOME/build-tools/34.0.0"
AJ="$ANDROID_HOME/platforms/android-34/android.jar"
KS_PASS="${SHOWN_KS_PASS:?set SHOWN_KS_PASS to your keystore password}"

mkdir -p build/gen build/classes build/dex

echo "[1/7] aapt2 compile (resources)"
"$BT/aapt2" compile --dir app/src/main/res -o build/res.zip

echo "[2/7] aapt2 link (APK skeleton + assets + R.java)"
"$BT/aapt2" link -o build/unsigned.apk -I "$AJ" \
  --manifest app/src/main/AndroidManifest.xml \
  --java build/gen -A app/src/main/assets build/res.zip

echo "[3/7] javac (app code)"
"$JAVA_HOME/bin/javac" -encoding UTF-8 -source 17 -target 17 -cp "$AJ" -d build/classes \
  build/gen/com/songwright/shown/R.java \
  app/src/main/java/com/songwright/shown/MainActivity.java \
  app/src/main/java/com/songwright/shown/ShareProvider.java
(cd build/classes && "$JAVA_HOME/bin/jar" cf ../classes.jar .)

echo "[4/7] d8 (dex)"
JAVA_OPTS="-Xmx768m" "$BT/d8" --release --min-api 26 --lib "$AJ" \
  --output build/dex build/classes.jar

echo "[5/7] insert classes.dex"
cp build/unsigned.apk build/app.apk
(cd build/dex && zip -q ../app.apk classes.dex)

echo "[6/7] zipalign"
"$BT/zipalign" -f 4 build/app.apk build/aligned.apk

echo "[7/7] apksigner sign + verify"
"$BT/apksigner" sign --ks "${SHOWN_KEYSTORE:-shown-release.jks}" --ks-key-alias shown \
  --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --out build/shown.apk build/aligned.apk
"$BT/apksigner" verify --print-certs build/shown.apk
echo "DONE -> build/shown.apk"
