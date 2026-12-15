/**
 * ============================================================
 *  BACKEND ABSENSI ARISAN BAYANGKARI POLSEK BOLTIME
 *  Google Apps Script — Web App API untuk aplikasi PWA
 *  Anggota & Pengelola (Google Sheet sebagai basis data).
 *
 *  Pemasangan lengkap: lihat README.md di folder ini.
 * ============================================================
 */

var SHEET_ID = "1yCMztSBMIVi5YLUvlSFL_zoFsrD0hoC97iH-YRmVCtg"; // ID Google Sheet
var APP_SECRET = "BOLTIME-ARISAN-2026";   // harus sama dengan CONFIG.APP_SECRET di aplikasi
var ADMIN_CODE = "PENGELOLA";             // kode login pengelola
var DEFAULT_PIN = "1234";                 // PIN bawaan semua anggota
var JUMLAH = 148;

/* ---------------------- util dasar ---------------------- */

var SS_ = null;
function ss_() {
  if (!SS_) SS_ = SpreadsheetApp.openById(SHEET_ID);
  return SS_;
}

function sheet_(name) {
  var s = ss_().getSheetByName(name);
  if (!s) { s = ss_().insertSheet(name); }
  return s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ok_(extra) { return json_(Object.assign({ ok: true }, extra || {})); }
function err_(msg, code) { return json_(Object.assign({ ok: false, error: msg }, code ? { code: code } : {})); }

function hashPin_(pin) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pin + "::" + APP_SECRET);
  return raw.map(function (b) { return ("0" + (b & 0xff).toString(16)).slice(-2); }).join("");
}

function key_(y, m) { return y + "-" + ("0" + m).slice(-2); }

function lock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* Versi cache: setiap penulisan data menaikkan versi →
   semua cache lama otomatis dianggap kedaluwarsa (tanpa menunggu 60 detik). */
function ver_() {
  try { return PropertiesService.getScriptProperties().getProperty("CACHE_VER") || "0"; } catch (e) { return "0"; }
}
function cacheGet_(k) {
  try { return JSON.parse(CacheService.getScriptCache().get(ver_() + "::" + k) || "null"); } catch (e) { return null; }
}
function cachePut_(k, v, sec) {
  try { CacheService.getScriptCache().put(ver_() + "::" + k, JSON.stringify(v), sec || 60); } catch (e) {}
}
function cacheClear_() {
  try {
    var props = PropertiesService.getScriptProperties();
    props.setProperty("CACHE_VER", String(Number(props.getProperty("CACHE_VER") || "0") + 1));
  } catch (e) {}
}

/* ---------------------- struktur tab ----------------------
   DATA ANGGOTA  : NO | NAMA | PANGKAT | NRP | JABATAN | HP | ALAMAT | KETERANGAN
   ABSENSI <tahun>: NO | NAMA | Jan..Des (status H/I/S/TK)
   IURAN <tahun> : TAHUN | BULAN | NO | NAMA | IURAN | LUNAS | KETERANGAN | OLEH | WAKTU
   IURAN & UNDIAN: TAHUN | BULAN | TGL | JML HADIR | IURAN/ANGGOTA | TOTAL | PENERIMA | NO | KETERANGAN
   AKUN          : ID | ROLE | NAMA | PIN_HASH | DIPERBARUI
   PENGATURAN    : KUNCI | NILAI
----------------------------------------------------------- */

function ensureSchema_() {
  if (sheet_("PENGATURAN").getLastRow() === 0) {
    sheet_("PENGATURAN").getRange(1, 1, 1, 2).setValues([["KUNCI", "NILAI"]]);
    sheet_("PENGATURAN").getRange(2, 1, 3, 2).setValues([
      ["APP_SECRET", APP_SECRET],
      ["dues_default", 100000],
      ["admin_code", ADMIN_CODE]
    ]);
  }
  var akun = sheet_("AKUN");
  if (akun.getLastRow() === 0) {
    akun.getRange(1, 1, 1, 5).setValues([["ID", "ROLE", "NAMA", "PIN_HASH", "DIPERBARUI"]]);
    akun.getRange(2, 1, 1, 5).setValues([[ADMIN_CODE, "pengelola", "Pengelola", hashPin_(DEFAULT_PIN), new Date()]]);
    // seed semua anggota dari DATA ANGGOTA
    var da = sheet_("DATA ANGGOTA").getDataRange().getValues();
    var rows = [];
    for (var i = 1; i < da.length; i++) {
      if (da[i][0]) rows.push([String(da[i][0]), "anggota", da[i][1] || ("Anggota " + da[i][0]), hashPin_(DEFAULT_PIN), new Date()]);
    }
    if (rows.length) akun.getRange(akun.getLastRow() + 1, 1, rows.length, 5).setValues(rows);
  }
}

