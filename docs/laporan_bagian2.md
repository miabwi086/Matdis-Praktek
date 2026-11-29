# Laporan Bagian 2 — Minimum Spanning Tree dengan Kruskal

## 2.1 Cara Kerja Kruskal

Kruskal adalah algoritma greedy untuk membentuk Minimum Spanning Tree (MST), yaitu pohon yang menghubungkan seluruh node dalam sebuah graf dengan total bobot minimum tanpa membentuk siklus.

Langkah-langkahnya:
1. Semua edge diurutkan menurut bobot dari terkecil ke terbesar (log `INITIALIZATION` mencatat `total_edges` dan `sorted_edges`).
2. Setiap edge diperiksa secara berurutan. Jika menambahkan edge tersebut tidak membentuk siklus (dicek dengan struktur Union-Find / Disjoint Set), edge dimasukkan ke MST (log `EDGE_ADDED` dengan `added_edge`, `weight`, `current_mst_count`, `total_cost`).
3. Jika menambahkan edge akan membentuk siklus, edge ditolak dan dicatat sebagai `EDGE_REJECTED` dengan alasan `"CYCLE"`.
4. Proses berlanjut hingga MST memiliki `N-1` edge (di Kasus 9: 22 node → 21 edge).

Hasilnya adalah daftar edge `(u, v, weight)` dan total bobotnya.

## 2.2 Pseudocode

```text
Kruskal(G):
    mst_edges = []
    total_cost = 0
    undirected = G.to_undirected()

    // Inisialisasi Union-Find
    for node in undirected.nodes:
        parent[node] = node
        rank[node] = 0

    // Log INITIALIZATION
    edges = semua edge dari undirected dengan bobot
    sort edges menurut bobot ascending
    log(INITIALIZATION, {total_edges, sorted_edges})

    for (weight, u, v) in edges:
        if find(u) != find(v):
            union(u, v)
            mst_edges.append((u, v, weight))
            total_cost += weight
            log(EDGE_ADDED, {added_edge: [u,v], weight, current_mst_count, total_cost})
        else:
            log(EDGE_REJECTED, {rejected_edge: [u,v], weight, reason: "CYCLE"})

    return mst_edges, total_cost
```

## 2.3 Contoh Log EDGE_REJECTED

Saat terdapat edge yang menghubungkan dua node yang sudah berada dalam satu komponen terkait, edge tersebut ditolak karena akan membentuk siklus:

```json
{
  "step": 7,
  "event_type": "EDGE_REJECTED",
  "mutations": {
    "rejected_edge": [2, 3],
    "weight": 5.0,
    "reason": "CYCLE"
  }
}
```

Artinya edge `(2, 3)` dengan bobot `5.0` tidak dimasukkan ke MST karena node 2 dan 3 sudah terhubung melalui jalur lain yang lebih murah, sehingga menambahkan edge ini akan menutup siklus.

## 2.4 Perubahan pada Matplotlib (VisualizerSnapshotObserver)

Sebelumnya `VisualizerSnapshotObserver` mengasumsikan hasil algoritma selalu berupa rute (daftar node). Untuk MST, hasilnya adalah daftar edge, sehingga ditambahkan cabang baru:

- `active_path` (daftar node) → digambar hijau tebal (pathfinding).
- `active_edges` (daftar edge MST) → digambar **merah tebal** (spanning tree).

## 2.5 Benchmark

Tabel benchmark di `scripts/run_benchmark.py` diperluas dengan dua kolom baru:

| Case | Algorithm | Steps | Edges | TotalW | Init (ms) | Reroute (ms) |
|------|-----------|-------|-------|--------|-----------|--------------|

- `Edges`: jumlah edge hasil MST.
- `TotalW`: total bobot MST.

## 2.6 Hasil Pengujian Kasus 9

Menjalankan:
```bash
python -m scripts.run_simulation cases/scenarios/case_09_kebocoran_gas.yaml -a spanning_tree
```

Hasil:
- Jumlah edge MST: **21** (= N−1 untuk 22 node)
- Total bobot: **36.0**
- File output: `output/output_case_09_kebocoran_gas.json`
- Disalin ke: `visualizer/samples/kasus9_kruskal.json` (untuk bagian D)
