"""Tes Minimum Spanning Tree: Kruskal vs Prim vs oracle networkx.

Yang dicek:
- hasil adalah pohon rentang (N-1 edge, tanpa siklus, menjangkau semua node)
- total bobot Kruskal == Prim == networkx.minimum_spanning_tree
- kontrak kunci log (INITIALIZATION / EDGE_ADDED / EDGE_REJECTED)
- event dinamis (ubah bobot edge) tetap menghasilkan MST yang benar
- Kasus 9: 22 node, 21 edge MST, total bobot 36
"""

import networkx as nx
import pytest

import algorithms.spanning_tree.static_kruskal  # noqa: F401  (memicu register)
import algorithms.spanning_tree.static_prim  # noqa: F401  (memicu register)
import algorithms.spanning_tree.subtree_repair  # noqa: F401  (memicu register)
from algorithms.registry import AlgorithmRegistry
from algorithms.spanning_tree.static_kruskal import StaticKruskal
from algorithms.spanning_tree.static_prim import StaticPrim
from algorithms.spanning_tree.subtree_repair import SubtreeRepair
from cases.scenario_loader import ScenarioLoader
from config.settings import BASE_DIR, CASES_DIR, SCENARIO_FILE_PATTERNS
from core.graph_model import SpatialGraphModel

ALGORITHMS = [
    ("kruskal", StaticKruskal),
    ("prim", StaticPrim),
    ("subtree_repair", SubtreeRepair),
]
MST_KEYS = {
    "spanning_tree",
    "static_kruskal",
    "static_prim",
    "prim",
    "subtree_repair",
    "repair",
}

CASE_09 = CASES_DIR / "case_09_kebocoran_gas.yaml"
ADVANCED_MST = CASES_DIR / "advanced" / "case_04_mst_sensor_mesh.yaml"

TABEL_EDGE = BASE_DIR / "docs" / "tabel_edge.md"

CASE_09_NODES = 22
CASE_09_MST_EDGES = 21
CASE_09_TOTAL = 36


# --------------------------------------------------------------------------
# Helper
# --------------------------------------------------------------------------
def _discover_mst_scenarios() -> list:
    files = []
    for pattern in SCENARIO_FILE_PATTERNS:
        for path in CASES_DIR.glob(pattern):
            plan = ScenarioLoader(path).get_execution_plan()
            if plan.get("algorithm") in MST_KEYS:
                files.append(path)
    if ADVANCED_MST.exists():
        files.append(ADVANCED_MST)
    return sorted(set(files))


MST_SCENARIOS = _discover_mst_scenarios()


def _load(path):
    loader = ScenarioLoader(path)
    return loader.build_graph_model(), loader.get_execution_plan()


def _run(cls, path):
    model, plan = _load(path)
    solver = cls(model)
    edges, total = solver.run(plan["start_node"], plan["goal_node"])
    return solver, edges, total


def _oracle_total(graph) -> float:
    mst = nx.minimum_spanning_tree(graph.to_undirected(), weight="weight")
    return mst.size(weight="weight")


def _as_tree(graph, mst_edges) -> nx.Graph:
    tree = nx.Graph()
    tree.add_nodes_from(graph.nodes())
    tree.add_weighted_edges_from(mst_edges)
    return tree


def _synthetic_model() -> SpatialGraphModel:
    """Graf 6 node dengan MST yang bisa dihitung tangan (total = 14)."""
    model = SpatialGraphModel()
    for i in range(6):
        model.add_spatial_node(i, f"N{i}", (float(i), 0.0))
    for u, v, w in [
        (0, 1, 4), (0, 2, 3), (1, 2, 1), (1, 3, 2),
        (2, 3, 4), (3, 4, 2), (4, 5, 6), (3, 5, 7),
    ]:
        model.add_weighted_edge(u, v, w)
    return model


# --------------------------------------------------------------------------
# Pohon rentang & total bobot (semua skenario MST)
# --------------------------------------------------------------------------
def test_ada_skenario_mst():
    assert MST_SCENARIOS, "Tidak ada skenario MST yang ditemukan"
    assert CASE_09 in MST_SCENARIOS, "case_09 belum memakai algorithm: spanning_tree"


