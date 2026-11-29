Kasus: `case_09_kebocoran_gas` (22 node, 34 edge pada graf).

| Algoritma | Edge MST | Total bobot | Step log | Edge ditolak | Waktu run (ms, median) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Kruskal | 21 | 36.0 | 35 | 13 | 0.4200 |
| Prim | 21 | 36.0 | 35 | 13 | 0.4029 |

Total bobot Kruskal dan Prim sama. Waktu adalah median dari 200 kali run pada graf yang dibangun ulang.
