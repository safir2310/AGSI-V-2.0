#!/bin/bash
# build-apk-169.sh — bangun AGSI-release-1.3.40.apk (code 54):
# BERJALAN OTOMATIS TANPA KONFIRMASI: dialog "Izinkan aplikasi berjalan di
# latar belakang?" (TOLAK/IZINKAN) yang muncul otomatis 3 dtk setelah
# aplikasi dibuka DIHAPUS TOTAL dari MainActivity.onCreate (pemanggilan +
# fungsi ensureBackgroundRunningPermission dihapus, impor PowerManager
# dibersihkan). Notifikasi tetap berjalan penuh tanpa konfirmasi: push FCM
# prioritas tinggi (jalur Google Play services, tidak dibatasi Doze) +
# NotifPollerService START_STICKY + BootReceiver sejak HP menyala.
# Pengecualian baterai = penguat opsional lewat tombol manual satu-ketukan
# "Izinkan Baterai" di Profil → Notifikasi Push (tetap ada).
# Log lengkap: /home/z/my-project/scripts/build-apk-169.log
set -uo pipefailset -uo pipefailset -uo pipefail
PROJ=/home/z/my-project
SDK=$PROJ/.android-sdk
GH=$PROJ/.gradle-home
TMP=$PROJ/.android-sdk-tmp
LOG=$PROJ/scripts/build-apk-169.log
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

echo "=== [$(date +%H:%M:%S)] 5/6 gradlew assembleRelease (v1.3.40 / code 54)"
cd "$PROJ/download/agsi-android"
export ANDROID_HOME="$SDK"
export GRADLE_USER_HOME="$GH"
export JAVA_HOME="$TMP/jdk"
export PATH="$JAVA_HOME/bin:$PATH"
./gradlew assembleRelease --no-daemon --console=plain 2>&1 | tail -25

echo "=== [$(date +%H:%M:%S)] 6/6 salin hasil"
ls -la app/build/outputs/apk/release/
cp app/build/outputs/apk/release/app-release.apk "$PROJ/download/AGSI-release-1.3.40.apk"
ls -la "$PROJ/download/AGSI-release-1.3.40.apk"
echo "BUILD OK $(date +%H:%M:%S)"
} >> "$LOG" 2>&1
