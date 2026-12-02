from collections import deque
import heapq
from itertools import count
from typing import Any, Dict, List, Optional, Set, Tuple

from algorithms.registry import AlgorithmRegistry
from algorithms.spanning_tree.static_kruskal import StaticKruskal
from core.graph_model import SpatialGraphModel


def _canon(u: Any, v: Any) -> Tuple[Any, Any]:
    return (u, v) if u <= v else (v, u)


class SubtreeRepair(StaticKruskal):
    """Dynamic Minimum Spanning Tree berbasis Subtree Repair (Local Cut & LCA Cycle Repair).

    - Fase awal (`run`): menumbuhkan pohon rentang berakar dari `start_node`
      dengan min-heap deterministik `(weight, min(u, v), max(u, v))` sambil
      mencatat struktur `parent`, `depth`, dan `tree_adj`.
    - Fase dinamis (`handle_dynamic_event`): memperbaiki MST secara lokal:
        * Bobot edge pohon naik -> putus edge, isolasi subpohon anak yang
          terlepas (subtree S), pindai hanya edge potong pada batas cut(S, V\\S),
          sambungkan kembali dengan edge termurah, dan re-root subpohon S saja.
        * Bobot edge non-pohon turun -> telusuri siklus fundamental via LCA
          (Lowest Common Ancestor) pada pohon berakar, cari edge terberat pada
          siklus, lalu tukar jika lebih murah dan re-root subpohon terdampak.
    """

    SUPPORTED_EVENT_TYPES = frozenset({"DYNAMIC_EDGE_WEIGHT"})

    def __init__(self, model: SpatialGraphModel):
        super().__init__(model)
        self.mst_edges: List[Tuple[Any, Any, float]] = []
        self.total_cost: float = 0.0
        self.root_node: Any = None

        self._nodes: List[Any] = []
        self._edge_weights: Dict[Tuple[Any, Any], float] = {}
        self._all_adj: Dict[Any, Set[Any]] = {}
        self._tree_edges: Set[Tuple[Any, Any]] = set()
        self._tree_adj: Dict[Any, Set[Any]] = {}
        self._tree_parent: Dict[Any, Any] = {}
        self._depth: Dict[Any, int] = {}

    def _reroot_subtree(self, start: Any, new_parent: Any, start_depth: int) -> int:
        """Re-root hanya subpohon yang terhubung mulai dari `start` (BFS lokal)."""
        self._tree_parent[start] = new_parent
        self._depth[start] = start_depth
        queue = deque([start])
        visited = {start}
        while queue:
            curr = queue.popleft()
            for nb in self._tree_adj[curr]:
                if nb == new_parent and curr == start:
                    continue
                if nb not in visited and nb != self._tree_parent[curr]:
                    visited.add(nb)
                    self._tree_parent[nb] = curr
                    self._depth[nb] = self._depth[curr] + 1
                    queue.append(nb)
        return len(visited)

    def _collect_subtree(self, subtree_root: Any) -> Set[Any]:
        """Kumpulkan semua node di dalam subpohon yang berakar di `subtree_root`."""
        nodes = {subtree_root}
        queue = deque([subtree_root])
        while queue:
            curr = queue.popleft()
            for nb in self._tree_adj[curr]:
                if nb not in nodes:
                    nodes.add(nb)
                    queue.append(nb)
        return nodes

    def _find_cycle_edges_via_lca(self, u: Any, v: Any) -> Tuple[List[Tuple[Any, Any]], Any]:
        """Telusuri jalur unik u <-> v pada pohon berakar lewat LCA."""
        a, b = u, v
        edges: List[Tuple[Any, Any]] = []
        while self._depth[a] > self._depth[b]:
            p = self._tree_parent[a]
            edges.append(_canon(a, p))
            a = p
        while self._depth[b] > self._depth[a]:
            p = self._tree_parent[b]
            edges.append(_canon(b, p))
            b = p
        while a != b:
            pa = self._tree_parent[a]
            pb = self._tree_parent[b]
            edges.append(_canon(a, pa))
            edges.append(_canon(b, pb))
            a, b = pa, pb
        return edges, a

    def _sync_mst_list(self) -> Tuple[List[Tuple[Any, Any, float]], float]:
        ordered = sorted(
            ((self._edge_weights[e], e[0], e[1]) for e in self._tree_edges),
            key=lambda x: (x[0], x[1], x[2]),
        )
        self.mst_edges = [(u, v, w) for w, u, v in ordered]
        self.total_cost = sum(w for _, _, w in self.mst_edges)
        return list(self.mst_edges), self.total_cost

    def run(self, start_node: Any = None, goal_node: Any = None) -> Tuple[List[Tuple[Any, Any, float]], float]:
        undirected = self.graph.to_undirected()
        nodes = list(undirected.nodes())

        if start_node not in undirected:
            start_node = next(iter(nodes), None)

        self.root_node = start_node
        self._nodes = nodes
        self._edge_weights = {}
        self._all_adj = {n: set() for n in nodes}
        self._tree_edges = set()
        self._tree_adj = {n: set() for n in nodes}
        self._tree_parent = {n: None for n in nodes}
        self._depth = {n: 0 for n in nodes}

        if start_node is None:
            self.mst_edges, self.total_cost = [], 0.0
            return [], 0.0

        edges = []
        for u, v, data in undirected.edges(data=True):
            w = float(data.get("weight", 1.0))
            key = _canon(u, v)
            self._edge_weights[key] = w
            self._all_adj[u].add(v)
            self._all_adj[v].add(u)
            edges.append((w, u, v))

        edges.sort(key=lambda x: (x[0], min(x[1], x[2]), max(x[1], x[2])))

        self.log_step(
            event_type="INITIALIZATION",
            state_mutations={
                "start_node": start_node,
                "total_edges": len(edges),
                "sorted_edges": [[u, v, w] for w, u, v in edges],
                "strategy": "ROOTED_SUBTREE_REPAIR",
            },
        )

        visited = {start_node}
        self._tree_parent[start_node] = None
        self._depth[start_node] = 0
        tie_breaker = count()
        heap: List[Tuple[float, Any, Any, int, Any, Any]] = []

        def push_frontier(u: Any) -> None:
            for v, data in undirected[u].items():
                if v not in visited:
                    w = float(data.get("weight", 1.0))
                    heapq.heappush(heap, (w, min(u, v), max(u, v), next(tie_breaker), u, v))

        push_frontier(start_node)

        mst_edges: List[Tuple[Any, Any, float]] = []
        total_cost = 0.0

        while heap:
            weight, _, _, _, u, v = heapq.heappop(heap)
            if v in visited:
                self.log_step(
                    event_type="EDGE_REJECTED",
                    state_mutations={
                        "rejected_edge": [u, v],
                        "weight": weight,
                        "reason": "CYCLE",
                    },
                )
                continue

            visited.add(v)
            key = _canon(u, v)
            self._tree_edges.add(key)
            self._tree_adj[u].add(v)
            self._tree_adj[v].add(u)
            self._tree_parent[v] = u
            self._depth[v] = self._depth[u] + 1

            mst_edges.append((u, v, weight))
            total_cost += weight

            self.log_step(
                event_type="EDGE_ADDED",
                state_mutations={
                    "added_edge": [u, v],
                    "weight": weight,
                    "current_mst_count": len(mst_edges),
                    "total_cost": total_cost,
                    "parent": u,
                    "depth": self._depth[v],
                },
            )
            push_frontier(v)

        self.mst_edges = mst_edges
        self.total_cost = total_cost
        return list(self.mst_edges), self.total_cost

    def handle_dynamic_event(self, event_data: Dict[str, Any]) -> Tuple[List[Tuple[Any, Any, float]], float]:
        u, v = event_data["edge"]
        new_weight = float(event_data["new_weight"])

        directions = [(a, b) for a, b in ((u, v), (v, u)) if self.graph.has_edge(a, b)]
        if not directions:
            raise KeyError(f"Edge ({u}, {v}) tidak ditemukan dalam graf.")

        old_weight = float(self.graph[directions[0][0]][directions[0][1]].get("weight", 1.0))
        for a, b in directions:
            self.graph[a][b]["weight"] = new_weight

        self.log_step(
            event_type="UPDATE_WEIGHT_EVENT",
            state_mutations={
                "target_edge": [u, v],
                "old_weight": old_weight,
                "new_weight": new_weight,
            },
        )

        if not self._nodes:
            return self.run(event_data.get("start"), event_data.get("goal"))

        key = _canon(u, v)
        self._edge_weights[key] = new_weight

        # Kasus 1: Edge non-pohon -> periksa siklus fundamental via LCA jika bobot turun
        if key not in self._tree_edges:
            if new_weight >= old_weight:
                return self._sync_mst_list()

            cycle_edges, lca = self._find_cycle_edges_via_lca(key[0], key[1])
            if not cycle_edges:
                return self._sync_mst_list()

            heaviest = max(
                cycle_edges,
                key=lambda e: (self._edge_weights[e], e[0], e[1]),
            )
            heaviest_weight = self._edge_weights[heaviest]
            if (new_weight, key[0], key[1]) < (heaviest_weight, heaviest[0], heaviest[1]):
                # Hapus edge terberat & sambungkan edge baru, lalu re-root subpohon terdampak
                self._tree_edges.discard(heaviest)
                self._tree_adj[heaviest[0]].discard(heaviest[1])
                self._tree_adj[heaviest[1]].discard(heaviest[0])

                # Tentukan sisi yang terlepas dari root
                detached_child = (
                    heaviest[0]
                    if self._tree_parent[heaviest[0]] == heaviest[1]
                    else heaviest[1]
                )
                detached_nodes = self._collect_subtree(detached_child)

                self._tree_edges.add(key)
                self._tree_adj[key[0]].add(key[1])
                self._tree_adj[key[1]].add(key[0])

                # Sambungkan subpohon yang terlepas melalui endpoint edge baru yang ada di luar subpohon
                attach_inside, attach_outside = (
                    (key[0], key[1]) if key[0] in detached_nodes else (key[1], key[0])
                )
                repaired_size = self._reroot_subtree(
                    attach_inside, attach_outside, self._depth[attach_outside] + 1
                )

                mst_edges, total_cost = self._sync_mst_list()
                self.log_step(
                    event_type="EDGE_REMOVED",
                    state_mutations={
                        "removed_edge": [heaviest[0], heaviest[1]],
                        "weight": heaviest_weight,
                        "reason": "CYCLE_SWAP",
                        "lca": lca,
                        "cycle_length": len(cycle_edges) + 1,
                    },
                )
                self.log_step(
                    event_type="EDGE_ADDED",
                    state_mutations={
                        "added_edge": [key[0], key[1]],
                        "weight": new_weight,
                        "current_mst_count": len(mst_edges),
                        "total_cost": total_cost,
                        "repaired_subtree_size": repaired_size,
                        "replacement": True,
                    },
                )
                return mst_edges, total_cost

            self.log_step(
                event_type="EDGE_REJECTED",
                state_mutations={
                    "rejected_edge": [key[0], key[1]],
                    "weight": new_weight,
                    "reason": "CYCLE",
                    "lca": lca,
                },
            )
            return self._sync_mst_list()

        # Kasus 2: Edge pohon -> jika bobot turun/tetap, MST tidak berubah
        if new_weight <= old_weight:
            return self._sync_mst_list()

        # Bobot edge pohon naik -> putus edge, isolasi subpohon anak, pindai cut lokal
        detached_child = key[0] if self._tree_parent[key[0]] == key[1] else key[1]
        self._tree_edges.discard(key)
        self._tree_adj[key[0]].discard(key[1])
        self._tree_adj[key[1]].discard(key[0])

        subtree_nodes = self._collect_subtree(detached_child)
        best_candidate: Tuple[float, Any, Any] = (new_weight, key[0], key[1])
        scanned_cut_edges = 0

        for node in subtree_nodes:
            for nb in self._all_adj[node]:
                if nb not in subtree_nodes:
                    cand_key = _canon(node, nb)
                    scanned_cut_edges += 1
                    cand = (self._edge_weights[cand_key], cand_key[0], cand_key[1])
                    if cand < best_candidate:
                        best_candidate = cand

        best_w, best_u, best_v = best_candidate
        best_key = _canon(best_u, best_v)

        # Pasang kembali edge terbaik (bisa edge lama atau edge pengganti baru)
        self._tree_edges.add(best_key)
        self._tree_adj[best_key[0]].add(best_key[1])
        self._tree_adj[best_key[1]].add(best_key[0])

        attach_inside, attach_outside = (
            (best_key[0], best_key[1])
            if best_key[0] in subtree_nodes
            else (best_key[1], best_key[0])
        )
        repaired_size = self._reroot_subtree(
            attach_inside, attach_outside, self._depth[attach_outside] + 1
        )

        if best_key == key:
            return self._sync_mst_list()

        mst_edges, total_cost = self._sync_mst_list()
        self.log_step(
            event_type="EDGE_REMOVED",
            state_mutations={
                "removed_edge": [key[0], key[1]],
                "weight": new_weight,
                "reason": "WEIGHT_INCREASED",
                "repaired_subtree_size": repaired_size,
                "scanned_cut_edges": scanned_cut_edges,
            },
        )
        self.log_step(
            event_type="EDGE_ADDED",
            state_mutations={
                "added_edge": [best_key[0], best_key[1]],
                "weight": best_w,
                "current_mst_count": len(mst_edges),
                "total_cost": total_cost,
                "repaired_subtree_size": repaired_size,
                "scanned_cut_edges": scanned_cut_edges,
                "replacement": True,
            },
        )
        return mst_edges, total_cost


AlgorithmRegistry.register("subtree_repair", SubtreeRepair)
AlgorithmRegistry.register_alias("repair", "subtree_repair")
