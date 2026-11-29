from typing import Any, Dict

from core.base_algorithm import BaseGraphAlgorithm
from core.simulation_runner import RerouteResult, SimulationObserver, SimulationResult
from core.visualizer import SimpleGraphVisualizer


class ConsoleReportObserver(SimulationObserver):

    def on_initial_route(self, result: SimulationResult) -> None:
        print(f"=== RUNNING SIMULATION: {result.metadata['title']} ===")
        print(f"Algorithm: {result.algorithm_name}")
        print(f"-> Rute Awal  : {result.initial_path} (Cost: {result.initial_cost})")

    def on_reroute(self, result: SimulationResult, reroute: RerouteResult) -> None:
        print(f"\n[EVENT INJECTED] {reroute.description}")
        print(f"-> Rute Baru  : {reroute.path} (Cost: {reroute.cost})")

    def on_event_skipped(self, result: SimulationResult, event: Dict[str, Any]) -> None:
        print(
            f"\n[EVENT SKIPPED] {event.get('type')} "
            f"tidak didukung oleh {result.algorithm_name} (butuh algoritma kategori lain)."
        )


def _is_mst_edges(path) -> bool:
    """True jika hasil algoritma berupa daftar edge MST (tuple) bukan daftar node."""
    if not isinstance(path, list) or len(path) == 0:
        return False
    first = path[0]
    return isinstance(first, (tuple, list)) and len(first) >= 2


def _edge_pairs(path) -> list:
    """Ubah daftar edge (u, v, w) atau (u, v) menjadi daftar pasangan (u, v)."""
    pairs = []
    for item in path:
        if isinstance(item, (tuple, list)) and len(item) >= 2:
            pairs.append((item[0], item[1]))
    return pairs


class VisualizerSnapshotObserver(SimulationObserver):

    def __init__(self, graph: Any):
        self.visualizer = SimpleGraphVisualizer(graph)

    def on_initial_route(self, result: SimulationResult) -> None:
        if _is_mst_edges(result.initial_path):
            self.visualizer.draw_snapshot(
                title=(
                    f"Kondisi Normal - {result.metadata['title']}\n"
                    f"MST Total Cost: {result.initial_cost}"
                ),
                active_edges=_edge_pairs(result.initial_path),
            )
        else:
            self.visualizer.draw_snapshot(
                title=(
                    f"Kondisi Normal - {result.metadata['title']}\n"
                    f"Rute Awal: {result.initial_path} (Cost: {result.initial_cost})"
                ),
                active_path=result.initial_path,
            )

    def on_reroute(self, result: SimulationResult, reroute: RerouteResult) -> None:
        if _is_mst_edges(reroute.path):
            self.visualizer.draw_snapshot(
                title=(
                    f"Event: {reroute.description}\n"
                    f"MST Baru Total Cost: {reroute.cost}"
                ),
                active_edges=_edge_pairs(reroute.path),
                highlighted_edge=reroute.target_edge,
            )
        else:
            self.visualizer.draw_snapshot(
                title=(
                    f"Event: {reroute.description}\n"
                    f"Rute Baru: {reroute.path} (Cost: {reroute.cost})"
                ),
                active_path=reroute.path,
                highlighted_edge=reroute.target_edge,
            )


class TraceExportObserver(SimulationObserver):

    def __init__(self, solver: BaseGraphAlgorithm):
        self.solver = solver

    def on_complete(self, result: SimulationResult) -> None:
        filename = f"output_{result.metadata['case_id']}.json"
        saved_path = self.solver.export_trace_json(
            filename,
            metadata={**result.metadata, "algorithm": result.algorithm_name},
        )
        print(f"\n[SUCCESS] Quantitative Trace Log exported to: {saved_path}")
