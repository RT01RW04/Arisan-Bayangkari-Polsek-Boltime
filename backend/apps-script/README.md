# Backend Google Sheet — Apps Script Web App

Backend ini menghubungkan **aplikasi PWA Anggota** dan **aplikasi PWA Pengelola**
dengan **Google Sheet** sebagai basis data bersama (148 anggota, absensi, iuran, undian).

> ⏱ Pemasangan ± 5 menit. Tidak perlu server/bayar apa pun — cukup akun Google.

---

## Langkah Pemasangan

1. **Buka Google Sheet** absensi arisan Anda:
   `https://docs.google.com/spreadsheets/d/1yCMztSBMIVi5YLUvlSFL_zoFsrD0hoC97iH-YRmVCtg/edit`

2. **Menu Ekstensi → Apps Script** (editor script akan terbuka).

3. **Hapus isi `Code.js` bawaan**, lalu salin-tempel seluruh isi file
   [`Code.gs`](./Code.gs) dari repo ini.

4. **Cek nilai konfigurasi** di bagian paling atas `Code.gs`:
   ```js
   var SHEET_ID   = "1yCMztSBMIVi5YLUvlSFL_zoFsrD0hoC97iH-YRmVCtg"; // sudah benar
   var APP_SECRET = "BOLTIME-ARISAN-2026";   // samakan dengan CONFIG.APP_SECRET di kedua aplikasi
   var ADMIN_CODE = "PENGELOLA";             // kode login aplikasi Pengelola
   var DEFAULT_PIN = "1234";                 // PIN bawaan 148 anggota
   ```

5. **Jalankan `setup()` sekali**:
   - Di editor: pilih fungsi `setup` → klik **Run**.
   - Setujui izin akses (pilih akun pemilik Sheet).
   - Hasil: tab **AKUN** (daftar login 148 anggota + pengelola) dan tab **PENGATURAN** dibuat otomatis.

6. **Deploy sebagai Web App**:
   - Klik **Deploy → New deployment** → ikon ⚙ → **Web app**.
   - *Description*: `API Arisan v1`
   - *Execute as*: **Me** (akun Anda)
   - *Who has access*: **Anyone**
   - Klik **Deploy** → salin **URL Web app** yang berakhiran `/exec`.

7. **Tempel URL tersebut di kedua aplikasi**:
   - Aplikasi **Anggota**: layar login → *⚙ Pengaturan server* → tempel URL.
   - Aplikasi **Pengelola**: layar login / menu *Atur* → *Ubah URL Server*.
   - Atau gunakan URL dengan parameter massal saat membagikan link:
     `https://<domain-anda>/index.html?server=https://script.google.com/macros/s/XXXX/exec`

8. **Uji koneksi**: menu *Atur* (aplikasi Pengelola) → **Uji koneksi server** → harus muncul *"Koneksi server OK"*.

---

## Keamanan

- Setiap permintaan wajib menyertakan `APP_SECRET` yang sama (mencegah akses acak).
- PIN **tidak pernah dikirim/disispan mentah** — aplikasi mengirim *token* = SHA-256(`pin::APP_SECRET`), dan hanya hash yang disimpan di tab AKUN.
- Anggota hanya bisa mengubah data & absen miliknya sendiri; aksi kelola (edit semua anggota, absen, undian, reset PIN) hanya untuk **pengelola**.
- Ganti `APP_SECRET` bila ingin membatasi aplikasi yang berhak mengakses (samakan di `apps/*/js/config.js`).

## Struktur Tab yang Dipakai

| Tab | Fungsi |
| --- | --- |
| `DATA ANGGOTA` | 148 baris data diri (sumber utama anggota) |
| `ABSENSI <tahun>` | Matriks kehadiran 148 × 12 bulan (H/I/S/TK) |
| `IURAN <tahun>` | Rincian iuran per anggota per bulan + pencatat (dibuat otomatis) |
| `IURAN & UNDIAN` | Rekap bulanan + penerima arisan |
| `AKUN` | Login (ID, role, hash PIN) — dibuat otomatis oleh `setup()` |
| `PENGATURAN` | `dues_default`, `APP_SECRET`, `admin_code` |

## Catatan Teknis

- Web App dipanggil via `POST` JSON (`Content-Type: text/plain` agar bebas preflight CORS).
- Respons JSON `{ok: true/false, ...}`; error berupa `{ok:false, error:"..."}`.
- Cache server 60 detik per periode; penulisan memakai `LockService` agar aman dari tabrakan data.
- Setelah mengubah kode: **Deploy → Manage deployments → ✏ → Version: New version → Deploy**.
