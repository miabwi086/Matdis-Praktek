from pathlib import Path

import pytest

from algorithms.registry import AlgorithmRegistry, resolve_algorithm_key
from cases.scenario_loader import ScenarioLoader
from config.settings import CASES_DIR, DEFAULT_ALGORITHM, SCENARIO_FILE_PATTERNS

MST_ALGORITHM_KEYS = frozenset({"spanning_tree", "static_kruskal", "prim", "static_prim"})
MST_RESOLVED_IDS = frozenset({"static_kruskal", "static_prim"})


def _assert_solver_output(yaml_path: Path, is_mst: bool, result, node_count: int, plan: dict, phase: str):
    if is_mst:
        expected_edges = node_count - 1
        assert isinstance(result, list) and len(result) == expected_edges, (
            f"{yaml_path.name}: {phase} MST harus menghasilkan {expected_edges} edge, "
            f"didapat {len(result) if isinstance(result, list) else type(result).__name__}"
        )
    else:
        assert isinstance(result, list) and len(result) >= 2, (
            f"{yaml_path.name}: {phase} tidak valid: {result}"
        )
        assert result[0] == plan["start_node"], (
            f"{yaml_path.name}: {phase} tidak mulai dari start"
        )
        assert result[-1] == plan["goal_node"], (
            f"{yaml_path.name}: {phase} tidak berakhir di goal"
        )


def _discover_scenario_files() -> list:
    files = []
    for pattern in SCENARIO_FILE_PATTERNS:
        files.extend(CASES_DIR.glob(pattern))
    return sorted(set(files))


SCENARIO_FILES = _discover_scenario_files()


@pytest.mark.parametrize("yaml_path", SCENARIO_FILES, ids=lambda p: p.stem)
def test_scenario_pipeline_contract(yaml_path: Path):
    """Audit kontrak data-driven untuk setiap skenario: load, build, run, event, trace."""
    loader = ScenarioLoader(yaml_path)

    metadata = loader.get_metadata()
    assert metadata.get("case_id"), f"{yaml_path.name}: case_id tidak ditemukan"
    assert metadata.get("title"), f"{yaml_path.name}: title tidak ditemukan"

    plan = loader.get_execution_plan()
    assert "start_node" in plan, f"{yaml_path.name}: start_node tidak ditemukan"
    assert "goal_node" in plan, f"{yaml_path.name}: goal_node tidak ditemukan"

    model = loader.build_graph_model()
    G = model.nx_graph
    assert len(G.nodes) > 0, f"{yaml_path.name}: graf tanpa node"
    assert len(G.edges) > 0, f"{yaml_path.name}: graf tanpa edge"
    assert plan["start_node"] in G.nodes, f"{yaml_path.name}: start_node tidak ada di graf"
    assert plan["goal_node"] in G.nodes, f"{yaml_path.name}: goal_node tidak ada di graf"

    algorithm_key = resolve_algorithm_key(None, plan, metadata, DEFAULT_ALGORITHM)
    try:
        resolved_id = AlgorithmRegistry.resolve(algorithm_key)
        solver = AlgorithmRegistry.create(algorithm_key, model)
    except KeyError:
        if algorithm_key in MST_ALGORITHM_KEYS:
            pytest.skip(
                f"{yaml_path.name}: algoritma '{algorithm_key}' belum terdaftar di AlgorithmRegistry "
                "(menunggu implementasi/PR anggota B)"
            )
        raise

    is_mst = resolved_id in MST_RESOLVED_IDS
    result, cost = solver.run(plan["start_node"], plan["goal_node"])
    _assert_solver_output(yaml_path, is_mst, result, len(G.nodes), plan, "rute awal")

    supported_types = getattr(solver, "SUPPORTED_EVENT_TYPES", None)
    for idx, event in enumerate(plan.get("events", []), 1):
        assert event.get("type"), f"{yaml_path.name}: event #{idx} tanpa 'type'"
        assert event.get("description"), f"{yaml_path.name}: event #{idx} tanpa 'description'"

        if supported_types is not None and event["type"] not in supported_types:
            if "target_edge" in event:
                u, v = event["target_edge"]
                assert G.has_edge(u, v), (
                    f"{yaml_path.name}: event #{idx} menunjuk edge ({u}, {v}) yang tidak ada"
                )
            if "target_node" in event:
                assert event["target_node"] in G.nodes, (
                    f"{yaml_path.name}: event #{idx} menunjuk node {event['target_node']} yang tidak ada"
                )
            continue

        event_data = {
            "edge": tuple(event["target_edge"]),
            "new_weight": event["new_weight"],
            "start": plan["start_node"],
            "goal": plan["goal_node"],
        }
        new_result, new_cost = solver.handle_dynamic_event(event_data)
        _assert_solver_output(
            yaml_path, is_mst, new_result, len(G.nodes), plan, f"rute pasca-event #{idx}"
        )

    assert solver.step_count > 0, f"{yaml_path.name}: delta log kosong"
    assert len(solver.delta_logs) == solver.step_count, (
        f"{yaml_path.name}: jumlah log tidak sinkron dengan step_count"
    )
