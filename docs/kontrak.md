# Kontrak Antarmuka Bersama — Kasus 9 MST (Tim A, B, C, D)

Dokumen ini menjadi acuan kontrak teknis bersama antara bagian **Data/Skenario (A)**, **Algoritma (B/C)**, dan **Visualisasi (D)** untuk Kasus 9 (Kebocoran Gas Rungkut).

## 1. Kontrak `run()` & Registry Algoritma

- **Signature & Return Value:**
  - `run(start_node, goal_node)` mengembalikan `(mst_edges, total_cost)`
  - `mst_edges`: `list` berisi tuple `(u, v, weight)`
- **Nama & Alias di `AlgorithmRegistry`:**
  - `"static_kruskal"` dengan alias `"spanning_tree"`
  - `"static_prim"` dengan alias `"prim"`

## 2. Pemodelan Graf & Aturan Seri (*Tie-Breaking*)

- **Graf Tak Berarah:** `ScenarioLoader` membangun `nx.DiGraph`, sehingga solver MST memperlakukan graf sebagai tak berarah dengan `to_undirected()`.
- **Aturan Seri Kruskal:** seluruh edge diurutkan berdasarkan `(bobot, min(u, v), max(u, v))`.
- **Aturan Seri Prim:** saat terjadi seri bobot kandidat edge, pilih edge dengan nilai `(bobot, min(u, v), max(u, v))` terkecil.

## 3. Skema Kunci Log Kuantitatif (`delta_logs`)

Setiap langkah dicatat via `self.log_step(event_type, state_mutations)` dengan kunci wajib:

- `INITIALIZATION`:
  - `total_edges`: jumlah total edge pada graf
  - `sorted_edges`: daftar `[u, v, weight]` terurut sesuai aturan seri
- `EDGE_ADDED`:
  - `added_edge`: `[u, v]`
  - `weight`: bobot edge
  - `current_mst_count`: jumlah edge MST saat ini
  - `total_cost`: akumulasi total bobot MST saat ini
- `EDGE_REJECTED`:
  - `rejected_edge`: `[u, v]`
  - `weight`: bobot edge
  - `reason`: `"CYCLE"`

Contoh referensi format tersedia di `visualizer/samples/sample_mst.json`.

## 4. Konvensi Koordinat & ID Node

- **Transformasi `pos`:** `pos = [x / 100, (800 - y) / 100]` dari koordinat piksel peta, sehingga sumbu $y$ mengarah ke atas (konvensi Matplotlib).
- **ID Node:** `1`–`22` dipakai apa adanya (node `1` = titik semburan).

## 5. Hasil Acuan Kasus 9

- **Jumlah edge MST:** `21` (`N - 1` dari `22` node)
- **Total bobot MST:** `36`
- **Daftar edge MST:** sesuai kolom `masuk MST (ya/tidak)` pada `docs/tabel_edge.md`.
