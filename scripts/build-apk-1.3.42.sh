#!/bin/bash
# build-apk-1.3.42.sh — bangun AGSI-release-1.3.42.apk (code 56):
# UNDUHAN STRUK & LAPORAN — satu file = satu kartu notifikasi. Perbaikan
# kartu DOBEL di Android 8–9 (dulu: kartu sistem DownloadManager + kartu
# AGSI untuk unduhan yang sama). Web mengumumkan LATEST_APP_VERSION 1.3.42
# → banner "Perbarui" muncul di seluruh instalasi lama.
# Log lengkap: /home/z/my-project/scripts/build-apk-1.3.42.log
set -uo pipefail
PROJ=/home/z/my-project
SDK=$PROJ/.android-sdk
GH=$PROJ/.gradle-home
TMP=$PROJ/.android-sdk-tmp
LOG=$PROJ/scripts/build-apk-1.3.42.log

{
echo "=== [$(date +%H:%M:%S)] gradlew assembleRelease (v1.3.42 / code 56)"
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
cp app/build/outputs/apk/release/app-release.apk "$PROJ/download/AGSI-release-1.3.42.apk"
ls -la "$PROJ/download/AGSI-release-1.3.42.apk"
echo "BUILD OK $(date +%H:%M:%S)"
} >> "$LOG" 2>&1
