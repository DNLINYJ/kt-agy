"""Whether KohakuTerrarium asks for a copy of the conversation when a session is copied.

3.0 does, and hands over the place after which to cut it. 2.x lets a copied session go on
with the conversation of its original.
"""

from kohakuterrarium.external.types import INTERFACES

FORKS = frozenset({"fork"}) & INTERFACES
