/* ============================================================================
   Terbitan & agenda. Beranda menampilkan daftar ini digabung dengan isi Ruang
   Pegawai (judul yang sama tidak diulang), jadi kotak "Terbit baru" tidak kosong
   walaupun Ruang Pegawai belum diisi. Terakhir diperiksa di laman BPS: 31 Des 2026.
   Isi sebenarnya dikelola di Ruang Pegawai → Terbitan & agenda, atau ditarik
   otomatis dari Web API BPS (perbaikan-06). Format sama dengan tabel terbitan.
   jenis: brs | publikasi | infografis | tabel | berita | agenda
   ========================================================================== */
window.TERBITAN_AWAL = [
  { jenis: "publikasi", judul: "Statistik Daerah Kabupaten Kutai Kartanegara 2026",
    ringkas: "Data pilihan tahun 2025 beserta penjelasan singkatnya.",
    tanggal: "2026-12-30", tautan: "https://kukarkab.bps.go.id/id/publication/2026/12/30/0df2e70a06932811b6396135/statistik-daerah-kabupaten-kutai-kartanegara-2026.html" },
  { jenis: "publikasi", judul: "Indikator Kesejahteraan Rakyat Kabupaten Kutai Kartanegara 2026",
    ringkas: "Kependudukan, pendidikan, kesehatan, ketenagakerjaan, perumahan, dan pengeluaran rumah tangga.",
    tanggal: "2026-12-30", tautan: "https://kukarkab.bps.go.id/id/publication/2026/12/30/ac08392e749184b8591acd45/indikator-kesejahteraan-rakyat-kabupaten-kutai-kartanegara-2026.html" },
  { jenis: "publikasi", judul: "Statistik Potensi Desa Kabupaten Kutai Kartanegara 2026",
    ringkas: "Fasilitas, permukiman, ekonomi, dan kerawanan wilayah.",
    tanggal: "2026-12-28", tautan: "https://kukarkab.bps.go.id/id/publication/2026/12/28/6cf44db71bb941d31703aaaa/statistik-potensi-desa-kabupaten-kutai-kartanegara-2026.html" },
  { jenis: "publikasi", judul: "Statistik Kesejahteraan Rakyat Kabupaten Kutai Kartanegara 2026",
    ringkas: "Hasil Susenas 2026: pendidikan, kesehatan, perumahan, dan akses internet.",
    tanggal: "2026-12-04", tautan: "https://kukarkab.bps.go.id/id/publication/2026/12/04/f8d8ba2bff591e49198c3dc2/statistik-kesejahteraan-rakyat-kabupaten-kutai-kartanegara-2026.html" },
  { jenis: "brs", judul: "Indeks Pembangunan Manusia Kalimantan Timur 2026",
    ringkas: "Memuat IPM Kutai Kartanegara 2026: 78,13.",
    tanggal: "2026-11-05", tautan: "https://kaltim.bps.go.id/id/pressrelease/2026/11/05/171277/indeks-pembangunan-manusia--ipm--kalimantan-timur-tahun-2026-mencapai-80-09--meningkat-0-70-poin-atau-0-88-persen-dibandingkan-tahun-sebelumnya-yakni-sebesar-79-39-.html" },
  { jenis: "brs", judul: "Keadaan Ketenagakerjaan Kalimantan Timur Agustus 2026",
    ringkas: "Memuat TPT dan TPAK Kutai Kartanegara Agustus 2026.",
    tanggal: "2026-11-05", tautan: "https://kaltim.bps.go.id/id/pressrelease/2026/11/05/169983/tingkat-pengangguran-terbuka--tpt--provinsi-kalimantan-timur-agustus-2026-sebesar-5-23-persen-.html" },
  { jenis: "publikasi", judul: "Kecamatan Dalam Angka 2026 (20 kecamatan)",
    ringkas: "Data tiap kecamatan, termasuk angka per desa.",
    tanggal: "2026-09-28", tautan: "https://pintar.datakukar.com/katalog-data-bpskukar/#kecamatan" },
  { jenis: "publikasi", judul: "PDRB Kutai Kartanegara Menurut Pengeluaran 2021–2025",
    ringkas: "",
    tanggal: "2026-04-30", tautan: "https://kukarkab.bps.go.id/id/publication/2026/04/30/6ba6f9840d17c065a3427797/produk-domestik-regional-bruto-kabupaten-kutai-kartanegara-menurut-pengeluaran-2021-2025.html" },
  { jenis: "publikasi", judul: "PDRB Kutai Kartanegara Menurut Lapangan Usaha 2021–2025",
    ringkas: "",
    tanggal: "2026-04-06", tautan: "https://kukarkab.bps.go.id/id/publication/2026/04/06/52d51ae4f22598bc9eb266ea/produk-domestik-regional-bruto-kabupaten-kutai-kartanegara-menurut-lapangan-usaha-2021-2025.html" },
  { jenis: "publikasi", judul: "Kabupaten Kutai Kartanegara Dalam Angka 2026",
    ringkas: "Geografi, pemerintahan, penduduk, sosial, pertanian, industri, perdagangan, dan keuangan.",
    tanggal: "2026-02-27", tautan: "https://kukarkab.bps.go.id/id/publication/2026/02/27/ba1c29ed91564e4a05d23ea1/kabupaten-kutai-kartanegara-dalam-angka-2026.html" },
  { jenis: "agenda", judul: "Kabupaten Kutai Kartanegara Dalam Angka 2027",
    ringkas: "Terbit setiap akhir Februari.",
    tanggal: "2027-02-28", tautan: "https://kukarkab.bps.go.id/id/publication" }
];
