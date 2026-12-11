/* ============================================================
   Aplikasi ANGGOTA — isi data diri, absen tanggal 20, iuran & undian
   ============================================================ */
(function () {
  "use strict";
  var $ = UI.$, $$ = UI.$all;
  var state = { user: null, period: null, profile: null, myStatus: "" };

  /* ---------------- bootstrap ---------------- */
  /* ---- pengingat H-2 & pengumuman pengelola (kartu di dasbor + notifikasi) ---- */
  var _notifDitanya = false;
  function paintInfoCards(st) {
    var wrap = $("#infoCards");
    if (!wrap) return;
    var html = "";
    var tgl = new Date().getDate();
    if (tgl >= 18 && tgl <= 20) {
      var pesan = tgl === 20 ? "Hari ini pertemuan arisan rutin tanggal 20 — sampai jumpa!"
        : (tgl === 19 ? "Besok pertemuan arisan rutin tanggal 20. Siapkan iuran & kode billing Anda."
                      : "2 hari lagi pertemuan arisan rutin tanggal 20. Jangan lupa hadir!");
      html += '<div class="card" style="border-left:4px solid #d75e83;background:#fff6f9">' +
        '<b>⏰ Pengingat Pertemuan</b><p class="muted" style="margin:6px 0 0">' + UI.esc(pesan) + "</p></div>";
      cekNotif(pesan);
    }
    if (st && st.pengumuman) {
      html += '<div class="card" style="border-left:4px solid #d75e83;background:#fff6f9">' +
        '<b>📢 Pengumuman dari Pengelola</b><p class="muted" style="margin:6px 0 0">' + UI.esc(st.pengumuman) + "</p></div>";
    }
    wrap.innerHTML = html;
  }
  function cekNotif(pesan) {
    try {
      if (!("Notification" in window)) return;
      if (Notification.permission === "granted") {
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
          navigator.serviceWorker.ready.then(function (reg) {
            if (reg.showNotification) reg.showNotification("Pengingat Arisan Bayangkari", { body: pesan, icon: "icons/icon-192.png", tag: "pengingat-arisan" });
          }).catch(function () {});
        } else {
          new Notification("Pengingat Arisan Bayangkari", { body: pesan });
        }
      } else if (Notification.permission === "default" && !_notifDitanya) {
        _notifDitanya = true;
        Notification.requestPermission();
      }
    } catch (e) {}
  }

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
    var s = API.session();
    if (s && API.isServer() && !s.token) { API.logout(); s = null; }
    if (s && s.role === "anggota") {
      enterApp(s);
    } else {
      showAuth();
    }
    bindAuth();
    bindBeranda();
    bindData();
    bindProfil();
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
    $("#btnToggleServer").onclick = function () {
      $("#serverBox").classList.toggle("show");
      updateModeInfo();
    };
    $("#btnSimpanServer").onclick = function () {
      API.setServerUrl($("#serverUrl").value.trim());
      updateModeInfo();
      UI.toast(API.isServer() ? "URL server tersimpan." : "Mode lokal aktif.");
    };
    $("#btnLogin").onclick = function () {
      var no = $("#loginNo").value.trim(), pin = $("#loginPin").value.trim();
      if (!no || !pin) return UI.toast("Isi nomor anggota dan PIN.", "err");
      UI.busy(true);
      API.login("anggota", no, pin).then(function (s) {
        UI.busy(false);
        enterApp(s);
        UI.toast("Selamat datang, " + (s.nama || "Anggota " + s.id) + "!");
      }).catch(function (e) {
        UI.busy(false);
        UI.toast(e.message || "Login gagal", "err");
      });
    };
    $("#loginPin").addEventListener("keydown", function (e) {
      if (e.key === "Enter") $("#btnLogin").click();
    });
    // server URL dari query string (untuk instalasi massal): ?server=...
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
      beranda: renderBeranda, data: renderData, riwayat: renderRiwayat, profil: renderProfil
    });
    renderBeranda();
    renderProfil();
  }

  /* ---------------- beranda ---------------- */
  function bindBeranda() {
    $$("#segStatus button").forEach(function (b) {
      b.addEventListener("click", function () {
        UI.vibrate(10);
        var st = b.dataset.st;
        state.myStatus = (state.myStatus === st) ? "" : st;
        paintSeg();
      });
    });
    $("#btnSimpanAbsen").onclick = function () {
      if (!state.myStatus) return UI.toast("Pilih status kehadiran dulu (Hadir/Izin/Sakit).", "err");
      var p = state.period;
      UI.busy(true);
      API.submitStatus(state.user.id, p.y, p.m, {
        status: state.myStatus,
        dues: Number(($("#lunasSaya").checked ? (state.duesDefault || 100000) : 0)),
        paid: $("#lunasSaya").checked ? "Y" : "T",
        kas_paid: $("#lunasKasSaya").checked ? "Y" : "T",
        note: $("#ketSaya").value.trim()
      }).then(function () {
        UI.busy(false);
        UI.toast("Kehadiran tersimpan ✔");
        // tampilan optimistis: hero langsung berbalik sebelum data server tiba
        $("#heroStatus").textContent = UI.statusLabel(state.myStatus);
        $("#heroSub").textContent = "Absen Anda untuk periode ini sudah tercatat.";
        $("#heroAbsen").className = "hero gold";
        renderBeranda();
      }).catch(function (e) {
        UI.busy(false);
        UI.toast(e.message || "Gagal menyimpan", "err");
      });
    };
    $("#btnRefresh").onclick = function () {
      UI.toast("Memuat ulang…");
      renderBeranda();
      if ($("#page-riwayat").classList.contains("active")) renderRiwayat();
    };
    $("#btnCaraBayar").onclick = tampilCaraBayar;
    // tombol salin di panel pembayaran
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-copy]");
      if (b) UI.copyText(b.dataset.copy, b.dataset.copyMsg || "Tersalin ✔");
    });
  }
  function paintSeg() {
    $$("#segStatus button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.st === state.myStatus);
    });
  }
  function renderBeranda() {
    var p = UI.periodeKini();
    state.period = p;
    $("#heroPeriode").textContent = p.label;
    $("#undianPeriode").textContent = "Periode " + p.label;
    $("#haloSub").textContent = "Selamat datang, " + (state.user.nama || "Anggota no. " + state.user.id);
    UI.busy(true);
    renderPejabat();
    API.getPeriod(p.y, p.m).then(function (d) {
      UI.busy(false);
      state.payment = d.settings || {};
      state.duesDefault = API.effectiveDues(state.payment, p.y, p.m);
      var me = (d.records || {})[state.user.id] || {};
      state.myStatus = me.status || "";
      paintSeg();
      $("#ketSaya").value = me.note || "";
      $("#lunasSaya").checked = me.paid === "Y";
      var nominalSaya = (me.dues != null && Number(me.dues) > 0) ? Number(me.dues) : state.duesDefault;
      $("#iuranInfo").textContent = "Nominal: " + UI.fmtRp(nominalSaya) +
        " · " + (me.paid === "Y" ? "sudah dibayar ✓" : "belum dibayar");
      var kasNomSaya = Number((state.payment || {}).kas_nominal || 0);
      $("#kasInfo").textContent = kasNomSaya > 0
        ? "Iuran kas " + UI.fmtRp(kasNomSaya) + " · " + (me.kas_paid === "Y" ? "sudah dibayar ✓" : "belum dibayar")
        : "Iuran kas belum diatur pengelola";
      $("#lunasKasSaya").checked = me.kas_paid === "Y";
      var hero = $("#heroAbsen");
      if (state.myStatus) {
        $("#heroStatus").textContent = UI.statusLabel(state.myStatus);
        $("#heroSub").textContent = me.time
          ? "Terakhir diisi " + new Date(me.time).toLocaleString("id-ID", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
          : "Absen Anda untuk periode ini sudah tercatat.";
      } else {
        $("#heroStatus").textContent = "Belum absen";
        $("#heroSub").textContent = "Jangan lupa isi kehadiran setiap tanggal 20.";
      }
      hero.className = "hero" + (state.myStatus ? " gold" : "");
      var dr = d.draw || {};
      $("#undianNama").textContent = dr.nama || "Belum ditentukan";
      $("#undianNote").textContent = dr.note || "";
      paintInfoCards(d.settings || {});
    }).catch(function (e) {
      UI.busy(false);
      UI.toast(e.message || "Gagal memuat data", "err");
    });
  }

  /* ---------------- pengurus (ketua & wakil ketua) ---------------- */
  function renderPejabat() {
    var wrap = $("#pejabatGrid");
    if (!wrap) return;
    function paint(list) {
      wrap.innerHTML = (list || []).map(function (x) {
        return '<div class="pejabat-item">' +
          '<img class="avatar" src="' + (x.foto || "icons/icon-192.png") + '" alt="">' +
          '<div class="pj">' + UI.esc(x.jabatan || "-") + "</div>" +
          '<div class="nm">' + (x.nama ? UI.esc(x.nama) : "<i>Belum diatur</i>") + "</div></div>";
      }).join("");
    }
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem("bbs_pejabat_v1") || "null"); } catch (e) {}
    if (cached && cached.list && cached.list.length) paint(cached.list);
    API.getPejabat().then(function (list) {
      paint(list);
      try { localStorage.setItem("bbs_pejabat_v1", JSON.stringify({ t: Date.now(), list: list })); } catch (e) {}
    }).catch(function () {
      if (!cached) wrap.innerHTML = '<div class="empty">Belum bisa memuat pengurus.</div>';
    });
  }

  /* ---------------- cara bayar & kode billing ---------------- */
  function tampilCaraBayar() {
    var p = state.period || UI.periodeKini();
    var pay = state.payment || {};
    var nominal = API.effectiveDues(pay, p.y, p.m);
    var kode = API.billingCode(state.user.id, p.y, p.m);
    var html = '<div class="detail-sub">Periode ' + UI.esc(p.label) + " · Pertemuan tanggal 20</div>";

    html += '<div class="pay-row"><div class="grow"><div class="sub">NOMINAL ARISAN BULAN INI</div>' +
      '<div class="big">' + UI.fmtRp(nominal) + "</div></div></div>";

    var kasNomPay = Number(pay.kas_nominal || 0);
    if (kasNomPay > 0) {
      html += '<div class="pay-row"><div class="grow"><div class="sub">IURAN KAS (terpisah dari arisan)</div>' +
        '<div class="big">' + UI.fmtRp(kasNomPay) + "</div>" +
        '<div class="sub">Dibayar terpisah — serahkan ke bendahara saat pertemuan</div></div></div>';
    }

    html += '<div class="pay-row"><div class="grow"><div class="sub">KODE BILLING ANDA</div>' +
      '<div class="billing-code">' + UI.esc(kode) + "</div>" +
      '<div class="sub">Sebutkan kode ini saat transfer / tunjukkan saat bayar</div></div>' +
      '<button class="btn small secondary" data-copy="' + UI.esc(kode) + '" data-copy-msg="Kode billing disalin ✔">Salin</button></div>';

    if (pay.qris_image || pay.qris_ada) {
      html += '<div id="qrisArea">' + qrisHtml(pay) + "</div>";
    }
    var banks = (pay.banks || []).filter(function (b) { return b && (b.no || b.name); });
    if (banks.length) {
      html += '<div class="group-label" style="margin:12px 2px 2px">Bayar via Transfer Bank</div>';
      banks.forEach(function (b) {
        html += '<div class="pay-row"><div class="grow"><div class="sub">' + UI.esc(b.name || "BANK").toUpperCase() + "</div>" +
          '<div class="big">' + UI.esc(b.no || "-") + "</div>" +
          '<div class="sub">a.n. ' + UI.esc(b.owner || "-") + "</div></div>" +
          '<button class="btn small secondary" data-copy="' + UI.esc(b.no || "") + '" data-copy-msg="Nomor rekening disalin ✔">Salin</button></div>';
      });
    }
    if (!pay.qris_image && !pay.qris_ada && !banks.length) {
      html += '<div class="empty">Pengelola belum mengatur QRIS / rekening bank.<br>Hubungi pengelola arisan untuk cara pembayaran.</div>';
    }
    html += '<p class="pull-note">Setelah membayar, ketuk "Iuran sudah dibayar" di Beranda.<br>Pengelola akan mencocokkan dengan kode billing Anda.</p>';
    html += '<button class="btn secondary" id="btnTutupBayar" style="margin-top:8px">Tutup</button>';
    UI.sheet("Cara Pembayaran Arisan", html);
    var t = $("#btnTutupBayar");
    if (t) t.onclick = UI.closeSheet;
    function qrisHtml(pp) {
      return pp.qris_image
        ? '<div class="group-label" style="margin:12px 2px 2px">Bayar via QRIS</div>' +
          '<img class="qris-img" src="' + pp.qris_image + '" alt="QRIS">' +
          (pp.qris_note ? '<p class="pull-note">' + UI.esc(pp.qris_note) + "</p>" : "")
        : '<div class="empty">Memuat QRIS…</div>';
    }
    if (!pay.qris_image && pay.qris_ada) {
      API.getSettings().then(function (d) {
        var st = (d && d.settings) || {};
        pay.qris_image = st.qris_image || "";
        pay.qris_note = st.qris_note || "";
        if ((!pay.banks || !pay.banks.length) && st.banks && st.banks.length) pay.banks = st.banks;
        var area = $("#qrisArea");
        if (area) area.innerHTML = qrisHtml(pay);
      }).catch(function () {
        var area = $("#qrisArea");
        if (area) area.innerHTML = '<div class="empty">QRIS belum bisa dimuat — ketuk menu ini lagi.</div>';
      });
    }
  }

  /* ---------------- data diri ---------------- */
  var fotoDraft = "";
  function paintFoto() {
    var img = $("#fotoPreview");
    if (img) img.src = fotoDraft || "icons/icon-192.png";
    var pf = $("#profilFoto");
    if (pf) pf.src = fotoDraft || "icons/icon-192.png";
  }
  function bindData() {
    function setFoto(file) {
      if (!file) return;
      UI.compressImage(file, 240, function (uri) {
        if (!uri) return UI.toast("Gambar tidak bisa dibaca.", "err");
        fotoDraft = uri;
        paintFoto();
        UI.toast("Foto siap disimpan — ketuk Simpan Data Diri.");
      });
    }
    $("#fotoSelfie").onclick = function () { $("#fotoSelfieFile").click(); };
    $("#fotoGaleri").onclick = function () { $("#fotoGaleriFile").click(); };
    $("#fotoHapus").onclick = function () {
      fotoDraft = ""; paintFoto();
      UI.toast("Foto dihapus (belum disimpan).");
    };
    $("#fotoSelfieFile").onchange = function (e) { setFoto(e.target.files && e.target.files[0]); e.target.value = ""; };
    $("#fotoGaleriFile").onchange = function (e) { setFoto(e.target.files && e.target.files[0]); e.target.value = ""; };
    $("#btnSimpanData").onclick = function () {
      var nama = $("#dNama").value.trim();
      if (!nama) return UI.toast("Nama lengkap wajib diisi.", "err");
      UI.busy(true);
      API.saveProfile(state.user.id, {
        nama: nama,
        pangkat: $("#dPangkat").value.trim(),
        nrp: $("#dNrp").value.trim(),
        jabatan: $("#dJabatan").value.trim(),
        hp: $("#dHp").value.trim(),
        alamat: $("#dAlamat").value.trim(),
        foto: fotoDraft
      }).then(function (m) {
        UI.busy(false);
        state.profile = m;
        state.user.nama = m.nama;
        $("#profilNama").textContent = m.nama;
        paintFoto();
        UI.toast("Data diri tersimpan ✔");
      }).catch(function (e) {
        UI.busy(false);
        UI.toast(e.message || "Gagal menyimpan", "err");
      });
    };
  }
  function renderData() {
    $("#dNo").value = state.user.id;
    UI.busy(true);
    API.getProfile(state.user.id).then(function (m) {
      UI.busy(false);
      state.profile = m;
      fotoDraft = m.foto || "";
      paintFoto();
      $("#dNama").value = m.nama || "";
      $("#dPangkat").value = m.pangkat || "";
      $("#dNrp").value = m.nrp || "";
      $("#dJabatan").value = m.jabatan || "";
      $("#dHp").value = m.hp || "";
      $("#dAlamat").value = m.alamat || "";
    }).catch(function () { UI.busy(false); });
  }

  /* ---------------- riwayat ---------------- */
  function renderRiwayat() {
    var p = UI.periodeKini();
    UI.busy(true);
    API.getYear(p.y).then(function (d) {
      UI.busy(false);
      var months = d.months || {};
      var me = state.user.id;
      var hadir = 0, iuran = 0, html = "";
      for (var i = 12; i >= 1; i--) {
        var r = (months[i] || {})[me] || {};
        if (r.status === "H") hadir++;
        if (r.paid === "Y") iuran += Number(r.dues || 0);
        html += '<div class="row"><div class="grow"><b>' + UI.BULAN[i - 1] + "</b> " +
          '<span class="muted">tgl 20</span></div>' +
          '<div class="val">' + UI.fmtRp(r.dues || 0) + " · " + (r.paid === "Y" ? "lunas" : "—") + "</div>" +
          UI.statusBadge(r.status) + "</div>";
      }
      $("#rtHadir").textContent = hadir + "×";
      $("#rtIuran").textContent = UI.fmtRp(iuran);
      $("#listRiwayat").innerHTML = html;
    }).catch(function (e) {
      UI.busy(false);
      $("#listRiwayat").innerHTML = '<div class="empty">Gagal memuat: ' + UI.esc(e.message || "") + "</div>";
    });
  }

  /* ---------------- profil ---------------- */
  function bindProfil() {
    $("#btnGantiPin").onclick = function () {
      var lama = $("#pinLama").value.trim(), baru = $("#pinBaru").value.trim();
      if (!lama || !baru) return UI.toast("Isi PIN lama dan PIN baru.", "err");
      UI.busy(true);
      API.changePin(lama, baru).then(function () {
        UI.busy(false);
        $("#pinLama").value = ""; $("#pinBaru").value = "";
        UI.toast("PIN berhasil diganti ✔");
      }).catch(function (e) {
        UI.busy(false);
        UI.toast(e.message || "Gagal ganti PIN", "err");
      });
    };
    $("#btnGantiServer").onclick = function () {
      UI.confirm({ title: "Ubah URL Server", message: "Buka layar login untuk mengatur ulang URL server?", okText: "Buka", cancelText: "Batal" })
        .then(function (ok) { if (ok) { API.logout(); location.reload(); } });
    };
    $("#btnLogout").onclick = function () {
      UI.confirm({ title: "Keluar dari aplikasi?", message: "Anda perlu login kembali dengan nomor anggota & PIN.", okText: "Keluar", cancelText: "Batal", danger: true })
        .then(function (ok) { if (ok) { API.logout(); location.reload(); } });
    };
  }
  function renderProfil() {
    if (!state.user) return;
    $("#profilNama").textContent = state.user.nama || "Anggota";
    $("#profilNo").textContent = "Anggota no. " + state.user.id;
    $("#profilMode").textContent = API.isServer() ? "server Google Sheet" : "lokal";
    var url = API.serverUrl();
    $("#profilServer").textContent = url ? (url.slice(0, 42) + (url.length > 42 ? "…" : "")) : "belum diatur";
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
