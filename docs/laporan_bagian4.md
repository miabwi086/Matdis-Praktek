# Laporan Bagian 4 — Visualisasi Website Interaktif (MST Trace Replayer)

## 4.1 Arsitektur & Komponen Website

Visualisasi utama untuk Kasus 9 (Kebocoran Gas Rungkut) dibangun menggunakan HTML5, CSS3, dan JavaScript murni berbasis **SVG interaktif** tanpa ketergantungan framework eksternal sehingga ringan dan responsif:

- **`visualizer/index.html`**: Menyediakan tata letak ruang kontrol (*workspace*) yang terbagi atas:
  1. **Header Kontrol Algoritma**: Pemilih cepat antara trace **Kruskal** (`kasus9_kruskal.json`), **Prim** (`kasus9_prim.json`), `sample_mst.json`, serta tombol pemuat file JSON lokal.
  2. **Kartu Indikator Live (KPI)**: Menampilkan status algoritma aktif, progres langkah (`step / 35`), jumlah sisi MST terpilih (`current_mst_count / 21`), akumulasi **Total Skor Risiko (`total_cost`)** secara *real-time* hingga `36`, dan jumlah sisi yang ditolak karena siklus (`13`).
  3. **Area Peta Graf SVG Spasial**: Merender 22 node persimpangan sesuai koordinat `pos` pada skenario YAML (dengan transformasi pembalikan sumbu-$y$ agar orientasi utara–selatan sesuai peta Rungkut) serta 34 segmen pipa lengkap dengan lencana skor risiko `1`–`5`.
  4. **Kontrol Pemutar (*Playback Dock*)**: Tombol `Reset`, `Prev`, `Play / Pause`, `Next`, `Akhir`, *scrubber* langkah beserta indikator warna per step, serta pengatur kecepatan putar (`100ms`–`1500ms` per step).
  5. **Panel Inspektor & Log Kuantitatif**: Menampilkan narasi setiap langkah, objek JSON `mutations` sesuai kontrak antarmuka (`INITIALIZATION`, `EDGE_ADDED`, `EDGE_REJECTED`), daftar riwayat langkah yang dapat diklik untuk loncat langsung ke step tertentu, direktori 22 node & 34 pipa, serta tab/modal perbandingan Kruskal vs Prim.
- **`visualizer/assets/js/replayer-engine.js`**: Mesin pemutar ulang (*deterministic state replayer*) yang membaca JSON melalui `fetch()`, mengevaluasi status setiap segmen pipa pada langkah ke-$k$, dan memperbarui elemen visual secara sinkron.
- **`visualizer/assets/css/style.css`**: Mengatur skema warna semantik:
  - **Sisi MST Terpilih (`EDGE_ADDED`)**: Garis **merah tebal** (`#dc2626`), disertai efek sorotan (*glow*) saat baru ditambahkan.
  - **Sisi Ditolak (`EDGE_REJECTED`, `reason: "CYCLE"`)**: Garis **putus-putus** sehingga jelas terbedakan dari sisi yang belum dievaluasi.
  - **Node 1 (Titik Semburan Gas)**: Lingkaran oranye dengan cincin penanda lokasi sumber kebocoran di jembatan Jl. Rungkut Madya, Kali Kebon Agung.
  - **Lencana Skor Risiko (1–5)**: Hijau tua (`1`), hijau muda (`2`), kuning (`3`), oranye (`4`), dan merah tua (`5`).

## 4.2 Fitur Interaktif

1. **Pemutaran Langkah & Pintasan Keyboard**: Mendukung `Spasi` (Play/Pause), panah `←`/`→` (Prev/Next), `Home`/`R` (Reset), dan `End` (Loncat ke hasil akhir MST).
2. **Klik Step untuk Loncat (*Step Seeking*)**: Pengguna dapat mengklik item mana pun pada panel **Log Langkah** atau kotak warna pada *step bar* untuk melompat langsung ke kondisi graf pada langkah tersebut.
3. **Hover Tooltip & Panel Info Graf**: Mengarahkan kursor atau mengklik node/pipa menampilkan nama persimpangan, koordinat YAML, skor usia pipa, urutan masuk MST, dan daftar tetangga.
4. **Geser Posisi Node (*Drag*), *Zoom*, & *Pan***: Setiap node dapat digeser (*drag*) secara langsung di kanvas bila diperlukan penyesuaian sudut pandang, dilengkapi tombol **Reset Posisi**, **Zoom +/-**, **Zona Peta**, dan **Label Jalan**.
5. **Toggle & Komparasi Kruskal vs Prim**: Berpindah secara instan antara `kasus9_kruskal.json` dan `kasus9_prim.json` (dengan opsi mempertahankan nomor langkah untuk membandingkan pertumbuhan global Kruskal vs pertumbuhan lokal Prim dari Node 1), ditambah jendela perbandingan metrik dari `perbandingan.json` serta tabel urutan pemilihan ke-21 sisi MST.

## 4.3 Cara Menjalankan Website

Karena website membaca file JSON menggunakan `fetch()`, halaman harus dijalankan melalui server HTTP lokal agar tidak diblokir oleh kebijakan *CORS* browser pada protokol `file://`:

1. Buka terminal pada **direktori root repositori** (`Matdis-Praktek`), lalu jalankan:
   ```bash
   python -m http.server 8000
   ```
2. Buka browser dan akses alamat berikut:
   ```text
   http://localhost:8000/visualizer/
   ```
3. Tekan tombol **Play** (atau tombol **Akhir**) untuk memutar pembentukan MST Kasus 9 dari awal hingga seluruh **21 sisi MST berwarna merah tebal** dengan **Total Skor Risiko = 36**.

## 4.4 Tangkapan Layar (*Screenshot*) Website

> *Catatan: Lampirkan tangkapan layar tampilan website dari browser pada bagian di bawah ini sebelum penggabungan ke `docs/laporan.md`.*

1. **Tampilan Awal Topologi Kasus 9 (22 Node, 34 Segmen Pipa)**
   `![Kondisi Awal Kasus 9](screenshot_awal.png)`
2. **Proses Simulasi & Hasil Akhir MST (Step 35/35 — 21 Sisi Merah, Total Skor 36)**
   `![Hasil Akhir MST Kruskal](screenshot_mst_merah.png)`
3. **Tampilan Perbandingan Algoritma Kruskal vs Prim**
   `![Perbandingan Kruskal vs Prim](screenshot_perbandingan.png)`