function getSettings_() {
  var hit = cacheGet_("set");
  if (hit) return hit;
  var out = {};
  var v = sheet_("PENGATURAN").getDataRange().getValues();
  for (var i = 1; i < v.length; i++) out[v[i][0]] = v[i][1];
  cachePut_("set", out, 300);
  return out;
}

/* Pengaturan pembayaran (nominal, override bulanan, QRIS, rekening bank) */
function payment_() {
  var s = getSettings_();
  var banks = [], ov = {};
  try { banks = JSON.parse(s.banks || "[]"); } catch (e) { banks = []; }
  try { ov = JSON.parse(s.dues_override || "{}"); } catch (e) { ov = {}; }
  return {
    dues_default: Number(s.dues_default || 100000),
    kas_nominal: Number(s.kas_nominal || 0),
    dues_override: ov,
    qris_image: s.qris_image || "",
    qris_note: s.qris_note || "",
    banks: banks,
    pengumuman: s.pengumuman || "",
    pengumuman_ts: s.pengumuman_ts || ""
  };
}

/* Semua undian 1 tahun — dibaca sekali dari 1 sheet (jauh lebih cepat dari get_year) */
function readDrawsYear_(y) {
  var key = "dry_" + y;
  var hit = cacheGet_(key);
  if (hit) return hit;
  var s = drawSheet_();
  var v = s.getDataRange().getValues();
  var out = {};
  for (var i = 1; i < v.length; i++) {
    if (Number(v[i][0]) === Number(y)) {
      var mm = UI_BULAN_INDEX_(v[i][1]);
      if (mm > 0) out[y + "-" + ("0" + mm).slice(-2)] = {
        no: Number(v[i][7] || 0), nama: v[i][6] || "", note: v[i][8] || ""
      };
    }
  }
  cachePut_(key, out, 300);
  return out;
}
function UI_BULAN_INDEX_(namaBulan) {
  for (var i = 1; i <= 12; i++) if (UI_BULAN_(i) === namaBulan) return i;
  return 0;
}

/* Versi ringan untuk get_period (tanpa gambar QRIS ~45KB — dimuat terpisah saat perlu) */
function paymentLite_() {
  var p = payment_();
  p.qris_ada = !!p.qris_image;
  p.qris_image = "";
  return p;
}

/* Pengurus Bayangkari (Ketua & Wakil Ketua) — foto disimpan per baris */
function pejabat_() {
  var s = getSettings_();
  var meta = [];
  try { meta = JSON.parse(s.pejabat_meta || "[]"); } catch (e) { meta = []; }
  if (!meta.length) {
    meta = [{ jabatan: "Ketua Bayangkari", nama: "" }, { jabatan: "Wakil Ketua Bayangkari", nama: "" }];
  }
  return meta.map(function (x, i) {
    return { jabatan: (x && x.jabatan) || "", nama: (x && x.nama) || "", foto: s["pejabat_foto_" + i] || "" };
  });
}

function setSettingKV_(k, v) {
  var s4 = sheet_("PENGATURAN");
  var v4 = s4.getDataRange().getValues();
  for (var i = 1; i < v4.length; i++) {
    if (String(v4[i][0]) === String(k)) { s4.getRange(i + 1, 2).setValue(v); return; }
  }
  s4.getRange(s4.getLastRow() + 1, 1, 1, 2).setValues([[k, v]]);
}

