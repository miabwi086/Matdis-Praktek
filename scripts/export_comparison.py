"""Jalankan semua algoritma MST (Kruskal, Prim, Subtree Repair)
pada satu skenario MST (default: Kasus 9), lalu simpan:

- visualizer/samples/kasus9_kruskal.json        (trace lengkap untuk website)
- visualizer/samples/kasus9_prim.json           (trace lengkap untuk website)
- visualizer/samples/kasus9_subtree_repair.json (trace lengkap untuk website)
- visualizer/samples/perbandingan.json          (ringkasan angka untuk website)
- docs/hasil_perbandingan.md                    (tabel siap tempel ke laporan bagian 3)

Trace ditulis dengan nama file sendiri di output/, jadi TIDAK menimpa
output/output_<case_id>.json dari run_simulation.

Pemakaian:
    python -m scripts.export_comparison
    python -m scripts.export_comparison cases/scenarios/case_09_kebocoran_gas.yaml --repeats 500
"""

import argparse
import json
import shutil
import statistics
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

import algorithms.spanning_tree  # noqa: F401  (memicu register semua algoritma MST)
from algorithms.registry import AlgorithmRegistry
from cases.scenario_loader import ScenarioLoader
from config.settings import BASE_DIR, CASES_DIR, ENSURE_ASCII, JSON_INDENT
from core.simulation_runner import SimulationRunner

DEFAULT_YAML = CASES_DIR / "case_09_kebocoran_gas.yaml"
SAMPLES_DIR = BASE_DIR / "visualizer" / "samples"
DOCS_DIR = BASE_DIR / "docs"

# (label untuk nama file/website, registry key, nama tampil)
ALGORITHMS = [
    ("kruskal", "static_kruskal", "Kruskal"),
    ("prim", "static_prim", "Prim"),
    ("subtree_repair", "subtree_repair", "Subtree Repair"),
]


def _count(solver, event_type: str) -> int:
    return sum(1 for log in solver.delta_logs if log["event_type"] == event_type)


def export_trace(loader: ScenarioLoader, registry_key: str, label: str) -> Dict[str, Any]:
    """Jalankan lewat SimulationRunner (termasuk event di YAML), lalu simpan trace."""
    metadata = loader.get_metadata()
    plan = loader.get_execution_plan()
    solver = AlgorithmRegistry.create(registry_key, loader.build_graph_model())

    result = SimulationRunner(solver=solver, plan=plan, metadata=metadata).execute()

    case_id = metadata.get("case_id", "case")
    saved = solver.export_trace_json(
        f"output_{case_id}_{label}.json",
        metadata={**metadata, "algorithm": result.algorithm_name},
    )
    SAMPLES_DIR.mkdir(parents=True, exist_ok=True)
    target = SAMPLES_DIR / f"kasus9_{label}.json"
    shutil.copyfile(saved, target)

    after_events = result.reroutes[-1].cost if result.reroutes else None
    return {
        "trace_file": str(target.relative_to(BASE_DIR)).replace("\\", "/"),
        "total_after_events": after_events,
        "events_applied": len(result.reroutes),
        "events_skipped": len(result.skipped_events),
    }


def measure_initial_run(
    loader: ScenarioLoader, registry_key: str, display: str, repeats: int
) -> Dict[str, Any]:
    """Ukur run awal saja (tanpa event) pada graf yang selalu baru."""
    plan = loader.get_execution_plan()
    start, goal = plan["start_node"], plan["goal_node"]

    timings: List[float] = []
    solver = None
    edges, total = [], 0.0
    for _ in range(repeats):
        solver = AlgorithmRegistry.create(registry_key, loader.build_graph_model())
        t0 = time.perf_counter()
        edges, total = solver.run(start, goal)
        timings.append((time.perf_counter() - t0) * 1000)

    return {
        "algorithm": display,
        "registry_key": registry_key,
        "mst_edges": len(edges),
        "total_cost": round(total, 4),
        "steps": solver.step_count,
        "edges_added": _count(solver, "EDGE_ADDED"),
        "edges_rejected": _count(solver, "EDGE_REJECTED"),
        "median_ms": round(statistics.median(timings), 4),
        "min_ms": round(min(timings), 4),
        "repeats": repeats,
        "mst": [[u, v, w] for u, v, w in edges],
    }


def build_markdown(summary: Dict[str, Any]) -> str:
    rows = summary["algorithms"]
    lines = [
        f"Kasus: `{summary['case_id']}` ({summary['nodes']} node, "
        f"{summary['graph_edges']} edge pada graf).",
        "",
        "| Algoritma | Edge MST | Total bobot | Step log | Edge ditolak | Waktu run (ms, median) |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in rows.values():
        lines.append(
            f"| {r['algorithm']} | {r['mst_edges']} | {r['total_cost']} | {r['steps']} | "
            f"{r['edges_rejected']} | {r['median_ms']:.4f} |"
        )
    same = "sama" if summary["same_total"] else "BERBEDA (periksa implementasi!)"
    algo_names = ", ".join(r["algorithm"] for r in rows.values())
    lines += [
        "",
        f"Total bobot semua algoritma ({algo_names}) {same}. "
        f"Waktu adalah median dari {summary['repeats']} kali run pada graf yang dibangun ulang.",
        "",
    ]
    return "\n".join(lines)


def main(argv: Optional[List[str]] = None) -> None:
    parser = argparse.ArgumentParser(prog="scripts.export_comparison")
    parser.add_argument("scenario", nargs="?", default=str(DEFAULT_YAML))
    parser.add_argument("--repeats", type=int, default=200)
    args = parser.parse_args(argv)

    loader = ScenarioLoader(args.scenario)
    metadata = loader.get_metadata()
    graph = loader.build_graph_model().nx_graph

    summary: Dict[str, Any] = {
        "case_id": metadata.get("case_id"),
        "title": metadata.get("title"),
        "nodes": graph.number_of_nodes(),
        "graph_edges": graph.to_undirected().number_of_edges(),
        "repeats": args.repeats,
        "algorithms": {},
    }

    for label, key, display in ALGORITHMS:
        stats = measure_initial_run(loader, key, display, args.repeats)
        stats.update(export_trace(loader, key, label))
        summary["algorithms"][label] = stats

    totals = {round(s["total_cost"], 6) for s in summary["algorithms"].values()}
    summary["same_total"] = len(totals) == 1

    SAMPLES_DIR.mkdir(parents=True, exist_ok=True)
    with open(SAMPLES_DIR / "perbandingan.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=JSON_INDENT, ensure_ascii=ENSURE_ASCII)

    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    markdown = build_markdown(summary)
    (DOCS_DIR / "hasil_perbandingan.md").write_text(markdown, encoding="utf-8")

    print(markdown)
    trace_names = ", ".join(f"kasus9_{label}.json" for label, _, _ in ALGORITHMS)
    print(
        f"[SUCCESS] Tersimpan di visualizer/samples/ ({trace_names}, "
        "perbandingan.json) dan docs/hasil_perbandingan.md"
    )


if __name__ == "__main__":
    main()