"""The type in which a backend lists its models."""

try:
    from kohakuterrarium.llm.discovery.discovery import DiscoveredModel
except ImportError:  # KohakuTerrarium 2.x
    from kohakuterrarium.llm.discovery import DiscoveredModel

__all__ = ["DiscoveredModel"]
