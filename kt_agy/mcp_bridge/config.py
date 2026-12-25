"""How agy is told to launch the bridge: ACP ``mcpServers`` and mcp_config entries."""

import os
from pathlib import Path
from typing import Any

from kt_agy.acp.client import stdio_mcp_server
from kt_agy.channel.protocol import CHANNEL_ENV
from kt_agy.launch import helper_argv, module_argv, starts_python

BRIDGE_MODULE = "kt_agy.mcp_bridge.server"


def bridge_argv(
    channel_file: Path,
    scope: str = "default",
    name: str = "kt",
    python: str | None = None,
) -> tuple[str, list[str]]:
    """The command and args that start the bridge for ``scope``."""
    if python is None and not starts_python():
        return helper_argv("mcp", [str(channel_file), scope, name])
    return module_argv(
        BRIDGE_MODULE,
        ["--channel", str(channel_file), "--scope", scope, "--name", name],
        python,
    )


def bridge_session_server(
    channel_file: Path,
    scope: str = "default",
    name: str = "kt",
    python: str | None = None,
) -> dict[str, Any]:
    """The bridge as one ACP ``session/new`` ``mcpServers`` entry."""
    command, args = bridge_argv(channel_file, scope, name, python)
    return stdio_mcp_server(name, command, args, _environment(channel_file))


def _environment(channel_file: Path) -> dict[str, str]:
    known = {CHANNEL_ENV: str(channel_file)}
    if not starts_python():
        known["PATH"] = os.environ.get("PATH", "")
    return known


def bridge_config_entry(
    channel_file: Path,
    scope: str = "default",
    name: str = "kt",
    python: str | None = None,
    eager_tools: list[str] | None = None,
    timeout_seconds: int | None = None,
) -> dict[str, Any]:
    """The bridge as an ``mcp_config.json`` ``mcpServers`` value."""
    command, args = bridge_argv(channel_file, scope, name, python)
    entry: dict[str, Any] = {
        "command": command,
        "args": args,
        "env": _environment(channel_file),
    }
    if eager_tools:
        entry["tools"] = {tool: {"eager": True} for tool in eager_tools}
    if timeout_seconds is not None:
        entry["timeoutSeconds"] = timeout_seconds
    return entry
