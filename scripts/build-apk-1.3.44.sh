#!/bin/bash
# build-apk-1.3.44.sh — bangun AGSI-release-1.3.44.apk (code 58):
# SEMBUNYIKAN KARTU "AGSI AKTIF" (permintaan pemilik): perangkat sehat FCM
# (server aktif + token terdaftar) → pemantau polling TIDAK JALAN → kartu
# tidak pernah muncul; cek FCM langsung saat layanan start (dulu menunggu
# latar belakang → kartu tampak selama aplikasi terbuka); token kosong
# dicoba daftarkan ulang diam-diam; teks kartu lebih tenang.
# Log lengkap: /home/z/my-project/scripts/build-apk-1.3.44.log
set -uo pipefail
PROJ=/home/z/my-project
SDK=$PROJ/.android-sdk
GH=$PROJ/.gradle-home
TMP=$PROJ/.android-sdk-tmp
LOG=$PROJ/scripts/build-apk-1.3.44.log

{
echo "=== [$(date +%H:%M:%S)] gradlew assembleRelease (v1.3.44 / code 58)"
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
cp app/build/outputs/apk/release/app-release.apk "$PROJ/download/AGSI-release-1.3.44.apk"
ls -la "$PROJ/download/AGSI-release-1.3.44.apk"
echo "BUILD OK $(date +%H:%M:%S)"
} >> "$LOG" 2>&1
