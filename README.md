# Absensi Arisan Bayangkari Polsek Boltime

Sistem absensi arisan **148 anggota Bayangkari Polsek Boltime** — pertemuan
**setiap tanggal 20 setiap bulan** — dengan tiga komponen yang saling terhubung
lewat **Google Sheet** sebagai basis data:

| # | Komponen | Untuk siapa | Lokasi |
| --- | --- | --- | --- |
| 1 | **Web App** (dashboard lengkap + cetak/PDF) | Panitia (komputer) | [`index.html`](./index.html) |
| 2 | **PWA Anggota** (HP Android & iPhone) | 148 anggota | [`apps/anggota/`](./apps/anggota) |
| 3 | **PWA Pengelola** (HP Android & iPhone) | Pengurus/pengelola | [`apps/pengelola/`](./apps/pengelola) |
| 4 | **Backend Google Sheet** (Apps Script Web App) | Otomatis | [`backend/apps-script/`](./backend/apps-script) |

> 🔑 Permintaan utama: **aplikasi anggota dan pengelola TERPISAH** (tidak rancu),
> **lintas platform Android/iOS**, **ramping & responsif**, menu **menyesuaikan
> platform** (iOS tampil gaya Cupertino, Android gaya Material).

## 🔗 Link Setelah Diunggah (GitHub Pages)

| Aplikasi | URL |
| --- | --- |
| 🖥 Web dashboard | `https://rt01rw04.github.io/Arisan-Bayangkari-Polsek-Boltime/` |
| 📱 PWA Anggota | `https://rt01rw04.github.io/Arisan-Bayangkari-Polsek-Boltime/apps/anggota/` |
| 🛡 PWA Pengelola | `https://rt01rw04.github.io/Arisan-Bayangkari-Polsek-Boltime/apps/pengelola/` |

> ✅ URL server Google Sheet **sudah tertanam** di `js/config.js` kedua aplikasi,
> sehingga link di atas pendek dan langsung terhubung — tidak perlu parameter `?server=` lagi
> (parameter tersebut tetap didukung bila suatu saat ingin mengganti server).

> Catatan: aktifkan **GitHub Pages** terlebih dahulu
> (Settings → Pages → *Deploy from a branch* → `main` → `/ (root)` → Save).

---

## 📱 Aplikasi Mobile (PWA) — baru

Dua aplikasi terpisah, ringan (tanpa framework), bisa **dipasang di layar
utama** seperti aplikasi biasa, dan **mendeteksi platform otomatis**:

| Aspek | iOS (iPhone/iPad) | Android |
| --- | --- | --- |
| Judul | Large title ala Cupertino | App bar Material di atas |
| Tombol | Biru `#007aff`, sudut membulat | Pill penuh, huruf kapital |
| Menu bawah | Tab bar blur transparan | Bottom nav + indikator pill |
| Dialog | Action sheet naik dari bawah | Dialog terpusat Material |
| Saklar | Switch hijau iOS | Track & thumb Material |
| Notifikasi | Toast tengah-bawah | Snackbar |

**Aplikasi Anggota** (`apps/anggota`)
- Login: **nomor anggota + PIN** (bawaan `1234`, ganti sendiri di Profil)
- Isi **data diri lengkap** (nama, pangkat/NRP, jabatan/unit, HP/WA, alamat)
- Absen mandiri tiap tanggal 20: **Hadir / Izin / Sakit** + status iuran
- **Cara bayar arisan**: nominal bulan ini, **kode billing** pribadi (mis. `ARS-014-2612`), gambar **QRIS**, dan **rekening transfer bank** — lengkap dengan tombol *Salin*
- **Foto profil**: ambil **foto selfie** langsung dari kamera HP atau pilih dari **galeri**
- **Dasbor pengurus**: menampilkan **foto & nama Ketua dan Wakil Ketua Bayangkari** (diatur pengelola)
- Lihat penerima arisan & riwayat 12 bulan

