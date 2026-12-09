package com.agsi.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import android.webkit.CookieManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * NotifPollerService — PENGANTAR NOTIFIKASI DI LUAR APLIKASI (tanpa FCM).
 *
 * Latar belakang: push FCM sudah tersambung penuh di sisi aplikasi
 * (PushService + PushRegistrar), tetapi pengiriman butuh kredensial Firebase
 * di server (.env FIREBASE_* + google-services.json). Agar notifikasi pesanan
 * baru / update status / chat CS TETAP muncul sebagai notifikasi layar walau
 * aplikasi ditutup, layanan ini memantau API AGSI secara berkala:
 *
 *   GET /api/orders?scope=all   (cookie sesi web — sama dengan halaman)
 *   GET /api/chat/unread
 *   GET /api/auth/me            (sekali — menentukan copy staff / pelanggan)
 *   GET /api/push/config        (tiap ±30 putaran — bila FCM aktif di server
 *                                DAN perangkat punya token terdaftar, layanan
 *                                berhenti sendiri; TANPA token → notifikasi
 *                                lokal TETAP DINYALAKAN — v1.3.41)
 *
 * Cara kerja:
 *  - v1.3.43 — KEMBALI KE FOREGROUND SERVICE (permintaan pemilik: "notifikasi
 *    saat aplikasi tertutup tetap berjalan dan muncul di android notif").
 *    v1.3.33 menjadikan layanan ini service BIASA tanpa kartu — ternyata
 *    GAGAL di lapangan: begitu aplikasi ditutup (swipe), Android 12+
 *    MEMBEKUKAN proses yang di-cache (Cached App Freezer) sehingga timer
 *    polling berhenti dan notifikasi bisu; di Android 8–11 prosesnya
 *    dihentikan dalam ±1 menit. Foreground Service adalah SATU-SATUNYA cara
 *    sah Android agar layanan tetap hidup saat aplikasi ditutup (pola yang
 *    sama dipakai WhatsApp/Gojek untuk koneksi tetap). Kartu layanan yang
 *    wajib tampil dibuat SENYAP & MINOR (IMPORTANCE_MIN: tanpa suara, tanpa
 *    heads-up, tanpa ikon status bar — duduk terlipat di dasar baki), jadi
 *    tray tetap bersih. Type FGS: remoteMessaging (khusus penerima pesan
 *    dari server jarak jauh — tanpa batas durasi seperti dataSync).
 *    Saat FCM aktif di server & token perangkat tersedia, layanan tetap
 *    menghentikan diri sendiri — push FCM mekanisme utama, kartu pun hilang.
 *  - Hanya memantau saat aplikasi DI LATAR BELAKANG; saat aplikasi tampil di
 *    depan, popup + suara di halaman web (NotifWatchers) yang bekerja —
 *    siklus pertama setelah kembali ke latar belakang dipakai sebagai
 *    BASELINE (menandai kondisi terkini, tanpa notifikasi) agar tidak ada
 *    notifikasi ganda untuk kejadian yang sudah terlihat pengguna.
 *  - Perubahan terdeteksi dengan membandingkan status pesanan & hitungan chat
 *    terhadap kondisi terakhir yang tersimpan di SharedPreferences, jadi
 *    proses dibunuh/direstart pun tidak memunculkan notifikasi lama.
 *  - Sesi login habis (401) → polling melambat (backoff 5 menit) sampai
 *    pengguna membuka aplikasi & login lagi.
 *
 * Bisa dimatikan dari Profil → Notifikasi Push → "Berjalan di Latar
 * Belakang" (jembatan AgsiNative.setNotifPolling).
 */
class NotifPollerService : Service() {

    companion object {
        private const val TAG = "AGSI/Poll"
        private const val PREFS = "agsi_notif"
        private const val KEY_ENABLED = "notif_enabled"
        private const val KEY_ROLE = "poll_role"
        private const val KEY_SEEN = "seen_orders"
        private const val KEY_STATE = "order_state"
        private const val KEY_CHAT = "chat_unread"
        private const val KEY_FCM_ACTIVE = "fcm_active"
        private const val KEY_FCM_CHECKED_AT = "fcm_checked_at"

        /** Kartu FGS "Notifikasi AGSI aktif" — id tetap, selalu satu kartu */
        private const val SERVICE_NOTIF_ID = 2050
        /** Kanal kartu FGS — IMPORTANCE_MIN: senyap & terlipat di dasar tray */
        private const val CHANNEL_SERVICE = "agsi_service_min_v1"

        /** Interval polling normal — seimbang untuk baterai & kecepatan kabar */
        private const val POLL_MS = 45_000L
        /** Backoff saat sesi tidak valid (401) — hindari permintaan sia-sia */
        private const val BACKOFF_MS = 5 * 60_000L
        /** Jendela "pesanan benar-benar baru" — sinkron dengan web (3 menit) */
        private const val FRESH_MS = 3 * 60_000L
        /** Batas jumlah id pesanan yang diingat (anti membesar tanpa batas) */
        private const val CAP = 250
        /** Cek /api/push/config tiap N putaran (deteksi FCM aktif di server) */
        private const val FCM_CHECK_EVERY = 30
        /** Ulang registrasi token tiap N putaran bila token kosong (v1.3.45) */
        private const val TOKEN_RETRY_EVERY = 5

        private const val SESSION_PREFIX = "agsi_session="

        fun isEnabled(ctx: Context): Boolean =
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_ENABLED, true)

        /** Saklar dari web (jembatan AgsiNative.setNotifPolling) */
        fun setEnabled(ctx: Context, on: Boolean) {
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().putBoolean(KEY_ENABLED, on).apply()
            if (on) startIfEnabled(ctx) else stop(ctx)
        }

        /** v1.3.46 — PERMINTAAN PEMILIK: "notifikasi berjalan di latar
         *  belakang tanpa ada pemberitahuan untuk pengguna aplikasi, hanya
         *  muncul izinkan akses notifikasi saat install pertama". Layanan
         *  pemantau FGS DIPENSIUNKAN — tidak pernah dimulai lagi (app dibuka
         *  maupun BootReceiver), sehingga kartu apa pun tidak pernah ada di
         *  baki. Notifikasi latar belakang kini murni PUSH GOOGLE (FCM
         *  prioritas tinggi, gaya WhatsApp): masuk walau aplikasi ditutup/
         *  di-swipe, tanpa kartu, tanpa dialog — satu-satunya yang tampak
         *  pengguna adalah dialog izin notifikasi sistem di buka pertama.
         *  Saklar lama tetap disimpan (kompatibilitas jembatan web);
         *  setEnabled(false) masih menghentikan sisa layanan sesi lama. */
        fun startIfEnabled(ctx: Context) {
            Log.i(TAG, "Pemantau FGS dipensiunkan (v1.3.46) — notifikasi berjalan lewat push FCM saja")
        }

        fun start(ctx: Context) {
            try {
                // v1.3.43 — FOREGROUND SERVICE via startForegroundService: sah
                // dari aplikasi di depan (MainActivity) MAUPUN dari BootReceiver
                // (jendela allowlist). NotifPollerService.onCreate wajib memanggil
                // startForeground ≤5 detik — sudah dilakukan.
                ContextCompat.startForegroundService(
                    ctx,
                    Intent(ctx, NotifPollerService::class.java),
                )
            } catch (e: Exception) {
                Log.w(TAG, "Gagal memulai layanan notifikasi", e)
            }
        }

        fun stop(ctx: Context) {
            try {
                ctx.stopService(Intent(ctx, NotifPollerService::class.java))
            } catch (_: Exception) {
                // memang tidak berjalan
            }
        }

        /** Probe status FCM latar belakang (1 thread) — dipakai startIfEnabled
         *  & onCreate; poller polling memakai executor instansinya sendiri. */
        private val fcmProbe: ExecutorService = Executors.newSingleThreadExecutor()

        /** v1.3.44 — GET /api/push/config → simpan status ke prefs → return
         *  server FCM aktif? (satu sumber kebenaran untuk probe startIfEnabled,
         *  probe onCreate, dan siklus polling). */
        private fun refreshFcmActive(ctx: Context): Boolean {
            val cookie = try {
                CookieManager.getInstance().getCookie(SiteConfig.BASE_URL + "/") ?: ""
            } catch (_: Exception) {
                ""
            }
            val (_, cfg) = getJson("/api/push/config", cookie)
            val active = cfg?.optBoolean("configured", false) == true
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putBoolean(KEY_FCM_ACTIVE, active)
                .putLong(KEY_FCM_CHECKED_AT, System.currentTimeMillis())
                .apply()
            return active
        }

        /** GET JSON ke API AGSI dengan cookie sesi web → (httpCode, body|null)
         *  v1.3.44 — pindah ke companion: dipakai probe companion & polling. */
        private fun getJson(path: String, cookie: String): Pair<Int, JSONObject?> {
            var conn: HttpURLConnection? = null
            return try {
                conn = (URL("${SiteConfig.BASE_URL}$path").openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 12_000
                    readTimeout = 12_000
                    setRequestProperty("Accept", "application/json")
                    setRequestProperty(
                        "User-Agent",
                        "AGSIAndroidApp/${BuildConfig.VERSION_NAME} (notif-poll)"
                    )
                    if (cookie.isNotBlank()) setRequestProperty("Cookie", cookie)
                }
                val code = conn.responseCode
                if (code in 200..299) {
                    val text = conn.inputStream.bufferedReader().use { it.readText() }
                    Pair(code, JSONObject(text))
                } else {
                    Pair(code, null)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Permintaan $path gagal: ${e.message}")
                Pair(0, null)
            } finally {
                conn?.disconnect()
            }
        }
    }

    private val executor: ExecutorService = Executors.newSingleThreadExecutor()
    private val handler = Handler(Looper.getMainLooper())

    @Volatile
    private var stopped = false

    /** Siklus pertama setelah kembali ke latar belakang = baseline (diam) */
    @Volatile
    private var wasForeground = true

    private var pollCount = 0

    private val tick = object : Runnable {
        override fun run() {
            if (stopped) return
            handler.postDelayed(this, POLL_MS)
            executor.execute { safePoll() }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    /** Kartu FGS "Notifikasi AGSI aktif" — WAJIB untuk layanan depan. Dibuat
     *  senyap: kanal IMPORTANCE_MIN (tanpa suara/getar/heads-up/ikon bar) +
     *  prioritas MIN → kartu terlipat di dasar baki, tray tetap rapi. */
    private fun buildServiceNotification(): Notification {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(CHANNEL_SERVICE) == null) {
            nm.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_SERVICE,
                    getString(R.string.channel_service_name),
                    NotificationManager.IMPORTANCE_MIN,
                ).apply { description = getString(R.string.channel_service_desc) },
            )
        }
        return NotificationCompat.Builder(this, CHANNEL_SERVICE)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(0xFFF97316.toInt()) // orange-500 — warna AGSI
            .setContentTitle(getString(R.string.notif_service_title))
            .setContentText(getString(R.string.notif_service_text))
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .build()
    }

    override fun onCreate() {
        super.onCreate()
        // v1.3.43 — startForeground WAJIB ≤5 dtk setelah startForegroundService
        // (Android 8+ melempar ForegroundServiceDidNotStartInTimeException jika
        // terlambat). Type remoteMessaging: penerimaan pesan server jarak jauh
        // — dibolehkan dari BootReceiver & tanpa batas 6 jam (beda dgn dataSync).
        ServiceCompat.startForeground(
            this,
            SERVICE_NOTIF_ID,
            buildServiceNotification(),
            if (Build.VERSION.SDK_INT >= 34) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING
            } else {
                0
            },
        )
        stopped = false
        wasForeground = true
        handler.postDelayed(tick, 4_000)
        // v1.3.44 — CEK FCM LANGSUNG di detik pertama (dulu cek hanya jalan
        // setelah aplikasi ke latar belakang → kartu "AGSI aktif" tampak
        // berjam-jam selama aplikasi terbuka — lihat laporan/screenshot pemilik):
        //  - server FCM aktif + token ada → layanan berhenti, kartu LENYAP
        //    dalam hitungan detik walau aplikasi sedang tampil.
        //  - token kosong → coba daftarkan ulang diam-diam (perangkat yang
        //    lama gagal registrasi bisa sembuh sendiri tanpa instal ulang);
        //    bila token lalu muncul & FCM aktif → kartu tetap dihapus.
        executor.execute {
            if (PushRegistrar.cachedToken(this).isBlank()) {
                PushRegistrar.syncRegistration(applicationContext)
            }
            if (refreshFcmActive(this) &&
                PushRegistrar.cachedToken(this).isNotBlank()
            ) {
                stopForFcm()
            }
        }
    }

    /** v1.3.44 — berhenti karena push FCM mengambil alih: kartu FGS dihapus
     *  agar tray bersih (dipakai probe onCreate & siklus polling). */
    private fun stopForFcm() {
        Log.i(TAG, "FCM aktif di server & token perangkat tersedia — pemantau berhenti, kartu dihapus")
        stopped = true
        handler.removeCallbacks(tick)
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return START_STICKY
    }

    override fun onDestroy() {
        stopped = true
        handler.removeCallbacks(tick)
        // v1.3.43 — kartu FGS dihapus bila layanan dimatikan dari saklar
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    // ==================== Inti polling ====================

    private fun safePoll() {
        try {
            poll()
        } catch (e: Exception) {
            Log.w(TAG, "Siklus pemantauan gagal", e)
        }
    }

    private fun poll() {
        if (stopped) return

        // Aplikasi tampil di depan → halaman web yang menangani (popup + suara)
        if (AgsiApp.isForeground) {
            wasForeground = true
            return
        }
        val baseline = wasForeground
        wasForeground = false
        pollCount++

        val cookie = CookieManager.getInstance().getCookie(SiteConfig.BASE_URL + "/") ?: ""
        if (!hasSession(cookie)) return // belum login — tunggu dengan tenang

        val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        // ---- FCM aktif di server? → push FCM yang bekerja; bila perangkat
        // punya token, layanan pemantau HENTIKAN DIRI (hemat baterai — FCM
        // yang menyala, kartu FGS pun ikut dihapus — v1.3.43).
        //
        // v1.3.41 — PERBAIKAN PERANGKAT BISU (bug sejak v1.3.33): dulu notifikasi
        // lokal dipadamkan lewat gate fcmActive APA BILA SAJA server punya FCM —
        // termasuk di perangkat yang TIDAK punya token (APK lama tanpa
        // google-services.json, GMS hilang, atau FirebaseApp gagal init).
        // Padahal FCM tak mungkin mengirim ke perangkat tanpa token → hasilnya
        // perangkat itu BISU TOTAL di latar belakang. Sekarang penindasan hanya
        // berlaku bila perangkat benar-benar punya token terdaftar (anti dobel
        // FCM + lokal); tanpa token, pemantau = penyedia notifikasi utama.
        val hasToken = PushRegistrar.cachedToken(this).isNotBlank()
        // v1.3.45 — token kosong → coba daftarkan ulang tiap ±4 menit: pemantau
        // memperbaiki registrasi SENDIRI di latar belakang; begitu token
        // muncul, konvergensi cepat di bawah menghentikan layanan → kartu
        // lenyap dan notifikasi berlanjut lewat push FCM (gaya WhatsApp).
        if (!hasToken && pollCount % TOKEN_RETRY_EVERY == 0) {
            PushRegistrar.syncRegistration(this)
        }
        if (pollCount % FCM_CHECK_EVERY == 1) {
            // v1.3.44 — cek dipindah ke refreshFcmActive() (satu sumber untuk
            // probe onCreate & startIfEnabled). Aktif + token → berhenti + kartu
            // dihapus (stopForFcm).
            val active = refreshFcmActive(this)
            if (active && hasToken) {
                stopForFcm()
                return
            }
            if (active && !hasToken) {
                Log.i(TAG, "FCM aktif di server tapi token kosong — pemantau lanjut, notifikasi lokal DINYALAKAN (v1.3.41)")
            }
        }
        val fcmActive = prefs.getBoolean(KEY_FCM_ACTIVE, false)
        // Benar HANYA bila perangkat punya token → FCM yang menyala, lokal diam.
        val suppressLocal = fcmActive && hasToken
        // v1.3.45 — KONVERGENSI CEPAT: token baru saja muncul (ulangan
        // registrasi di atas) & FCM aktif → berhenti SEKARANG, kartu langsung
        // lenyap (dulu menunggu cek konfig berikutnya hingga ±22 menit).
        if (fcmActive && hasToken && pollCount % FCM_CHECK_EVERY != 1) {
            stopForFcm()
            return
        }

        // ---- Peran (staff / pelanggan) — menentukan salinan notifikasi ----
        var role = prefs.getString(KEY_ROLE, "") ?: ""
        if (role.isBlank() || pollCount % 40 == 0) {
            val (meCode, me) = getJson("/api/auth/me", cookie)
            if (meCode == 401) return backoffAuth()
            val r = me?.optJSONObject("user")?.optString("role", "") ?: ""
            if (r.isBlank()) return
            role = if (r == "ADMIN" || r == "OWNER" || r == "CASHIER") "staff" else "customer"
            prefs.edit().putString(KEY_ROLE, role).apply()
        }

        // ---- Pesanan ----
        val (code, ordersJson) = getJson("/api/orders?scope=all", cookie)
        if (code == 401) return backoffAuth()
        if (code in 200..299 && ordersJson != null) {
            val events = diffOrders(ordersJson, role, baseline, suppressLocal)

            // ---- Chat belum dibaca ----
            val (chatCode, chatJson) = getJson("/api/chat/unread", cookie)
            if (chatCode in 200..299 && chatJson != null) {
                val unread = chatJson.optInt("unread", 0)
                val prev = prefs.getInt(KEY_CHAT, 0)
                if (!baseline && !suppressLocal && unread > prev) {
                    val staff = role == "staff"
                    events.add(
                        Event(
                            tag = "chat",
                            kind = "chat",
                            title = if (staff) "💬 Chat Pelanggan Baru!" else "💬 Pesan Baru dari CS",
                            body =
                                if (unread > 1)
                                    if (staff) "$unread pesan pelanggan menunggumu di daftar chat CS."
                                    else "$unread balasan baru dari CS AGSI menunggumu di chat."
                                else
                                    if (staff) "Seorang pelanggan baru mengirim pesan — segera dibalas ya!"
                                    else "CS AGSI membalas pesanmu — cek sekarang ya!",
                            url = "/chat",
                            channel = AgsiApp.CHANNEL_CHAT,
                            unreadCount = unread,
                        )
                    )
                }
                prefs.edit().putInt(KEY_CHAT, unread).apply()
            }

            for (ev in events) notifyEvent(ev)
        }
    }

    private fun backoffAuth() {
        Log.i(TAG, "Sesi tidak valid — polling melambat sementara")
        // cukup lewatkan siklus ini; interval tetap 45 dtk (murah: 2 GET kecil),
        // tapi hentikan kirim notifikasi sampai ada data valid
    }

    /** Bandingkan daftar pesanan dengan kondisi terakhir → daftar notifikasi */
    private fun diffOrders(
        ordersJson: JSONObject,
        role: String,
        baseline: Boolean,
        suppressLocal: Boolean,
    ): MutableList<Event> {
        val events = mutableListOf<Event>()
        val arr = ordersJson.optJSONArray("orders") ?: return events
        val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val prevState = JSONObject(prefs.getString(KEY_STATE, "{}") ?: "{}")
        val now = System.currentTimeMillis()
        val newSeen = JSONObject()
        val newState = JSONObject()

        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val id = o.optString("id")
            if (id.isBlank()) continue
            val status = o.optString("status", "")
            val pay = o.optString("paymentStatus", "")
            val createdAt = parseMs(o.optString("createdAt", ""))
            newSeen.put(id, if (createdAt > 0) createdAt else now)
            newState.put(id, "$status|$pay")

            val prevPair = prevState.optString(id, "")
            if (prevPair.isEmpty()) {
                // Belum pernah terlihat poller → pesanan baru?
                // Hanya staff yang diberi tahu pesanan baru (pelanggan sendiri
                // yang membuatnya); jendela 3 menit + bukan baseline + lokal
                // tak dipadamkan (FCM aktif hanya menindas bila ada token).
                if (role == "staff" && !baseline && !suppressLocal &&
                    status != "CANCELLED" && createdAt > 0 && now - createdAt <= FRESH_MS
                ) {
                    events.add(
                        Event(
                            tag = "order-$id",
                            kind = "new_order",
                            title = "🔔 Pesanan Baru Masuk!",
                            body = copyNewOrder(o),
                            url = "/orders",
                            channel = AgsiApp.CHANNEL_ORDERS,
                        )
                    )
                }
            } else {
                val prevStatus = prevPair.substringBefore("|")
                val prevPay = prevPair.substringAfter("|", "UNPAID")
                if (!baseline && !suppressLocal) {
                    if (prevPay != "PAID" && pay == "PAID") {
                        if (role == "staff") {
                            events.add(
                                Event(
                                    tag = "order-$id",
                                    kind = "order_paid",
                                    title = "💰 QRIS Terbayar — Masuk Dapur!",
                                    body = "${o.optString("code", "")} • ${formatRp(o.optLong("total", 0))}\n${ringkasItems(o)}",
                                    url = "/orders",
                                    channel = AgsiApp.CHANNEL_ORDERS,
                                )
                            )
                        } else {
                            events.add(
                                Event(
                                    tag = "order-$id",
                                    kind = "order_paid",
                                    title = "💳 Pembayaran Diterima!",
                                    body = "Dana pesanan ${o.optString("code", "")} sudah masuk. Pesanan otomatis lanjut ke dapur — pantau di menu Pesanan ya!",
                                    url = "/orders",
                                    channel = AgsiApp.CHANNEL_ORDERS,
                                )
                            )
                        }
                    } else if (role == "customer" && prevStatus != status) {
                        statusCopy(o, status)?.let { events.add(it) }
                    }
                }
            }
        }

        prefs.edit()
            .putString(KEY_SEEN, pruneSeen(newSeen))
            .putString(KEY_STATE, capJson(newState))
            .apply()
        return events
    }

    /** Salinan notifikasi perubahan status untuk pelanggan — sama dengan web */
    private fun statusCopy(o: JSONObject, status: String): Event? {
        val code = o.optString("code", "")
        val (title, body) = when (status) {
            "PREPARING" -> "👨‍🍳 Pesanan Sedang Dimasak" to
                "Pesanannya $code sedang digeprek chef! Sambal ijo disiapkan segar ya 🌶️"
            "READY" -> "🔔 Pesanan Siap!" to
                "$code sudah SIAP — silakan diambil / dinikmati. Selamat makan!"
            "COMPLETED" -> "🎉 Pesanan Selesai" to
                "Pesanan $code selesai. Terima kasih sudah makan di AGSI — poin member juga sudah masuk!"
            "CANCELLED" -> "Pesanan Dibatalkan" to
                "Pesanan $code dibatalkan. Bila merasa keliru, hubungi CS lewat menu Chat ya."
            else -> return null
        }
        return Event(
            tag = "order-${o.optString("id", "")}",
            kind = "order_status",
            title = title,
            body = body,
            url = "/orders",
            channel = AgsiApp.CHANNEL_ORDERS,
        )
    }

    private fun copyNewOrder(o: JSONObject): String {
        val lokasi = when {
            o.optString("tableNo", "").isNotBlank() -> " • Meja ${o.optString("tableNo")}"
            o.optString("type") == "TAKEAWAY" -> " • Bungkus"
            o.optString("type") == "DELIVERY" -> " • Antar"
            else -> ""
        }
        return "${o.optString("code", "")}$lokasi • ${formatRp(o.optLong("total", 0))}\n${ringkasItems(o)}"
    }

    private fun ringkasItems(o: JSONObject): String {
        val arr = o.optJSONArray("items") ?: return ""
        val sb = StringBuilder()
        for (i in 0 until arr.length()) {
            val it = arr.optJSONObject(i) ?: continue
            if (sb.isNotEmpty()) sb.append(" • ")
            sb.append(it.optString("name", "")).append(" ×").append(it.optInt("qty", 1))
        }
        val s = sb.toString()
        return if (s.length > 140) s.take(137) + "…" else s
    }

    private fun formatRp(value: Long): String {
        val nf = java.text.NumberFormat.getIntegerInstance(Locale("in", "ID"))
        return "Rp${nf.format(value)}"
    }

    // ==================== Notifikasi ====================

    private data class Event(
        val tag: String,
        val title: String,
        val body: String,
        val url: String,
        val channel: String,
        /** jenis push (new_order/order_paid/order_status/chat) — untuk riwayat */
        val kind: String = "new_order",
        /** jumlah pesan belum dibaca (badge angka notifikasi chat) */
        val unreadCount: Int = 0,
    )

    /** v1.3.10: pembuatan kartu notifikasi dipindah ke AgsiNotifications —
     *  satu pintu untuk 10 fitur notifikasi (heads-up, layar kunci, suara
     *  khas AGSI, getar, grouping + ringkasan, badge angka, quick reply
     *  chat, deep link, pusat notifikasi). */
    private fun notifyEvent(ev: Event) {
        if (ev.title.isBlank() && ev.body.isBlank()) return
        AgsiNotifications.show(
            this,
            kind = ev.kind,
            tag = ev.tag,
            id = ev.tag.hashCode(), // pesanan sama saling mengganti, bukan menumpuk
            title = ev.title,
            body = ev.body,
            url = ev.url,
            // v1.3.30 — channel mengikuti pilihan suara Profil (NotifSound);
            // ev.channel hanya bawaan — pilihan pengguna selalu menang.
            channel = NotifSound.channelFor(this, ev.kind),
            unreadCount = ev.unreadCount,
            chatQuickReply = ev.kind == "chat",
        )
    }

    // ==================== Util ====================

    private fun hasSession(cookie: String): Boolean =
        cookie.split(";").any {
            val p = it.trim()
            p.startsWith(SESSION_PREFIX) && p.length > SESSION_PREFIX.length
        }

    // GET JSON dipindah ke companion (v1.3.44) — dipakai probe & polling.

    private fun parseMs(iso: String): Long =
        try {
            Instant.parse(iso).toEpochMilli()
        } catch (_: Exception) {
            0L
        }

    /** Batasi {id: createdAtMs} ke CAP entri terbaru */
    private fun pruneSeen(obj: JSONObject): String {
        if (obj.length() <= CAP) return obj.toString()
        val entries = mutableListOf<Pair<String, Long>>()
        for (key in obj.keys()) entries.add(key to obj.optLong(key, 0L))
        entries.sortByDescending { it.second }
        val out = JSONObject()
        for ((k, v) in entries.take(CAP)) out.put(k, v)
        return out.toString()
    }

    /** Batasi objek status ke CAP entri (urutan bebas — cukup batasi ukuran) */
    private fun capJson(obj: JSONObject): String {
        if (obj.length() <= CAP) return obj.toString()
        val out = JSONObject()
        var n = 0
        for (key in obj.keys()) {
            if (n++ >= CAP) break
            out.put(key, obj.optString(key))
        }
        return out.toString()
    }
}
