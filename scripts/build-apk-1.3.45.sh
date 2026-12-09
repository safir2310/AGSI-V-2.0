#!/bin/bash
# build-apk-1.3.45.sh — bangun AGSI-release-1.3.45.apk (code 59):
# NOTIFIKASI GAYA WHATSAPP — registrasi token FCM diulang otomatis tiap 60 dtk
# (maks 10x per sesi) sampai server mengonfirmasi; pemantau mengulang token
# kosong tiap ±4 menit dan langsung berhenti (kartu lenyap) begitu token
# muncul & FCM aktif → notifikasi tetap masuk via push walau aplikasi ditutup.
# Log lengkap: /home/z/my-project/scripts/build-apk-1.3.45.log
set -uo pipefail
PROJ=/home/z/my-project
SDK=$PROJ/.android-sdk
GH=$PROJ/.gradle-home
TMP=$PROJ/.android-sdk-tmp
LOG=$PROJ/scripts/build-apk-1.3.45.log

{
echo "=== [$(date +%H:%M:%S)] gradlew assembleRelease (v1.3.45 / code 59)"
if [ ! -x "$TMP/jdk/bin/javac" ] || [ ! -d "$SDK/platforms/android-36" ]; then
  echo "SDK/JDK belum siap — pulihkan dulu (setup-sdk-155.sh)"
  exit 1
fi
cd "$PROJ/download/agsi-android"
export ANDROID_HOME="$SDK"
export GRADLE_USER_HOME="$GH"
export JAVA_HOME="$TMP/jdk"
export PATH="$JAVA_HOME/bin:$PATH"
./gradlew assembleRelease --no-daemon --console=plain 2>&1 | tail -40

echo "=== [$(date +%H:%M:%S)] salin hasil"
ls -la app/build/outputs/apk/release/
cp app/build/outputs/apk/release/app-release.apk "$PROJ/download/AGSI-release-1.3.45.apk"
ls -la "$PROJ/download/AGSI-release-1.3.45.apk"
echo "BUILD OK $(date +%H:%M:%S)"
} >> "$LOG" 2>&1
