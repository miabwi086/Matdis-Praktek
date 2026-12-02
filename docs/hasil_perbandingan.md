Kasus: `case_09_kebocoran_gas` (22 node, 34 edge pada graf).

| Algoritma | Edge MST | Total bobot | Step log | Edge ditolak | Waktu run (ms, median) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Kruskal | 21 | 36.0 | 35 | 13 | 0.4034 |
| Prim | 21 | 36.0 | 35 | 13 | 0.4548 |
| Subtree Repair | 21 | 36.0 | 35 | 13 | 0.5022 |

Total bobot semua algoritma (Kruskal, Prim, Subtree Repair) sama. Waktu adalah median dari 200 kali run pada graf yang dibangun ulang.
