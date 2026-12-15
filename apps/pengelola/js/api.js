/* ============================================================
   Lapisan data — dua mode:
   1) lokal  : data disimpan di HP (localStorage), cocok untuk uji coba
   2) server : Google Sheet via Web App Apps Script (lihat backend/apps-script)
   ============================================================ */
window.API = (function () {
  "use strict";

  var KEY = "bayangkari_boltime_absensi_v1";   // sama dengan web app
  var AKUN_KEY = "bayangkari_boltime_akun_v1";
  var SESSION_KEY = "bbs_session_" + (window.CONFIG ? CONFIG.APP_ID : "app");
  var URL_KEY = "bbs_server_url";

  /* ---------------- util lokal ---------------- */
  function blankMembers() {
    var n = (CONFIG && CONFIG.JUMLAH) || 148, arr = [];
    for (var i = 1; i <= n; i++) {
      arr.push({ no: i, nama: "", pangkat: "", nrp: "", jabatan: "", hp: "", alamat: "", ket: "", foto: "", pin: "" });
    }
    return arr;
  }
  function defaultDB() {
    var p = UI.periodeKini();
    return {
      meta: { nama: "Bayangkari Polsek Boltime", dues: 100000, period: p.y + "-" + String(p.m).padStart(2, "0") },
      members: blankMembers(),
      attendance: {},
      draws: {},
      updatedAt: ""
    };
  }
  function loadDB() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return defaultDB();
      var d = JSON.parse(raw), base = defaultDB();
      d.meta = Object.assign(base.meta, d.meta || {});
      if (!Array.isArray(d.members) || !d.members.length) d.members = base.members;
      var m = blankMembers();
      (d.members || []).forEach(function (x) { if (x && x.no >= 1 && x.no <= m.length) m[x.no - 1] = Object.assign(m[x.no - 1], x); });
      d.members = m;
      d.attendance = d.attendance || {}; d.draws = d.draws || {};
      return d;
    } catch (e) { return defaultDB(); }
  }
  function saveDB(db) {
    db.updatedAt = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
    return db;
  }
  function loadAkun() {
    var akun = null;
    try {
      var raw = localStorage.getItem(AKUN_KEY);
      if (raw) akun = JSON.parse(raw);
    } catch (e) {}
    if (!akun || !akun.length) {
      // akun bawaan: semua anggota PIN default + 1 akun pengelola
      akun = [{ id: (CONFIG && CONFIG.ADMIN_CODE) || "ADMIN", role: "pengelola", pin: (CONFIG && CONFIG.DEFAULT_PIN) || "1234", nama: "Pengelola" }];
      loadDB().members.forEach(function (m) {
        akun.push({ id: String(m.no), role: "anggota", pin: (CONFIG && CONFIG.DEFAULT_PIN) || "1234", nama: m.nama });
      });
    }
    // Swakelola: id akun pengelola selalu disamakan dengan CONFIG.ADMIN_CODE.
    // Penting karena kedua aplikasi bisa berbagi satu domain (GitHub Pages)
    // sehingga berbagi penyimpanan yang sama.
    akun.forEach(function (a) {
      if (a.role === "pengelola" && CONFIG && CONFIG.ADMIN_CODE) a.id = CONFIG.ADMIN_CODE;
    });
    try { localStorage.setItem(AKUN_KEY, JSON.stringify(akun)); } catch (e) {}
    return akun;
  }
  function saveAkun(list) {
    try { localStorage.setItem(AKUN_KEY, JSON.stringify(list)); } catch (e) {}
  }
  function keyOf(y, m) { return y + "-" + String(m).padStart(2, "0"); }
  function att(db, y, m) {
    var k = keyOf(y, m);
    return db.attendance[k] || (db.attendance[k] = {});
  }

  /* ---------------- server ---------------- */
  function serverUrl() {
    try { return localStorage.getItem(URL_KEY) || (CONFIG && CONFIG.SERVER_URL) || ""; }
    catch (e) { return (CONFIG && CONFIG.SERVER_URL) || ""; }
  }
  function setServerUrl(u) {
    u = String(u || "").trim();
    try {
      if (u) localStorage.setItem(URL_KEY, u); else localStorage.removeItem(URL_KEY);
    } catch (e) {}
  }
  function isServer() { return !!serverUrl(); }

  /* Token PIN = SHA-256(pin + "::" + APP_SECRET).
     PIN asli tidak pernah dikirim/disimpan di mode server. */
  function sha256hex(text) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve(String(text));
    try {
      var buf = new TextEncoder().encode(String(text));
      return crypto.subtle.digest("SHA-256", buf).then(function (ab) {
        return Array.prototype.map.call(new Uint8Array(ab), function (b) {
          return ("0" + b.toString(16)).slice(-2);
        }).join("");
      });
    } catch (e) { return Promise.resolve(String(text)); }
  }
  function credToken(pin) {
    return sha256hex(String(pin) + "::" + ((CONFIG && CONFIG.APP_SECRET) || ""));
  }

  function call(action, payload) {
    var s = session();
    var body = Object.assign({ action: action, app_secret: (CONFIG && CONFIG.APP_SECRET) || "" }, payload || {});
    if (s && s.token && !body.token) {
      body.id = body.id || s.id;
      body.role = body.role || s.role;
      body.token = s.token;
    }
    return fetch(serverUrl(), {
      method: "POST",
      // text/plain → tanpa preflight CORS; Apps Script tetap menerima body JSON
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body)
    }).then(function (res) { return res.json(); }).then(function (data) {
      if (!data || !data.ok) throw new Error((data && data.error) || "Koneksi gagal");
      return data;
    });
  }

  /* ---------------- sesi ---------------- */
  function session() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      if (s && s.until && Date.now() > s.until) { localStorage.removeItem(SESSION_KEY); return null; }
      return s;
    } catch (e) { return null; }
  }
  function setSession(s) {
    if (!s) { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} return; }
    s.until = Date.now() + 1000 * 60 * 60 * 24 * 30; // 30 hari
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {}
  }

  /* ================= API publik ================= */

  function login(role, id, pin) {
    id = String(id || "").trim();
    pin = String(pin || "").trim();
    if (isServer()) {
      return credToken(pin).then(function (token) {
        return call("login", { role: role, id: id, token: token }).then(function (d) {
          var s = { role: role, id: id, nama: d.user ? d.user.nama : "", token: token };
          setSession(s);
          return s;
        });
      });
    }
    return new Promise(function (resolve, reject) {
      var akun = loadAkun().filter(function (a) {
        return a.role === role && (role === "pengelola" || a.id.toUpperCase() === id.toUpperCase());
      });
      if (!akun.length) return reject(new Error(role === "pengelola" ? "Kode pengelola salah" : "Nomor anggota tidak terdaftar"));
      if (akun[0].pin !== pin) return reject(new Error("PIN salah"));
      var s = { role: role, id: id, nama: akun[0].nama };
      setSession(s);
      resolve(s);
    });
  }

  function logout() { setSession(null); }

  /* ---- profil anggota ---- */
  function getProfile(no) {
    if (isServer()) return call("get_profile", { no: no }).then(function (d) { return d.member; });
    return new Promise(function (resolve) {
      var db = loadDB();
      resolve(Object.assign({}, db.members[Number(no) - 1] || { no: Number(no) }));
    });
  }
  function saveProfile(no, fields) {
    fields = fields || {};
    if (isServer()) return call("save_profile", { no: no, fields: fields }).then(function (d) { return d.member; });
    return new Promise(function (resolve) {
      var db = loadDB();
      var m = db.members[Number(no) - 1];
      ["nama", "pangkat", "nrp", "jabatan", "hp", "alamat", "ket", "foto"].forEach(function (k) {
        if (fields[k] !== undefined) m[k] = String(fields[k]).trim();
      });
      saveDB(db);
      resolve(Object.assign({}, m));
    });
  }

  /* ---- periode (absensi + iuran + undian) ---- */
  function getPeriod(y, m) {
    if (isServer()) return call("get_period", { y: y, m: m });
    return new Promise(function (resolve) {
      var db = loadDB();
      var a = att(db, y, m);
      var recs = {};
      Object.keys(a).forEach(function (no) {
        var r = a[no] || {};
        recs[no] = { status: r.status || "", dues: r.dues || 0, paid: r.paid || "", note: r.note || "", by: r.by || "", time: r.time || "" };
      });
      var hadir = 0, izin = 0, sakit = 0, tk = 0, belum = 0, total = 0, lunas = 0;
      db.members.forEach(function (mm) {
        if (!mm.nama) return;
        var r = recs[mm.no] || {};
        if (r.status === "H") hadir++; else if (r.status === "I") izin++;
        else if (r.status === "S") sakit++; else if (r.status === "TK") tk++; else belum++;
        if (r.paid === "Y") { total += Number(r.dues || 0); lunas++; }
      });
      resolve({
        ok: true, y: y, m: m,
        records: recs,
        summary: { hadir: hadir, izin: izin, sakit: sakit, tk: tk, belum: belum, total: total, lunas: lunas },
        draw: db.draws[keyOf(y, m)] || { no: 0, nama: "", note: "" },
        settings: paymentSettings(db),
        mode: "lokal"
      });
    });
  }

  function submitStatus(no, y, m, data) {
    data = data || {};
    if (isServer()) return call("submit_status", { no: no, y: y, m: m, status: data.status, dues: data.dues, paid: data.paid, note: data.note });
    return new Promise(function (resolve) {
      var db = loadDB();
      var a = att(db, y, m);
      a[no] = {
        status: data.status || "", dues: Number(data.dues || 0), paid: data.paid || "",
        note: data.note || "", by: "anggota", time: new Date().toISOString()
      };
      saveDB(db);
      resolve({ ok: true });
    });
  }

  function getDraws(y) {
    if (isServer()) return call("get_draws", { y: y }).then(function (d) { return d.draws || {}; });
    return getYear(y).then(function (d) { return (d && d.draws) || {}; });
  }
  function getYear(y) {
    if (isServer()) return call("get_year", { y: y });
    return new Promise(function (resolve) {
      var db = loadDB();
      var months = {};
      for (var i = 1; i <= 12; i++) {
        var a = att(db, y, i), rec = {};
        Object.keys(a).forEach(function (no) {
          var r = a[no] || {};
          if (r.status || r.paid === "Y") rec[no] = { status: r.status || "", paid: r.paid || "", dues: r.dues || 0 };
        });
        months[i] = rec;
      }
      resolve({ ok: true, y: y, months: months, draws: db.draws, mode: "lokal" });
    });
  }

  /* ---- akun ---- */
  function changePin(oldPin, newPin, targetNo) {
    if (isServer()) {
      return credToken(oldPin).then(function (oldToken) {
        return call("set_pin", { old_token: oldToken, new_pin: String(newPin), no: targetNo != null ? targetNo : "" });
      });
    }
    return new Promise(function (resolve, reject) {
      var s = session();
      var target = targetNo != null ? String(targetNo) : (s ? s.id : "");
      var targetRole = targetNo != null ? "anggota" : (s ? s.role : "anggota");
      var akun = loadAkun();
      var idx = -1;
      akun.forEach(function (a, i) {
        if (a.role === targetRole && (targetRole === "pengelola" || a.id.toUpperCase() === String(target).toUpperCase())) idx = i;
      });
      if (idx < 0) return reject(new Error("Akun tidak ditemukan"));
      // PIN lama hanya wajib jika yang mengubah dirinya sendiri
      if (targetNo == null && akun[idx].pin !== String(oldPin || "")) return reject(new Error("PIN lama salah"));
      if (!newPin || String(newPin).length < 4) return reject(new Error("PIN baru minimal 4 digit"));
      akun[idx].pin = String(newPin);
      saveAkun(akun);
      resolve({ ok: true });
    });
  }

  /* ---- fitur pengelola ---- */
  function resetDataContoh(konfirmasi) {
    return adminGuard().then(function () {
      if (isServer()) return call("reset_data_contoh", { konfirmasi: konfirmasi });
      return new Promise(function (resolve) {
        var db = loadDB();
        db.attendance = {}; db.draws = {};
        saveDB(db);
        resolve({ ok: true, hasil: ["mode lokal: data absensi & undian dikosongkan"] });
      });
    });
  }

  function adminGuard() {
    var s = session();
    if (!s || s.role !== "pengelola") return Promise.reject(new Error("Hanya untuk pengelola"));
    return Promise.resolve(s);
  }

  function getMembers(q) {
    return adminGuard().then(function () {
      if (isServer()) return call("get_members", { q: q || "" }).then(function (d) { return d.members; });
      var db = loadDB();
      return db.members.map(function (m) {
        return Object.assign({}, m, { pin: undefined });
      });
    });
  }

  function getMember(no) {
    return adminGuard().then(function () {
      if (isServer()) return call("get_member", { no: no }).then(function (d) { return d.member; });
      var db = loadDB();
      var m = (db.members || []).filter(function (x) { return Number(x.no) === Number(no); })[0];
      return m ? Object.assign({}, m, { pin: undefined }) : null;
    });
  }
  function upsertMember(no, fields) {
    return adminGuard().then(function () {
      if (isServer()) return call("upsert_member", { no: no, fields: fields });
      return new Promise(function (resolve) {
        var db = loadDB();
        var m = db.members[Number(no) - 1];
        Object.keys(fields || {}).forEach(function (k) {
          if (k !== "no" && k !== "pin") m[k] = String(fields[k] == null ? "" : fields[k]).trim();
        });
        saveDB(db);
        resolve({ ok: true });
      });
    });
  }

  function tambahAnggota(fields) {
    return adminGuard().then(function () {
      if (isServer()) return call("tambah_anggota", { fields: fields });
      return new Promise(function (resolve) {
        var db = loadDB();
        var maxNo = 0;
        (db.members || []).forEach(function (x) {
          var n = Number(x && x.no);
          if (isFinite(n) && n > maxNo) maxNo = n;
        });
        var m = { no: maxNo + 1 };
        Object.keys(fields || {}).forEach(function (k) {
          if (k !== "no" && k !== "pin") m[k] = String(fields[k] == null ? "" : fields[k]).trim();
        });
        db.members = db.members || [];
        db.members.push(m);
        saveDB(db);
        resolve({ ok: true, no: m.no, nama: m.nama });
      });
    });
  }

  function adminSetStatus(no, y, m, data) {
    return adminGuard().then(function () {
      if (isServer()) return call("set_status", Object.assign({ no: no, y: y, m: m }, data || {}));
      return new Promise(function (resolve) {
        var db = loadDB();
        var a = att(db, y, m);
        var r = a[no] || {};
        a[no] = {
          status: (data && data.status) || r.status || "",
          dues: data && data.dues != null ? Number(data.dues) : (r.dues || 0),
          paid: (data && data.paid) || r.paid || "",
          kas_paid: (data && data.kas_paid) || r.kas_paid || "",
          note: (data && data.note) || r.note || "",
          by: "pengelola", time: new Date().toISOString()
        };
        saveDB(db);
        resolve({ ok: true });
      });
    });
  }

  function markAllHadir(y, m) {
    return adminGuard().then(function () {
      if (isServer()) return call("mark_all_hadir", { y: y, m: m });
      return new Promise(function (resolve) {
        var db = loadDB();
        var a = att(db, y, m);
        db.members.forEach(function (mm) {
          if (!mm.nama) return;
          var r = a[mm.no] || {};
          if (!r.status) {
            a[mm.no] = {
              status: "H", dues: r.dues != null ? r.dues : (db.meta.dues || 100000),
              paid: r.paid || "", note: r.note || "", by: "pengelola", time: new Date().toISOString()
            };
          }
        });
        saveDB(db);
        resolve({ ok: true });
      });
    });
  }

  function setDraw(y, m, no, note) {
    return adminGuard().then(function () {
      if (isServer()) return call("set_draw", { y: y, m: m, no: no, note: note || "" });
      return new Promise(function (resolve) {
        var db = loadDB();
        if (!no) delete db.draws[keyOf(y, m)];
        else {
          var mm = db.members[Number(no) - 1] || {};
          db.draws[keyOf(y, m)] = { no: Number(no), nama: mm.nama || "", note: note || "", time: new Date().toISOString() };
        }
        saveDB(db);
        resolve({ ok: true });
      });
    });
  }

  /* ---- pengaturan pembayaran (nominal, QRIS, transfer bank) ---- */
  function blankPayment() {
    return {
      dues_default: 100000, dues_override: {},
      qris_image: "", qris_note: "",
      banks: [{ name: "", no: "", owner: "" }, { name: "", no: "", owner: "" }]
    };
  }
  function paymentSettings(db) {
    var p = blankPayment();
    var src = (db && db.meta && db.meta.payment) || {};
    Object.keys(p).forEach(function (k) {
      if (src[k] !== undefined && src[k] !== null) p[k] = src[k];
    });
    if (!(p.banks && p.banks.length)) p.banks = blankPayment().banks;
    if (!p.dues_override || typeof p.dues_override !== "object") p.dues_override = {};
    return p;
  }
  function effectiveDues(settings, y, m) {
    settings = settings || {};
    var ov = settings.dues_override || {};
    var v = ov[keyOf(y, m)];
    return Number(v != null && v !== "" ? v : (settings.dues_default || 0));
  }
  /* Kode billing unik per anggota per bulan, mis. ARS-014-2612 */
  function billingCode(no, y, m) {
    return "ARS-" + String(no).padStart(3, "0") + "-" + String(y).slice(2) + String(m).padStart(2, "0");
  }

  /* ---- pengurus (ketua & wakil ketua) — foto & nama diatur pengelola ---- */
  function blankPejabat() {
    return [
      { jabatan: "Ketua Bayangkari", nama: "", foto: "" },
      { jabatan: "Wakil Ketua Bayangkari", nama: "", foto: "" }
    ];
  }
  function normPejabat(list) {
    var out = (list && list.length ? list : blankPejabat()).map(function (x, i) {
      return {
        jabatan: String((x && x.jabatan) || blankPejabat()[i] ? (x && x.jabatan) || blankPejabat()[i].jabatan : ""),
        nama: String((x && x.nama) || ""),
        foto: String((x && x.foto) || ""),
        hapus_foto: !!(x && x.hapus_foto)
      };
    });
    return out;
  }
  function getPejabat() {
    if (isServer()) return call("get_pejabat", {}).then(function (d) { return normPejabat(d.pejabat); });
    return new Promise(function (resolve) {
      var db = loadDB();
      resolve(normPejabat(db.meta.pejabat));
    });
  }
  function setPejabat(list) {
    return adminGuard().then(function () {
      var clean = normPejabat(list);
      if (isServer()) return call("set_pejabat", { pejabat: clean });
      return new Promise(function (resolve) {
        var db = loadDB();
        db.meta.pejabat = clean;
        saveDB(db);
        resolve({ ok: true });
      });
    });
  }

  function getSettings() {
    if (isServer()) return call("get_settings");
    return new Promise(function (resolve) {
      var db = loadDB();
      resolve({ ok: true, settings: paymentSettings(db), mode: "lokal" });
    });
  }
  function setSettings(s) {
    return adminGuard().then(function () {
      if (isServer()) return call("set_settings", s || {});
      return new Promise(function (resolve) {
        var db = loadDB();
        db.meta.payment = Object.assign(blankPayment(), db.meta.payment || {}, s || {});
        if (s && s.dues_default != null) db.meta.dues = Number(s.dues_default) || 0;
        saveDB(db);
        resolve({ ok: true, settings: paymentSettings(db) });
      });
    });
  }

  function ping() {
    if (!isServer()) return Promise.resolve({ ok: true, mode: "lokal" });
    return call("ping", {});
  }

  return {
    serverUrl: serverUrl, setServerUrl: setServerUrl, isServer: isServer,
    session: session, login: login, logout: logout,
    getProfile: getProfile, saveProfile: saveProfile,
    getPeriod: getPeriod, submitStatus: submitStatus, getYear: getYear, getDraws: getDraws,
    changePin: changePin,
    getMembers: getMembers, getMember: getMember, upsertMember: upsertMember, tambahAnggota: tambahAnggota,
    adminSetStatus: adminSetStatus, markAllHadir: markAllHadir, setDraw: setDraw, resetDataContoh: resetDataContoh,
    getPejabat: getPejabat, setPejabat: setPejabat,
    getSettings: getSettings, setSettings: setSettings,
    paymentSettings: paymentSettings, effectiveDues: effectiveDues, billingCode: billingCode,
    ping: ping
  };
})();
