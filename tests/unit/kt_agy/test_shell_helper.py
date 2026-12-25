"""The helper that stands in for Python on a phone, run by the real bash."""

import asyncio
import json
import os
import shutil

import pytest
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from kt_agy.channel.server import ChannelServer
from kt_agy.mcp_bridge.config import bridge_config_entry
from kt_agy.mcp_bridge.host import FunctionToolHost, ToolResult, ToolSpec
from kt_agy.workspace.hook_host import HookDecision
from kt_agy.workspace.hooks import hook_command

pytestmark = pytest.mark.skipif(
    os.name == "nt" or not shutil.which("bash"), reason="needs bash"
)


class Hooks:
    async def pre_tool_use(self, call):
        if call.tool_name == "broken":
            raise RuntimeError("no answer")
        return HookDecision("deny", reason=f"not {call.args['path']}")

    async def on_event(self, event, payload):
        return {"decision": event}


@pytest.fixture
async def channel(tmp_path, monkeypatch):
    monkeypatch.setenv("KT_PROFILE", "mobile")
    host = FunctionToolHost()

    async def echo(args):
        return ToolResult.text(args["text"])

    host.add(ToolSpec("echo", "Echo.", {"type": "object"}), echo)
    path = tmp_path / "channel.json"
    server = ChannelServer(path, tool_hosts={"default": host}, hook_host=Hooks())
    await server.start()
    yield server, path
    await server.close()


async def test_agy_calls_the_tools_of_kt_through_it(channel):
    entry = bridge_config_entry(channel[1], name="kt", eager_tools=[])
    assert "helper.sh" in entry["args"][0]
    start = {key: entry[key] for key in ("command", "args", "env")}
    # Longer than one block of a pipe, with line breaks and letters of several bytes.
    text = "über\n" * 40_000
    async with stdio_client(StdioServerParameters(**start)) as streams:
        async with ClientSession(*streams) as session:
            await asyncio.wait_for(session.initialize(), 20)
            assert [t.name for t in (await session.list_tools()).tools] == ["echo"]
            answer = await session.call_tool("echo", {"text": text})
    assert answer.content[0].text == text


async def _hook(command: str, payload: dict) -> dict:
    process = await asyncio.create_subprocess_shell(
        command, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE
    )
    said = json.dumps(payload, indent=1).encode()
    out, _ = await asyncio.wait_for(process.communicate(said), 20)
    return json.loads(out)


async def test_a_hook_is_answered_and_denies_when_nobody_answers(channel):
    server, path = channel
    command = hook_command(path, "PreToolUse")
    call = {"toolCall": {"name": "write", "args": {"path": "a b"}}}
    assert await _hook(command, call) == {"decision": "deny", "reason": "not a b"}
    broken = {"toolCall": {"name": "broken", "args": {}}}
    assert (await _hook(command, broken))["decision"] == "deny"
    await server.close()
    assert (await _hook(command, call))["decision"] == "deny"