function members_() {
  var hit = cacheGet_("members");
  if (hit) return hit;
  var v = sheet_("DATA ANGGOTA").getDataRange().getValues();
  var out = [];
  for (var i = 1; i < v.length; i++) {
    if (v[i][0] === "" || v[i][0] == null) continue;
    var no = Number(v[i][0]);
    if (!isFinite(no) || no < 1) continue; // lewati baris judul/header template
    out.push({
      no: no, nama: v[i][1] || "", pangkat: v[i][2] || "", nrp: String(v[i][3] || ""),
      jabatan: v[i][4] || "", hp: String(v[i][5] || ""), alamat: v[i][6] || "", ket: v[i][7] || "",
      has_foto: !!(v[i][8] && String(v[i][8]).length > 8), foto: ""
    });
  }
  cachePut_("members", out, 300);
  return out;
}
/* Foto satu anggota — dibaca langsung (tidak ikut cache daftar, agar payload ringan) */
function memberFoto_(no) {
  var r = findMemberRow_(no);
  return r > 0 ? String(sheet_("DATA ANGGOTA").getRange(r, 9).getValue() || "") : "";
}

function findMemberRow_(no) {
  var v = sheet_("DATA ANGGOTA").getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (Number(v[i][0]) === Number(no)) return i + 1;
  return -1;
}

function authCheck_(role, id, cred, direct) {
  var v = sheet_("AKUN").getDataRange().getValues();
  // direct = true → cred adalah token (SHA-256(pin::APP_SECRET)) hasil hitungan klien
  var h = direct ? String(cred || "") : hashPin_(String(cred || ""));
  for (var i = 1; i < v.length; i++) {
    if (String(v[i][0]).toUpperCase() === String(id).toUpperCase() && v[i][1] === role) {
      return String(v[i][3]) === h ? { id: String(v[i][0]), nama: v[i][2], role: role } : null;
    }
  }
  return null;
}

function requireUser_(p, role) {
  var u = authCheck_(role || p.role, p.id || p.no, p.token, true);
  if (!u) throw new Error("Sesi tidak sah / PIN salah. Silakan login ulang.");
  return u;
}

function requireAdmin_(p) {
  return requireUser_(p, "pengelola");
}

/* ---------------------- status & iuran ---------------------- */

function attSheet_(y) {
  var name = "ABSENSI " + y;
  var s = sheet_(name);
  if (s.getLastRow() === 0) {
    var head = ["NO.", "NAMA"];
    for (var i = 1; i <= 12; i++) head.push(("0" + i).slice(-2) + "/20");
    s.getRange(1, 1, 1, 14).setValues([head]);
  }
  return s;
}

function iuranSheet_(y) {
  var name = "IURAN " + y;
  var s = sheet_(name);
  if (s.getLastRow() === 0) {
    s.getRange(1, 1, 1, 10).setValues([["TAHUN", "BULAN", "NO", "NAMA", "IURAN", "LUNAS", "KETERANGAN", "OLEH", "WAKTU", "KAS LUNAS"]]);
  }
  return s;
}

function readStatus_(y, m) {
  var key = "st_" + key_(y, m);
  var hit = cacheGet_(key);
  if (hit) return hit;
  var s = attSheet_(y);
  var v = s.getDataRange().getValues();
  var recs = {};
  for (var i = 1; i < v.length; i++) {
    var no = Number(v[i][0]);
    if (!isFinite(no) || no < 1) continue; // lewati baris judul/header template
    var st = v[i][1 + m] || "";
    if (st) recs[String(no)] = { status: st };
  }
  // gabungkan info iuran
  var iv = iuranSheet_(y).getDataRange().getValues();
  for (var j = 1; j < iv.length; j++) {
    if (Number(iv[j][1]) !== Number(m)) continue;
    var no = String(iv[j][2]);
    recs[no] = Object.assign(recs[no] || {}, {
      dues: Number(iv[j][4] || 0), paid: iv[j][5] || "", note: iv[j][6] || "",
      kas_paid: iv[j][9] || "",
      by: iv[j][7] || "", time: iv[j][8] ? String(iv[j][8]) : ""
    });
  }
  cachePut_(key, recs);
  return recs;
}

