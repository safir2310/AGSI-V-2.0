#!/bin/bash
# build-apk-168.sh — bangun AGSI-release-1.3.39.apk (code 53):
# NOTIFIKASI AKTIF OTOMATIS SAAT INSTALL + KEAMANAN PLAY PROTECT:
#  1. Izin POST_NOTIFICATIONS DIIZINKAN (Android 13+) → token FCM LANGSUNG
#     didaftarkan ulang dgn cookie sesi + halaman diberi tahu (MainActivity
#     .onNotifPermissionGranted → PushRegistrar.syncRegistration) — ikatan
#     selesai otomatis tanpa membuka Profil.
#  2. (web) PushSettingsSheet: sheet dibuka di aplikasi & ikatan belum ada/
#     lepas → ikat ulang SEKALI otomatis (idempoten) — tak ada tombol wajib.
#  3. KEAMANAN PLAY PROTECT: data_extraction_rules.xml (Android 12+) — backup
#     cloud & transfer perangkat KE PERANGKAT LAIN dimatikan eksplisit
#     (cookie sesi/token tak ikut menyeberang); pelengkap allowBackup=false.
#     Basis yang sudah ada: HTTPS-only (network_security_config), SSL error
#     TIDAK pernah diabaikan, exported minimal, allowBackup=false, targetSdk
#     36, tanpa REQUEST_INSTALL_PACKAGES, minify OFF (kode transparan utk
#     pemindaian Play Protect), ditandatangani agsi-release.keystore stabil.
# Log lengkap: /home/z/my-project/scripts/build-apk-168.log
set -uo pipefailset -uo pipefail
PROJ=/home/z/my-project
SDK=$PROJ/.android-sdk
GH=$PROJ/.gradle-home
TMP=$PROJ/.android-sdk-tmp
LOG=$PROJ/scripts/build-apk-168.log
mkdir -p "$SDK" "$GH" "$TMP"

{
echo "=== [$(date +%H:%M:%S)] 1/6 unduh Android cmdline-tools"
cd "$TMP"
[ -f cmdtools.zip ] || curl -fsSLo cmdtools.zip \
  https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
ls -la cmdtools.zip

echo "=== [$(date +%H:%M:%S)] 2/6 ekstrak cmdline-tools"
rm -rf "$TMP/ct" "$SDK/cmdline-tools"
mkdir -p "$SDK/cmdline-tools" "$TMP/ct"
unzip -q cmdtools.zip -d "$TMP/ct"
mv "$TMP/ct/cmdline-tools" "$SDK/cmdline-tools/latest"

echo "=== [$(date +%H:%M:%S)] 3/6 lisensi + pasang SDK packages"
yes | "$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" --licenses >/dev/null 2>&1 || true
"$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" \
  "platforms;android-36" "build-tools;36.0.0" "platform-tools" >/dev/null 2>&1
ls "$SDK/platforms" "$SDK/build-tools" 2>/dev/null

echo "=== [$(date +%H:%M:%S)] 3.5/6 unduh JDK 21 (Temurin) — sandbox cuma punya JRE"
cd "$TMP"
if [ ! -x "$TMP/jdk/bin/javac" ]; then
  [ -f jdk.tar.gz ] || curl -fsSLo jdk.tar.gz \
    "https://api.adoptium.net/v3/binary/latest/21/ga/linux/x64/jdk/hotspot/normal/eclipse"
  rm -rf "$TMP/jdkx" "$TMP/jdk"; mkdir -p "$TMP/jdkx"
  tar xzf jdk.tar.gz -C "$TMP/jdkx"
  mv "$TMP/jdkx"/jdk-* "$TMP/jdk"
fi
"$TMP/jdk/bin/javac" -version

echo "=== [$(date +%H:%M:%S)] 4/6 pastikan google-services.json terpasang"
if [ ! -f "$PROJ/download/agsi-android/app/google-services.json" ]; then
  cp "$PROJ/upload/google-services.json" "$PROJ/download/agsi-android/app/google-services.json"
fi
ls -la "$PROJ/download/agsi-android/app/google-services.json"

echo "=== [$(date +%H:%M:%S)] 5/6 gradlew assembleRelease (v1.3.39 / code 53)"
cd "$PROJ/download/agsi-android"
export ANDROID_HOME="$SDK"
export GRADLE_USER_HOME="$GH"
export JAVA_HOME="$TMP/jdk"
export PATH="$JAVA_HOME/bin:$PATH"
./gradlew assembleRelease --no-daemon --console=plain 2>&1 | tail -25

echo "=== [$(date +%H:%M:%S)] 6/6 salin hasil"
ls -la app/build/outputs/apk/release/
cp app/build/outputs/apk/release/app-release.apk "$PROJ/download/AGSI-release-1.3.39.apk"
ls -la "$PROJ/download/AGSI-release-1.3.39.apk"
echo "BUILD OK $(date +%H:%M:%S)"
} >> "$LOG" 2>&1
