# Panduan Mengaktifkan Google Sign-In — AGSI (v1.3.52)

Fitur sudah terpasang & live. Tombol **"Lanjutkan dengan Google"** SELALU TAMPIL
di halaman Masuk & Daftar (mode pelanggan). Selama dua variabel lingkungan di
bawah ini belum diisi, mengetuk tombolnya membuka halaman ramah
"Google Sign-In Belum Aktif" — aplikasi tetap berjalan normal.

> Domain produksi kini **https://agsi-v-3-0.vercel.app** — semua URI di bawah
> memakai domain ini (domain lama `ayamgepreksambalijo.vercel.app` sudah mati).
> Alur OAuth selalu memakai origin kanonik ini (bisa dioverride env
> `GOOGLE_OAUTH_ORIGIN`), jadi URI callback di Google Cloud WAJIB persis
> `https://agsi-v-3-0.vercel.app/api/auth/google/callback`.

## Langkah 1 — Buat Client ID & Secret di Google Cloud Console

1. Buka <https://console.cloud.google.com> → buat/pilih proyek (mis. **AGSI**).
2. Menu **APIs & Services → OAuth consent screen**:
   - User type: **External** → Create.
   - Isi App name: `Ayam Geprek Sambal Ijo`, email dukungan, logo (opsional).
   - **Scopes**: tambahkan `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
   - **Test users**: bisa dikosongkan bila nanti memilih "In production"
     (publishing status → **In production**). Selama masih "Testing", hanya
     akun pada daftar Test users yang bisa masuk.
3. Menu **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**:
     - `https://agsi-v-3-0.vercel.app`
   - **Authorized redirect URIs** (WAJIB, salin persis):
     - `https://agsi-v-3-0.vercel.app/api/auth/google/callback`
4. Salin **Client ID** dan **Client Secret** yang muncul.

## Langkah 2 — Isi Variabel Lingkungan di Vercel

Dashboard Vercel → proyek AGSI → **Settings → Environment Variables** → tambahkan
untuk Production (+ Preview bila perlu):

| Nama                  | Nilai                                    |
| --------------------- | ---------------------------------------- |
| `GOOGLE_CLIENT_ID`    | (Client ID dari Langkah 1, diakhiri `.apps.googleusercontent.com`) |
| `GOOGLE_CLIENT_SECRET`| (Client Secret dari Langkah 1)           |

Lalu **Deployments → Redeploy** (wajib agar env terbaca). Setelah READY,
buka halaman Masuk/Daftar → ketuk "Lanjutkan dengan Google" → langsung ke
persetujuan Google (bukan lagi halaman "Belum Aktif").

## Apa yang terjadi setelah itu (ringkas)

- **Pelanggan baru** lewat Google → akun dibuat otomatis (role PELANGGAN,
  memberCode sama seperti daftar biasa) → diminta **melengkapi profil (nomor HP)**.
- **Email sudah terdaftar** (metode kata sandi) → akun DITAUTKAN aman
  (Google memverifikasi kepemilikan email) → bisa masuk dengan dua-duanya.
- **Pelanggan lama** → langsung ke Beranda; **sudah login** → halaman masuk
  tidak ditampilkan; **logout** menghapus sesi di server & perangkat.
- **Owner / Admin / Kasir / Kurir** → Google DITOLAK (pesan "Khusus Pelanggan")
  — autentikasi petugas tetap email & kata sandi AGSI. Data profil Google
  TIDAK PERNAH memberi akses dashboard.

## Keamanan yang sudah diterapkan

OAuth Authorization Code Flow penuh di server (Client Secret tidak pernah
menyentuh frontend) · id_token diverifikasi kriptografis (RS256 via JWKS
Google) + klaim `iss`/`aud`/`exp`/`nonce` · hanya email `email_verified` ·
anti-CSRF & anti-replay: `state`+`nonce` sekali pakai di tabel
`GoogleAuthState` · cookie sesi HttpOnly + Secure + SameSite (mekanisme AGSI
yang sudah berjalan) · tidak ada password Google yang disimpan (hash acak
tak terpakai utk kolom wajib) · anti-duplikasi & anti-pengambilalihan akun
(email terikat Google ID lain → ditolak).

## Catatan aplikasi Android (APK 1.3.48)

Di aplikasi, ketuk tombol Google → halaman persetujuan otomatis dibuka di
**Chrome** (kebijakan Google melarang OAuth di WebView), hasil masuk aktif di
browser tersebut. Masuk Google LANGSUNG di dalam aplikasi akan menyusul pada
pembaruan APK berikutnya (menambah domain Google ke daftar host aplikasi).
Fitur web/punyaweb & PWA berfungsi penuh sekarang.

## Pemecahan masalah cepat

| Gejala | Sebab | Solusi |
| --- | --- | --- |
| "Google Sign-In Belum Aktif" saat tombol diketuk | env belum diisi / belum redeploy | Langkah 2 + Redeploy |
| `redirect_uri_mismatch` | URI callback belum didaftarkan persis | Langkah 1 poin 3 (salin persis, https, tanpa `/` di akhir) |
| "akun tidak diizinkan" (testing) | consent screen masih Testing | Tambah Test users atau pilih In production |
| "Khusus Pelanggan" saat masuk Google | role bukan CUSTOMER | memang disengaja — petugas pakai email & sandi |