@pytest.mark.parametrize("name,cls", ALGORITHMS, ids=[n for n, _ in ALGORITHMS])
@pytest.mark.parametrize("path", MST_SCENARIOS, ids=lambda p: p.stem)
def test_hasil_adalah_pohon_rentang(path, name, cls):
    solver, edges, total = _run(cls, path)
    graph = solver.graph
    undirected = graph.to_undirected()

    assert nx.is_connected(undirected), f"{path.name}: graf tidak terhubung"
    assert len(edges) == graph.number_of_nodes() - 1, f"{name}: jumlah edge MST != N-1"

    tree = _as_tree(graph, edges)
    assert nx.is_tree(tree), f"{name}: hasil bukan pohon (ada siklus / tidak terhubung)"

    for u, v, w in edges:
        assert undirected.has_edge(u, v), f"{name}: edge ({u}, {v}) tidak ada di graf"
        assert undirected[u][v]["weight"] == pytest.approx(w)

    assert total == pytest.approx(sum(w for _, _, w in edges))


@pytest.mark.parametrize("path", MST_SCENARIOS, ids=lambda p: p.stem)
def test_total_semua_algoritma_sama_oracle(path):
    oracle = None
    totals = {}
    for name, cls in ALGORITHMS:
        solver, _, total = _run(cls, path)
        if oracle is None:
            oracle = _oracle_total(solver.graph)
        totals[name] = total
        assert total == pytest.approx(oracle), f"{name}: total != oracle"

    first_total = next(iter(totals.values()))
    for name, total in totals.items():
        assert total == pytest.approx(first_total), f"{name} != {first_total}"


# --------------------------------------------------------------------------
# Kasus 9
# --------------------------------------------------------------------------
@pytest.mark.parametrize("name,cls", ALGORITHMS, ids=[n for n, _ in ALGORITHMS])
def test_kasus_9_22_node_21_edge_total_36(name, cls):
    solver, edges, total = _run(cls, CASE_09)

    assert solver.graph.number_of_nodes() == CASE_09_NODES
    assert len(edges) == CASE_09_MST_EDGES
    assert total == pytest.approx(CASE_09_TOTAL)


def _edge_set(edges) -> set:
    return {tuple(sorted((u, v))) for u, v, _ in edges}


def _edges_ya_dari_tabel() -> set:
    """Baca kolom 'masuk MST' = ya dari docs/tabel_edge.md (acuan kontrak bagian 5)."""
    result = set()
    for line in TABEL_EDGE.read_text(encoding="utf-8").splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 4 and cells[0].isdigit() and cells[1].isdigit():
            if cells[3].lower() == "ya":
                result.add(tuple(sorted((int(cells[0]), int(cells[1])))))
    return result


def test_kasus_9_pohon_semua_algoritma_sama_tabel_a():
    """Dengan aturan seri kontrak, MST Kasus 9 unik: semua algoritma harus identik."""
    acuan = _edges_ya_dari_tabel()
    assert len(acuan) == CASE_09_MST_EDGES, "tabel_edge.md: jumlah edge 'ya' != 21"

    for name, cls in ALGORITHMS:
        _, edges, _ = _run(cls, CASE_09)
        assert _edge_set(edges) == acuan, f"{name} != tabel_edge.md"


# --------------------------------------------------------------------------
# Kontrak log
# --------------------------------------------------------------------------
@pytest.mark.parametrize("name,cls", ALGORITHMS, ids=[n for n, _ in ALGORITHMS])
@pytest.mark.parametrize("path", MST_SCENARIOS, ids=lambda p: p.stem)
def test_kontrak_log(path, name, cls):
    solver, edges, total = _run(cls, path)
    logs = solver.delta_logs

    assert solver.step_count == len(logs)
    assert logs[0]["event_type"] == "INITIALIZATION"
    assert {"total_edges", "sorted_edges"} <= set(logs[0]["mutations"])

    added = [l for l in logs if l["event_type"] == "EDGE_ADDED"]
    assert len(added) == len(edges)
    for i, log in enumerate(added, start=1):
        m = log["mutations"]
        assert {"added_edge", "weight", "current_mst_count", "total_cost"} <= set(m)
        assert m["current_mst_count"] == i
    assert added[-1]["mutations"]["total_cost"] == pytest.approx(total)

    for log in (l for l in logs if l["event_type"] == "EDGE_REJECTED"):
        assert {"rejected_edge", "weight", "reason"} <= set(log["mutations"])