**Aplikasi Pengelola** (`apps/pengelola`)
- Login: kode **`PENGELOLA`** + PIN (terpisah dari anggota)
- Dashboard rekap real-time (hadir/izin/sakit/TK/lunas/iuran terkumpul)
- Kelola **148 anggota** (edit data, **reset PIN** anggota)
- Ubah absensi & iuran siapa pun, **acak/pilih penerima arisan**, ekspor CSV
- **Pembayaran arisan rutin**: tentukan **nominal** (umum + khusus per bulan), unggah gambar **QRIS** (otomatis dikompres), atur **2 rekening transfer bank**, dan kode billing otomatis per anggota
- **Kelola pengurus**: atur **foto & nama Ketua / Wakil Ketua Bayangkari** yang tampil di dasbor anggota, termasuk **foto anggota** (bisa diunggah admin maupun anggota sendiri)

### Cara pakai singkat
1. Hosting folder `apps/anggota` & `apps/pengelola` (mis. **Netlify Drop** — gratis, HTTPS).
2. Pasang di HP: Android (Chrome ⋮ → *Tambahkan ke layar utama*), iPhone (Safari → Bagikan → *Tambahkan ke Layar Utama*).
3. Deploy backend Apps Script (5 menit, lihat [`backend/apps-script/README.md`](./backend/apps-script/README.md)) lalu isi URL server di aplikasi.
4. Panduan lengkap: [`docs/INSTALL.md`](./docs/INSTALL.md).

---

## 🖥 Web App (dashboard komputer)

`index.html` — aplikasi web lengkap (bisa langsung dibuka, tanpa install):
rekap & absensi 148 baris, form isi mandiri + **tanda tangan digital**, data
anggota, rekap matriks 12 bulan, iuran & undian, cetak PDF, ekspor/impor CSV,
backup JSON. Data tersimpan di browser (localStorage) + ekspor ke Google Sheet.

```bash
python3 -m http.server 8000   # buka http://localhost:8000
```

## 📄 Google Sheet (basis data bersama)

- **Link:** https://docs.google.com/spreadsheets/d/1yCMztSBMIVi5YLUvlSFL_zoFsrD0hoC97iH-YRmVCtg/edit
- Tab: `PANDUAN · DATA ANGGOTA (148) · ABSENSI MANDIRI · ABSENSI 2026/2027 ·
  IURAN & UNDIAN · TANDA TANGAN` (+ `AKUN · PENGATURAN · IURAN <tahun>` yang
  dibuat otomatis oleh backend).
- Template offline: [`tools/Absensi_Arisan_Bayangkari_Polsek_Boltime.xlsx`](./tools/Absensi_Arisan_Bayangkari_Polsek_Boltime.xlsx)
  (generator: `python3 tools/generate_template.py`).

## 🔐 Keamanan ringkas

- PIN tidak pernah disimpan/dikirim mentah — aplikasi memakai **token SHA-256(PIN + rahasia)**.
- Anggota hanya bisa mengubah data & absen miliknya; aksi kelola hanya untuk pengelola.
- Setiap permintaan API wajib menyertakan `APP_SECRET` yang sama.

## 📁 Struktur Repo

```
absensi-arisan/
├── index.html                  # Web app dashboard (komputer)
├── README.md
├── apps/
│   ├── anggota/                # PWA khusus anggota
│   │   ├── index.html  ├── manifest.webmanifest  ├── sw.js
│   │   ├── css/app.css ├── js/{config,ui,api,app}.js └── icons/
│   └── pengelola/              # PWA khusus pengelola (struktur sama)
├── backend/
│   └── apps-script/            # Code.gs + panduan deploy Web App
├── docs/
│   └── INSTALL.md              # Panduan hosting, instalasi HP, alur bulanan
└── tools/
    ├── generate_template.py    # Generator template Google Sheet
    ├── test_e2e_pwa.py         # Uji otomatis Playwright (iOS & Android)
    └── Absensi_..._Boltime.xlsx
```

## 📌 Catatan

- Periode **dinamis** (otomatis bulan & tahun berjalan; lewat tgl 20 → maju ke bulan depan).
- Nominal iuran default **Rp 100.000** (ubah di aplikasi Pengelola → *Atur*).
- Ingin versi toko aplikasi (APK/IPA)? Folder PWA siap dibungkus Capacitor.
