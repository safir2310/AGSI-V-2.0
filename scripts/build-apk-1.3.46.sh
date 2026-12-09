#!/bin/bash
# build-apk-1.3.46.sh — bangun AGSI-release-1.3.46.apk (code 60):
# TOTAL SENYAP — layanan pemantau FGS dipensiunkan (startIfEnabled no-op;
# BootReceiver ikut no-op) sehingga kartu apa pun tidak pernah muncul;
# dialog izin notifikasi HANYA di buka pertama (prefs notif_perm_asked);
# popup "nudge" 1x/24 jam + lompatan otomatis ke setelan saat izin ditolak
# dihapus. Notifikasi latar belakang murni push FCM (gaya WhatsApp).
# Log lengkap: /home/z/my-project/scripts/build-apk-1.3.46.log
set -uo pipefail
PROJ=/home/z/my-project
SDK=$PROJ/.android-sdk
GH=$PROJ/.gradle-home
TMP=$PROJ/.android-sdk-tmp
LOG=$PROJ/scripts/build-apk-1.3.46.log

{
echo "=== [$(date +%H:%M:%S)] gradlew assembleRelease (v1.3.46 / code 60)"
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
cp app/build/outputs/apk/release/app-release.apk "$PROJ/download/AGSI-release-1.3.46.apk"
ls -la "$PROJ/download/AGSI-release-1.3.46.apk"
echo "BUILD OK $(date +%H:%M:%S)"
} >> "$LOG" 2>&1
