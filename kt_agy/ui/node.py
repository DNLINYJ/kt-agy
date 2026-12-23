"""What the dashboard asks where the creatures run (``ui.node`` in kohaku.yaml)."""

from pathlib import Path
from typing import Any

from kt_agy.creature import AgyCreature
from kt_agy.creature.registry import live_home_roots


def creatures(engine: Any) -> list[dict[str, Any]]:
    """The running ``AgyCreature``s of the engine, one row each."""
    return [
        _row(creature)
        for creature in engine.list_creatures()
        if isinstance(creature.agent, AgyCreature)
    ]


def homes_in_use(engine: Any) -> list[str]:
    """The homes of every agy creature open in this process."""
    return sorted(str(root) for root in live_home_roots())


def _row(creature: Any) -> dict[str, Any]:
    agent = creature.agent
    store = getattr(agent, "session_store", None)
    path = getattr(store, "path", None) if store is not None else None
    return {
        "creature_id": creature.creature_id,
        "name": creature.name,
        "graph_id": creature.graph_id,
        "status": creature.status,
        "session_file": str(path) if path else None,
        "session_name": Path(path).stem if path else None,
        **agent.agy_snapshot(),
    }
