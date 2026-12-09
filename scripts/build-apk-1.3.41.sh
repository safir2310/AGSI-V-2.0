#!/bin/bash
# build-apk-1.3.41.sh — bangun AGSI-release-1.3.41.apk (code 55):
# PERBAIKAN NOTIFIKASI LATAR BELAKANG — v1.3.41: perangkat TANPA token FCM
# (APK lama tanpa google-services.json / GMS hilang) TIDAK LAGI dibisukan;
# NotifPollerService tetap menyala dan mengirim kartu notifikasi ke baki
# sistem. Web mengumumkan LATEST_APP_VERSION 1.3.41 → banner "Perbarui"
# muncul di seluruh instalasi lama.
# Log lengkap: /home/z/my-project/scripts/build-apk-1.3.41.log
set -uo pipefail
PROJ=/home/z/my-project
SDK=$PROJ/.android-sdk
GH=$PROJ/.gradle-home
TMP=$PROJ/.android-sdk-tmp
LOG=$PROJ/scripts/build-apk-1.3.41.log

{
echo "=== [$(date +%H:%M:%S)] gradlew assembleRelease (v1.3.41 / code 55)"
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
cp app/build/outputs/apk/release/app-release.apk "$PROJ/download/AGSI-release-1.3.41.apk"
ls -la "$PROJ/download/AGSI-release-1.3.41.apk"
echo "BUILD OK $(date +%H:%M:%S)"
} >> "$LOG" 2>&1
