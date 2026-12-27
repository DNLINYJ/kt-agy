"""How KohakuTerrarium starts and ends a program, and knows it again by a record.

3.0 ends a program with all it started, also when KohakuTerrarium itself is ended by
force, and tells by its start whether a process is the recorded one. 2.x ends the
program's group (its tree on Windows) and knows it again by its command line, on Windows
not at all. Each ability is asked for by itself: a nightly may have only some of them.
"""

import asyncio
import ctypes
import inspect
import os
import signal
import subprocess
import sys
from contextlib import suppress
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from kohakuterrarium.builtins.tools.subprocess import shell_utils

try:
    from kohakuterrarium.utils.process.identity import Match, identity, match
except ImportError:
    Match = identity = match = None

_SYNCHRONIZE = 0x100000
_STILL_RUNS = 258

_start = getattr(shell_utils, "start_process_tree", None)
# Whether nothing that a program started outlives it or KohakuTerrarium.
ENDS_ALL = _start is not None and (
    "leaves_nothing" in inspect.signature(_start).parameters
)

end_program = shell_utils.terminate_process_tree


async def start_program(*argv: str, **options: Any) -> asyncio.subprocess.Process:
    """Start a program that :func:`end_program` ends with what it started."""
    if ENDS_ALL:
        options["leaves_nothing"] = True
    if _start is not None:
        return await _start(*argv, **options)
    if sys.platform == "win32":
        options["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        options["start_new_session"] = True
    return await asyncio.create_subprocess_exec(*argv, **options)


def identity_of(pid: int) -> str | None:
    """What a record keeps to know the process ``pid`` again."""
    return identity(pid) if identity is not None else None


def runs(record: dict[str, Any], who: str) -> bool:
    """Whether the ``who`` ("pid" or "owner") of a record may still run."""
    if match is None:
        return _is_taken(int(record.get(who) or 0))
    return not _compare(record, who).ended


def proven(record: dict[str, Any]) -> bool:
    """Whether the ``pid`` of a record certainly is the program it was made for."""
    if match is not None:
        return _compare(record, "pid") is Match.SAME
    pid = int(record.get("pid") or 0)
    # A loader may stand before the binary, and name the file behind a link.
    name = Path(str(record.get("binary"))).name
    return _is_taken(pid) and f"{name} acp" in _command_of(pid)


def end_recorded(pid: int) -> None:
    """End a program of a KohakuTerrarium that is gone. Blocking."""
    if sys.platform != "win32":
        with suppress(ProcessLookupError, PermissionError):
            os.killpg(pid, signal.SIGTERM)
        return
    subprocess.run(
        ["taskkill", "/PID", str(pid), "/T", "/F"],
        stdin=subprocess.DEVNULL,
        capture_output=True,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )


def _compare(record: dict[str, Any], who: str) -> Any:
    started = record.get("started")
    at = datetime.fromtimestamp(started, timezone.utc) if started else None
    known = record.get("identity") if who == "pid" else None
    return match(int(record.get(who) or 0), known, at)


def _is_taken(pid: int) -> bool:
    """Whether any process has this id."""
    if pid <= 0:
        return False
    if sys.platform == "win32":
        kernel32 = ctypes.WinDLL("kernel32")
        kernel32.OpenProcess.restype = ctypes.c_void_p
        handle = ctypes.c_void_p(kernel32.OpenProcess(_SYNCHRONIZE, False, pid))
        if not handle:
            return False
        try:
            return kernel32.WaitForSingleObject(handle, 0) == _STILL_RUNS
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
    except PermissionError:
        return True
    except OSError:
        return False
    return True


def _command_of(pid: int) -> str:
    """The command line of ``pid`` from ``ps``, "" where there is none."""
    if sys.platform == "win32":
        return ""
    try:
        return subprocess.run(
            ["ps", "-ww", "-o", "command=", "-p", str(pid)],
            capture_output=True,
            text=True,
            timeout=5,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return ""
