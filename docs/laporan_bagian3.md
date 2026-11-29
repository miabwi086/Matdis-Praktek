## Bagian 3: Algoritma Prim dan Perbandingan dengan Kruskal

### 3.1 Ide dasar Prim

Prim membangun Minimum Spanning Tree (MST) dengan cara **menumbuhkan satu pohon** dari satu node awal. Pada setiap langkah, algoritma memilih edge **berbobot paling kecil** yang menghubungkan pohon yang sudah ada dengan node yang belum masuk pohon, lalu menambahkan edge dan node tersebut. Proses berhenti ketika semua node sudah terhubung.

Pada Kasus 9 (jaringan sensor gas darurat), ini sama seperti memasang kabel dari panel pusat: selalu tarik kabel terpendek berikutnya ke pos sensor yang belum tersambung, sampai seluruh 22 pos terhubung dengan total panjang kabel minimum.

Kebenarannya bertumpu pada *cut property*: untuk setiap pemisahan node menjadi dua kelompok (yang sudah di pohon dan yang belum), edge terkecil yang melintasi pemisahan itu pasti termasuk dalam suatu MST. Prim selalu memilih edge seperti itu, sehingga hasilnya MST.

### 3.2 Pseudocode

```
PRIM(G, s):
    visited <- { s }
    MST <- kosong
    total <- 0
    heap <- semua edge (s, v) dengan v belum visited

    selama heap tidak kosong:
        (w, u, v) <- ambil edge berbobot terkecil dari heap
        jika v sudah di visited:
            catat EDGE_REJECTED          // akan membentuk siklus
            lanjut
        visited <- visited + { v }
        MST <- MST + { (u, v) }
        total <- total + w
        catat EDGE_ADDED
        untuk setiap tetangga x dari v yang belum visited:
            masukkan (bobot(v, x), v, x) ke heap

    kembalikan MST, total
```

### 3.3 Implementasi di repo

File: `algorithms/spanning_tree/static_prim.py`, kelas `StaticPrim` (turunan `BaseGraphAlgorithm`), terdaftar sebagai `static_prim` dengan alias `prim`.

- Graf diubah ke tak berarah di dalam `run()`, sama seperti Kruskal.
- Struktur data: *min-heap* (`heapq`). Tiap edge masuk heap tepat satu kali, dari endpoint yang lebih dulu dikunjungi.
- `run(start_node, goal_node)` mengembalikan `(mst_edges, total_cost)`, dengan `mst_edges` berupa list tuple `(u, v, weight)`. Format ini sama dengan Kruskal. `goal_node` tidak dipakai karena MST tidak mencari rute.
- `handle_dynamic_event` mengubah bobot edge target, mencatat `UPDATE_WEIGHT_EVENT`, lalu menjalankan ulang Prim pada bobot baru.
- Log yang dicatat memakai kunci yang sama dengan Kruskal: `INITIALIZATION`, `EDGE_ADDED` (`added_edge`, `weight`, `current_mst_count`, `total_cost`), dan `EDGE_REJECTED` (`rejected_edge`, `weight`, `reason`). Karena kuncinya sama, satu website bisa memutar trace keduanya.

### 3.4 Perbandingan konsep: Kruskal vs Prim

| Aspek | Kruskal | Prim |
| --- | --- | --- |
| Cara kerja | Mengurutkan semua edge, lalu menambahkan edge terkecil yang tidak membentuk siklus | Menumbuhkan satu pohon dari satu node awal |
| Fokus | Edge (global) | Node dan batas pohon (lokal) |
| Struktur data | Union-Find (disjoint set) | Priority queue (min-heap) |
| Deteksi siklus | `find(u) != find(v)` | Cek apakah node tujuan sudah di `visited` |
| Kompleksitas | O(E log E) | O(E log V) dengan binary heap |
| Node awal | Tidak perlu | Perlu (hasil total tetap sama untuk node awal berbeda) |
| Graf tidak terhubung | Menghasilkan hutan rentang | Hanya menjangkau komponen node awal |
| Cenderung unggul pada | Graf jarang (sparse) | Graf padat (dense) |

Kedua algoritma menghasilkan **total bobot MST yang sama**. Bila ada beberapa edge berbobot sama, pilihan edge bisa berbeda sehingga pohonnya bisa berbeda bentuk, tetapi total bobotnya tetap sama.

### 3.5 Hasil pengujian dan benchmark pada Kasus 9

Tes otomatis (`tests/test_mst.py`) memeriksa bahwa untuk Kasus 9 kedua algoritma menghasilkan 21 edge (N-1 dari 22 node), tanpa siklus, dengan total bobot 36, dan total keduanya sama dengan hasil pembanding independen `networkx.minimum_spanning_tree`.

Angka di bawah dihasilkan oleh `python -m scripts.export_comparison` (file `docs/hasil_perbandingan.md`).

Kasus: `case_09_kebocoran_gas` (22 node, 34 edge pada graf).

| Algoritma | Edge MST | Total bobot | Step log | Edge ditolak | Waktu run (ms, median) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Kruskal | 21 | 36.0 | 35 | 13 | 0.4200 |
| Prim | 21 | 36.0 | 35 | 13 | 0.4029 |

Total bobot Kruskal dan Prim sama. Waktu adalah median dari 200 kali run pada graf yang dibangun ulang.


### 3.6 Analisis

- Total bobot Kruskal dan Prim sama, sesuai teori: keduanya sama-sama algoritma greedy yang terbukti menghasilkan MST.
- Jumlah edge ditolak seharusnya sama untuk keduanya (periksa di tabel 3.5), karena setiap edge di luar MST pasti ditolak tepat satu kali (oleh pengecekan siklus pada Kruskal, oleh pengecekan `visited` pada Prim). Karena itu jumlah step log keduanya sama.
- Perbedaan waktu eksekusi pada graf sekecil 22 node sangat kecil (orde sepersekian milidetik) dan sebagian besar berasal dari overhead pencatatan log serta pembuatan struktur data, bukan dari kompleksitas asimptotik. Keunggulan teoretis masing-masing baru terlihat pada graf yang jauh lebih besar.
- [ISI SETELAH BENCHMARK: sebutkan algoritma mana yang lebih cepat pada Kasus 9 berdasarkan tabel di 3.5, dan bahwa selisihnya kecil.]
- Jika YAML Kasus 9 memuat event perubahan bobot, kedua algoritma menjalankan ulang dari awal setelah event dan tetap menghasilkan MST dengan total yang sama (diperiksa oleh `test_event_dinamis_kruskal_sama_prim` pada graf uji).