function writeStatus_(y, m, no, data, oleh) {
  lock_(function () {
    // 1) matriks kehadiran
    var s = attSheet_(y);
    var v = s.getDataRange().getValues();
    var row = -1;
    for (var i = 1; i < v.length; i++) if (Number(v[i][0]) === Number(no)) { row = i + 1; break; }
    if (row < 0) {
      var mRow = findMemberRow_(no);
      var nama = mRow > 0 ? sheet_("DATA ANGGOTA").getRange(mRow, 2).getValue() : "";
      row = s.getLastRow() + 1;
      s.getRange(row, 1, 1, 2).setValues([[Number(no), nama]]);
    }
    // kolom bulan: Jan = kolom C (3) s.d. Des = kolom N (14) → 2 + m
    s.getRange(row, 2 + m).setValue(data.status || "");

    // 2) baris iuran (satu baris per anggota per bulan)
    var is = iuranSheet_(y);
    var iv = is.getDataRange().getValues();
    var iRow = -1;
    for (var j = 1; j < iv.length; j++) {
      if (Number(iv[j][1]) === Number(m) && Number(iv[j][2]) === Number(no)) { iRow = j + 1; break; }
    }
    var nama2 = s.getRange(row, 2).getValue();
    // kolom 10 = KAS LUNAS (iuran kas terpisah) — pertahankan nilai lama bila tidak dikirim
    if (is.getRange(1, 10).getValue() === "") is.getRange(1, 10).setValue("KAS LUNAS");
    var kasLama = (iRow > 0 && iv[iRow - 1].length > 9) ? (iv[iRow - 1][9] || "") : "";
    var kasBaru = data.kas_paid !== undefined ? (data.kas_paid || "") : kasLama;
    var line = [Number(y), Number(m), Number(no), nama2,
      Number(data.dues || 0), data.paid || "", data.note || "", oleh || "", new Date(), kasBaru];
    if (iRow > 0) is.getRange(iRow, 1, 1, 10).setValues([line]);
    else is.getRange(is.getLastRow() + 1, 1, 1, 10).setValues([line]);
  });
  cacheClear_();
}

/* ---------------------- undian ---------------------- */

function drawSheet_() { return sheet_("IURAN & UNDIAN"); }

function readDraw_(y, m) {
  var key = "dr_" + y + "_" + m;
  var hit = cacheGet_(key);
  if (hit) return hit;
  var s = drawSheet_();
  var v = s.getDataRange().getValues();
  var res = { no: 0, nama: "", note: "" };
  for (var i = 1; i < v.length; i++) {
    if (Number(v[i][0]) === Number(y) && v[i][1] === UI_BULAN_(m)) {
      res = { no: Number(v[i][7] || 0), nama: v[i][6] || "", note: v[i][8] || "" };
      break;
    }
  }
  cachePut_(key, res, 300);
  return res;
}

function UI_BULAN_(m) {
  return ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
    "Agustus", "September", "Oktober", "November", "Desember"][Number(m) - 1];
}

function writeDraw_(y, m, no, note) {
  lock_(function () {
    var s = drawSheet_();
    if (s.getLastRow() === 0) {
      s.getRange(1, 1, 1, 9).setValues([["TAHUN", "BULAN", "TGL PERTEMUAN", "JML HADIR",
        "IURAN / ANGGOTA (Rp)", "TOTAL TERKUMPUL (Rp)", "PENERIMA ARISAN", "NO. ANGGOTA", "KETERANGAN"]]);
    }
    var v = s.getDataRange().getValues();
    var row = -1;
    for (var i = 1; i < v.length; i++) {
      if (Number(v[i][0]) === Number(y) && v[i][1] === UI_BULAN_(m)) { row = i + 1; break; }
    }
    var nama = "";
    if (no) {
      var mr = findMemberRow_(no);
      if (mr > 0) nama = sheet_("DATA ANGGOTA").getRange(mr, 2).getValue();
    }
    var line = [Number(y), UI_BULAN_(m), "20/" + ("0" + m).slice(-2) + "/" + y, "", "", "",
      no ? nama : "", Number(no || 0), note || ""];
    if (row > 0) s.getRange(row, 1, 1, 9).setValues([line]);
    else s.getRange(s.getLastRow() + 1, 1, 1, 9).setValues([line]);
  });
  cacheClear_();
}

/* ---------------------- router utama ---------------------- */

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || "ping";
  if (action === "ping") return ok_({ pong: true, waktu: new Date().toISOString() });
  return err_("Gunakan POST untuk aksi: " + action);
}

