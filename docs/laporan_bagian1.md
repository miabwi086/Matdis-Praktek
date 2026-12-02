# Laporan Bagian 1 — Pendahuluan, Deskripsi Kasus, dan Pemodelan Risiko (Kasus 9)

## 1. Pendahuluan

Insiden kebocoran gas di kawasan Rungkut menuntut pemetaan dan pengamanan jaringan pipa secara cepat dengan memprioritaskan jalur pipa yang memiliki risiko paling rendah. Permasalahan ini dimodelkan sebagai **graf tak berarah berbobot** dan diselesaikan menggunakan pendekatan **Minimum Spanning Tree (MST)** untuk menghubungkan seluruh titik persimpangan jaringan pipa dengan total skor risiko minimum tanpa membentuk siklus.

## 2. Deskripsi Kasus

- **Objek studi:** Jaringan pipa gas di kawasan Rungkut (sekitar Jl. Rungkut Madya, Rungkut Asri, Asri Barat, Asri Tengah, dan Rungkut Mapan).
- **Titik awal (sumber insiden):** Node `1` — titik semburan di jembatan Jl. Rungkut Madya, Kali Kebon Agung.
- **Representasi graf:**
  - **22 node** (ID `1`–`22`) merepresentasikan persimpangan jalan dan titik ujung/semburan pada peta.
  - **34 edge** merepresentasikan segmen pipa penghubung antar-persimpangan (masing-masing ditulis satu kali dalam skenario YAML).
- **Bobot edge:** Skor risiko usia pipa bernilai `1` hingga `5` (semakin tua usia pipa, semakin tinggi skor risikonya).
- **Aturan seri (*tie-breaking*) MST:** Pengurutan edge pada Algoritma Kruskal menggunakan kunci `(bobot, min(u, v), max(u, v))`, menghasilkan pohon rentang minimum sebanyak **21 edge** dengan **total bobot 36**.

## 3. Tabel Skor Risiko Usia Pipa

| Skor Risiko | Rentang Usia Pipa | Jumlah Segmen | Lokasi / Segmen Pipa (ID Edge) |
| --- | --- | --- | --- |
| **1** | 0–10 tahun | 10 | `12–13` (Asri Barat XII), `8–16` (Asri Barat VII: Mapan Utara–Mapan Barat II), `16–18` (Mapan Barat II–III), `18–22` (Mapan Barat III–IV), `16–15` (Mapan Barat II), `18–17` (Mapan Barat III), `17–20` (Raya Mapan III–Mapan Tengah III), `20–21` (Mapan Tengah III–Raya Mapan IV), `19–20` (Mapan Tengah II–III), `22–21` (Mapan Barat IV) |
| **2** | 11–20 tahun | 12 | `12–9` (Asri Barat XII–XIV), `9–3` (Asri Barat XIV–Rungkut Madya), `13–10` (Rungkut Asri XII–XIV), `10–4` (Asri Barat XIV–Rungkut Madya), `10–11` (Rungkut Asri–Asri Tengah VI), `10–1` (Rungkut Asri–titik semburan, `?`), `11–14` (Asri Tengah VI–V), `11–5` (Asri Tengah VI–Rungkut Madya), `5–19` (Rungkut Madya–Mapan Tengah II), `13–14` (Asri Barat XII–Asri Tengah V), `9–10` (Asri Barat XIV), `15–19` (Raya Mapan II–Mapan Tengah II) |
| **3** | 21–30 tahun | 8 | `2–3` (Zamhuri–Asri Barat VII di Rungkut Madya), `5–6` (Asri Tengah–ujung timur area McDonald's), `7–15` (Raya Mapan: Utara–Barat II), `3–4` (Asri Barat VII–Rungkut Asri di Rungkut Madya), `8–7` (Mapan Utara), `4–7` (Rungkut Asri–Raya Mapan Utara), `15–17` (Raya Mapan II–III), `17–21` (Raya Mapan III–IV) |
| **4** | 31–35 tahun | 1 | `7–19` (Raya Rungkut Mapan x Mapan Utara–Mapan Tengah x Mapan Tengah II) |
| **5** | >35 tahun | 3 | `1–5` (titik semburan–Asri Tengah x Rungkut Madya), `1–4` (titik semburan–Rungkut Asri x Rungkut Madya), `1–7` (titik semburan–Raya Rungkut Mapan x Mapan Utara, `?`) |

## 4. Hasil Pemetaan MST

![MST Kasus 9, total bobot 36 (21 sisi)](peta_mst.png)

## 5. Catatan Asumsi

1. **Skor usia pipa adalah asumsi:** Nilai bobot risiko `1`–`5` pada setiap segmen pipa merupakan asumsi pemodelan berdasarkan pembagian rentang usia pipa, bukan data inventaris teknis resmi perusahaan utilitas.
2. **Pembacaan topologi peta:** Edge `10–1` (skor 2) dan `1–7` (skor 5) bertanda `?` karena sambungannya pada peta masih perlu dikonfirmasi ulang, sedangkan segmen `3–8` belum dimasukkan ke graf karena keberadaannya belum pasti (perlu dicek).
3. **Arah sumbu koordinat:** Koordinat `pos` pada skenario ditransformasikan dari koordinat piksel peta menjadi `[x/100, (800-y)/100]` agar sumbu $y$ mengarah ke atas sesuai konvensi Matplotlib.
4. **Ketergantungan aturan seri (*tie-breaking*):** Himpunan edge yang terpilih ke dalam MST dapat berbeda apabila aturan seri yang digunakan berbeda, namun total bobot minimumnya selalu **36**.