@pytest.mark.parametrize("path", MST_SCENARIOS, ids=lambda p: p.stem)
def test_prim_mencatat_semua_edge_non_pohon_sebagai_ditolak(path):
    solver, edges, _ = _run(StaticPrim, path)
    n_edges = nx.Graph(solver.graph.to_undirected()).number_of_edges()
    rejected = [l for l in solver.delta_logs if l["event_type"] == "EDGE_REJECTED"]

    assert len(rejected) == n_edges - len(edges)
    assert all(l["mutations"]["reason"] == "CYCLE" for l in rejected)


# --------------------------------------------------------------------------
# Graf sintetis: nilai tangan, start node, event dinamis
# --------------------------------------------------------------------------
@pytest.mark.parametrize("name,cls", ALGORITHMS, ids=[n for n, _ in ALGORITHMS])
def test_graf_sintetis_total_14(name, cls):
    solver = cls(_synthetic_model())
    edges, total = solver.run(0, 5)

    assert len(edges) == 5
    assert total == pytest.approx(14)


@pytest.mark.parametrize("start", range(6))
def test_prim_total_tidak_bergantung_start_node(start):
    _, total = StaticPrim(_synthetic_model()).run(start, 5)
    assert total == pytest.approx(14)


@pytest.mark.parametrize("target_edge,new_weight", [((1, 2), 50.0), ((2, 3), 0.5)])
@pytest.mark.parametrize("name,cls", ALGORITHMS, ids=[n for n, _ in ALGORITHMS])
def test_event_dinamis_sesuai_oracle(name, cls, target_edge, new_weight):
    model = _synthetic_model()
    solver = cls(model)
    solver.run(0, 5)

    edges, total = solver.handle_dynamic_event(
        {"edge": target_edge, "new_weight": new_weight, "start": 0, "goal": 5}
    )

    assert len(edges) == 5
    assert nx.is_tree(_as_tree(solver.graph, edges))
    assert total == pytest.approx(_oracle_total(solver.graph))


def test_event_dinamis_semua_algoritma_sama():
    totals = []
    for _, cls in ALGORITHMS:
        solver = cls(_synthetic_model())
        solver.run(0, 5)
        _, total = solver.handle_dynamic_event(
            {"edge": (1, 2), "new_weight": 50.0, "start": 0, "goal": 5}
        )
        totals.append(total)

    for total in totals[1:]:
        assert totals[0] == pytest.approx(total)


@pytest.mark.parametrize("name,cls", [("subtree_repair", SubtreeRepair)])
def test_event_dinamis_beruntun_sesuai_oracle(name, cls):
    """Uji rangkaian event dinamis (naik/turun pada tree & non-tree edge)."""
    solver = cls(_synthetic_model())
    solver.run(0, 5)

    events = [
        ((1, 2), 50.0),   # tree edge naik -> perlu pengganti
        ((2, 3), 0.5),    # non-tree edge turun -> cycle swap
        ((3, 4), 1.0),    # tree edge turun -> MST tetap
        ((0, 1), 100.0),  # non-tree edge naik -> MST tetap
        ((4, 5), 20.0),   # tree edge naik -> diganti (3, 5)
        ((1, 2), 0.2),    # non-tree edge turun lagi -> cycle swap
    ]
    for target_edge, new_weight in events:
        edges, total = solver.handle_dynamic_event(
            {"edge": target_edge, "new_weight": new_weight, "start": 0, "goal": 5}
        )
        assert len(edges) == 5, f"{name}: jumlah edge != 5 setelah {target_edge}={new_weight}"
        assert nx.is_tree(_as_tree(solver.graph, edges)), f"{name}: hasil bukan pohon"
        assert total == pytest.approx(_oracle_total(solver.graph)), (
            f"{name}: total {total} != oracle setelah {target_edge}={new_weight}"
        )


# --------------------------------------------------------------------------
# Registry
# --------------------------------------------------------------------------
def test_registry_alias():
    assert AlgorithmRegistry.resolve("static_prim") == "static_prim"
    assert AlgorithmRegistry.resolve("prim") == "static_prim"
    assert AlgorithmRegistry.resolve("spanning_tree") == "static_kruskal"
    assert AlgorithmRegistry.resolve("subtree_repair") == "subtree_repair"
    assert AlgorithmRegistry.resolve("repair") == "subtree_repair"
    assert isinstance(AlgorithmRegistry.create("prim", _synthetic_model()), StaticPrim)
    assert isinstance(AlgorithmRegistry.create("repair", _synthetic_model()), SubtreeRepair)