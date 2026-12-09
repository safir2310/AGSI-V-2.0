#!/bin/bash
# build-apk-1.3.47.sh — bangun AGSI-release-1.3.47.apk (code 61):
# PERBAIKAN CETAK LAPORAN — file besar dikirim BERKEPING via jembatan baru
# saveDocStart/saveDocChunk/saveDocCommit/saveDocAbort (MainActivity:
# buffer ConcurrentHashMap + decode di executor + jalur simpan MediaStore
# Unduhan/AGSI yang sama). Web: nativeSaveFileAuto (laporan CSV/HTML, struk
# PDF, CSV QRIS, poster PNG raw-base64). Poster PNG dulu ter-encode ganda —
# kini benar. Log: /home/z/my-project/scripts/build-apk-1.3.47.log
set -uo pipefail
PROJ=/home/z/my-project
SDK=$PROJ/.android-sdk
GH=$PROJ/.gradle-home
TMP=$PROJ/.android-sdk-tmp
LOG=$PROJ/scripts/build-apk-1.3.47.log

{
echo "=== [$(date +%H:%M:%S)] gradlew assembleRelease (v1.3.47 / code 61)"
if [ ! -x "$TMP/jdk/bin/javac" ] || [ ! -d "$SDK/platforms/android-36" ]; then
  echo "SDK/JDK belum siap — jalankan scripts/setup-sdk-155.sh dulu"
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
cp app/build/outputs/apk/release/app-release.apk "$PROJ/download/AGSI-release-1.3.47.apk"
ls -la "$PROJ/download/AGSI-release-1.3.47.apk"
echo "BUILD OK $(date +%H:%M:%S)"
} >> "$LOG" 2>&1
