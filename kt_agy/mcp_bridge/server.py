"""Stdio MCP server that agy launches; forwards tool listing and calls to KT.

Run as ``python -m kt_agy.mcp_bridge.server --channel <file> [--scope S]``.
Each ``tools/list`` asks KT afresh, and a lost channel is reopened from the
connection file on the next request. A call whose connection broke is not sent
again, because KT may have run it.
"""

import argparse
import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from pathlib import Path
from typing import Any

import mcp.types as types
from mcp.server.lowlevel import NotificationOptions, Server
from mcp.server.stdio import stdio_server

from kohakuterrarium.utils.logging import get_logger

from kt_agy.channel.client import ChannelClient
from kt_agy.channel.protocol import (
    METHOD_TOOLS_CALL,
    METHOD_TOOLS_LIST,
    ROLE_BRIDGE,
    channel_path,
)
from kt_agy.errors import BridgeError, BridgeLostError
from kt_agy.mcp_bridge.host import ImagePart, ToolResult, ToolSpec

logger = get_logger(__name__)

SERVER_NAME = "kt"
OUTCOME_UNKNOWN = (
    "The outcome of this call is unknown: the connection to KohakuTerrarium broke "
    "while it ran, so it may have done its work. Look at what it should have changed "
    "before you repeat it."
)


class ChannelLink:
    """The bridge's connection to KT, reopened when it drops."""

    def __init__(self, path: Path, scope: str):
        self.path = path
        self.scope = scope
        self._client: ChannelClient | None = None
        self._lock = asyncio.Lock()

    async def request(self, method: str, params: dict[str, Any]) -> Any:
        client = await self._connected()
        try:
            return await client.request(method, {"scope": self.scope, **params})
        except BridgeLostError:
            self._client = None
            if method != METHOD_TOOLS_LIST:
                raise
            client = await self._connected()
            return await client.request(method, {"scope": self.scope, **params})

    async def close(self) -> None:
        if self._client is not None:
            await self._client.close()
            self._client = None

    async def _connected(self) -> ChannelClient:
        async with self._lock:
            if self._client is None or self._client.closed:
                self._client = await ChannelClient.connect_file(self.path, ROLE_BRIDGE)
            return self._client


class DirectLink:
    """The same as :class:`ChannelLink` inside KohakuTerrarium, without a connection."""

    def __init__(self, answer: Callable[[str, dict[str, Any]], Awaitable], scope: str):
        self._answer = answer
        self.scope = scope

    async def request(self, method: str, params: dict[str, Any]) -> Any:
        try:
            return await self._answer(method, {"scope": self.scope, **params})
        except ValueError as exc:
            raise BridgeError(str(exc)) from exc


def mcp_content(result: ToolResult) -> list[types.TextContent | types.ImageContent]:
    content: list[types.TextContent | types.ImageContent] = []
    for part in result.parts:
        if isinstance(part, ImagePart):
            content.append(
                types.ImageContent(
                    type="image", data=part.data, mimeType=part.mime_type
                )
            )
        else:
            content.append(types.TextContent(type="text", text=part.text))
    return content


def build_server(link: ChannelLink | DirectLink, name: str = SERVER_NAME) -> Server:
    """The MCP server whose handlers forward to ``link``."""
    server: Server = Server(name)

    @server.list_tools()
    async def _list_tools() -> list[types.Tool]:
        reply = await link.request(METHOD_TOOLS_LIST, {})
        tools = []
        for item in (reply or {}).get("tools") or []:
            spec = ToolSpec.from_wire(item)
            tools.append(
                types.Tool(
                    name=spec.name,
                    description=spec.description,
                    inputSchema=spec.input_schema,
                )
            )
        return tools

    @server.call_tool(validate_input=False)
    async def _call_tool(tool: str, arguments: dict[str, Any]) -> types.CallToolResult:
        try:
            reply = await link.request(
                METHOD_TOOLS_CALL, {"name": tool, "arguments": arguments or {}}
            )
            result = ToolResult.from_wire(reply or {})
        except BridgeLostError as exc:
            logger.warning("KT channel broke during a call", tool=tool, error=str(exc))
            result = ToolResult.text(OUTCOME_UNKNOWN, True)
        except BridgeError as exc:
            logger.warning("KT tool call failed on the channel", error=str(exc))
            result = ToolResult.text(f"KohakuTerrarium is not reachable: {exc}", True)
        return types.CallToolResult(
            content=mcp_content(result), isError=result.is_error
        )

    return server


async def serve(path: Path, scope: str, name: str = SERVER_NAME) -> None:
    link = ChannelLink(path, scope)
    try:
        await _run(build_server(link, name))
    finally:
        await link.close()


async def _run(server: Server, *streams: Any) -> None:
    options = server.create_initialization_options(
        notification_options=NotificationOptions(tools_changed=True)
    )
    async with stdio_server(*streams) as (read_stream, write_stream):
        await server.run(read_stream, write_stream, options)


class _Lines:
    """A connection as the two text files that ``stdio_server`` reads and writes."""

    def __init__(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
        self._reader = reader
        self._writer = writer

    async def __aiter__(self) -> AsyncIterator[str]:
        while line := await self._reader.readline():
            yield line.decode("utf-8", "replace")

    async def write(self, text: str) -> None:
        self._writer.write(text.encode())

    async def flush(self) -> None:
        await self._writer.drain()


async def serve_lines(
    link: DirectLink,
    reader: asyncio.StreamReader,
    writer: asyncio.StreamWriter,
    name: str = SERVER_NAME,
) -> None:
    """Speak MCP on a connection that the shell helper joins to agy."""
    lines = _Lines(reader, writer)
    await _run(build_server(link, name), lines, lines)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="kt-agy-mcp-bridge")
    parser.add_argument("--channel", help="KT channel connection file")
    parser.add_argument("--scope", default="default", help="KT tool set to serve")
    parser.add_argument("--name", default=SERVER_NAME, help="MCP server name")
    args = parser.parse_args(argv)
    asyncio.run(serve(channel_path(args.channel), args.scope, args.name))


if __name__ == "__main__":
    main()
