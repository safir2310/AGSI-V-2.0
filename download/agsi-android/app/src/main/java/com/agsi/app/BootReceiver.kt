package com.agsi.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Penerima BOOT_COMPLETED (v1.3.31).
 *
 * v1.3.46 — pemantau FGS DIPENSIUNKAN (permintaan pemilik: latar belakang
 * total senyap, kartu apa pun tidak pernah muncul): startIfEnabled kini
 * no-op, jadi boot tidak memulai layanan apa pun. Notifikasi latar belakang
 * berjalan murni lewat push Google (FCM) yang tidak butuh receiver boot.
 */
class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        // BOOT_COMPLETED (standar) + QUICKBOOT_POWERON (varian OEM Xiaomi/
        // OPPO/realme) — keduanya "HP baru saja menyala".
        if (action == Intent.ACTION_BOOT_COMPLETED ||
            action == "android.intent.action.QUICKBOOT_POWERON"
        ) {
            try {
                NotifPollerService.startIfEnabled(context)
            } catch (_: Exception) {
                // tidak pernah melempar — startIfEnabled no-op sejak v1.3.46
            }
        }
    }
}
