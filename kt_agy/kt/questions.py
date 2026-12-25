"""How KohakuTerrarium asks the user before a tool call of agy.

3.0 is told the call and asks with its own card. 2.x shows the title, the details and
the options it is given.
"""

from typing import Any

from kohakuterrarium.external.types import HookDecision

# 3.0 also says whether the user already agreed to the call.
KNOWS_CALLS = hasattr(HookDecision, "agreed")


def about_call(**call: Any) -> dict[str, Any]:
    """The arguments that tell KohakuTerrarium the call, where it takes them."""
    return call if KNOWS_CALLS else {}


def agreed(decision: HookDecision) -> bool:
    """Whether the user was asked about this very call and said yes."""
    return KNOWS_CALLS and decision.agreed
