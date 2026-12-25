"""``package_node``: asks ``ui.node`` where the creatures run.

KohakuTerrarium 2.x has it not: there the creatures run in the process of the server.
"""

from typing import Any

from fastapi import Depends

from kt_agy.ui import node

try:
    from kohakuterrarium.api.ext import package_node
except ImportError:
    from kohakuterrarium.api.ext import current_engine

    class _ThisProcess:
        """The functions of ``ui.node``, called here."""

        def __init__(self, engine: Any) -> None:
            self._engine = engine

        async def call(self, function: str) -> Any:
            return getattr(node, function)(self._engine)

        async def call_all(self, function: str) -> list[Any]:
            return [await self.call(function)]

    def package_node(engine: Any = Depends(current_engine)) -> _ThisProcess:
        return _ThisProcess(engine)


__all__ = ["package_node"]
