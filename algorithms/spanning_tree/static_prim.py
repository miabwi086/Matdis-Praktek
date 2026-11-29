import heapq
from itertools import count

from algorithms.registry import AlgorithmRegistry
from core.base_algorithm import BaseGraphAlgorithm
from core.graph_model import SpatialGraphModel


class StaticPrim(BaseGraphAlgorithm):
    """Minimum Spanning Tree dengan algoritma Prim (priority queue / min-heap).

    Pasangan StaticKruskal: kunci log dan nilai kembalian sama persis,
    sehingga keduanya bisa dibandingkan langsung (tes, benchmark, website).

    run() mengembalikan (mst_edges, total_cost) dengan mst_edges berupa
    list tuple (u, v, weight).
    """

    SUPPORTED_EVENT_TYPES = frozenset({"DYNAMIC_EDGE_WEIGHT"})

    def __init__(self, model: SpatialGraphModel):
        super().__init__(model)
        self.mst_edges = []
        self.total_cost = 0.0

    def run(self, start_node=None, goal_node=None) -> tuple[list, float]:
        # Prim membutuhkan graf tak berarah (sama seperti Kruskal).
        undirected = self.graph.to_undirected()

        if start_node not in undirected:
            start_node = next(iter(undirected.nodes()), None)

        mst_edges = []
        total_cost = 0.0

        if start_node is None:
            self.mst_edges, self.total_cost = mst_edges, total_cost
            return mst_edges, total_cost

        edges = [
            (float(data.get("weight", 1.0)), u, v)
            for u, v, data in undirected.edges(data=True)
        ]
        # Aturan seri kontrak: (bobot, min(u, v), max(u, v))
        edges.sort(key=lambda x: (x[0], min(x[1], x[2]), max(x[1], x[2])))

        self.log_step(
            event_type="INITIALIZATION",
            state_mutations={
                "start_node": start_node,
                "total_edges": len(edges),
                "sorted_edges": [[u, v, w] for w, u, v in edges],
            },
        )

        visited = {start_node}
        tie_breaker = count()  # pengaman terakhir: heap tidak pernah membandingkan node
        heap = []

        def push_frontier(u):
            # Hanya edge ke node yang belum dikunjungi, jadi tiap edge masuk
            # heap tepat satu kali (dari endpoint yang lebih dulu dikunjungi).
            for v, data in undirected[u].items():
                if v not in visited:
                    weight = float(data.get("weight", 1.0))
                    heapq.heappush(
                        heap,
                        (weight, min(u, v), max(u, v), next(tie_breaker), u, v),
                    )

        push_frontier(start_node)

        while heap:
            weight, _, _, _, u, v = heapq.heappop(heap)

            if v in visited:
                # Ujung lain sudah masuk pohon lewat jalur lain -> akan jadi siklus.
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
            mst_edges.append((u, v, weight))
            total_cost += weight

            self.log_step(
                event_type="EDGE_ADDED",
                state_mutations={
                    "added_edge": [u, v],
                    "weight": weight,
                    "current_mst_count": len(mst_edges),
                    "total_cost": total_cost,
                },
            )

            push_frontier(v)

        self.mst_edges, self.total_cost = mst_edges, total_cost
        return mst_edges, total_cost

    def handle_dynamic_event(self, event_data: dict):
        u, v = event_data["edge"]
        new_weight = event_data["new_weight"]

        directions = [(a, b) for a, b in ((u, v), (v, u)) if self.graph.has_edge(a, b)]
        if not directions:
            raise KeyError(f"Edge ({u}, {v}) tidak ditemukan dalam graf.")

        old_weight = self.graph[directions[0][0]][directions[0][1]].get("weight", 1.0)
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

        return self.run(event_data.get("start"), event_data.get("goal"))


AlgorithmRegistry.register("static_prim", StaticPrim)
AlgorithmRegistry.register_alias("prim", "static_prim")