#!/bin/bash
# build-apk-1.3.43.sh — bangun AGSI-release-1.3.43.apk (code 57):
# NOTIFIKASI SAAT APLIKASI DITUTUP — NotifPollerService kembali FOREGROUND
# SERVICE (remoteMessaging): service biasa dibekukan Android 12+ begitu
# aplikasi ditutup → polling berhenti → notifikasi bisu. Kartu FGS senyap
# (IMPORTANCE_MIN). Web mengumumkan LATEST_APP_VERSION 1.3.43.
# Log lengkap: /home/z/my-project/scripts/build-apk-1.3.43.log
set -uo pipefail
PROJ=/home/z/my-project
SDK=$PROJ/.android-sdk
GH=$PROJ/.gradle-home
TMP=$PROJ/.android-sdk-tmp
LOG=$PROJ/scripts/build-apk-1.3.43.log

{
echo "=== [$(date +%H:%M:%S)] gradlew assembleRelease (v1.3.43 / code 57)"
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
cp app/build/outputs/apk/release/app-release.apk "$PROJ/download/AGSI-release-1.3.43.apk"
ls -la "$PROJ/download/AGSI-release-1.3.43.apk"
echo "BUILD OK $(date +%H:%M:%S)"
} >> "$LOG" 2>&1
