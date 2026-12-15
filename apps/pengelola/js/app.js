/* ============================================================
   Aplikasi PENGELOLA — dashboard, kelola absensi 148 anggota,
   data anggota, iuran, undian, dan pengaturan.
   ============================================================ */
(function () {
  "use strict";
  var $ = UI.$, $$ = UI.$all;
  var state = {
    user: null, period: null,
    members: [], records: {}, summary: {}, draws: {}, lastDraw: {},
    filter: "semua", q: "", qAnggota: ""
  };

  /* ---------------- bootstrap ---------------- */
  function boot() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").then(function (reg) {
        try {
          if (reg.periodicSync) reg.periodicSync.register("pengingat-arisan", { minInterval: 86400000 }).catch(function () {});
        } catch (e) {}
      }).catch(function () {});
      var hadCtrl = !!navigator.serviceWorker.controller, reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (!hadCtrl) { hadCtrl = true; return; }
        if (reloaded) return;
        reloaded = true;
        location.reload();
      });
    }
    injectStyles();
    var s = API.session();
    if (s && API.isServer() && !s.token) { API.logout(); s = null; }
    if (s && s.role === "pengelola") enterApp(s);
    else showAuth();
    bindAuth();
    bindBeranda();
    bindAbsen();
    bindAnggota();
    bindUndian();
    bindPejabat();
    bindAtur();
  }

  function injectStyles() {
    var st = document.createElement("style");
    st.textContent =
      "#detailWrap{position:fixed;inset:0;z-index:70;display:none;background:rgba(10,18,30,.45)}" +
      "#detailWrap.show{display:block}" +
      ".detail-sheet{position:absolute;left:0;right:0;bottom:0;background:#fff;border-radius:18px 18px 0 0;" +
      "padding:10px 16px calc(18px + env(safe-area-inset-bottom));max-height:88vh;overflow:auto;animation:sheetUp .22s ease}" +
      "[data-platform='android'] .detail-sheet,[data-platform='other'] .detail-sheet{left:50%;top:50%;right:auto;bottom:auto;" +
      "transform:translate(-50%,-50%);border-radius:24px;width:min(420px,92vw);max-height:84vh;animation:dlgIn2 .2s ease}" +
      "@keyframes dlgIn2{from{transform:translate(-50%,-50%) scale(.92);opacity:0}to{transform:translate(-50%,-50%);opacity:1}}" +
      ".detail-handle{width:42px;height:5px;border-radius:3px;background:#d5dae2;margin:2px auto 12px}" +
      "[data-platform='android'] .detail-handle,[data-platform='other'] .detail-handle{display:none}" +
      ".detail-title{font-size:18px;font-weight:700;margin:0 0 2px}" +
      ".detail-sub{color:#8a93a3;font-size:12.5px;margin:0 0 12px}";
    document.head.appendChild(st);
  }

  /* ---------------- login ---------------- */
  function showAuth() {
    $("#authScreen").classList.remove("off");
    $("#appShell").classList.remove("on");
    updateModeInfo();
  }
  function updateModeInfo() {
    var url = API.serverUrl();
    $("#modeInfo").textContent = "Mode: " + (url ? "server Google Sheet" : "lokal (data di HP ini)") +
      " · " + ((window.CONFIG && CONFIG.VER) || "?");
    $("#serverUrl").value = url || "";
  }
  function bindAuth() {
    $("#btnToggleServer").onclick = function () { $("#serverBox").classList.toggle("show"); updateModeInfo(); };
    $("#btnSimpanServer").onclick = function () {
      API.setServerUrl($("#serverUrl").value.trim());
      updateModeInfo();
      UI.toast(API.isServer() ? "URL server tersimpan." : "Mode lokal aktif.");
    };
    $("#btnLogin").onclick = function () {
      var kode = $("#loginKode").value.trim() || CONFIG.ADMIN_CODE;
      var pin = $("#loginPin").value.trim();
      if (!pin) return UI.toast("Isi PIN pengelola.", "err");
      UI.busy(true);
      API.login("pengelola", kode, pin).then(function (s) {
        UI.busy(false);
        enterApp(s);
        UI.toast("Selamat bertugas, " + (s.nama || "Pengelola") + "!");
      }).catch(function (e) {
        UI.busy(false);
        UI.toast(e.message || "Login gagal", "err");
      });
    };
    $("#loginPin").addEventListener("keydown", function (e) { if (e.key === "Enter") $("#btnLogin").click(); });
    try {
      var q = new URLSearchParams(location.search).get("server");
      if (q) { API.setServerUrl(q); updateModeInfo(); }
    } catch (e) {}
  }
  function enterApp(s) {
    state.user = s;
    $("#authScreen").classList.add("off");
    $("#appShell").classList.add("on");
    UI.bindTabs({
      beranda: renderBeranda, absensi: renderAbsen, anggota: renderAnggota,
      undian: renderUndian, atur: renderAtur
    });
    renderBeranda();
    renderAtur();
    $("#btnRefresh").onclick = function () {
      UI.toast("Memuat ulang…");
      renderBeranda();
      var p = document.body.dataset.page;
      if (p === "absensi") renderAbsen();
      if (p === "anggota") renderAnggota();
      if (p === "undian") renderUndian();
    };
  }

  /* ---------------- data gabungan ---------------- */
  function loadPeriod() {
    var p = UI.periodeKini();
    state.period = p;
    return API.getPeriod(p.y, p.m).then(function (d) {
      state.records = d.records || {};
      state.summary = d.summary || {};
      state.settings = d.settings || {};
      state.lastDraw = d.draw || {};
      return d;
    });
  }
  function loadMembers() {
    return API.getMembers().then(function (ms) {
      state.members = ms || [];
      return ms;
    });
  }

  /* ---------------- beranda ---------------- */
  function bindBeranda() {
    $$("#page-beranda [data-drill]").forEach(function (el) {
      el.addEventListener("click", function () { openDrill(el.getAttribute("data-drill")); });
    });
    $("#akSemuaHadir").onclick = function () {
      var p = state.period;
      UI.confirm({
        title: "Tandai semua Hadir?",
        message: "Semua anggota yang sudah terdaftar namanya dan belum absen akan ditandai Hadir untuk periode " + p.label + ".",
        okText: "Ya, tandai", cancelText: "Batal"
      }).then(function (ok) {
        if (!ok) return;
        UI.busy(true);
        API.markAllHadir(p.y, p.m).then(function () {
          UI.busy(false);
          UI.toast("Semua anggota ditandai Hadir ✔");
          renderBeranda();
        }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
      });
    };
  }
  /* ---------------- drill-down rekap: ketuk rekap/stat → daftar anggota terkait ---------------- */
  function openDrill(mode) {
    var wrap = $("#detailWrap");
    var titleMap = { semua: "Rekap Semua Anggota", H: "Anggota Berstatus Hadir", I: "Anggota Berstatus Izin",
      S: "Anggota Berstatus Sakit", TK: "Anggota Berstatus TK", belum: "Belum Diisi", lunas: "Iuran Arisan Lunas", kas: "Iuran Kas Lunas" };
    var rows = state.members.filter(function (m) {
      if (!m.nama) return false;
      var r = state.records[m.no] || {};
      if (mode === "semua") return true;
      if (mode === "belum") return !r.status;
      if (mode === "lunas") return r.paid === "Y";
      if (mode === "kas") return r.kas_paid === "Y";
      return r.status === mode;
    });
    var list = rows.map(function (m) {
      var r = state.records[m.no] || {};
      var sub = r.status
        ? (r.paid === "Y" ? "lunas " + UI.fmtRp(r.dues || 0) : (r.note ? UI.esc(r.note) : "iuran belum lunas"))
        : "belum diisi";
      if (r.kas_paid === "Y") sub += " · kas ✓";
      return '<button class="row" data-no="' + m.no + '"><div class="grow"><b>' + UI.esc(m.nama) + "</b>" +
        '<div class="muted">No. ' + m.no + " · " + sub + "</div></div>" +
        UI.statusBadge(r.status) + '<div class="chev"></div></button>';
    }).join("");
    wrap.innerHTML = '<div class="detail-sheet">' +
      '<div class="detail-handle"></div>' +
      '<div class="detail-title">' + (titleMap[mode] || "Rekap") + "</div>" +
      '<div class="detail-sub">' + rows.length + " anggota · ketuk nama untuk mengubah status/iuran</div>" +
      (list || '<div class="empty">Tidak ada data pada kategori ini.</div>') +
      '<div class="btn-row" style="margin-top:10px"><button class="btn secondary" id="drillTutup">Tutup</button></div>' +
      "</div>";
    wrap.classList.add("show");
    $("#drillTutup").onclick = function () { wrap.classList.remove("show"); };
    wrap.onclick = function (e) { if (e.target === wrap) wrap.classList.remove("show"); };
    $$("#detailWrap .row").forEach(function (b) {
      b.addEventListener("click", function () {
        wrap.classList.remove("show");
        openDetail(Number(b.dataset.no));
      });
    });
  }

  function renderBeranda() {
    UI.busy(true);
    Promise.all([loadPeriod(), loadMembers()]).then(function () {
      UI.busy(false);
      var p = state.period, s = state.summary;
      $("#heroPeriode").textContent = p.label;
      $("#dashPeriode").textContent = "Pertemuan tanggal 20 · " + p.label;
      $("#heroHadir").textContent = (s.hadir || 0) + " hadir";
      $("#heroSub").textContent = "dari " + state.members.filter(function (m) { return m.nama; }).length + " anggota terdaftar";
      $("#stHadir").textContent = s.hadir || 0;
      $("#stIzin").textContent = s.izin || 0;
      $("#stSakit").textContent = s.sakit || 0;
      $("#stTK").textContent = s.tk || 0;
      $("#stBelum").textContent = s.belum || 0;
      $("#stLunas").textContent = s.lunas || 0;
      $("#stIuran").textContent = UI.fmtRp(s.total || 0);
      $("#stIuranSub").textContent = (s.lunas || 0) + " anggota lunas · " + p.label;
      var kasNom = Number((state.settings || {}).kas_nominal || 0);
      $("#stIuranKas").textContent = UI.fmtRp(s.kas_total || 0);
      $("#stIuranKasSub").textContent = kasNom > 0
        ? (s.kas_lunas || 0) + " anggota lunas kas · " + UI.fmtRp(kasNom) + "/anggota · " + p.label
        : "Iuran kas belum diatur — isi nominalnya di menu Atur.";
      var dr = state.lastDraw || {};
      $("#pgWinNama").textContent = dr.nama || "Belum ditentukan";
      $("#pgWinNote").textContent = dr.note || "";
      $("#pgWinPeriode").textContent = "Periode " + p.label + (dr.no ? " · No. " + dr.no : "");
    }).catch(function (e) {
      UI.busy(false);
      UI.toast(e.message || "Gagal memuat data", "err");
    });
  }

  /* ---------------- absensi ---------------- */
  function bindAbsen() {
    $$("#filterAbsen button").forEach(function (b) {
      b.addEventListener("click", function () {
        $$("#filterAbsen button").forEach(function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        state.filter = b.dataset.f;
        renderAbsenList();
      });
    });
    $("#cariAbsen").addEventListener("input", function () {
      state.q = this.value.trim().toLowerCase();
      renderAbsenList();
    });
  }
  function renderAbsen() {
    UI.busy(true);
    Promise.all([loadPeriod(), loadMembers()]).then(function () {
      UI.busy(false);
      renderAbsenList();
    }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
  }
  function renderAbsenList() {
    var f = state.filter, q = state.q;
    var rows = state.members.filter(function (m) {
      if (!m.nama && f !== "semua") return false;
      var r = state.records[m.no] || {};
      if (f === "belum" && r.status) return false;
      if (["H", "I", "S", "TK"].indexOf(f) >= 0 && r.status !== f) return false;
      if (q && !(String(m.no).indexOf(q) >= 0 || (m.nama || "").toLowerCase().indexOf(q) >= 0)) return false;
      return true;
    });
    var html = rows.map(function (m) {
      var r = state.records[m.no] || {};
      return '<button class="row" data-no="' + m.no + '">' +
        '<div class="grow"><b>' + (m.nama ? UI.esc(m.nama) : "<i>Anggota " + m.no + "</i>") + "</b>" +
        '<div class="muted">No. ' + m.no + " · " + (r.paid === "Y" ? "lunas " + UI.fmtRp(r.dues || 0) : (r.status ? "iuran belum lunas" : "—")) + (r.kas_paid === "Y" ? " · kas ✓" : "") + "</div></div>" +
        UI.statusBadge(r.status) + '<div class="chev"></div></button>';
    }).join("");
    $("#listAbsen").innerHTML = html || '<div class="empty">Tidak ada data yang cocok.</div>';
    $("#absenCount").textContent = "Menampilkan " + rows.length + " dari " + state.members.length + " anggota";
    $$("#listAbsen .row").forEach(function (b) {
      b.addEventListener("click", function () { openDetail(Number(b.dataset.no)); });
    });
  }

  function openDetail(no) {
    var m = state.members[no - 1] || { no: no };
    var r = state.records[no] || {};
    var wrap = $("#detailWrap");
    wrap.innerHTML =
      '<div class="detail-sheet">' +
      '<div class="detail-handle"></div>' +
      '<div class="detail-title">' + UI.esc(m.nama || "Anggota " + no) + "</div>" +
      '<div class="detail-sub">No. ' + no + " · " + UI.esc(m.jabatan || "—") +
      " · Kode billing <b>" + UI.esc(API.billingCode(no, state.period.y, state.period.m)) + "</b></div>" +
      '<div class="field"><label>Status Kehadiran</label><div class="seg" id="dtSeg">' +
      ["H", "I", "S", "TK"].map(function (s) {
        return '<button data-st="' + s + '" class="' + (r.status === s ? "on" : "") + '">' +
          { H: "Hadir", I: "Izin", S: "Sakit", TK: "TK" }[s] + "</button>";
      }).join("") +
      '<button data-st="" class="' + (!r.status ? "on" : "") + '">Kosong</button></div></div>' +
      '<div class="grid2">' +
      '<div class="field"><label for="dtDues">Iuran Arisan (Rp)</label><input id="dtDues" type="number" inputmode="numeric" min="0" step="1000" value="' + (r.dues != null ? r.dues : API.effectiveDues(state.settings || {}, state.period.y, state.period.m)) + '"></div>' +
      '<div class="field"><label>Lunas Arisan</label><div class="row" style="padding:8px 2px;border:0">' +
      '<label class="switch"><input type="checkbox" id="dtLunas" ' + (r.paid === "Y" ? "checked" : "") + '><span class="track"></span></label></div></div>' +
      "</div>" +
      '<div class="grid2">' +
      '<div class="field"><label>Iuran Kas (' + UI.fmtRp(Number((state.settings || {}).kas_nominal || 0)) + ')</label>' +
      '<div class="muted" style="padding:10px 2px">Ditagih terpisah dari arisan</div></div>' +
      '<div class="field"><label>Lunas Kas</label><div class="row" style="padding:8px 2px;border:0">' +
      '<label class="switch"><input type="checkbox" id="dtKas" ' + (r.kas_paid === "Y" ? "checked" : "") + '><span class="track"></span></label></div></div>' +
      "</div>" +
      '<div class="field"><label for="dtKet">Keterangan</label><input id="dtKet" value="' + UI.esc(r.note || "") + '" placeholder="Opsional"></div>' +
      '<div class="btn-row"><button class="btn" id="dtSimpan">Simpan</button>' +
      '<button class="btn secondary" id="dtBatal">Batal</button></div>' +
      '<button class="btn danger small" id="dtResetPin" style="width:100%;margin-top:8px">Reset PIN anggota ini</button>' +
      "</div>";
    wrap.classList.add("show");
    var st = r.status || "";
    $$("#dtSeg button").forEach(function (b) {
      b.addEventListener("click", function () {
        st = b.dataset.st;
        $$("#dtSeg button").forEach(function (x) { x.classList.remove("on"); });
        b.classList.add("on");
      });
    });
    $("#dtBatal").onclick = function () { wrap.classList.remove("show"); };
    wrap.onclick = function (e) { if (e.target === wrap) wrap.classList.remove("show"); };
    $("#dtSimpan").onclick = function () {
      UI.busy(true);
      API.adminSetStatus(no, state.period.y, state.period.m, {
        status: st,
        dues: Number($("#dtDues").value || 0),
        paid: $("#dtLunas").checked ? "Y" : "T",
        kas_paid: $("#dtKas").checked ? "Y" : "T",
        note: $("#dtKet").value.trim()
      }).then(function () {
        UI.busy(false);
        wrap.classList.remove("show");
        UI.toast("Data absen tersimpan ✔");
        renderAbsen();
      }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
    };
    $("#dtResetPin").onclick = function () {
      UI.confirm({
        title: "Reset PIN anggota?",
        message: "PIN " + (m.nama || "anggota " + no) + " akan dikembalikan ke " + CONFIG.DEFAULT_PIN + ".",
        okText: "Reset PIN", cancelText: "Batal", danger: true
      }).then(function (ok) {
        if (!ok) return;
        UI.busy(true);
        API.changePin("", CONFIG.DEFAULT_PIN, no).then(function () {
          UI.busy(false);
          UI.toast("PIN direset ke " + CONFIG.DEFAULT_PIN + " ✔");
        }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
      });
    };
  }

  /* ---------------- anggota ---------------- */
  function bindAnggota() {
    $("#btnTambahAnggota").addEventListener("click", openTambahAnggota);
    $("#cariAnggota").addEventListener("input", function () {
      state.qAnggota = this.value.trim().toLowerCase();
      renderAnggotaList();
    });
  }
  function renderAnggota() {
    UI.busy(true);
    loadMembers().then(function () {
      UI.busy(false);
      renderAnggotaList();
    }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
  }
  function renderAnggotaList() {
    var q = state.qAnggota;
    var rows = state.members.filter(function (m) {
      if (!q) return true;
      return (m.nama || "").toLowerCase().indexOf(q) >= 0 || String(m.no).indexOf(q) >= 0 ||
        (m.nrp || "").toLowerCase().indexOf(q) >= 0 || (m.hp || "").indexOf(q) >= 0;
    });
    var terisi = state.members.filter(function (m) { return m.nama; }).length;
    $("#anggotaSub").textContent = terisi + " dari " + state.members.length + " anggota sudah terisi datanya";
    $("#listAnggota").innerHTML = rows.map(function (m) {
      return '<button class="row" data-no="' + m.no + '">' +
        '<div class="grow"><b>' + (m.nama ? UI.esc(m.nama) : "<i>Anggota " + m.no + "</i>") + "</b>" +
        '<div class="muted">No. ' + m.no + " · " + UI.esc(m.jabatan || m.hp || "belum lengkap") + "</div></div>" +
        '<div class="chev"></div></button>';
    }).join("") || '<div class="empty">Tidak ada data yang cocok.</div>';
    $$("#listAnggota .row").forEach(function (b) {
      b.addEventListener("click", function () { openMember(Number(b.dataset.no)); });
    });
  }
  function openTambahAnggota() {
    var maxNo = 0;
    state.members.forEach(function (x) {
      var n = Number(x && x.no);
      if (isFinite(n) && n > maxNo) maxNo = n;
    });
    var noBaru = maxNo + 1;
    var wrap = $("#detailWrap");
    wrap.innerHTML =
      '<div class="detail-sheet">' +
      '<div class="detail-handle"></div>' +
      '<div class="detail-title">Tambah Anggota Baru</div>' +
      '<div class="detail-sub">Nomor anggota otomatis: <b>' + noBaru + '</b> · PIN default <b>1234</b></div>' +
      '<div class="field"><label for="mbNama">Nama Lengkap *</label><input id="mbNama" placeholder="Nama lengkap"></div>' +
      '<div class="grid2">' +
      '<div class="field"><label for="mbPangkat">Pangkat / Gol.</label><input id="mbPangkat"></div>' +
      '<div class="field"><label for="mbNrp">NRP / NIP</label><input id="mbNrp"></div>' +
      "</div>" +
      '<div class="field"><label for="mbJabatan">Jabatan / Unit</label><input id="mbJabatan"></div>' +
      '<div class="field"><label for="mbHp">No. HP / WA</label><input id="mbHp" inputmode="tel"></div>' +
      '<div class="field"><label for="mbAlamat">Alamat</label><input id="mbAlamat"></div>' +
      '<div class="btn-row"><button class="btn" id="mbSimpan">Simpan Anggota</button>' +
      '<button class="btn secondary" id="mbBatal">Batal</button></div>' +
      "</div>";
    wrap.classList.add("show");
    $("#mbBatal").onclick = function () { wrap.classList.remove("show"); };
    wrap.onclick = function (e) { if (e.target === wrap) wrap.classList.remove("show"); };
    $("#mbSimpan").onclick = function () {
      var nama = $("#mbNama").value.trim();
      if (!nama) return UI.toast("Nama wajib diisi.", "err");
      UI.busy(true);
      API.tambahAnggota({
        nama: nama, pangkat: $("#mbPangkat").value.trim(), nrp: $("#mbNrp").value.trim(),
        jabatan: $("#mbJabatan").value.trim(), hp: $("#mbHp").value.trim(), alamat: $("#mbAlamat").value.trim()
      }).then(function (res) {
        UI.busy(false);
        wrap.classList.remove("show");
        var no = (res && res.no) || noBaru;
        UI.toast("Anggota baru ditambahkan ✔ No. " + no + " · PIN default 1234");
        renderAnggota();
      }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
    };
  }
  function openMember(no) {
    var m = state.members[no - 1] || { no: no };
    var mbFoto = m.foto || "";
    var mbHapus = false;
    var wrap = $("#detailWrap");
    wrap.innerHTML =
      '<div class="detail-sheet">' +
      '<div class="detail-handle"></div>' +
      '<div class="detail-title">Ubah Data Anggota</div>' +
      '<div class="detail-sub">Nomor anggota ' + no + "</div>" +
      '<div class="photo-row"><img class="avatar sm" id="mbImg" src="' + (mbFoto || "icons/icon-192.png") + '" alt="">' +
      '<div class="btns"><button class="btn small secondary" id="mbFotoBtn" type="button">📷 Ganti Foto</button>' +
      '<button class="btn small danger" id="mbFotoHapus" type="button">Hapus Foto</button>' +
      '<input type="file" id="mbFotoFile" accept="image/*" hidden></div></div>' +
      '<div class="field"><label for="mbNama">Nama Lengkap *</label><input id="mbNama" value="' + UI.esc(m.nama || "") + '"></div>' +
      '<div class="grid2">' +
      '<div class="field"><label for="mbPangkat">Pangkat / Gol.</label><input id="mbPangkat" value="' + UI.esc(m.pangkat || "") + '"></div>' +
      '<div class="field"><label for="mbNrp">NRP / NIP</label><input id="mbNrp" value="' + UI.esc(m.nrp || "") + '"></div>' +
      "</div>" +
      '<div class="field"><label for="mbJabatan">Jabatan / Unit</label><input id="mbJabatan" value="' + UI.esc(m.jabatan || "") + '"></div>' +
      '<div class="field"><label for="mbHp">No. HP / WA</label><input id="mbHp" value="' + UI.esc(m.hp || "") + '" inputmode="tel"></div>' +
      '<div class="field"><label for="mbAlamat">Alamat</label><input id="mbAlamat" value="' + UI.esc(m.alamat || "") + '"></div>' +
      '<div class="btn-row"><button class="btn" id="mbSimpan">Simpan</button>' +
      '<button class="btn secondary" id="mbBatal">Batal</button></div>' +
      "</div>";
    wrap.classList.add("show");
    if (!mbFoto && m.has_foto) {
      var imgAwal = $("#mbImg");
      API.getMember(no).then(function (full) {
        if (full && full.foto && imgAwal && imgAwal.isConnected) {
          mbFoto = full.foto; m.foto = full.foto; imgAwal.src = full.foto;
        }
      }).catch(function () {});
    }
    $("#mbFotoBtn").onclick = function () { $("#mbFotoFile").click(); };
    $("#mbFotoHapus").onclick = function () { mbFoto = ""; mbHapus = true; $("#mbImg").src = "icons/icon-192.png"; };
    $("#mbFotoFile").onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      UI.compressImage(f, 240, function (uri) {
        if (!uri) return UI.toast("Gambar tidak bisa dibaca.", "err");
        mbFoto = uri; mbHapus = false; $("#mbImg").src = uri;
      });
      e.target.value = "";
    };
    $("#mbBatal").onclick = function () { wrap.classList.remove("show"); };
    wrap.onclick = function (e) { if (e.target === wrap) wrap.classList.remove("show"); };
    $("#mbSimpan").onclick = function () {
      var nama = $("#mbNama").value.trim();
      if (!nama) return UI.toast("Nama wajib diisi.", "err");
      UI.busy(true);
      API.upsertMember(no, {
        nama: nama, pangkat: $("#mbPangkat").value.trim(), nrp: $("#mbNrp").value.trim(),
        jabatan: $("#mbJabatan").value.trim(), hp: $("#mbHp").value.trim(), alamat: $("#mbAlamat").value.trim(),
        foto: mbFoto, hapus_foto: mbHapus
      }).then(function () {
        UI.busy(false);
        wrap.classList.remove("show");
        UI.toast("Data anggota tersimpan ✔");
        renderAnggota();
      }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
    };
  }

  /* ---------------- undian ---------------- */
  function bindUndian() {
    $("#btnAcakSemua").onclick = function () {
      UI.confirm({
        title: "Acak penerima 12 bulan?",
        message: "Penerima arisan untuk seluruh bulan tahun " + state.period.y + " akan diacak ulang.",
        okText: "Ya, acak", cancelText: "Batal"
      }).then(function (ok) {
        if (!ok) return;
        var pool = state.members.filter(function (m) { return m.nama; }).map(function (m) { return m.no; });
        if (!pool.length) return UI.toast("Isi data anggota terlebih dahulu.", "err");
        for (var i = pool.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
        }
        UI.busy(true);
        var chain = Promise.resolve();
        for (var k = 1; k <= 12; k++) {
          (function (bln) {
            chain = chain.then(function () {
              return API.setDraw(state.period.y, bln, pool[(bln - 1) % pool.length], "");
            });
          })(k);
        }
        chain.then(function () {
          UI.busy(false);
          UI.toast("12 penerima berhasil diacak 🎲");
          renderUndian();
        }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
      });
    };
    $("#btnExportUndian").onclick = function () {
      var y = state.period.y;
      var rows = [["TAHUN", "BULAN", "PENERIMA ARISAN", "NO. ANGGOTA", "KETERANGAN"]];
      for (var i = 1; i <= 12; i++) {
        var d = state.draws[y + "-" + String(i).padStart(2, "0")] || {};
        rows.push([y, UI.BULAN[i - 1], d.nama || "", d.no || "", d.note || ""]);
      }
      UI.shareText("Rekap Undian Arisan " + y, rows.map(function (r) { return r.join(","); }).join("\n"));
    };
  }
  function renderUndian() {
    UI.busy(true);
    var p = UI.periodeKini();
    Promise.all([
      API.getDraws(p.y),
      state.members.length ? Promise.resolve() : loadMembers()
    ]).then(function (arr) {
      UI.busy(false);
      state.draws = arr[0] || {};
      var html = "";
      for (var i = 1; i <= 12; i++) {
        var k = p.y + "-" + String(i).padStart(2, "0");
        var d = state.draws[k] || {};
        html += '<div class="row"><div class="grow"><b>' + UI.BULAN[i - 1] + "</b> " +
          '<div class="muted">20 ' + UI.BULAN[i - 1] + " " + p.y + " · " +
          (d.nama ? UI.esc(d.nama) : "<i>belum ditentukan</i>") + "</div></div>" +
          '<button class="btn small secondary" data-acak="' + i + '">🎲</button>' +
          '<button class="btn small" data-pilih="' + i + '">Pilih</button></div>';
      }
      $("#listUndian").innerHTML = html;
      $$("#listUndian [data-acak]").forEach(function (b) {
        b.addEventListener("click", function () { acakSatu(Number(b.dataset.acak)); });
      });
      $$("#listUndian [data-pilih]").forEach(function (b) {
        b.addEventListener("click", function () { pilihPenerima(Number(b.dataset.pilih)); });
      });
    }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
  }
  function acakSatu(bln) {
    var y = state.period.y;
    var used = {};
    Object.keys(state.draws).forEach(function (k) {
      if (k !== y + "-" + String(bln).padStart(2, "0") && state.draws[k]) used[state.draws[k].no] = 1;
    });
    var pool = state.members.filter(function (m) { return m.nama && !used[m.no]; });
    if (!pool.length) pool = state.members.filter(function (m) { return m.nama; });
    if (!pool.length) return UI.toast("Isi data anggota terlebih dahulu.", "err");
    var pick = pool[Math.floor(Math.random() * pool.length)];
    UI.busy(true);
    API.setDraw(y, bln, pick.no, "").then(function () {
      UI.busy(false);
      UI.toast("Penerima " + UI.BULAN[bln - 1] + ": " + pick.nama + " 🎉");
      renderUndian();
    }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
  }
  function pilihPenerima(bln) {
    var y = state.period.y;
    var k = y + "-" + String(bln).padStart(2, "0");
    var opts = [{ value: 0, label: "— Kosongkan —" }].concat(
      state.members.filter(function (m) { return m.nama; }).map(function (m) {
        return { value: m.no, label: m.no + " · " + m.nama };
      })
    );
    UI.pick({ title: "Penerima arisan " + UI.BULAN[bln - 1], options: opts, value: (state.draws[k] || {}).no || 0 })
      .then(function (val) {
        if (val === null || val === undefined) return;
        var no = Number(val);
        UI.busy(true);
        API.setDraw(y, bln, no || null, "").then(function () {
          UI.busy(false);
          UI.toast(no ? "Penerima disimpan." : "Penerima dikosongkan.");
          renderUndian();
        }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
      });
  }

  /* ---------------- pengurus (ketua & wakil ketua) ---------------- */
  var pejabatDraft = [];
  function renderPejabatEdit() {
    var wrap = $("#pejabatEdit");
    wrap.innerHTML = pejabatDraft.map(function (x, i) {
      return '<div class="pejabat-edit">' +
        '<img class="avatar sm" id="pjImg' + i + '" src="' + (x.foto || "icons/icon-192.png") + '" alt="">' +
        '<div class="grow">' +
        '<div class="field"><label for="pjJab' + i + '">Jabatan</label><input id="pjJab' + i + '" value="' + UI.esc(x.jabatan) + '"></div>' +
        '<div class="field"><label for="pjNama' + i + '">Nama</label><input id="pjNama' + i + '" value="' + UI.esc(x.nama) + '" placeholder="Nama lengkap"></div>' +
        '<div class="btn-row"><button class="btn small secondary" data-pjfoto="' + i + '" type="button">📷 Foto</button>' +
        '<button class="btn small danger" data-pjhapus="' + i + '" type="button">Hapus Foto</button></div>' +
        '</div></div>';
    }).join("");
    $$("#pejabatEdit [data-pjfoto]").forEach(function (b) {
      b.addEventListener("click", function () {
        var i = Number(b.dataset.pjfoto);
        var inp = document.createElement("input");
        inp.type = "file"; inp.accept = "image/*";
        inp.onchange = function () {
          var f = inp.files && inp.files[0];
          if (!f) return;
          UI.compressImage(f, 240, function (uri) {
            if (!uri) return UI.toast("Gambar tidak bisa dibaca.", "err");
            pejabatDraft[i].foto = uri;
            pejabatDraft[i].hapus_foto = false;
            $("#pjImg" + i).src = uri;
          });
        };
        inp.click();
      });
    });
    $$("#pejabatEdit [data-pjhapus]").forEach(function (b) {
      b.addEventListener("click", function () {
        var i = Number(b.dataset.pjhapus);
        pejabatDraft[i].foto = "";
        pejabatDraft[i].hapus_foto = true;
        $("#pjImg" + i).src = "icons/icon-192.png";
      });
    });
  }
  function bindPejabat() {
    $("#btnSimpanPejabat").onclick = function () {
      pejabatDraft.forEach(function (x, i) {
        x.jabatan = ($("#pjJab" + i).value || "").trim() || x.jabatan;
        x.nama = ($("#pjNama" + i).value || "").trim();
      });
      UI.busy(true);
      API.setPejabat(pejabatDraft).then(function () {
        UI.busy(false);
        try { localStorage.setItem("bbs_pejabat_v1", JSON.stringify({ t: Date.now(), list: pejabatDraft })); } catch (e) {}
        UI.toast("Pengurus tersimpan — tampil di dasbor anggota ✔");
      }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
    };
  }

  /* ---------------- pengaturan ---------------- */
  function bindAtur() {
    /* ---- pembayaran arisan: nominal, QRIS, rekening ---- */
    state.qrisDraft = "";
    state.qrisClear = false;
    $("#payQrisBtn").onclick = function () { $("#payQrisFile").click(); };
    $("#payQrisHapus").onclick = function () {
      state.qrisDraft = "";
      state.qrisClear = true;
      $("#qrisThumb").style.display = "none";
      $("#qrisStatus").textContent = "QRIS akan dihapus saat tombol Simpan ditekan.";
    };
    $("#payQrisFile").onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      compressImage(f, 360, function (uri) {
        if (!uri) return UI.toast("Gambar tidak bisa dibaca.", "err");
        if (uri.length > 45000) return UI.toast("Gambar terlalu besar — pilih gambar lebih kecil.", "err");
        state.qrisDraft = uri;
        state.qrisClear = false;
        $("#qrisThumb").src = uri;
        $("#qrisThumb").style.display = "block";
        $("#qrisStatus").textContent = "Gambar QRIS siap disimpan (" + Math.round(uri.length / 1024) + " KB).";
      }, 0.85);
      e.target.value = "";
    };
    $("#btnSimpanBayar").onclick = function () {
      var payload = {
        dues_default: Number($("#payDues").value || 0),
        kas_nominal: Number($("#payKasNominal").value || 0),
        dues_override: {},
        qris_image: state.qrisDraft || "",
        qris_clear: !!state.qrisClear,
        qris_note: $("#payQrisNote").value.trim(),
        banks: [
          { name: $("#payBank1Name").value.trim(), no: $("#payBank1No").value.trim(), owner: $("#payBank1Owner").value.trim() },
          { name: $("#payBank2Name").value.trim(), no: $("#payBank2No").value.trim(), owner: $("#payBank2Owner").value.trim() }
        ]
      };
      var now = Number($("#payDuesNow").value || 0);
      var pp = state.period || UI.periodeKini();
      if (now > 0) payload.dues_override[pp.y + "-" + String(pp.m).padStart(2, "0")] = now;
      UI.busy(true);
      API.setSettings(payload).then(function () {
        UI.busy(false);
        state.qrisClear = false;
        state.settings = Object.assign(state.settings || {}, payload);
        UI.toast("Pengaturan pembayaran tersimpan ✔");
        renderAtur();
      }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
    };

    /* ---- pengumuman untuk anggota ---- */
    var teksPengingat = "⏰ Pengingat: pertemuan arisan rutin tanggal 20 (pukul 14.00 di Aula Polsek Boltime). Mohon hadir tepat waktu & siapkan iuran. Terima kasih.";
    var btnPgCepat = $("#btnPengingatCepat");
    if (btnPgCepat) btnPgCepat.onclick = function () {
      $("#pengumumanTeks").value = teksPengingat;
      UI.toast("Teks pengingat dimasukkan — tekan 'Kirim ke Anggota'.");
    };
    var btnPgKirim = $("#btnKirimPengumuman");
    if (btnPgKirim) btnPgKirim.onclick = function () {
      var t = $("#pengumumanTeks").value.trim();
      if (!t) return UI.toast("Tulis isi pengumuman dulu.", "err");
      UI.busy(true);
      API.setSettings({ pengumuman: t }).then(function () {
        UI.busy(false);
        UI.toast("Pengumuman terkirim — tampil di dasbor anggota ✔");
      }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
    };
    var btnPgHapus = $("#btnHapusPengumuman");
    if (btnPgHapus) btnPgHapus.onclick = function () {
      UI.busy(true);
      API.setSettings({ pengumuman_clear: true }).then(function () {
        UI.busy(false);
        $("#pengumumanTeks").value = "";
        UI.toast("Pengumuman dihapus.");
      }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
    };
    var btnWA = $("#btnSalinWA");
    if (btnWA) btnWA.onclick = function () {
      var t = $("#pengumumanTeks").value.trim() || teksPengingat;
      var teks = "*Arisan Bayangkari Polsek Boltime*\n" + t + "\n\nAplikasi anggota: https://rt01rw04.github.io/Arisan-Bayangkari-Polsek-Boltime/apps/anggota/";
      function salinManual(x) {
        var ta = document.createElement("textarea");
        ta.value = x; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); UI.toast("Teks disalin — tempel di grup WhatsApp ✔"); }
        catch (e2) { UI.toast("Gagal menyalin — salin manual.", "err"); }
        ta.remove();
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(teks).then(function () { UI.toast("Teks disalin — tempel di grup WhatsApp ✔"); },
            function () { salinManual(teks); });
        } else salinManual(teks);
      } catch (e) { salinManual(teks); }
    };

    /* ---- bersihkan data contoh (sekali jalan sebelum dipakai sungguhan) ---- */
    var rstIn = $("#resetKonfirm"), rstBtn = $("#btnBersihkanContoh");
    if (rstIn && rstBtn) {
      rstIn.addEventListener("input", function () {
        rstBtn.disabled = rstIn.value.trim().toUpperCase() !== "BERSIHKAN";
      });
      rstBtn.onclick = function () {
        UI.confirm({
          title: "Bersihkan semua data contoh?",
          message: "Absensi, iuran, undian, pengumuman, dan pengurus contoh akan DIHAPUS PERMANEN. Data anggota & pengaturan pembayaran tetap. Tidak bisa dibatalkan.",
          okText: "Ya, bersihkan", cancelText: "Batal", danger: true
        }).then(function (ok) {
          if (!ok) return;
          UI.busy(true);
          API.resetDataContoh("BERSIHKAN").then(function (d) {
            UI.busy(false);
            rstIn.value = ""; rstBtn.disabled = true;
            UI.toast("Data contoh dibersihkan ✔ (" + ((d && d.hasil && d.hasil.length) || 0) + " bagian dikosongkan)");
            renderAtur();
          }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
        });
      };
    }

    $("#btnTestServer").onclick = function () {
      UI.busy(true);
      API.ping().then(function (d) {
        UI.busy(false);
        UI.toast(d.mode === "lokal" ? "Mode lokal — tidak memakai server." : "Koneksi server OK ✔");
      }).catch(function (e) { UI.busy(false); UI.toast("Gagal: " + (e.message || "tidak terhubung"), "err"); });
    };
    $("#btnUbahServer").onclick = function () {
      UI.confirm({ title: "Ubah URL Server", message: "Buka layar login untuk mengatur URL server?", okText: "Buka", cancelText: "Batal" })
        .then(function (ok) { if (ok) { API.logout(); location.reload(); } });
    };
    $("#btnGantiPin").onclick = function () {
      var lama = $("#pinLama").value.trim(), baru = $("#pinBaru").value.trim();
      if (!lama || !baru) return UI.toast("Isi PIN lama dan PIN baru.", "err");
      UI.busy(true);
      API.changePin(lama, baru).then(function () {
        UI.busy(false);
        $("#pinLama").value = ""; $("#pinBaru").value = "";
        UI.toast("PIN pengelola diganti ✔");
      }).catch(function (e) { UI.busy(false); UI.toast(e.message || "Gagal", "err"); });
    };
    $("#btnExportSemua").onclick = function () {
      var p = state.period;
      var head = ["NO.", "NAMA", "PANGKAT", "NRP/NIP", "JABATAN", "HP", "ALAMAT", "STATUS " + p.label, "IURAN", "LUNAS", "KETERANGAN"];
      var rows = [head];
      state.members.forEach(function (m) {
        var r = state.records[m.no] || {};
        rows.push([m.no, m.nama, m.pangkat, m.nrp, m.jabatan, m.hp, m.alamat, r.status || "", r.dues || 0, r.paid || "", r.note || ""]);
      });
      var csv = rows.map(function (r) {
        return r.map(function (c) {
          var s = String(c == null ? "" : c);
          return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        }).join(",");
      }).join("\n");
      downloadCSV("Absensi_Arisan_Bayangkari_" + p.y + "-" + String(p.m).padStart(2, "0") + ".csv", csv);
    };
    $("#btnBackupJSON").onclick = function () {
      try {
        var raw = localStorage.getItem("bayangkari_boltime_absensi_v1") || "{}";
        downloadCSV("Backup_Absensi_Bayangkari.json", raw, "application/json");
      } catch (e) { UI.toast("Tidak ada data lokal.", "err"); }
    };
    $("#btnLogout").onclick = function () {
      UI.confirm({
        title: "Keluar dari aplikasi?", message: "Anda perlu login kembali dengan kode & PIN pengelola.",
        okText: "Keluar", cancelText: "Batal", danger: true
      }).then(function (ok) { if (ok) { API.logout(); location.reload(); } });
    };
  }
  function renderAtur() {
    var p = UI.periodeKini();
    $("#payPeriode").textContent = p.label;
    API.getPejabat().then(function (list) {
      pejabatDraft = list;
      try { localStorage.setItem("bbs_pejabat_v1", JSON.stringify({ t: Date.now(), list: list })); } catch (e) {}
      renderPejabatEdit();
    }).catch(function () {
      var cached = null;
      try { cached = JSON.parse(localStorage.getItem("bbs_pejabat_v1") || "null"); } catch (e) {}
      if (cached && cached.list && cached.list.length) {
        pejabatDraft = cached.list;
        renderPejabatEdit();
      }
    });
    UI.busy(true);
    API.getSettings().then(function (d) {
      UI.busy(false);
      var st = d.settings || {};
      state.settings = st;
      try { localStorage.setItem("bbs_settings_v1", JSON.stringify({ t: Date.now(), s: st })); } catch (e) {}
      state.qrisDraft = st.qris_image || "";
      $("#payDues").value = st.dues_default != null ? st.dues_default : 100000;
      var ov = (st.dues_override || {})[p.y + "-" + String(p.m).padStart(2, "0")];
      $("#payDuesNow").value = ov != null && ov !== "" ? ov : "";
      $("#payQrisNote").value = st.qris_note || "";
      var pgEl = $("#pengumumanTeks"); if (pgEl) pgEl.value = st.pengumuman || "";
      var pkEl = $("#payKasNominal"); if (pkEl) pkEl.value = st.kas_nominal || "";
      if (st.qris_image) {
        $("#qrisThumb").src = st.qris_image;
        $("#qrisThumb").style.display = "block";
        $("#qrisStatus").textContent = "Gambar QRIS terpasang. Ketuk 'Pilih / Ganti' untuk mengganti.";
      } else {
        $("#qrisThumb").style.display = "none";
        $("#qrisStatus").textContent = "Belum ada gambar QRIS.";
      }
      var banks = st.banks || [];
      $("#payBank1Name").value = (banks[0] && banks[0].name) || "";
      $("#payBank1No").value = (banks[0] && banks[0].no) || "";
      $("#payBank1Owner").value = (banks[0] && banks[0].owner) || "";
      $("#payBank2Name").value = (banks[1] && banks[1].name) || "";
      $("#payBank2No").value = (banks[1] && banks[1].no) || "";
      $("#payBank2Owner").value = (banks[1] && banks[1].owner) || "";
    }).catch(function () {
      UI.busy(false);
      var cached = null;
      try { cached = JSON.parse(localStorage.getItem("bbs_settings_v1") || "null"); } catch (e) {}
      if (cached && cached.s) {
        var st = cached.s;
        state.settings = st;
        state.qrisDraft = st.qris_image || "";
        $("#payDues").value = st.dues_default != null ? st.dues_default : 100000;
        $("#payQrisNote").value = st.qris_note || "";
      var pgEl = $("#pengumumanTeks"); if (pgEl) pgEl.value = st.pengumuman || "";
      var pkEl = $("#payKasNominal"); if (pkEl) pkEl.value = st.kas_nominal || "";
        if (st.qris_image) {
          $("#qrisThumb").src = st.qris_image;
          $("#qrisThumb").style.display = "block";
          $("#qrisStatus").textContent = "Gambar QRIS terpasang (dari cache).";
        }
        var banks = st.banks || [];
        $("#payBank1Name").value = (banks[0] && banks[0].name) || "";
        $("#payBank1No").value = (banks[0] && banks[0].no) || "";
        $("#payBank1Owner").value = (banks[0] && banks[0].owner) || "";
        $("#payBank2Name").value = (banks[1] && banks[1].name) || "";
        $("#payBank2No").value = (banks[1] && banks[1].no) || "";
        $("#payBank2Owner").value = (banks[1] && banks[1].owner) || "";
      } else {
        UI.toast("Gagal memuat pengaturan — periksa koneksi sebelum menyimpan.", "err");
      }
    });
    $("#aturMode").textContent = (API.isServer() ? "server Google Sheet" : "lokal") + " · " + ((window.CONFIG && CONFIG.VER) || "?");
    var url = API.serverUrl();
    $("#aturServer").textContent = url ? (url.slice(0, 40) + (url.length > 40 ? "…" : "")) : "belum diatur";
  }

  var compressImage = UI.compressImage;
  function downloadCSV(name, text, mime) {
    var blob = new Blob(["\ufeff" + text], { type: mime || "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    UI.toast("File diunduh: " + name);
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
