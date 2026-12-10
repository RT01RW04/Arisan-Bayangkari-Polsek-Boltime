# Panduan Instalasi & Penggunaan

Sistem arisan ini terdiri dari **3 komponen**:

| Komponen | Fungsi | Untuk siapa |
| --- | --- | --- |
| **Aplikasi Anggota** (`apps/anggota`) | Isi data diri, absen tiap tgl 20, lihat iuran & undian | 148 anggota |
| **Aplikasi Pengelola** (`apps/pengelola`) | Kelola anggota, absensi, iuran, undian, PIN | Panitia/pengurus |
| **Backend Google Sheet** (`backend/apps-script`) | Basis data bersama | Otomatis |

Kedua aplikasi adalah **PWA** (*Progressive Web App*): ringan, bisa dipasang di
layar utama HP seperti aplikasi biasa, jalan di **Android & iPhone**, dan tetap
bisa dipakai offline untuk melihat data terakhir.

---

## 1. Hosting Aplikasi (sekali saja)

Aplikasi harus di-hosting dengan **HTTPS** supaya bisa dipasang di HP.

**Opsi A — GitHub Pages (sudah disiapkan, rekomendasi):**
1. Upload isi repo ke `github.com/RT01RW04/Arisan-Bayangkari-Polsek-Boltime`
2. Settings → **Pages** → *Deploy from a branch* → `main` → `/ (root)` → **Save**
3. Tunggu ± 1 menit — ketiga aplikasi langsung live:
   - Web: `https://rt01rw04.github.io/Arisan-Bayangkari-Polsek-Boltime/`
   - Anggota: `https://rt01rw04.github.io/Arisan-Bayangkari-Polsek-Boltime/apps/anggota/`
   - Pengelola: `https://rt01rw04.github.io/Arisan-Bayangkari-Polsek-Boltime/apps/pengelola/`

**Opsi B — Netlify Drop (alternatif):**
1. Buka `https://app.netlify.com/drop`
2. Seret (drag) folder `apps/anggota` → dapat URL, mis. `https://arisan-anggota.netlify.app`
3. Ulangi untuk folder `apps/pengelola` → mis. `https://arisan-pengelola.netlify.app`

> Penting: **2 aplikasi harus di-URL terpisah** agar benar-benar terpisah
> (tidak rancu), sesuai permintaan.

## 2. Pasang di HP Android (Chrome)
1. Buka link aplikasi di Chrome.
2. Ketuk menu **⋮** → **Tambahkan ke layar utama** / **Instal aplikasi**.
3. Ketuk **Instal** → ikon aplikasi muncul di layar utama.

## 3. Pasang di iPhone / iPad (Safari)
1. Buka link aplikasi di **Safari** (bukan di dalam aplikasi lain).
2. Ketuk tombol **Bagikan** (kotak dengan panah ↑).
3. Pilih **Tambahkan ke Layar Utama** → **Tambah**.

## 4. Login

| Aplikasi | Kode/Nomor | PIN bawaan |
| --- | --- | --- |
| Anggota | nomor anggota (1–148) | `1234` |
| Pengelola | `PENGELOLA` | `1234` |

Setelah login:
- **Anggota**: lengkapi *Data Diri*, lalu tiap tanggal 20 ketuk **Hadir/Izin/Sakit**
  di Beranda. Ganti PIN di menu *Profil*.
- **Pengelola**: atur URL server (dari backend Apps Script) di menu *Atur*,
  ganti PIN pengelola, lalu kelola data dari tab *Absensi/Anggota/Undian*.

> Agar seluruh HP terhubung satu data, **aplikasi Pengelola harus mengatur
> URL server** (lihat `backend/apps-script/README.md`), lalu bagikan link
> aplikasi Anggota dengan parameter `?server=URL_ANDA` supaya otomatis
> terhubung.

## 5. Alur Bulanan (ringkas)

1. Menjelang tanggal 20: pengelola membagikan pengingat.
2. Tanggal 20: anggota isi kehadiran & iuran mandiri dari HP.
3. Pengelola melengkapi/mengoreksi (mis. yang sakit/izin), menandai lunas.
4. Setelah pertemuan: pengelola menentukan **penerima arisan** (acak/pilih)
   di menu *Undian*.
5. Data tersimpan di Google Sheet — bisa dicetak/ekspor kapan saja.

## 6. FAQ

**Apakah butuh Play Store / App Store?**
Tidak. PWA dipasang langsung dari browser — gratis, tanpa review, dan
pembaruan cukup upload file terbaru ke hosting.

**Kalau tidak ada sinyal?**
Anggota tetap bisa membuka aplikasi (mode offline menampilkan data terakhir);
pengisian absen akan tersambung kembali saat ada jaringan (mode server).

**Lupa PIN?**
Pengelola bisa mereset PIN anggota dari aplikasi Pengelola
(ketuk nama anggota → *Reset PIN anggota*) menjadi `1234` kembali.

**Ingin aplikasi native toko (APK/IPA)?**
Struktur aplikasi ini adalah web modern; untuk versi toko aplikasi bisa
dibungkus dengan Capacitor/Cordova dari folder yang sama.
