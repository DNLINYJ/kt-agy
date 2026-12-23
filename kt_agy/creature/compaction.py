"""Notices when agy compacted its context.

agy announces a compaction neither over ACP nor to a hook. After each model
call it reports how much of the context window the conversation uses, and
that number falls sharply when older history was summarized.
"""

# The part of its highest value to which the used context falls at least.
FALL = 0.5


class CompactionWatch:
    """Follows the used context of one agy session."""

    def __init__(self) -> None:
        self._session_id = ""
        self._highest = 0

    def fell_from(self, session_id: str, used: int | None) -> int | None:
        """The tokens used before a compaction that ``used`` shows, else None."""
        if session_id != self._session_id:
            self._session_id, self._highest = session_id, 0
        # agy reports 0 before the first model call.
        if not used:
            return None
        before, self._highest = self._highest, max(self._highest, used)
        if used > before * FALL:
            return None
        self._highest = used
        return before
