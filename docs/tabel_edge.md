# Tabel Edge dan Hasil Perhitungan Kruskal MST — Kasus 9 (Kebocoran Gas Rungkut)

Graf tak berarah terdiri dari **22 node** (persimpangan, node `1` = titik semburan) dan **34 edge** (masing-masing ditulis satu kali).  
Perhitungan Minimum Spanning Tree (MST) menggunakan **Algoritma Kruskal** dengan aturan seri (*tie-breaking*) terurut berdasarkan `(bobot, min(u, v), max(u, v))`.

## Ringkasan Verifikasi MST

- **Jumlah node:** 22
- **Jumlah edge graf:** 34
- **Jumlah edge masuk MST:** 21 (`N - 1 = 22 - 1 = 21`) — **Cocok**
- **Total bobot MST:** 36 — **Cocok**

## Tabel Edge

| dari | ke | skor | masuk MST (ya/tidak) | catatan |
| --- | --- | --- | --- | --- |
| 12 | 13 | 1 | ya | |
| 12 | 9 | 2 | ya | |
| 9 | 3 | 2 | ya | |
| 2 | 3 | 3 | ya | |
| 13 | 10 | 2 | tidak | Membentuk siklus (`12-13`, `12-9`, `9-10`, `13-10`) |
| 10 | 4 | 2 | ya | |
| 10 | 11 | 2 | ya | |
| 10 | 1 | 2 | ya | Edge bertanda `?` (belum pasti di peta) |
| 11 | 14 | 2 | ya | |
| 11 | 5 | 2 | ya | |
| 5 | 6 | 3 | ya | |
| 5 | 19 | 2 | ya | |
| 1 | 5 | 5 | tidak | Node 1 sudah tersambung melalui `10-1` (skor 2) |
| 1 | 4 | 5 | tidak | Node 1 sudah tersambung melalui `10-1` (skor 2) |
| 1 | 7 | 5 | tidak | Edge bertanda `?` (belum pasti di peta); node 1 sudah tersambung melalui `10-1` (skor 2) |
| 8 | 16 | 1 | ya | |
| 16 | 18 | 1 | ya | |
| 18 | 22 | 1 | ya | |
| 16 | 15 | 1 | ya | |
| 18 | 17 | 1 | ya | |
| 17 | 20 | 1 | ya | |
| 20 | 21 | 1 | ya | |
| 19 | 20 | 1 | ya | |
| 7 | 15 | 3 | tidak | Membentuk siklus |
| 13 | 14 | 2 | tidak | Membentuk siklus (`10-11`, `11-14`, `13-10` / jalur komponen atas) |
| 9 | 10 | 2 | ya | |
| 3 | 4 | 3 | tidak | Membentuk siklus (`9-3`, `9-10`, `10-4`) |
| 8 | 7 | 3 | tidak | Membentuk siklus |
| 4 | 7 | 3 | ya | |
| 7 | 19 | 4 | tidak | Membentuk siklus |
| 15 | 19 | 2 | tidak | Membentuk siklus (`16-15`, `16-18`, `18-17`, `17-20`, `19-20`) |
| 22 | 21 | 1 | tidak | Membentuk siklus (`18-22`, `18-17`, `17-20`, `20-21`) |
| 15 | 17 | 3 | tidak | Membentuk siklus |
| 17 | 21 | 3 | tidak | Membentuk siklus |

## Catatan Edge yang Perlu Dicek di Peta

- **10–1 (skor 2):** bertanda `?`, belum pasti keberadaan/sambungannya di peta.
- **1–7 (skor 5):** bertanda `?`, belum pasti keberadaan/sambungannya di peta.
- **3–8:** belum jelas ada atau tidaknya di peta — **tidak dimasukkan** ke dalam graf, status: **perlu dicek**.
