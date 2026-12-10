/* ============================================================
   UI adaptif platform — iOS (Cupertino) vs Android (Material)
   Dipakai bersama oleh aplikasi Anggota & Pengelola.
   ============================================================ */
window.UI = (function () {
  "use strict";

  /* ---------- deteksi platform ---------- */
  var ua = navigator.userAgent;
  var isIOS = /iP(hone|ad|od)/.test(navigator.platform) ||
    (/Macintosh/.test(navigator.platform) && (navigator.maxTouchPoints || 0) > 1) ||
    /iPhone|iPad|iPod/.test(ua);
  var isAndroid = /Android/i.test(ua);
  var platform = isIOS ? "ios" : (isAndroid ? "android" : "other");
  document.documentElement.setAttribute("data-platform", platform);

  /* ---------- util dasar ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  function fmtRp(n) {
    return "Rp " + Number(n || 0).toLocaleString("id-ID");
  }
  var BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
    "Agustus", "September", "Oktober", "November", "Desember"];
  var SINGKAT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

  /* Periode berjalan: pertemuan setiap tanggal 20.
     Jika lewat tanggal 20, periode = bulan berikutnya. */
  function periodeKini() {
    var d = new Date();
    var m = d.getMonth() + 1, y = d.getFullYear();
    if (d.getDate() > 20) { m += 1; if (m > 12) { m = 1; y += 1; } }
    return { y: y, m: m, label: BULAN[m - 1] + " " + y, tgl: 20 };
  }
  function statusLabel(s) {
    return { H: "Hadir", I: "Izin", S: "Sakit", TK: "Tanpa Keterangan" }[s] || "Belum diisi";
  }
  function statusBadge(s) {
    if (!s) return '<span class="badge b-empty">–</span>';
    return '<span class="badge b-' + esc(s) + '">' + esc(s) + "</span>";
  }
  function vibrate(ms) {
    if (platform === "android" && navigator.vibrate) { try { navigator.vibrate(ms || 12); } catch (e) {} }
  }

  /* ---------- toast / snackbar ---------- */
  function toast(msg, kind) {
    var t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.className = "toast show " + platform + (kind ? " " + kind : "");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.className = "toast"; }, 2600);
  }

  /* ---------- dialog adaptif ----------
     iOS  → action sheet dari bawah
     Android → dialog terpusat Material      */
  function confirmOpt(opt) {
    return new Promise(function (resolve) {
      var back = $("#overlay");
      var title = esc(opt.title || "Konfirmasi");
      var msg = esc(opt.message || "");
      var okT = esc(opt.okText || "OK");
      var cancelT = esc(opt.cancelText || "Batal");
      var danger = !!opt.danger;
      var html;
      if (platform === "ios") {
        html = '<div class="sheet ios">' +
          '<div class="sheet-group">' +
          '<div class="sheet-title">' + title + (msg ? '<span>' + msg + "</span>" : "") + "</div>" +
          '<button class="sheet-btn ' + (danger ? "danger" : "") + '" data-act="ok">' + okT + "</button>" +
          "</div>" +
          '<div class="sheet-group"><button class="sheet-btn cancel" data-act="cancel">' + cancelT + "</button></div>" +
          "</div>";
      } else {
        html = '<div class="dialog ' + platform + '">' +
          '<div class="dialog-title">' + title + "</div>" +
          (msg ? '<div class="dialog-msg">' + msg + "</div>" : "") +
          '<div class="dialog-actions">' +
          '<button class="txt-btn" data-act="cancel">' + cancelT + "</button>" +
          '<button class="txt-btn ' + (danger ? "danger" : "primary") + '" data-act="ok">' + okT + "</button>" +
          "</div></div>";
      }
      back.innerHTML = html;
      back.classList.add("show");
      function close(v) {
        back.classList.remove("show");
        back.innerHTML = "";
        resolve(v);
      }
      back.onclick = function (e) {
        if (e.target === back) return close(false);
        var b = e.target.closest("[data-act]");
        if (b) close(b.dataset.act === "ok");
      };
    });
  }

  /* ---------- picker adaptif (daftar pilihan) ---------- */
  function pickOpt(opt) {
    return new Promise(function (resolve) {
      var back = $("#overlay");
      var title = esc(opt.title || "Pilih");
      var items = (opt.options || []).map(function (o) {
        var sel = String(o.value) === String(opt.value);
        return '<button class="sheet-btn ' + (sel ? "selected" : "") + '" data-val="' + esc(o.value) + '">' +
          esc(o.label) + (sel ? " ✓" : "") + "</button>";
      }).join("");
      var html;
      if (platform === "ios") {
        html = '<div class="sheet ios"><div class="sheet-group"><div class="sheet-title">' + title + "</div>" + items +
          '</div><div class="sheet-group"><button class="sheet-btn cancel" data-val="">Batal</button></div></div>';
      } else {
        html = '<div class="dialog ' + platform + ' list"><div class="dialog-title">' + title + "</div>" +
          '<div class="dialog-list">' + items + "</div></div>";
      }
      back.innerHTML = html;
      back.classList.add("show");
      function close(v) { back.classList.remove("show"); back.innerHTML = ""; resolve(v); }
      back.onclick = function (e) {
        if (e.target === back) return close(null);
        var b = e.target.closest("[data-val]");
        if (b) {
          var v = b.dataset.val;
          close(v === "" ? null : (isNaN(Number(v)) || v === null ? v : v));
        }
      };
    });
  }

  /* ---------- navigasi halaman + tab bar ---------- */
  var currentPage = null;
  function showPage(id, opts) {
    opts = opts || {};
    var pages = $all(".page");
    var next = $("#page-" + id);
    if (!next) return;
    pages.forEach(function (p) { p.classList.remove("active"); });
    next.classList.add("active");
    next.scrollTop = 0;
    currentPage = id;
    $all(".tabbar button").forEach(function (b) {
      b.classList.toggle("active", b.dataset.page === id);
    });
    var navTitle = $("#navTitle");
    if (navTitle) {
      navTitle.textContent = opts.title || next.dataset.title || "";
    }
    document.body.dataset.page = id;
    if (opts.render) opts.render();
    window.scrollTo(0, 0);
  }

  function bindTabs(renderers) {
    $all(".tabbar button").forEach(function (b) {
      b.addEventListener("click", function () {
        vibrate(8);
        var id = b.dataset.page;
        showPage(id, { render: renderers ? renderers[id] : null });
      });
    });
    $all("[data-goto]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.dataset.goto;
        showPage(id, { render: renderers ? renderers[id] : null });
      });
    });
  }

  /* ---------- berbagi / ekspor ---------- */
  function shareText(title, text) {
    if (navigator.share) {
      return navigator.share({ title: title, text: text }).catch(function () {});
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { toast("Teks disalin ke papan klip."); });
    } else {
      toast("Fitur berbagi tidak tersedia di perangkat ini.", "err");
    }
  }

  /* ---------- spinner sederhana ---------- */
  function busy(on) {
    document.body.classList.toggle("busy", !!on);
  }

  /* ---------- panel bawah / dialog isi konten bebas ---------- */
  function sheet(title, contentHTML) {
    var wrap = $("#detailWrap");
    if (!wrap) return null;
    wrap.innerHTML = '<div class="detail-sheet">' +
      '<div class="detail-handle"></div>' +
      '<div class="detail-title">' + esc(title) + "</div>" + contentHTML + "</div>";
    wrap.classList.add("show");
    wrap.onclick = function (e) { if (e.target === wrap) closeSheet(); };
    return wrap;
  }
  function closeSheet() {
    var w = $("#detailWrap");
    if (w) { w.classList.remove("show"); w.innerHTML = ""; }
  }

  /* ---------- salin ke papan klip ---------- */
  function copyText(text, msg) {
    function done() { toast(msg || "Tersalin ✔"); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = String(text);
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { toast("Gagal menyalin", "err"); }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(text)).then(done, fallback);
    } else fallback();
  }

  /* ---------- kompres gambar (maks. sisi terpanjang = max px) ---------- */
  function compressImage(file, max, cb, q) {
    var img = new Image();
    var url = URL.createObjectURL(file);
    img.onload = function () {
      var scale = Math.min(1, max / Math.max(img.width, img.height));
      var w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
      var cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      cv.getContext("2d").drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      var uri = "";
      try { uri = cv.toDataURL("image/jpeg", q == null ? 0.72 : q); } catch (e) { return cb(null); }
      if (uri.length > 45000) { try { uri = cv.toDataURL("image/jpeg", q == null ? 0.55 : Math.max(0.5, q - 0.2)); } catch (e) {} }
      cb(uri);
    };
    img.onerror = function () { URL.revokeObjectURL(url); cb(null); };
    img.src = url;
  }

  return {
    compressImage: compressImage,
    platform: platform, isIOS: isIOS, isAndroid: isAndroid,
    esc: esc, $: $, $all: $all, el: el,
    fmtRp: fmtRp, BULAN: BULAN, SINGKAT: SINGKAT,
    periodeKini: periodeKini, statusLabel: statusLabel, statusBadge: statusBadge,
    toast: toast, confirm: confirmOpt, pick: pickOpt,
    sheet: sheet, closeSheet: closeSheet, copyText: copyText,
    showPage: showPage, bindTabs: bindTabs,
    shareText: shareText, vibrate: vibrate, busy: busy
  };
})();
