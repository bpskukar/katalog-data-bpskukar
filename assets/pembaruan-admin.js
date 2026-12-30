/* ============================================================================
   Ruang pegawai — "Pembaruan berkala" untuk situs Indikator Strategis.

   Tujuan: pembaruan triwulanan/tahunan selesai dalam ±10 menit tanpa menyentuh
   30 bagian penyunting. Modul ini:
     1. Papan status — tiap blok data dibandingkan dengan kalender rilis BPS;
        yang sudah lewat jadwalnya ditandai "perlu diperbarui".
     2. Wizard per blok — hanya menanyakan angka yang berubah; angka lama
        ditampilkan sebagai pembanding; label status dihitung dari aturan.
     3. Draf narasi — kalimat analisis disusun dari angka (deterministik,
        tidak pernah mengarang), tinggal disunting petugas.
     4. Terbit — memakai jalur simpan penyunting yang sudah ada (riwayat &
        pulihkan tetap berlaku). Jejak pembaruan dicatat di data.pembaruan.

   Dipasang oleh admin.html sesudah indikator-admin.js. Tidak mengubah skema
   Supabase: catatan pembaruan disimpan di dalam JSON indikator_konten.
   ========================================================================== */
(function () {
  "use strict";
  if (!window.PST) return;
  var esc = PST.esc, el = PST.el, qa = PST.qa;
  var D = null, INFO = null, BLOK_AKTIF = null;

  /* ------------------------------------------------------------ pembantu */
  var BULAN = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
  var ROMAWI = ["I","II","III","IV"];
  function fmt(n, dec) { return (n == null || n === "" || isNaN(n)) ? "–" : Number(n).toLocaleString("id-ID", { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 }); }
  /* Angka ditulis seperti di booklet (gaya Indonesia): titik = ribuan, koma = desimal.
       "56.120,50" → 56120.5   "731.250" → 731250   "3,15" → 3.15
     Titik tanpa koma dibaca desimal bila kelompok di belakangnya bukan tepat tiga angka
     atau angka di depannya nol: "77.25" → 77.25, "3.1" → 3.1, "0.285" → 0.285. */
  function angka(v) {
    if (v == null || v === "") return NaN;
    var s = String(v).trim().replace(/\s/g, "").replace(/^Rp/i, "").replace(/%$/, "");
    if (!s) return NaN;
    if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
    else { var m = s.match(/^(-?\d+)(\.\d{3})+$/); if (m && !/^-?0$/.test(m[1])) s = s.replace(/\./g, ""); }
    var n = parseFloat(s); return isNaN(n) ? NaN : n;
  }
  function last(a) { return Array.isArray(a) && a.length ? a[a.length - 1] : undefined; }
  function tahunDari(s) { var m = String(s || "").match(/20\d\d/); return m ? +m[0] : NaN; }
  function twDari(s) { var m = String(s || "").match(/TW\s*(I{1,3}|IV)\s*-\s*(20\d\d)/i); return m ? { q: ROMAWI.indexOf(m[1].toUpperCase()) + 1, y: +m[2] } : null; }
  function hariIni() { return new Date(Date.now() + 8 * 3600e3); }           /* WITA, dibaca sebagai UTC */
  function ind(id) { return (D && D.indikator || []).filter(function (x) { return x.id === id; })[0]; }
  function arah(a, b, dec) { if (isNaN(a) || isNaN(b)) return ""; var d = b - a; if (Math.abs(d) < Math.pow(10, -(dec || 2)) / 2) return "tidak berubah"; return (d > 0 ? "naik " : "turun ") + fmt(Math.abs(d), dec || 2) + " poin"; }
  function dorong(seri, kunci, label, nilai, maks) {
    seri.label.push(label); kunci.forEach(function (k) { if (!Array.isArray(seri[k])) seri[k] = []; seri[k].push(nilai[k]); });
    while (seri.label.length > (maks || 5)) { seri.label.shift(); kunci.forEach(function (k) { seri[k].shift(); }); }
  }
  /* Tahun data sebuah kartu: dari singkatannya ("TPT · Agustus 2025"), dari jejak
     pembaruan wizard, atau — bila belum pernah dicatat — diperkirakan sama dengan
     tahun IPM terakhir (angka tahunan dalam satu booklet merujuk tahun yang sama). */
  function tahunKartu(id, jejak) {
    var it = ind(id), y = it ? tahunDari(it.abbr) : NaN;
    if (isNaN(y) && D.pembaruan && D.pembaruan[jejak]) y = tahunDari(D.pembaruan[jejak].periode);
    if (!isNaN(y)) return { teks: String(y), urut: y };
    /* penduduk: tahun biasanya tertulis di judul catatan kependudukan ("Total Penduduk … 2025") */
    if (id === "penduduk") {
      var c = ((D.teks && D.teks.catatanKependudukan) || []).filter(function (x) { return /penduduk/i.test(x.judul || ""); })[0];
      var yc = c ? tahunDari(c.judul) : NaN;
      if (!isNaN(yc)) return { teks: yc + " (dari catatan kependudukan)", urut: yc };
    }
    var yi = tahunDari(last(D.ipm && D.ipm.label));
    if (!isNaN(yi)) return { teks: yi + " (perkiraan — tahun belum tercatat)", urut: yi };
    return { teks: "tahun tidak tercatat", urut: 0 };
  }
  function in_(id, lbl, nilaiLama, opsi) {
    opsi = opsi || {};
    return '<label class="pb-f"><span class="pb-f__l">' + esc(lbl) + (nilaiLama != null && nilaiLama !== "" ? ' <em>sekarang: ' + esc(nilaiLama) + '</em>' : "") + '</span>' +
      (opsi.area ? '<textarea class="pb-in" data-k="' + esc(id) + '" rows="3" placeholder="' + esc(opsi.ph || "") + '">' + esc(opsi.awal || "") + '</textarea>'
                 : '<input type="text" class="pb-in' + (opsi.angka ? " pb-in--angka" : "") + '" data-k="' + esc(id) + '"' + (opsi.angka ? ' inputmode="decimal"' : "") + ' value="' + esc(opsi.awal == null ? "" : opsi.awal) + '" placeholder="' + esc(opsi.ph || "") + '">') +
      (opsi.ket ? '<small>' + esc(opsi.ket) + '</small>' : "") + '</label>';
  }
  function baca(w) { var o = {}; qa(".pb-in", w).forEach(function (i) { o[i.dataset.k] = i.value.trim(); }); return o; }
  function wajibAngka(v, nama, galat) { var n = angka(v); if (isNaN(n)) galat.push(nama + " harus angka."); return n; }

  /* --------------------------------------------- kalender rilis & status */
  /* harapan(): periode terbaru yang SEHARUSNYA sudah tersedia pada tanggal ini.
     Bulan rilis kab/kota adalah perkiraan dari pola rilis BPS; teksnya selalu
     disebut "sekitar", dan petugas yang memutuskan. */
  var BLOK = [
    { id: "pdrbTw", nama: "PDRB triwulanan & sorotan ekonomi", kala: "triwulan",
      ket: "Lima triwulan terakhir (ADHB, ADHK, pertumbuhan y-on-y) dan tiga kartu sorotan ekonomi. Bila tertinggal lebih dari satu triwulan, ulangi blok ini untuk tiap triwulan.",
      rilis: "BPS merilis PDRB triwulanan sekitar awal Februari, Mei, Agustus, dan November; angka kabupaten/kota menyusul beberapa pekan kemudian.",
      saatIni: function () { var t = twDari(last(D.pdrbTriwulan && D.pdrbTriwulan.label)); return t ? { teks: "TW " + ROMAWI[t.q - 1] + "-" + t.y, urut: t.y * 4 + t.q } : null; },
      harapan: function (h) { var m = h.getUTCMonth() + 1, y = h.getUTCFullYear();
        /* dianggap tersedia sebulan setelah rilis nasional: Maret → TW IV tahun lalu, Juni → TW I, September → TW II, Desember → TW III */
        var jadwal = [[3, 4, -1], [6, 1, 0], [9, 2, 0], [12, 3, 0]].filter(function (j) { return j[0] <= m; });
        var j = jadwal.length ? jadwal[jadwal.length - 1] : [12, 3, -1];
        var ty = y + j[2];
        return { teks: "TW " + ROMAWI[j[1] - 1] + "-" + ty, urut: ty * 4 + j[1] }; } },
    { id: "pdrbTahun", nama: "PDRB tahunan & indikator ekonomi", kala: "tahun",
      ket: "Deret lima tahun PDRB (ADHB, ADHK, LPE), kartu PDRB ADHB/ADHK, LPE, dan PDRB per kapita.",
      rilis: "Angka tahunan kabupaten/kota biasanya terbit sekitar April tahun berikutnya (angka sementara).",
      saatIni: function () { var y = tahunDari(last(D.pdrbTahun && D.pdrbTahun.label)); return isNaN(y) ? null : { teks: String(y), urut: y }; },
      harapan: function (h) { var y = h.getUTCFullYear(), m = h.getUTCMonth() + 1; var t = m >= 4 ? y - 1 : y - 2; return { teks: String(t), urut: t }; } },
    { id: "kemiskinan", nama: "Kemiskinan & pemerataan", kala: "tahun",
      ket: "Deret P0, P1, P2, garis kemiskinan; kartu P0, rentan miskin, rasio Gini; sorotan kemiskinan.",
      rilis: "Angka kemiskinan kabupaten/kota (data Maret) biasanya terbit sekitar Desember.",
      saatIni: function () { var y = tahunDari(last(D.kemiskinan && D.kemiskinan.label)); return isNaN(y) ? null : { teks: String(y), urut: y }; },
      harapan: function (h) { var y = h.getUTCFullYear(), m = h.getUTCMonth() + 1; var t = m >= 12 ? y : y - 1; return { teks: String(t), urut: t }; } },
    { id: "ipm", nama: "IPM & komponennya", kala: "tahun",
      ket: "Deret IPM lima tahun, empat komponen (UHH, HLS, RLS, pengeluaran), kartu IPM/UHH/HLS/RLS/PPP, dan IKG.",
      rilis: "IPM kabupaten/kota biasanya terbit sekitar Desember.",
      saatIni: function () { var y = tahunDari(last(D.ipm && D.ipm.label)); return isNaN(y) ? null : { teks: String(y), urut: y }; },
      harapan: function (h) { var y = h.getUTCFullYear(), m = h.getUTCMonth() + 1; var t = m >= 12 ? y : y - 1; return { teks: String(t), urut: t }; } },
    { id: "naker", nama: "Ketenagakerjaan (TPT & TPAK)", kala: "tahun",
      ket: "Kartu Tingkat Pengangguran Terbuka dan Tingkat Partisipasi Angkatan Kerja (Sakernas Agustus).",
      rilis: "Angka kabupaten/kota biasanya terbit sekitar November–Desember.",
      saatIni: function () { return tahunKartu("tpt", "naker"); },
      harapan: function (h) { var y = h.getUTCFullYear(), m = h.getUTCMonth() + 1; var t = m >= 12 ? y : y - 1; return { teks: String(t), urut: t }; } },
    { id: "penduduk", nama: "Penduduk & komposisinya", kala: "tahun",
      ket: "Jumlah penduduk (proyeksi pertengahan tahun), LPP, empat angka demografi, dan komposisi generasi.",
      rilis: "Angka penduduk tahun tertentu lazim dipakai setelah terbit Kabupaten Kutai Kartanegara Dalam Angka (sekitar Februari–Maret tahun berikutnya).",
      saatIni: function () { return tahunKartu("penduduk", "penduduk"); },
      harapan: function (h) { var y = h.getUTCFullYear(), m = h.getUTCMonth() + 1; var t = m >= 3 ? y - 1 : y - 2; return { teks: String(t), urut: t }; } },
    { id: "periode", nama: "Booklet terbaru & sumber", kala: "booklet",
      ket: "Tombol periode di hero situs, kalimat pembuka, dan daftar sumber.",
      rilis: "Ikuti terbitnya Booklet Indikator Strategis (triwulanan).",
      saatIni: function () { var k = Object.keys(D.periode || {}); var p = k.length ? D.periode[k[k.length - 1]] : null; return p ? { teks: p.nama, urut: 0 } : null; },
      harapan: function () { return null; } },
    { id: "narasi", nama: "Narasi & rekomendasi", kala: "teks",
      ket: "Uraian ekonomi, pembangunan manusia, pemerataan, dan rekomendasi kebijakan.",
      rilis: "Sebaiknya ditinjau tiap kali angka berubah.",
      saatIni: function () { var p = D.pembaruan && D.pembaruan.narasi; return p ? { teks: "ditinjau " + PST.tgl(p.pada), urut: 0 } : { teks: "belum pernah ditinjau lewat wizard", urut: 0 }; },
      harapan: function () { return null; } }
  ];
  function statusBlok(b) {
    var kini = b.saatIni(), harap = b.harapan(hariIni());
    var basi = !!(kini && harap && harap.urut > kini.urut);
    return { kini: kini, harap: harap, basi: basi };
  }
  function daftarBasi() { if (!D) return []; return BLOK.filter(function (b) { return statusBlok(b).basi; }); }

  /* ----------------------------------------------------------- aturan label */
  function tagLpe(baru, lama) { if (isNaN(lama)) return ["Tumbuh " + fmt(baru, 2) + "%", baru >= 0 ? "good" : "warn"]; if (baru < 0) return ["Kontraksi", "warn"]; return baru >= lama ? ["Menguat", "good"] : ["Melambat", "warn"]; }
  function tagTpt(v) { return v < 5 ? ["Rendah & terkendali", "good"] : v <= 7 ? ["Sedang", ""] : ["Tinggi", "warn"]; }
  function tagTpak(v) { return v >= 65 ? ["Cukup baik", "good"] : v >= 60 ? ["Sedang", ""] : ["Rendah", "warn"]; }
  function tagIpm(v) { return v >= 80 ? ["Kategori Sangat Tinggi", "good"] : v >= 70 ? ["Kategori Tinggi", "good"] : v >= 60 ? ["Kategori Sedang", ""] : ["Kategori Rendah", "warn"]; }
  function tagGini(v) { return v < 0.3 ? ["Ketimpangan rendah", "good"] : v <= 0.5 ? ["Ketimpangan sedang", ""] : ["Ketimpangan tinggi", "warn"]; }
  function tagP0(baru, lama) { if (isNaN(lama)) return ["", ""]; return baru <= lama ? ["Turun dari " + fmt(lama, 2) + "%", "good"] : ["Naik dari " + fmt(lama, 2) + "%", "warn"]; }
  function tagDelta(baru, lama, dec, satuan) { if (isNaN(lama)) return ["", ""]; var d = baru - lama; return [(d >= 0 ? "+" : "−") + fmt(Math.abs(d), dec) + (satuan ? " " + satuan : ""), d >= 0 ? "good" : "warn"]; }
  /* Angka tahun sebelumnya, disimpan di D.pembaruan.dasar. Tanpa ini, menerapkan tahun yang
     sama dua kali (misalnya membetulkan salah ketik) membandingkan angka baru dengan dirinya
     sendiri sehingga kenaikannya tertulis 0,00. */
  function dasarTahun(blok, y, tahunSama, kini, komponen) {
    D.pembaruan = D.pembaruan || {}; var semua = D.pembaruan.dasar = D.pembaruan.dasar || {}, d = semua[blok];
    if (tahunSama) {
      if (d && d.tahun === y - 1) return Object.assign({}, kini, d);
      if (!komponen) { Object.keys(kini).forEach(function (k) { kini[k] = NaN; }); return kini; }
      /* data lama tanpa dasar: mundurkan dari kenaikan yang tercatat di komponen */
      ["uhh", "hls", "rls", "ppp"].forEach(function (k, j) {
        var c = komponen[j], m = c && String(c.delta || "").match(/([+−-])\s*(?:Rp)?\s*([\d.,]+)/);
        kini[k] = m && angka(m[2]) ? +kini[k] - (m[1] === "+" ? 1 : -1) * angka(m[2]) : NaN;
      });
      return kini;
    }
    semua[blok] = Object.assign({ tahun: y - 1 }, kini); delete semua[blok].ipm;
    return kini;
  }
  function setInd(id, nilai, abbr, tag, note) {
    var it = ind(id); if (!it) return;
    if (nilai != null && !isNaN(nilai)) it.value = nilai;
    if (abbr) it.abbr = abbr;
    if (tag) { it.tag = tag[0]; it.tagType = tag[1] || ""; }
    if (note) it.note = note;
  }

  /* jenjang pendidikan padanan HLS/RLS (dipakai label kartu & draf narasi) */
  function jenjangHls(v) { return v >= 15 ? "jenjang Diploma III hingga awal sarjana" : v >= 13 ? "jenjang Diploma I–II / semester awal perguruan tinggi" : v >= 12 ? "tamat SMA/sederajat" : "jenjang SMP–SMA"; }
  function jenjangRls(v) { return v >= 12 ? "tamat SMA/sederajat (kelas 12)" : v >= 9 ? "tamat SMP/sederajat (kelas 9)" : v >= 6 ? "tamat SD/sederajat (kelas 6)" : "belum tamat SD"; }

  /* --------------------------------------------------------- formulir blok */
  var FORM = {
    pdrbTw: {
      isi: function () {
        var s = D.pdrbTriwulan, t = twDari(last(s.label)); var nextQ = t ? (t.q % 4) + 1 : 1, nextY = t ? (t.q === 4 ? t.y + 1 : t.y) : hariIni().getUTCFullYear();
        var so = (D.sorotan && D.sorotan.ekonomi) || [];
        return '<div class="pb-kisi">' +
          in_("label", "Triwulan baru", last(s.label), { awal: "TW " + ROMAWI[nextQ - 1] + "-" + nextY, ket: "Format: TW III-2026" }) +
          in_("adhb", "PDRB ADHB (miliar Rp)", fmt(last(s.adhb), 2), { angka: 1 }) +
          in_("adhk", "PDRB ADHK (miliar Rp)", fmt(last(s.adhk), 2), { angka: 1 }) +
          in_("lpe", "Pertumbuhan y-on-y (%)", fmt(last(s.lpe), 2), { angka: 1 }) +
          in_("qtq", "Pertumbuhan q-to-q (%)", null, { angka: 1, ket: "Isi bila ada di BRS; boleh kosong." }) +
          in_("sektor", "Sektor tumbuh tercepat", (so[1] && so[1].ket || "").split(" — ")[0], { ph: "mis. Penyediaan Makanan dan Minuman" }) +
          in_("sektorPct", "Pertumbuhan sektor itu (%)", so[1] && so[1].nilai, { angka: 1 }) +
          in_("kontribusi", "Kontribusi terhadap PDRB Kaltim (%)", so[2] && so[2].nilai, { angka: 1 }) +
          "</div>";
      },
      terapkan: function (v, galat) {
        var lbl = v.label.trim(), t = twDari(lbl); if (!t) galat.push("Label triwulan harus berformat TW III-2026.");
        var adhb = wajibAngka(v.adhb, "PDRB ADHB", galat), adhk = wajibAngka(v.adhk, "PDRB ADHK", galat), lpe = wajibAngka(v.lpe, "Pertumbuhan y-on-y", galat);
        if (galat.length) return;
        var s = D.pdrbTriwulan;
        if (s.label.indexOf(lbl) >= 0) { var i = s.label.indexOf(lbl); s.adhb[i] = adhb; s.adhk[i] = adhk; s.lpe[i] = lpe; }
        else dorong(s, ["adhb", "adhk", "lpe"], lbl, { adhb: adhb, adhk: adhk, lpe: lpe }, 5);
        s.sub = "Perbandingan lima triwulan terakhir, " + s.label[0] + " sampai " + last(s.label);
        var twT = "TW " + ROMAWI[t.q - 1] + "-" + t.y, prevT = t.q === 1 ? "TW IV-" + (t.y - 1) : "TW " + ROMAWI[t.q - 2] + "-" + t.y, lalu = "TW " + ROMAWI[t.q - 1] + "-" + (t.y - 1);
        var qtq = angka(v.qtq);
        D.sorotan = D.sorotan || {}; D.sorotan.ekonomi = D.sorotan.ekonomi || [{}, {}, {}];
        D.sorotan.ekonomi[0] = { judul: "Pertumbuhan Ekonomi Triwulan " + ROMAWI[t.q - 1] + "-" + t.y + " (y-on-y)", nilai: fmt(lpe, 2) + "%", gaya: lpe < 0 ? "amber" : "",
          ket: "Tumbuh " + fmt(lpe, 2) + "% dibanding " + lalu + (isNaN(qtq) ? "." : (qtq >= 0 ? ", dan tumbuh " : ", namun terkontraksi ") + fmt(Math.abs(qtq), 2) + "% dibanding " + prevT + " (q-to-q).") };
        if (v.sektor) D.sorotan.ekonomi[1] = { judul: "Sektor tumbuh tercepat, " + twT, nilai: isNaN(angka(v.sektorPct)) ? "" : fmt(angka(v.sektorPct), 2) + "%", gaya: "", ket: "Sektor " + v.sektor.replace(/^sektor\s+/i, "") + " — " + ((D.sorotan.ekonomi[1] && D.sorotan.ekonomi[1].ket || "").split(" — ")[1] || "penyumbang pertumbuhan tercepat pada triwulan ini.") };
        if (!isNaN(angka(v.kontribusi))) D.sorotan.ekonomi[2] = { judul: "Kontribusi terhadap PDRB Kaltim", nilai: fmt(angka(v.kontribusi), 2) + "%", gaya: "", ket: "PDRB ADHB Kukar " + twT + " sebesar Rp" + fmt(adhb, 0) + " miliar dari total 10 kabupaten/kota di Kaltim." };
        return twT;
      },
      draf: function () { return []; }
    },

    pdrbTahun: {
      isi: function () {
        var s = D.pdrbTahun, y = tahunDari(last(s.label)); var k = ind("pdrb-kapita");
        return '<div class="pb-kisi">' +
          in_("label", "Tahun baru", last(s.label), { awal: (isNaN(y) ? "" : (y + 1) + "*"), ket: "Tanda * = angka sementara, ** = sangat sementara (ikuti booklet)." }) +
          in_("adhb", "PDRB ADHB (miliar Rp)", fmt(last(s.adhb), 2), { angka: 1 }) +
          in_("adhk", "PDRB ADHK (miliar Rp)", fmt(last(s.adhk), 2), { angka: 1 }) +
          in_("lpe", "Pertumbuhan ekonomi / LPE (%)", fmt(last(s.lpe), 2), { angka: 1 }) +
          in_("kapita", "PDRB per kapita (juta Rp)", k ? fmt(k.value, 2) : null, { angka: 1 }) +
          "</div>";
      },
      terapkan: function (v, galat) {
        var lbl = v.label.trim(), y = tahunDari(lbl); if (isNaN(y)) galat.push("Tahun baru harus memuat tahun, mis. 2026*.");
        var adhb = wajibAngka(v.adhb, "PDRB ADHB", galat), adhk = wajibAngka(v.adhk, "PDRB ADHK", galat), lpe = wajibAngka(v.lpe, "LPE", galat);
        if (galat.length) return;
        var s = D.pdrbTahun, lpeLama = last(s.lpe), yLama = tahunDari(last(s.label));
        var i = s.label.map(tahunDari).indexOf(y);
        if (i >= 0) { s.label[i] = lbl; s.adhb[i] = adhb; s.adhk[i] = adhk; s.lpe[i] = lpe; lpeLama = i > 0 ? s.lpe[i - 1] : NaN; yLama = i > 0 ? tahunDari(s.label[i - 1]) : NaN; }
        else dorong(s, ["adhb", "adhk", "lpe"], lbl, { adhb: adhb, adhk: adhk, lpe: lpe }, 5);
        s.sub = "Perkembangan tahunan " + tahunDari(s.label[0]) + "–" + y + ". *angka sementara  **angka sangat sementara";
        setInd("pdrb-adhb", adhb, "PDRB ADHB · Tahun " + y);
        setInd("pdrb-adhk", adhk, "PDRB ADHK · Tahun " + y);
        var tl = tagLpe(lpe, lpeLama);
        setInd("lpe", lpe, "LPE · Tahun " + y, tl, "Tumbuh " + fmt(lpe, 2) + "% pada " + y + (isNaN(lpeLama) ? "." : (lpe >= lpeLama ? ", menguat dari " : ", melambat dari ") + fmt(lpeLama, 2) + "% (" + yLama + ")."));
        var kap = angka(v.kapita); if (!isNaN(kap)) setInd("pdrb-kapita", kap, "PDRB per kapita · Tahun " + y);
        return String(y);
      },
      draf: function () {
        var s = D.pdrbTahun, n = s.label.length, y = tahunDari(s.label[n - 1]), yl = tahunDari(s.label[n - 2]);
        var kap = ind("pdrb-kapita"), rata = s.lpe.reduce(function (a, b) { return a + b; }, 0) / n;
        return [
          { target: narasiTarget("ekonomi", /harga berlaku|adhb/i), judul: "PDRB Harga Berlaku — Rp" + fmt(s.adhb[n - 1], 2) + " miliar", uraian: "Nilai total barang dan jasa yang dihasilkan Kukar pada " + y + " secara nominal mencapai Rp" + fmt(s.adhb[n - 1], 2) + " miliar, " + arah(s.adhb[n - 2], s.adhb[n - 1], 2).replace(" poin", " miliar") + " dibanding " + yl + ". Skala ekonomi daerah ini masih ditopang sektor-sektor unggulan seperti pertambangan dan energi." },
          { target: narasiTarget("ekonomi", /harga konstan|adhk/i), judul: "PDRB Harga Konstan — Rp" + fmt(s.adhk[n - 1], 2) + " miliar", uraian: "Tanpa pengaruh perubahan harga, nilai riil ekonomi Kukar " + y + " sebesar Rp" + fmt(s.adhk[n - 1], 2) + " miliar — " + arah(s.adhk[n - 2], s.adhk[n - 1], 2).replace(" poin", " miliar") + " dari " + yl + "." },
          { target: narasiTarget("ekonomi", /pertumbuhan ekonomi|lpe/i), judul: "Laju Pertumbuhan Ekonomi — " + fmt(s.lpe[n - 1], 2) + "%", uraian: "Ekonomi Kukar " + (s.lpe[n - 1] < 0 ? "terkontraksi " : "tumbuh ") + fmt(Math.abs(s.lpe[n - 1]), 2) + "% pada " + y + ", " + (s.lpe[n - 1] >= s.lpe[n - 2] ? "menguat" : "melambat") + " dibanding " + fmt(s.lpe[n - 2], 2) + "% pada " + yl + ". Rata-rata " + n + " tahun terakhir " + fmt(rata, 2) + "% per tahun — laju yang moderat, sehingga diversifikasi ekonomi di luar sektor ekstraktif tetap diperlukan." },
          kap ? { target: narasiTarget("ekonomi", /per kapita/i), judul: "PDRB Per Kapita — Rp" + fmt(kap.value, 2) + " juta", uraian: "Rata-rata output ekonomi per penduduk pada " + y + " sebesar Rp" + fmt(kap.value, 2) + " juta per tahun. Angka ini bukan pendapatan per orang: sebagian besar PDRB disumbang sektor ekstraktif yang nilai tambahnya tidak seluruhnya dinikmati penduduk." } : null
        ].filter(Boolean);
      }
    },

    kemiskinan: {
      isi: function () {
        var s = D.kemiskinan, y = tahunDari(last(s.label)); var r = ind("rentan"), g = ind("gini");
        return '<div class="pb-kisi">' +
          in_("tahun", "Tahun data", last(s.label), { awal: isNaN(y) ? "" : String(y + 1) }) +
          in_("p0", "Persentase penduduk miskin P0 (%)", fmt(last(s.p0), 2), { angka: 1 }) +
          in_("p1", "Indeks kedalaman P1", fmt(last(s.p1), 2), { angka: 1 }) +
          in_("p2", "Indeks keparahan P2", fmt(last(s.p2), 2), { angka: 1 }) +
          in_("garis", "Garis kemiskinan (Rp/kapita/bulan)", fmt(last(s.garis), 0), { angka: 1 }) +
          in_("rentan", "Penduduk rentan miskin (%)", r ? fmt(r.value, 2) : null, { angka: 1, ket: "Boleh kosong bila belum dirilis." }) +
          in_("gini", "Rasio Gini", g ? fmt(g.value, 3) : null, { angka: 1, ket: "Boleh kosong bila belum dirilis." }) +
          "</div>";
      },
      terapkan: function (v, galat) {
        var y = tahunDari(v.tahun); if (isNaN(y)) galat.push("Tahun data harus empat angka.");
        var p0 = wajibAngka(v.p0, "P0", galat), p1 = wajibAngka(v.p1, "P1", galat), p2 = wajibAngka(v.p2, "P2", galat), garis = wajibAngka(v.garis, "Garis kemiskinan", galat);
        if (galat.length) return;
        var s = D.kemiskinan, p0Lama = last(s.p0), garisLama = last(s.garis), yLama = tahunDari(last(s.label));
        var i = s.label.map(tahunDari).indexOf(y);
        if (i >= 0) { s.p0[i] = p0; s.p1[i] = p1; s.p2[i] = p2; s.garis[i] = garis; p0Lama = i > 0 ? s.p0[i - 1] : NaN; garisLama = i > 0 ? s.garis[i - 1] : NaN; yLama = i > 0 ? tahunDari(s.label[i - 1]) : NaN; }
        else dorong(s, ["p0", "p1", "p2", "garis"], String(y), { p0: p0, p1: p1, p2: p2, garis: garis }, 5);
        s.judul = "P0, P1, dan P2 Kemiskinan " + tahunDari(s.label[0]) + "–" + y; s.judulGaris = "Perkembangan Garis Kemiskinan " + tahunDari(s.label[0]) + "–" + y;
        var dari = Math.floor(p0), sampai = Math.ceil(p0);
        setInd("p0", p0, "P0 · Tahun " + y, tagP0(p0, p0Lama), (dari === sampai ? dari : dari + " sampai " + sampai) + " dari 100 penduduk masih mengalami kemiskinan pada tahun " + y + ".");
        var rentan = angka(v.rentan); if (!isNaN(rentan)) setInd("rentan", rentan, "Rentan miskin · " + y);
        var gini = angka(v.gini); if (!isNaN(gini)) setInd("gini", gini, "Gini · " + y, tagGini(gini), (gini < 0.3 ? "Di bawah 0,3 — " : gini <= 0.5 ? "Antara 0,3 dan 0,5 — " : "Di atas 0,5 — ") + "ketimpangan pengeluaran antarpenduduk tergolong " + tagGini(gini)[0].replace("Ketimpangan ", "") + ".");
        D.sorotan = D.sorotan || {}; D.sorotan.kemiskinan = [
          { judul: "Penduduk miskin " + y, nilai: (dari === sampai ? dari : dari + "–" + sampai) + " dari 100", gaya: "amber", ket: "Sekitar " + (dari === sampai ? dari : dari + " sampai " + sampai) + " dari 100 penduduk masih mengalami kemiskinan pada tahun " + y + "." },
          { judul: "Garis kemiskinan " + y, nilai: "Rp" + fmt(garis, 0), gaya: "", ket: (isNaN(garisLama) ? "" : (garis >= garisLama ? "Naik Rp" : "Turun Rp") + fmt(Math.abs(garis - garisLama), 0) + " dibanding " + yLama + ". ") + "Penduduk berkategori miskin bila pengeluaran per kapita per bulan di bawah angka ini." },
          isNaN(rentan) ? (D.sorotan.kemiskinan && D.sorotan.kemiskinan[2]) || { judul: "Penduduk rentan miskin", nilai: "", gaya: "amber", ket: "" } : { judul: "Penduduk rentan miskin", nilai: fmt(rentan, 2) + "%", gaya: "amber", ket: "Kelompok yang berisiko jatuh ke bawah garis kemiskinan bila terjadi inflasi atau guncangan ekonomi." }
        ];
        return String(y);
      },
      draf: function () {
        var s = D.kemiskinan, n = s.label.length, y = tahunDari(s.label[n - 1]), yl = tahunDari(s.label[n - 2]);
        var minY = s.label[s.p0.indexOf(Math.min.apply(null, s.p0))];
        var g = ind("gini"), r = ind("rentan");
        var p0Turun = s.p0[n - 1] <= s.p0[n - 2], p1Naik = s.p1[n - 1] > s.p1[n - 2], p2Naik = s.p2[n - 1] > s.p2[n - 2];
        var kedalaman = (p1Naik && p2Naik) ? "namun indeks kedalaman (P1) " + fmt(s.p1[n - 1], 2) + " dan keparahan (P2) " + fmt(s.p2[n - 1], 2) + " justru naik — sinyal bahwa penduduk yang masih miskin tertinggal makin jauh dari garis kemiskinan."
          : (!p1Naik && !p2Naik) ? "diikuti turunnya indeks kedalaman (P1) menjadi " + fmt(s.p1[n - 1], 2) + " dan keparahan (P2) menjadi " + fmt(s.p2[n - 1], 2) + " — jarak pengeluaran penduduk miskin terhadap garis kemiskinan ikut menyempit."
          : "dengan indeks kedalaman (P1) " + fmt(s.p1[n - 1], 2) + " dan keparahan (P2) " + fmt(s.p2[n - 1], 2) + ".";
        return [
          { target: "teks.pengantar.kemiskinan", judul: "", uraian: "Persentase penduduk miskin " + (p0Turun ? "turun" : "naik") + " menjadi **" + fmt(s.p0[n - 1], 2) + "%** pada " + y + " dari " + fmt(s.p0[n - 2], 2) + "% pada " + yl + (tahunDari(minY) === y ? " (terendah dalam " + n + " tahun terakhir)" : "") + ", " + kedalaman + " Garis kemiskinan Rp" + fmt(s.garis[n - 1], 0) + " per kapita per bulan" + (r ? "; penduduk rentan miskin " + fmt(r.value, 2) + "% perlu dijaga agar tidak jatuh miskin saat ada guncangan." : ".") },
          g ? { target: narasiTarget("pemerataan", /gini/i), judul: "Koefisien Gini — " + fmt(g.value, 3), uraian: "Angka " + (g.value < 0.3 ? "di bawah 0,3" : g.value <= 0.5 ? "antara 0,3 dan 0,5" : "di atas 0,5") + " menunjukkan bahwa ketimpangan pengeluaran antarpenduduk di Kukar **tergolong " + tagGini(g.value)[0].replace("Ketimpangan ", "") + "**. Semakin mendekati 0, hasil pertumbuhan ekonomi semakin merata dinikmati masyarakat." } : null
        ].filter(Boolean);
      }
    },

    ipm: {
      isi: function () {
        var s = D.ipm, y = tahunDari(last(s.label)); var k = s.komponen || []; var g = ind("ikg");
        return '<div class="pb-kisi">' +
          in_("tahun", "Tahun data", last(s.label), { awal: isNaN(y) ? "" : String(y + 1) }) +
          in_("ipm", "IPM", fmt(last(s.nilai), 2), { angka: 1 }) +
          in_("uhh", "Umur Harapan Hidup (tahun)", k[0] && k[0].nilai, { angka: 1 }) +
          in_("hls", "Harapan Lama Sekolah (tahun)", k[1] && k[1].nilai, { angka: 1 }) +
          in_("rls", "Rata-rata Lama Sekolah (tahun)", k[2] && k[2].nilai, { angka: 1 }) +
          in_("ppp", "Pengeluaran riil per kapita (ribu Rp/tahun)", k[3] && k[3].nilai, { angka: 1 }) +
          in_("ikg", "Indeks Ketimpangan Gender", g ? fmt(g.value, 3) : null, { angka: 1, ket: "Boleh kosong." }) +
          "</div>";
      },
      terapkan: function (v, galat) {
        var y = tahunDari(v.tahun); if (isNaN(y)) galat.push("Tahun data harus empat angka.");
        var ipm = wajibAngka(v.ipm, "IPM", galat), uhh = wajibAngka(v.uhh, "UHH", galat), hls = wajibAngka(v.hls, "HLS", galat), rls = wajibAngka(v.rls, "RLS", galat), ppp = wajibAngka(v.ppp, "Pengeluaran per kapita", galat);
        if (galat.length) return;
        var s = D.ipm, lama = { ipm: last(s.nilai), uhh: ind("uhh") && ind("uhh").value, hls: ind("hls") && ind("hls").value, rls: ind("rls") && ind("rls").value, ppp: ind("ppp") && ind("ppp").value };
        var i = s.label.map(tahunDari).indexOf(y);
        lama = dasarTahun("ipm", y, i >= 0, lama, s.komponen);
        if (i >= 0) { s.nilai[i] = ipm; lama.ipm = i > 0 ? s.nilai[i - 1] : NaN; } else dorong(s, ["nilai"], String(y), { nilai: ipm }, 5);
        s.judul = "Perkembangan IPM " + tahunDari(s.label[0]) + "–" + y;
        var dUhh = tagDelta(uhh, +lama.uhh, 2, "tahun"), dHls = tagDelta(hls, +lama.hls, 2, "tahun"), dRls = tagDelta(rls, +lama.rls, 2, "tahun"), dPpp = tagDelta(ppp, +lama.ppp, 0, "ribu");
        s.komponen = [
          { nama: "Umur Harapan Hidup saat Lahir", nilai: fmt(uhh, 2), satuan: "tahun", delta: dUhh[0] },
          { nama: "Harapan Lama Sekolah", nilai: fmt(hls, 2), satuan: "tahun", delta: dHls[0] },
          { nama: "Rata-Rata Lama Sekolah", nilai: fmt(rls, 2), satuan: "tahun", delta: dRls[0] },
          { nama: "Pengeluaran Riil per Kapita", nilai: fmt(ppp, 0), satuan: "ribu Rp", delta: dPpp[0] ? dPpp[0].replace(/^([+−])/, "$1Rp") : "" }
        ];
        var naik = s.komponen.filter(function (k) { return /^\+/.test(k.delta); }).length;
        s.sub = naik === 4 ? "Peningkatan tahun " + y + " didorong oleh naiknya seluruh indikator penyusun." : "Pada " + y + ", " + naik + " dari 4 indikator penyusun meningkat.";
        s.subKomponen = "Perubahan dibanding tahun " + (y - 1);
        setInd("ipm", ipm, "IPM · Tahun " + y, tagIpm(ipm), tagIpm(ipm)[0] + ". " + (isNaN(lama.ipm) ? "" : "IPM " + (ipm >= lama.ipm ? "naik " : "turun ") + fmt(Math.abs(ipm - lama.ipm), 2) + " poin dari tahun sebelumnya."));
        setInd("uhh", uhh, "UHH · " + y, dUhh, "Bayi yang lahir " + y + " diperkirakan hidup hingga " + fmt(uhh, 2) + " tahun" + (uhh >= 74 ? " — derajat kesehatan masyarakat sudah sangat baik." : "."));
        setInd("hls", hls, "HLS · " + y, dHls, "Anak usia sekolah diperkirakan menempuh pendidikan hingga " + jenjangHls(hls) + ".");
        setInd("rls", rls, "RLS · " + y, dRls, "Penduduk 25 tahun ke atas rata-rata " + jenjangRls(rls) + ". Selisih dengan HLS " + fmt(hls - rls, 2) + " tahun.");
        setInd("ppp", ppp, "PPP · " + y, dPpp[0] ? [dPpp[0].replace(/^([+−])/, "$1Rp"), dPpp[1]] : null, "Pengeluaran riil ±Rp" + fmt(ppp / 1000, 2) + " juta per orang per tahun — cermin daya beli masyarakat.");
        var ikg = angka(v.ikg); if (!isNaN(ikg)) setInd("ikg", ikg, "IKG · " + y);
        return String(y);
      },
      draf: function () {
        var s = D.ipm, n = s.label.length, y = tahunDari(s.label[n - 1]), yl = tahunDari(s.label[n - 2]);
        var ipm = s.nilai[n - 1], ipmL = s.nilai[n - 2], kat = tagIpm(ipm)[0].replace("Kategori ", "");
        var uhh = ind("uhh"), hls = ind("hls"), rls = ind("rls"), ppp = ind("ppp");
        var naikSemua = (s.komponen || []).length === 4 && s.komponen.every(function (x) { return /^\+/.test(x.delta); });
        var konsisten = s.nilai.every(function (v, i) { return i === 0 || v >= s.nilai[i - 1]; });
        return [
          { target: "teks.pengantar.manusia", judul: "", uraian: "Indeks Pembangunan Manusia Kutai Kartanegara tahun " + y + " mencapai **" + fmt(ipm, 2) + "** — kategori " + kat + (konsisten ? ", dan meningkat konsisten sejak " + tahunDari(s.label[0]) + "." : ", " + arah(ipmL, ipm, 2) + " dibanding " + yl + ".") },
          { target: narasiTarget("manusia", /^ipm\b|indeks pembangunan manusia/i), judul: "IPM — " + fmt(ipm, 2), uraian: "Skor IPM tergolong kategori " + kat + (ipm >= 80 ? " (80 ke atas)" : ipm >= 70 ? " (70–80)" : ipm >= 60 ? " (60–70)" : " (di bawah 60)") + ", " + arah(ipmL, ipm, 2) + " dari " + fmt(ipmL, 2) + " pada " + yl + ". " + (naikSemua ? "Seluruh komponen penyusunnya meningkat, menandakan **pembangunan manusia di Kukar berjalan merata** di bidang kesehatan, pendidikan, dan daya beli." : "Perkembangan komponen penyusunnya belum seragam — lihat kartu komponen IPM.") },
          uhh ? { target: narasiTarget("manusia", /umur harapan hidup|uhh/i), judul: "Umur Harapan Hidup — " + fmt(uhh.value, 2) + " tahun", uraian: "Bayi yang lahir pada " + y + " diperkirakan dapat hidup hingga " + fmt(uhh.value, 2) + " tahun" + (uhh.tag ? " (" + uhh.tag + " dibanding " + yl + ")" : "") + " — cermin derajat kesehatan masyarakat: akses layanan medis, sanitasi, dan gizi." } : null,
          hls ? { target: narasiTarget("manusia", /harapan lama sekolah|hls/i), judul: "Harapan Lama Sekolah — " + fmt(hls.value, 2) + " tahun", uraian: "Anak usia 7 tahun pada " + y + " diharapkan dapat menempuh pendidikan selama " + fmt(hls.value, 2) + " tahun — setara " + jenjangHls(hls.value) + (hls.tag ? " (" + hls.tag + " dibanding " + yl + ")" : "") + "." } : null,
          rls ? { target: narasiTarget("manusia", /rata-rata lama sekolah|rls/i), judul: "Rata-Rata Lama Sekolah — " + fmt(rls.value, 2) + " tahun", uraian: "Penduduk usia 25 tahun ke atas rata-rata bersekolah " + fmt(rls.value, 2) + " tahun — setara " + jenjangRls(rls.value) + (rls.tag ? " (" + rls.tag + ")" : "") + "." + (hls ? " Selisih " + fmt(hls.value - rls.value, 2) + " tahun dengan HLS menunjukkan generasi muda bersekolah lebih lama daripada generasi sebelumnya." : "") } : null,
          ppp ? { target: narasiTarget("manusia", /pengeluaran/i), judul: "Pengeluaran Per Kapita — Rp" + fmt(ppp.value, 0) + " ribu", uraian: "Pengeluaran riil per kapita yang disesuaikan mencapai sekitar Rp" + fmt(ppp.value / 1000, 2) + " juta per tahun" + (ppp.tag ? " (" + ppp.tag + " dibanding " + yl + ")" : "") + " — **menggambarkan daya beli dan standar hidup** masyarakat." } : null
        ].filter(Boolean);
      }
    },

    naker: {
      isi: function () {
        var t = ind("tpt"), k = ind("tpak"); var y = t ? tahunDari(t.abbr) : NaN;
        return '<div class="pb-kisi">' +
          in_("tahun", "Tahun data (Agustus)", isNaN(y) ? null : String(y), { awal: String(hariIni().getUTCFullYear()) }) +
          in_("tpt", "Tingkat Pengangguran Terbuka (%)", t ? fmt(t.value, 2) : null, { angka: 1 }) +
          in_("tpak", "Tingkat Partisipasi Angkatan Kerja (%)", k ? fmt(k.value, 2) : null, { angka: 1 }) +
          "</div>";
      },
      terapkan: function (v, galat) {
        var y = tahunDari(v.tahun); if (isNaN(y)) galat.push("Tahun data harus empat angka.");
        var tpt = wajibAngka(v.tpt, "TPT", galat), tpak = wajibAngka(v.tpak, "TPAK", galat); if (galat.length) return;
        var tLama = +dasarTahun("naker", y, !!ind("tpt") && tahunDari(ind("tpt").abbr) === y, { tpt: ind("tpt") ? +ind("tpt").value : NaN }).tpt;
        setInd("tpt", tpt, "TPT · Agustus " + y, tagTpt(tpt), (tpt < 5 ? "Relatif rendah dan terkendali" : tpt <= 7 ? "Tergolong sedang" : "Tergolong tinggi") + "; sekitar " + Math.round(tpt) + " dari 100 angkatan kerja belum terserap pasar kerja" + (isNaN(tLama) ? "." : " (" + arah(tLama, tpt, 2) + " dari tahun sebelumnya)."));
        setInd("tpak", tpak, "TPAK · Agustus " + y, tagTpak(tpak), (tpak >= 60 ? "Lebih dari separuh" : "Kurang dari separuh") + " penduduk usia kerja aktif di pasar kerja — " + (tpak >= 65 ? "produktivitas cukup baik." : "masih ada ruang peningkatan partisipasi."));
        return String(y);
      },
      draf: function () {
        var t = ind("tpt"), k = ind("tpak"); if (!t) return [];
        var periode = /\d{4}/.test(t.abbr) ? " (" + t.abbr.replace(/^TPT\s*·\s*/, "") + ")" : "";
        return [{ target: catatanTarget(/ketenagakerjaan|tpak|tpt/i), judul: "Ketenagakerjaan",
          uraian: (k ? "TPAK **" + fmt(k.value, 2) + "%** menunjukkan " + (k.value >= 50 ? "lebih dari separuh" : "kurang dari separuh") + " penduduk usia kerja berpartisipasi aktif di pasar kerja; sisanya **" + fmt(100 - k.value, 2) + "%** bukan angkatan kerja (bersekolah, mengurus rumah tangga, atau lainnya). " : "") +
            "TPT **" + fmt(t.value, 2) + "%**" + periode + " tergolong " + (t.value < 5 ? "relatif rendah dan terkendali" : t.value <= 7 ? "sedang" : "tinggi") + " — dari 100 angkatan kerja, sekitar " + Math.round(t.value) + " orang belum terserap pasar kerja." }];
      }
    },

    penduduk: {
      isi: function () {
        var p = ind("penduduk"), l = ind("lpp"); var y = p ? tahunDari(p.abbr) : NaN; var ds = D.demografiStat || [], g = D.generasi || [];
        var lp = (D.pembaruan && D.pembaruan.pendudukLP) || {};
        var th = isNaN(y) ? hariIni().getUTCFullYear() : y + 1;
        return '<div class="pb-kisi">' +
          in_("tahun", "Tahun proyeksi", isNaN(y) ? null : String(y), { awal: String(th) }) +
          in_("penduduk", "Jumlah penduduk (jiwa)", p ? fmt(p.value, 0) : null, { angka: 1 }) +
          in_("laki", "Laki-laki (jiwa)", lp.laki ? fmt(lp.laki, 0) : null, { angka: 1, ket: "Boleh kosong." }) +
          in_("perempuan", "Perempuan (jiwa)", lp.perempuan ? fmt(lp.perempuan, 0) : null, { angka: 1, ket: "Boleh kosong." }) +
          in_("lpp", "Laju pertumbuhan penduduk (%/tahun)", l ? fmt(l.value, 2) : null, { angka: 1 }) +
          ds.map(function (d, i) { return in_("ds" + i, d.label, d.value, { ph: "mis. 70,96%", ket: "Tulis apa adanya, boleh dengan %." }); }).join("") +
          g.map(function (x, i) { return in_("g" + i, "Komposisi " + x.nama + " (%)", fmt(x.nilai, 1), { angka: 1 }); }).join("") +
          "</div>";
      },
      terapkan: function (v, galat) {
        var y = tahunDari(v.tahun); if (isNaN(y)) galat.push("Tahun proyeksi harus empat angka.");
        var pend = wajibAngka(v.penduduk, "Jumlah penduduk", galat), lpp = wajibAngka(v.lpp, "LPP", galat);
        var laki = angka(v.laki), per = angka(v.perempuan);
        if (!isNaN(laki) && !isNaN(per) && Math.abs(laki + per - pend) > Math.max(1000, pend * 0.01)) galat.push("Laki-laki + perempuan (" + fmt(laki + per, 0) + ") tidak sama dengan jumlah penduduk (" + fmt(pend, 0) + ").");
        var tot = 0; (D.generasi || []).forEach(function (g, i) { var n = angka(v["g" + i]); tot += isNaN(n) ? g.nilai : n; });
        if (D.generasi && D.generasi.length && Math.abs(tot - 100) > 1.5) galat.push("Komposisi generasi berjumlah " + fmt(tot, 1) + "% — seharusnya sekitar 100%.");
        if (galat.length) return;
        setInd("penduduk", pend, "Proyeksi penduduk pertengahan tahun " + y);
        setInd("lpp", lpp, "LPP · " + y, lpp < 1 ? ["Rendah", ""] : lpp <= 2 ? ["Moderat", ""] : ["Tinggi", "warn"]);
        (D.demografiStat || []).forEach(function (d, i) { if (v["ds" + i]) d.value = v["ds" + i]; });
        (D.generasi || []).forEach(function (g, i) { var n = angka(v["g" + i]); if (!isNaN(n)) g.nilai = n; });
        D.pembaruan = D.pembaruan || {}; D.pembaruan.pendudukLP = (!isNaN(laki) && !isNaN(per)) ? { laki: laki, perempuan: per, tahun: y } : D.pembaruan.pendudukLP;
        return String(y);
      },
      draf: function () {
        var p = ind("penduduk"), l = ind("lpp"); if (!p) return [];
        var y = tahunDari(p.abbr), lp = D.pembaruan && D.pembaruan.pendudukLP && D.pembaruan.pendudukLP.tahun === y ? D.pembaruan.pendudukLP : null;
        var ds = D.demografiStat || [], produktif = ds.filter(function (d) { return /produktif/i.test(d.label); })[0], lansia = ds.filter(function (d) { return /lansia/i.test(d.label); })[0];
        return [{ target: catatanTarget(/penduduk/i), judul: "Total Penduduk Kutai Kartanegara" + (isNaN(y) ? "" : " " + y),
          uraian: "**" + fmt(p.value / 1000, 2) + " ribu jiwa**" + (lp ? " (" + fmt(lp.laki / 1000, 2) + " ribu laki-laki dan " + fmt(lp.perempuan / 1000, 2) + " ribu perempuan)" : "") +
            (l ? ", bertambah sekitar " + fmt(l.value, 2) + "% per tahun" : "") + ". " +
            (produktif ? "Penduduk usia produktif " + produktif.value + (lansia ? " dan lansia " + lansia.value : "") + " — bonus demografi yang menjadi modal pembangunan bila lapangan kerja dan kualitas SDM terjaga." : "Jumlah populasi tergolong besar untuk ukuran kabupaten di Kalimantan Timur — modal sekaligus tantangan pembangunan.") }];
      }
    },

    periode: {
      isi: function () {
        var k = Object.keys(D.periode || {}), p = k.length ? D.periode[k[k.length - 1]] : {}; var m = String(p.nama || "").match(/Triwulan\s+(I{1,3}|IV)\s+(20\d\d)/i);
        var nq = m ? (ROMAWI.indexOf(m[1].toUpperCase()) + 1) % 4 + 1 : 1, ny = m ? (m[1].toUpperCase() === "IV" ? +m[2] + 1 : +m[2]) : hariIni().getUTCFullYear();
        return '<div class="pb-kisi">' +
          in_("nama", "Nama periode", p.nama, { awal: "Triwulan " + ROMAWI[nq - 1] + " " + ny }) +
          in_("volume", "Volume booklet", p.volume, { awal: "Volume " + nq + ", " + ny }) +
          in_("terbit", "Bulan terbit", p.terbit, { awal: BULAN[hariIni().getUTCMonth()] + " " + hariIni().getUTCFullYear() }) +
          in_("catatan", "Catatan periode (opsional)", null, { area: 1, ph: "mis. Booklet Triwulan III menambahkan angka PDRB TW III-2026." }) +
          "</div>";
      },
      terapkan: function (v, galat) {
        if (!v.nama) galat.push("Nama periode wajib diisi."); if (galat.length) return;
        var k = Object.keys(D.periode || {}); var kode = "tw" + (k.length + 1); while (D.periode[kode]) kode += "x";
        D.periode[kode] = { kode: kode, nama: v.nama, volume: v.volume, terbit: v.terbit, catatan: v.catatan || "" };
        while (Object.keys(D.periode).length > 3) delete D.periode[Object.keys(D.periode)[0]];
        D.sumber = D.sumber || []; var sb = "Booklet Indikator Strategis Kabupaten Kutai Kartanegara, " + v.nama + (v.volume ? " (" + v.volume.replace(/,.*$/, "") + ")" : "");
        if (!D.sumber.some(function (s) { return s[0] === sb; })) D.sumber.unshift([sb, "BPS Kabupaten Kutai Kartanegara"]);
        if (D.teks && D.teks.hero && D.teks.hero.lede) D.teks.hero.lede = D.teks.hero.lede.replace(/disarikan dari Booklet Indikator Strategis[^.]*\./, "disarikan dari Booklet Indikator Strategis " + v.nama + ".");
        if (D.teks && D.teks.pengantar && D.teks.pengantar.rekomendasi) D.teks.pengantar.rekomendasi = D.teks.pengantar.rekomendasi.replace(/Booklet Indikator Strategis\s+Triwulan\s+(I{1,3}|IV)\s+20\d\d/i, "Booklet Indikator Strategis " + v.nama);
        return v.nama;
      },
      draf: function () { return []; }
    },

    narasi: {
      isi: function () {
        var out = '<p class="pb-ket">Draf di bawah disusun dari angka yang sekarang tersimpan. Pilih yang mau dipakai; setiap draf menggantikan satu butir narasi, dan masih bisa disunting di penyunting lengkap.</p>';
        var semua = [].concat(FORM.pdrbTahun.draf(), FORM.kemiskinan.draf(), FORM.ipm.draf(), FORM.naker.draf(), FORM.penduduk.draf());
        return out + gambarDraf(semua);
      },
      terapkan: function (v, galat, w) { pakaiDraf(w); return "ditinjau"; },
      draf: function () { return []; }
    }
  };

  /* -------------------------------------------------------- draf narasi */
  /* Sasaran draf dicari dari judul butir yang ada (bukan nomor urut), supaya
     tidak pernah menimpa butir lain; bila belum ada, ditambahkan di akhir. */
  function narasiTarget(bagian, re) {
    D.narasi = D.narasi || {}; var arr = D.narasi[bagian] = Array.isArray(D.narasi[bagian]) ? D.narasi[bagian] : [];
    for (var i = 0; i < arr.length; i++) if (re.test(String(arr[i] && arr[i][0] || ""))) return "narasi." + bagian + "." + i;
    return "narasi." + bagian + "." + arr.length;
  }
  function catatanTarget(re) {
    D.teks = D.teks || {}; var arr = D.teks.catatanKependudukan = Array.isArray(D.teks.catatanKependudukan) ? D.teks.catatanKependudukan : [];
    for (var i = 0; i < arr.length; i++) if (re.test(String(arr[i] && arr[i].judul || ""))) return "teks.catatanKependudukan." + i;
    return "teks.catatanKependudukan." + arr.length;
  }
  function gambarDraf(daftar) {
    if (!daftar.length) return '<div class="empty" style="padding:10px">Belum ada draf untuk blok ini.</div>';
    return '<div class="pb-draf">' + daftar.map(function (d, i) {
      var lama = ambilNarasi(d.target);
      return '<div class="pb-draf__b" data-target="' + esc(d.target) + '"><label class="pb-draf__c"><input type="checkbox" data-pakai checked> <b>Pakai draf ini</b> <span class="pb-draf__t">' + esc(d.target) + '</span></label>' +
        (lama ? '<div class="pb-draf__lama"><span>Sekarang:</span> ' + esc(lama) + '</div>' : "") +
        (d.judul ? '<input type="text" class="pb-in" data-judul value="' + esc(d.judul) + '">' : "") +
        '<textarea class="pb-in" data-uraian rows="3">' + esc(d.uraian) + '</textarea></div>';
    }).join("") + "</div>";
  }
  function ambilNarasi(target) {
    var j = target.split("."), o = D; for (var i = 0; i < j.length; i++) { if (o == null) return ""; o = o[j[i]]; }
    if (Array.isArray(o)) return o.join(" — ");
    if (o && typeof o === "object") return (o.judul ? o.judul + " — " : "") + (o.isi || "");
    return o == null ? "" : String(o);
  }
  /* Tiga bentuk sasaran: butir narasi [judul, isi]; catatan {judul, isi, warna}; teks biasa. */
  function pakaiDraf(w) {
    qa(".pb-draf__b", w).forEach(function (b) {
      if (!PST.q("[data-pakai]", b).checked) return;
      var j = b.dataset.target.split("."), o = D; for (var i = 0; i < j.length - 1; i++) { if (o[j[i]] == null) o[j[i]] = isNaN(+j[i + 1]) ? {} : []; o = o[j[i]]; }
      var k = j[j.length - 1], jd = PST.q("[data-judul]", b), ur = PST.q("[data-uraian]", b);
      var lama = o[k];
      if (/catatanKependudukan/.test(b.dataset.target)) o[k] = { judul: jd ? jd.value : (lama && lama.judul) || "", isi: ur.value, warna: (lama && lama.warna) || "" };
      else if (Array.isArray(o)) o[k] = [jd ? jd.value : (Array.isArray(lama) ? lama[0] : ""), ur.value];
      else o[k] = ur.value;
    });
  }

  /* ------------------------------------------------------------- tampilan */
  function gambarPapan() {
    var w = el("pbPapan"); if (!w) return;
    if (!D) { w.innerHTML = '<div class="empty" style="padding:12px">Memuat isi situs…</div>'; return; }
    var basi = daftarBasi();
    var versi = INFO && INFO.sumber === "berkas" ? " Isi yang tayang berasal dari berkas data.js di GitHub (terbit " + esc(PST.tgl(INFO.diubah_pada, true)) + "), lebih baru daripada versi server " + esc(INFO.versi) + " — terbitkan dari blok mana pun untuk menyamakan server."
      : INFO && INFO.versi ? " Isi yang tayang: versi " + esc(INFO.versi) + (INFO.diubah_pada ? ", terbit " + esc(PST.tgl(INFO.diubah_pada, true)) : "") + "." : " Belum ada isi tersimpan di server — situs memakai berkas awalnya.";
    var kepala = basi.length
      ? '<div class="msg msg--warn" style="margin:0 0 10px"><b>' + basi.length + ' blok data sudah lewat jadwal rilis BPS:</b> ' + esc(basi.map(function (b) { return b.nama; }).join(", ")) + '. Pilih bloknya di bawah untuk memperbarui.' + versi + '</div>'
      : '<div class="msg msg--ok" style="margin:0 0 10px">Semua blok masih sesuai jadwal rilis BPS.' + versi + '</div>';
    w.innerHTML = kepala + '<div class="pb-grid">' + BLOK.map(function (b) {
      var s = statusBlok(b), jejak = D.pembaruan && D.pembaruan[b.id];
      return '<button type="button" class="pb-blok' + (s.basi ? " pb-blok--basi" : "") + (BLOK_AKTIF === b.id ? " pb-blok--aktif" : "") + '" data-blok="' + b.id + '">' +
        '<span class="pb-blok__s' + (s.harap ? "" : " pb-blok__s--netral") + '">' + (s.basi ? "⚠ Perlu diperbarui" : s.harap ? "✓ Sesuai jadwal" : "Kapan saja") + '</span>' +
        '<b>' + esc(b.nama) + '</b>' +
        '<span class="pb-blok__k">Data: ' + esc(s.kini ? s.kini.teks : "–") + (s.basi ? ' → seharusnya ' + esc(s.harap.teks) : "") + '</span>' +
        (jejak ? '<span class="pb-blok__j">Diperbarui ' + esc(PST.tgl(jejak.pada)) + (jejak.oleh ? " · " + esc(jejak.oleh) : "") + '</span>' : "") +
        '</button>';
    }).join("") + "</div>";
    qa("[data-blok]", w).forEach(function (btn) { btn.onclick = function () { bukaBlok(btn.dataset.blok); }; });
  }

  function editor() { var A = window.INDIKATOR_ADMIN; return A && A.kerja && A.kerja() ? A : null; }

  function bukaBlok(id) {
    /* mulai dari isi kerja penyunting lengkap (termasuk suntingan yang belum disimpan) supaya tidak ada yang terbuang saat terbit */
    var A = editor(); if (A) { D = JSON.parse(JSON.stringify(A.kerja())); INFO = A.info() || INFO; }
    if (!D) { PST.pesan("pbPesan", "warn", "Isi situs belum termuat. Tunggu sebentar lalu coba lagi."); return; }
    BLOK_AKTIF = id; gambarPapan();
    var b = BLOK.filter(function (x) { return x.id === id; })[0], w = el("pbWizard"); if (!b || !w) return;
    var s = statusBlok(b), f = FORM[id];
    w.hidden = false;
    w.innerHTML = '<div class="pb-w__kepala"><div><div class="card__title" style="margin-bottom:4px">Perbarui</div><h3>' + esc(b.nama) + '</h3><p class="pb-ket">' + esc(b.ket) + ' ' + esc(b.rilis) + '</p>' +
      '<p class="pb-ket"><b>Data sekarang:</b> ' + esc(s.kini ? s.kini.teks : "–") + (s.harap ? ' · <b>Seharusnya sudah tersedia:</b> ' + esc(s.harap.teks) : "") +
      (id !== "narasi" && id !== "periode" ? ' · Tulis angka seperti di booklet: <b>56.120,50</b> (titik ribuan, koma desimal); angka lama tampil di samping tiap kotak.' : "") + '</p>' +
      (/^(kemiskinan|ipm|naker|penduduk|pdrbTahun)$/.test(id) ? '<p class="pb-ket">Angka 10 kabupaten/kota pada kartogram dan bagian “Bandingkan” tidak diubah di sini — perbarui lewat penyunting lengkap → <b>Kabupaten/kota Kaltim</b> bila angka semua kabupaten/kota sudah tersedia.</p>' : "") +
      (A && A.kotor() ? '<p class="pb-ket" style="color:var(--s-mohon)">' + (INFO && INFO.versi ? "Ada suntingan yang belum disimpan di penyunting lengkap — ikut diterbitkan bersama blok ini." : "Isi ini berasal dari berkas awal situs dan belum pernah diterbitkan dari Ruang Pegawai — seluruh isi ikut terbit bersama blok ini.") + '</p>' : "") + '</div>' +
      '<button type="button" class="btn btn--ghost btn--sm" id="pbTutup">Tutup</button></div>' +
      '<div class="pb-w__isi">' + f.isi() + '</div>' +
      (id !== "narasi" ? '<div class="pb-w__draf" id="pbDrafWadah" hidden></div>' : "") +
      '<div id="pbMsg"></div>' +
      '<div class="pb-w__aksi">' +
        (id !== "narasi" ? '<button type="button" class="btn btn--ghost btn--sm" id="pbCekDraf">1 · Terapkan angka &amp; lihat draf narasi</button>' : "") +
        '<button type="button" class="btn btn--sm" id="pbTerbit">' + (id === "narasi" ? "Pakai draf terpilih &amp; terbitkan" : "2 · Simpan &amp; terbitkan") + '</button>' +
        '<span class="pb-ket" style="margin-left:auto">Terbit = situs publik langsung berubah. Versi sebelumnya tetap bisa dipulihkan dari Riwayat versi.</span>' +
      '</div>';
    el("pbTutup").onclick = function () { w.hidden = true; BLOK_AKTIF = null; gambarPapan(); };
    var diterapkan = false, SALIN = null;
    var terapkanAngka = function () {
      var galat = [], v = baca(PST.q(".pb-w__isi", w));
      SALIN = JSON.parse(JSON.stringify(D));                           /* supaya bisa diulang tanpa menumpuk */
      var periode = f.terapkan(v, galat, PST.q(".pb-w__isi", w));
      if (galat.length) { D = SALIN; PST.pesan("pbMsg", "err", "Belum bisa diterapkan:\n• " + galat.join("\n• ")); return null; }
      return periode;
    };
    var cek = el("pbCekDraf");
    if (cek) cek.onclick = function () {
      if (diterapkan) { D = SALIN; }                                     /* ulang dari salinan bersih */
      var periode = terapkanAngka(); if (periode == null) return;
      diterapkan = true;
      var daftar = f.draf(); var dw = el("pbDrafWadah"); dw.hidden = false;
      dw.innerHTML = '<div class="card__title" style="margin-bottom:6px">Draf narasi dari angka baru</div>' + (daftar.length ? '<p class="pb-ket">Kalimat di bawah disusun otomatis dari angka yang baru saja Anda isi — arah kata (naik/turun, menguat/melambat) mengikuti angkanya. Hilangkan centang bila narasi lama mau dipertahankan.</p>' + gambarDraf(daftar) : '<div class="empty" style="padding:10px">Blok ini tidak punya narasi otomatis; teks lain tetap seperti semula.</div>');
      PST.pesan("pbMsg", "ok", "Angka diterapkan untuk periode " + periode + ". Periksa drafnya, lalu tekan Simpan & terbitkan.");
    };
    el("pbTerbit").onclick = function () {
      var periode;
      if (id === "narasi") { periode = f.terapkan(null, [], PST.q(".pb-w__isi", w)); }
      else {
        if (!diterapkan) { periode = terapkanAngka(); if (periode == null) return; }
        else { periode = statusBlok(b).kini ? statusBlok(b).kini.teks : ""; var dw = el("pbDrafWadah"); if (dw && !dw.hidden) pakaiDraf(dw); }
      }
      PST.sesi().then(function (ses) {
        D.pembaruan = D.pembaruan || {};
        D.pembaruan[id] = { periode: periode, pada: new Date().toISOString(), oleh: ses && ses.profil ? ses.profil.nama : null };
        var catatan = "Pembaruan: " + b.nama + (periode && periode !== "ditinjau" ? " — " + periode : "");
        el("pbTerbit").disabled = true; PST.pesan("pbMsg", "info", "Menerbitkan…");
        var selesai = function (ok) {
          el("pbTerbit").disabled = false;
          if (ok === false) {
            PST.pesan("pbMsg", "err", "Belum terbit — lihat pesan di penyunting lengkap di bawah.");
            var dt = PST.q(".pb-lengkap"); if (dt) { dt.open = true; } var m = el("indMsg"); if (m) m.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
          }
          w.hidden = true; BLOK_AKTIF = null; gambarPapan();
          PST.pesan("pbPesan", "ok", "Terbit. " + b.nama + " sudah tayang di situs publik (versi " + (INFO && INFO.versi ? INFO.versi : "baru") + "); Angka hari ini di beranda ikut menyesuaikan.");
          el("pbPesan").scrollIntoView({ behavior: "smooth", block: "center" });
        };
        var A = editor();
        if (A) {
          /* jalur biasa: lewat penyunting lengkap (pemeriksaan isi, riwayat versi, status) */
          A.terapkan(function (K) { Object.keys(K).forEach(function (k) { delete K[k]; }); Object.keys(D).forEach(function (k) { K[k] = D[k]; }); }, catatan);
          A.simpan().then(selesai);
        } else {
          /* penyunting lengkap belum termuat: simpan langsung */
          PST.simpanIndikator(D, catatan).then(function (r) { INFO = Object.assign({}, INFO || {}, r); selesai(true); })
            .catch(function (e) { el("pbTerbit").disabled = false; PST.pesan("pbMsg", "err", "Gagal menerbitkan: " + e.message); });
        }
      });
    };
    w.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function segarkan(kerja, info) { D = kerja ? JSON.parse(JSON.stringify(kerja)) : null; INFO = info || INFO; gambarPapan(); gambarSpanduk(); }
  function gambarSpanduk() {
    var s = el("pbSpanduk"); if (!s) return;
    var basi = daftarBasi();
    if (!basi.length) { s.hidden = true; return; }
    s.hidden = false;
    s.innerHTML = '<b>⚠ ' + basi.length + ' blok data Indikator Strategis sudah lewat jadwal rilis BPS:</b> ' + basi.map(function (b) { return esc(b.nama); }).join(", ") + '. <a href="#" id="pbKeIndikator">Perbarui sekarang →</a>';
    el("pbKeIndikator").onclick = function (e) { e.preventDefault(); var t = PST.q('[data-p="pIndikator"]'); if (t) t.click(); setTimeout(function () { var p = el("pbPapan"); if (p) p.scrollIntoView({ behavior: "smooth" }); }, 150); };
  }
  function mulaiDini() {                              /* saat login: muat satu baris untuk spanduk, tanpa membuka tab Indikator */
    if (D) return;
    PST.muatIndikator().then(function (r) {
      return PST.muatIndikatorAwal().catch(function () { return null; }).then(function (A) {
        if (r && r.data && !(A && PST.berkasLebihBaru && PST.berkasLebihBaru(A, r.diubah_pada))) { D = JSON.parse(JSON.stringify(r.data)); INFO = r; }
        else if (A) { D = JSON.parse(JSON.stringify(A)); INFO = r && r.data ? { versi: r.versi, diubah_pada: A.meta.terbit, sumber: "berkas", server: r } : null; }
      });
    }).then(function () { gambarSpanduk(); gambarPapan(); }).catch(function () {});
  }
  PST.sesi().then(function (s) { if (s && s.jenis === "pegawai") mulaiDini(); }).catch(function () {});

  /* Penerapan draf tanpa DOM (dipakai skrip pemutakhiran luring & pengujian). */
  function terapkanDraf(daftar) {
    (daftar || []).forEach(function (d) {
      var j = d.target.split("."), o = D; for (var i = 0; i < j.length - 1; i++) { if (o[j[i]] == null) o[j[i]] = isNaN(+j[i + 1]) ? {} : []; o = o[j[i]]; }
      var k = j[j.length - 1], lama = o[k];
      if (/catatanKependudukan/.test(d.target)) o[k] = { judul: d.judul || (lama && lama.judul) || "", isi: d.uraian, warna: (lama && lama.warna) || "" };
      else if (Array.isArray(o)) o[k] = [d.judul || (Array.isArray(lama) ? lama[0] : ""), d.uraian];
      else o[k] = d.uraian;
    });
  }

  window.PEMBARUAN = { segarkan: segarkan, mulaiDini: mulaiDini, daftarBasi: daftarBasi, BLOK: BLOK,
    /* untuk skrip luring / pengujian: FORM bekerja pada salinan yang dimuat lewat segarkan() */
    FORM: FORM, data: function () { return D; }, terapkanDraf: terapkanDraf, statusBlok: statusBlok };
})();