function doPost(e) {
  try {
    ensureSchema_();
    var p = {};
    try { p = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (x) { return err_("Body tidak valid"); }

    if (String(p.app_secret || "") !== String(APP_SECRET)) return err_("APP_SECRET salah", 403);

    switch (p.action) {

      case "ping":
        return ok_({ pong: true, waktu: new Date().toISOString() });

      case "login": {
        var u = authCheck_(p.role, p.id, p.token, true);
        if (!u) return err_("Login gagal: periksa nomor/kode dan PIN", 401);
        return ok_({ user: u });
      }

      case "get_profile": {
        var rows = members_();
        for (var i = 0; i < rows.length; i++) {
          if (Number(rows[i].no) === Number(p.no)) {
            var mm = rows[i];
            mm.foto = memberFoto_(p.no);
            return ok_({ member: mm });
          }
        }
        return err_("Anggota tidak ditemukan");
      }

      case "save_profile": {
        var me = requireUser_(p, "anggota");
        if (String(me.id) !== String(p.no)) return err_("Tidak boleh mengubah data anggota lain", 403);
        return lock_(function () {
          var r = findMemberRow_(p.no);
          if (r < 0) return err_("Anggota tidak ditemukan");
          var s = sheet_("DATA ANGGOTA");
          var f = p.fields || {};
          var line = [Number(p.no), f.nama || "", f.pangkat || "", f.nrp || "",
            f.jabatan || "", f.hp || "", f.alamat || "", f.ket || "", f.foto || ""];
          s.getRange(r, 1, 1, 9).setValues([line]);
          cacheClear_();
          return ok_({
            member: { no: Number(p.no), nama: line[1], pangkat: line[2], nrp: line[3], jabatan: line[4], hp: line[5], alamat: line[6], ket: line[7], foto: line[8] }
          });
        });
      }

      case "get_period": {
        var recs = readStatus_(p.y, p.m);
        var ms = members_();
        var pset = paymentLite_();
        var kasNom = Number(pset.kas_nominal || 0);
        var s2 = { hadir: 0, izin: 0, sakit: 0, tk: 0, belum: 0, total: 0, lunas: 0, kas_lunas: 0, kas_total: 0 };
        ms.forEach(function (mm) {
          if (!mm.nama) return;
          var r = recs[String(mm.no)] || {};
          if (r.status === "H") s2.hadir++; else if (r.status === "I") s2.izin++;
          else if (r.status === "S") s2.sakit++; else if (r.status === "TK") s2.tk++; else s2.belum++;
          if (r.paid === "Y") { s2.total += Number(r.dues || 0); s2.lunas++; }
          if (r.kas_paid === "Y") { s2.kas_total += kasNom; s2.kas_lunas++; }
        });
        return ok_({
          y: Number(p.y), m: Number(p.m), records: recs, summary: s2,
          draw: readDraw_(p.y, p.m),
          settings: pset
        });
      }

      case "submit_status": {
        var me2 = requireUser_(p, "anggota");
        if (String(me2.id) !== String(p.no)) return err_("Hanya boleh mengisi absen sendiri", 403);
        if (["H", "I", "S", "TK", ""].indexOf(p.status || "") < 0) return err_("Status tidak valid");
        writeStatus_(p.y, p.m, p.no, {
          status: p.status, dues: p.dues, paid: p.paid, note: p.note, kas_paid: p.kas_paid
        }, "anggota");
        return ok_();
      }

      case "get_year": {
        var months = {};
        for (var mi = 1; mi <= 12; mi++) months[mi] = readStatus_(p.y, mi);
        var draws = {};
        for (var dm = 1; dm <= 12; dm++) draws[key_(p.y, dm)] = readDraw_(p.y, dm);
        return ok_({ y: Number(p.y), months: months, draws: draws });
      }

      case "get_members": {
        requireAdmin_(p);
        return ok_({ members: members_() });   // ringan: foto dibuat flag has_foto
      }

      case "get_member": {
        requireAdmin_(p);
        var rowsM = members_();
        for (var i = 0; i < rowsM.length; i++) {
          if (Number(rowsM[i].no) === Number(p.no)) {
            var mm2 = rowsM[i];
            mm2.foto = memberFoto_(p.no);
            return ok_({ member: mm2 });
          }
        }
        return err_("Anggota tidak ditemukan");
      }

      case "upsert_member": {
        requireAdmin_(p);
        return lock_(function () {
          var s3 = sheet_("DATA ANGGOTA");
          var r3 = findMemberRow_(p.no);
          var f3 = p.fields || {};
          // Proteksi: foto kosong = tidak diubah; hapus_foto:true = hapus foto
          var foto = String(f3.foto || "");
          if (f3.hapus_foto) foto = "";
          else if (!foto && r3 > 0) foto = String(s3.getRange(r3, 9).getValue() || "");
          var line3 = [Number(p.no), f3.nama || "", f3.pangkat || "", f3.nrp || "",
            f3.jabatan || "", f3.hp || "", f3.alamat || "", f3.ket || "", foto];
          if (r3 > 0) s3.getRange(r3, 1, 1, 9).setValues([line3]);
          else s3.getRange(s3.getLastRow() + 1, 1, 1, 9).setValues([line3]);
          cacheClear_();
          return ok_();
        });
      }

      case "tambah_anggota": {
        // Tambah anggota baru — nomor otomatis (maks + 1), PIN bawaan 1234.
        // Baris absensi & iuran dibuat otomatis saat pertama diisi (writeStatus_).
        requireAdmin_(p);
        return lock_(function () {
          var f = p.fields || {};
          var namaBaru = String(f.nama || "").trim();
          if (!namaBaru) return err_("Nama wajib diisi");
          var s3 = sheet_("DATA ANGGOTA");
          var v3 = s3.getDataRange().getValues();
          var maxNo = 0;
          for (var i = 1; i < v3.length; i++) {
            var n3 = Number(v3[i][0]);
            if (isFinite(n3) && n3 > maxNo) maxNo = n3;
          }
          var noBaru = maxNo + 1;
          s3.getRange(s3.getLastRow() + 1, 1, 1, 9).setValues([[noBaru, namaBaru,
            String(f.pangkat || ""), String(f.nrp || ""), String(f.jabatan || ""),
            String(f.hp || ""), String(f.alamat || ""), String(f.ket || ""), ""]]);
          // daftarkan PIN bawaan supaya bisa login di aplikasi anggota
          sheet_("AKUN").getRange(sheet_("AKUN").getLastRow() + 1, 1, 1, 5)
            .setValues([[String(noBaru), "anggota", namaBaru, hashPin_(DEFAULT_PIN), new Date()]]);
          cacheClear_();
          return ok_({ no: noBaru, nama: namaBaru });
        });
      }

      case "set_status": {
        requireAdmin_(p);
        writeStatus_(p.y, p.m, p.no, {
          status: p.status, dues: p.dues, paid: p.paid, note: p.note, kas_paid: p.kas_paid
        }, "pengelola");
        return ok_();
      }

      case "mark_all_hadir": {
        requireAdmin_(p);
        var recs2 = readStatus_(p.y, p.m);
        var duesDef = Number(getSettings_().dues_default || 100000);
        members_().forEach(function (mm) {
          if (!mm.nama) return;
          var r = recs2[String(mm.no)] || {};
          if (!r.status) {
            writeStatus_(p.y, p.m, mm.no, {
              status: "H", dues: r.dues != null ? r.dues : duesDef, paid: r.paid || "", note: r.note || ""
            }, "pengelola");
          }
        });
        return ok_();
      }

      case "set_draw": {
        requireAdmin_(p);
        writeDraw_(p.y, p.m, p.no, p.note);
        return ok_();
      }

      case "get_draws": {
        requireUser_(p, null);
        return ok_({ draws: readDrawsYear_(p.y) });
      }

      case "reset_data_contoh": {
        requireAdmin_(p);
        if (String(p.konfirmasi || "").trim().toUpperCase() !== "BERSIHKAN") {
          return err_("Konfirmasi tidak sesuai — ketik BERSIHKAN");
        }
        return ok_({ hasil: bersihkanDataContoh_() });
      }

      case "set_pin": {
        // Pengelola boleh reset PIN anggota lain (kirim "no").
        // Ganti PIN sendiri: kirim old_token + new_pin tanpa "no".
        return lock_(function () {
          var v = sheet_("AKUN").getDataRange().getValues();
          var targetNo = (p.no != null && String(p.no) !== "") ? String(p.no) : null;
          var role, id;
          if (targetNo !== null) {
            if (!authCheck_("pengelola", p.id, p.token, true))
              return err_("Hanya pengelola yang boleh reset PIN anggota", 403);
            role = "anggota"; id = targetNo;
          } else {
            var me3 = requireUser_(p, null); // role dari sesi (anggota/pengelola)
            role = me3.role; id = String(me3.id);
            if (!authCheck_(role, id, p.old_token, true)) return err_("PIN lama salah");
          }
          if (!p.new_pin || String(p.new_pin).length < 4) return err_("PIN baru minimal 4 digit");
          for (var i4 = 1; i4 < v.length; i4++) {
            if (String(v[i4][0]).toUpperCase() === id.toUpperCase() && v[i4][1] === role) {
              sheet_("AKUN").getRange(i4 + 1, 4).setValue(hashPin_(String(p.new_pin)));
              sheet_("AKUN").getRange(i4 + 1, 5).setValue(new Date());
              cacheClear_();
              return ok_();
            }
          }
          return err_("Akun tidak ditemukan");
        });
      }

      case "get_pejabat": {
        requireUser_(p, null);
        return ok_({ pejabat: pejabat_() });
      }

      case "set_pejabat": {
        requireAdmin_(p);
        return lock_(function () {
          // Proteksi: field kosong = "tidak diubah" (mencegah data foto/nama
          // terhapus tidak sengaja saat form gagal dimuat lalu disimpan).
          // Hapus foto eksplisit lewat flag hapus_foto:true pada baris.
          var oldRows = pejabat_();
          var list = p.pejabat || [];
          var merged = list.map(function (x, i) {
            var prev = oldRows[i] || { jabatan: "", nama: "", foto: "" };
            var nama = String((x && x.nama) || "");
            var foto = String((x && x.foto) || "");
            var hapus = !!(x && x.hapus_foto);
            return {
              jabatan: String((x && x.jabatan) || prev.jabatan || ""),
              nama: nama || prev.nama || "",
              foto: foto ? foto : (hapus ? "" : (prev.foto || ""))
            };
          });
          var meta = merged.map(function (m) {
            return { jabatan: m.jabatan, nama: m.nama };
          });
          setSettingKV_("pejabat_meta", JSON.stringify(meta));
          merged.forEach(function (m, i) {
            setSettingKV_("pejabat_foto_" + i, m.foto);
          });
          cacheClear_();
          return ok_();
        });
      }

      case "get_settings": {
        requireUser_(p, null);   // anggota pun perlu info nominal/QRIS/rekening
        return ok_({ settings: payment_() });
      }

      case "set_settings": {
        requireAdmin_(p);
        return lock_(function () {
          // Proteksi: nilai kosong/nol/{} = "tidak diubah".
          // Hapus QRIS eksplisit lewat qris_clear:true.
          var prevS = getSettings_();
          if (p.dues_default != null && Number(p.dues_default) > 0) {
            setSettingKV_("dues_default", Number(p.dues_default));
          }
          if (p.kas_nominal != null && Number(p.kas_nominal) > 0) {
            setSettingKV_("kas_nominal", Number(p.kas_nominal));
          }
          if (p.dues_override !== undefined) {
            var ov = {};
            try { ov = JSON.parse(prevS.dues_override || "{}"); } catch (e) { ov = {}; }
            Object.keys(p.dues_override || {}).forEach(function (k) {
              var v = p.dues_override[k];
              if (v === "" || v == null) delete ov[k]; else ov[k] = v;
            });
            setSettingKV_("dues_override", JSON.stringify(ov));
          }
          if (p.qris_clear === true) {
            setSettingKV_("qris_image", "");
            setSettingKV_("qris_note", "");
          } else {
            if (p.qris_image !== undefined && String(p.qris_image || "") !== "") setSettingKV_("qris_image", String(p.qris_image));
            if (p.qris_note !== undefined && String(p.qris_note || "") !== "") setSettingKV_("qris_note", String(p.qris_note));
          }
          if (p.banks !== undefined && (p.banks || []).some(function (b) { return b && (b.name || b.no || b.owner); })) {
            setSettingKV_("banks", JSON.stringify(p.banks || []));
          }
          if (p.pengumuman_clear === true) {
            setSettingKV_("pengumuman", "");
          } else if (p.pengumuman !== undefined && String(p.pengumuman || "") !== "") {
            setSettingKV_("pengumuman", String(p.pengumuman));
            setSettingKV_("pengumuman_ts", new Date().toISOString());
          }
          cacheClear_();
          return ok_();
        });
      }

      default:
        return err_("Aksi tidak dikenal: " + p.action);
    }
  } catch (err) {
    return err_(String(err && err.message || err));
  }
}

/**
 * Jalankan SEKALI dari editor Apps Script (menu Run > setup)
 * setelah SHEET_ID diisi, untuk membuat tab AKUN/PENGATURAN
 * dan mendaftarkan PIN bawaan 148 anggota.
 */
function setup() {
  ensureSchema_();
  Logger.log("Setup selesai. Tab AKUN & PENGATURAN siap.");
}

/* ============================================================
   ⚠️ FUNGSI SEKALI PAKAI — BERSIHKAN SEMUA DATA CONTOH/UJI COBA
   Jalankan SEBELUM aplikasi dipakai sungguhan:
   di editor Apps Script pilih "bersihkanDataUjiCoba" lalu Run.

   Yang DIHAPUS:
   - Semua status absensi tiap bulan (kolom bulan, NO & NAMA tetap)
   - Semua baris iuran (sheet IURAN <tahun>)
   - Semua baris hasil undian (sheet IURAN & UNDIAN)
   - Teks pengumuman & waktu-nya
   - Data pengurus contoh (nama/jabatan/foto) — isi ulang via menu Atur

   Yang TIDAK disentuh:
   - DATA ANGGOTA (daftar 148 anggota)
   - Nominal iuran, iuran kas, QRIS, rekening bank

   Agar aman dari salah jalankan, fungsi ini hanya bisa dijalankan
   SEKALI. Untuk mengizinkan lagi, jalankan "izinkanResetUji".
   ============================================================ */
function bersihkanDataUjiCoba() {
  if (PropertiesService.getScriptProperties().getProperty("reset_uji_lock")) {
    throw new Error("Reset data contoh sudah pernah dijalankan. Untuk mengizinkan lagi, jalankan fungsi izinkanResetUji() dulu.");
  }
  var hasil = bersihkanDataContoh_();
  PropertiesService.getScriptProperties().setProperty("reset_uji_lock", new Date().toISOString());
  var msg = "BERSIH SELESAI \u2714 " + (hasil.join(" | ") || "tidak ada data contoh yang perlu dibersihkan");
  Logger.log(msg);
  return msg;
}

function izinkanResetUji() {
  PropertiesService.getScriptProperties().deleteProperty("reset_uji_lock");
  return "Reset data contoh diizinkan kembali.";
}

/* Inti pembersihan — dipakai fungsi editor DAN aksi "reset_data_contoh" di PWA pengelola */
function bersihkanDataContoh_() {
  var hasil = [];
  ss_().getSheets().forEach(function (s) {
    var name = s.getName();
    if (/^ABSENSI \d{4}$/.test(name) && s.getLastRow() > 1) {
      s.getRange(2, 3, s.getLastRow() - 1, 12).clearContent(); // kolom Jan..Des
      hasil.push(name + ": absensi bulanan dikosongkan");
    }
    if (/^IURAN \d{4}$/.test(name) && s.getLastRow() > 1) {
      s.getRange(2, 1, s.getLastRow() - 1, s.getLastColumn()).clearContent();
      hasil.push(name + ": baris iuran dihapus");
    }
    if (name === "IURAN & UNDIAN" && s.getLastRow() > 1) {
      s.getRange(2, 1, s.getLastRow() - 1, s.getLastColumn()).clearContent();
      hasil.push("IURAN & UNDIAN: baris undian dihapus");
    }
    if (name === "PENGATURAN") {
      var v = s.getDataRange().getValues();
      for (var i = 1; i < v.length; i++) {
        var k = String(v[i][0]);
        if (k === "pengumuman" || k === "pengumuman_ts" || k.indexOf("pejabat_foto_") === 0) {
          s.getRange(i + 1, 2).clearContent();
          hasil.push("PENGATURAN: " + k + " dikosongkan");
        } else if (k === "pejabat_meta") {
          s.getRange(i + 1, 2).setValue("[]");
          hasil.push("PENGATURAN: pejabat_meta dikosongkan");
        }
      }
    }
  });
  cacheClear_();
  return hasil;
}
