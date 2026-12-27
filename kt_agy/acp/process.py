"""Start, watch and stop one ``agy acp`` process.

Each process is recorded in a pid file: it tells which home is in use, and a later
KT process finds and stops the ones that a KT that is gone left behind.
"""

import asyncio
import json
import os
import shutil
import time
from collections import deque
from contextlib import suppress
from dataclasses import dataclass, field
from pathlib import Path

from kohakuterrarium.utils.logging import get_logger

from kt_agy.errors import AgyNotFoundError, AgyProcessError
from kt_agy.kt.programs import (
    end_program,
    end_recorded,
    identity_of,
    proven,
    runs,
    start_program,
)
from kt_agy.version import check_agy_version

logger = get_logger(__name__)

STREAM_LIMIT = 64 * 1024 * 1024
STDERR_LINES = 40
PID_MARKER = "kt-agy"


def _runnable(candidate: str) -> bool:
    return Path(candidate).is_file() and os.access(candidate, os.X_OK)


def locate_agy(path: str | None = None) -> tuple[str, str]:
    """The ``agy`` binary to run and where it came from.

    The source is ``agy_path``, ``KT_AGY_BIN``, ``PATH`` or ``~/.local/bin``.
    An explicit ``path`` must be runnable; it is never replaced by another agy.
    """
    if path:
        resolved = str(Path(path).expanduser())
        if _runnable(resolved):
            return resolved, "agy_path"
        raise AgyNotFoundError(f"agy_path {path!r} is not a runnable file")
    candidates = [
        (os.environ.get("KT_AGY_BIN"), "KT_AGY_BIN"),
        (shutil.which("agy"), "PATH"),
        (str(Path.home() / ".local" / "bin" / "agy"), "~/.local/bin"),
    ]
    for candidate, source in candidates:
        if candidate and _runnable(candidate):
            return candidate, source
    raise AgyNotFoundError(
        "Cannot find the agy binary. Install Antigravity CLI, or set "
        "agy_path / KT_AGY_BIN to its absolute path."
    )


def find_agy(path: str | None = None) -> str:
    """The ``agy`` binary to run (see :func:`locate_agy`)."""
    return locate_agy(path)[0]


@dataclass
class AgyLaunch:
    """The command line and environment for one ``agy acp`` process."""

    binary: str
    cwd: Path
    add_dirs: list[Path] = field(default_factory=list)
    agent: str | None = None
    gemini_dir: Path | None = None
    app_data_dir: str | None = None
    include_default_customizations: bool | None = None
    sandbox: bool = False
    disable_telemetry: bool = False
    process_per_session: bool = False
    log_file: Path | None = None
    skip_permissions: bool = False
    extra_args: list[str] = field(default_factory=list)
    env: dict[str, str] = field(default_factory=dict)

    def argv(self) -> list[str]:
        args = [self.binary, "acp"]
        for folder in self.add_dirs:
            args += ["--add-dir", str(folder)]
        if self.agent:
            args += ["--agent", self.agent]
        if self.gemini_dir is not None:
            args += ["--gemini-dir", str(self.gemini_dir)]
        if self.app_data_dir is not None:
            args += ["--app-data-dir", self.app_data_dir]
        if self.include_default_customizations is not None:
            value = "true" if self.include_default_customizations else "false"
            args.append(f"--include-default-customizations={value}")
        if self.sandbox:
            args.append("--sandbox")
        if self.disable_telemetry:
            args.append("--disable-telemetry")
        if self.process_per_session:
            args.append("--process-per-session")
        if self.log_file is not None:
            args += ["--log-file", str(self.log_file)]
        if self.skip_permissions:
            args.append("--dangerously-skip-permissions")
        return args + list(self.extra_args)

    def environment(self) -> dict[str, str]:
        env = dict(os.environ)
        env.update(self.env)
        return env


class AgyProcess:
    """A running ``agy acp``: its pipes, its stderr tail and its pid record."""

    def __init__(self, launch: AgyLaunch, pid_dir: Path | None = None):
        self.launch = launch
        self.pid_dir = pid_dir
        self.proc: asyncio.subprocess.Process | None = None
        self.version: tuple[int, int, int] | None = None
        self.stderr_tail: deque[str] = deque(maxlen=STDERR_LINES)
        self._stderr_task: asyncio.Task | None = None
        self._pid_file: Path | None = None

    @property
    def pid(self) -> int | None:
        return self.proc.pid if self.proc is not None else None

    @property
    def running(self) -> bool:
        return self.proc is not None and self.proc.returncode is None

    async def start(self, check_version: bool = True) -> None:
        if check_version:
            self.version = await check_agy_version(self.launch.binary)
        if self.pid_dir is not None:
            await asyncio.to_thread(reap_orphans, self.pid_dir)
        try:
            self.proc = await start_program(
                *self.launch.argv(),
                cwd=str(self.launch.cwd),
                env=self.launch.environment(),
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                limit=STREAM_LIMIT,
            )
        except OSError as exc:
            raise AgyProcessError(f"Cannot start agy acp: {exc}") from exc
        self._stderr_task = asyncio.create_task(self._drain_stderr())
        self._record_pid()
        logger.debug("Started agy acp", pid=self.proc.pid, cwd=str(self.launch.cwd))

    @property
    def stdout(self) -> asyncio.StreamReader:
        assert self.proc is not None and self.proc.stdout is not None
        return self.proc.stdout

    @property
    def stdin(self) -> asyncio.StreamWriter:
        assert self.proc is not None and self.proc.stdin is not None
        return self.proc.stdin

    def stderr_text(self) -> str:
        return "\n".join(self.stderr_tail)

    async def wait(self) -> int:
        assert self.proc is not None
        return await self.proc.wait()

    async def close(self, timeout: float = 5.0) -> int | None:
        """Close stdin and let agy end; then end what is left, with all it started."""
        proc = self.proc
        if proc is None:
            return None
        if proc.returncode is None and proc.stdin is not None:
            try:
                proc.stdin.close()
            except (OSError, RuntimeError):
                pass
        with suppress(asyncio.TimeoutError):
            await asyncio.wait_for(proc.wait(), timeout)
        await end_program(proc)
        if proc.returncode is None:
            logger.warning("agy acp did not exit", pid=proc.pid)
        if self._stderr_task is not None:
            self._stderr_task.cancel()
        self._clear_pid()
        return proc.returncode

    async def _drain_stderr(self) -> None:
        assert self.proc is not None and self.proc.stderr is not None
        while True:
            line = await self.proc.stderr.readline()
            if not line:
                return
            text = line.decode("utf-8", "replace").rstrip()
            if text:
                self.stderr_tail.append(text)
                logger.debug("agy stderr", line=text[:500])

    def _record_pid(self) -> None:
        if self.pid_dir is None or self.proc is None:
            return
        self.pid_dir.mkdir(parents=True, exist_ok=True)
        record = {
            "marker": PID_MARKER,
            "pid": self.proc.pid,
            "identity": identity_of(self.proc.pid),
            "owner": os.getpid(),
            "binary": self.launch.binary,
            "started": time.time(),
        }
        self._pid_file = self.pid_dir / f"{self.proc.pid}.json"
        self._pid_file.write_text(json.dumps(record), encoding="utf-8")

    def _clear_pid(self) -> None:
        if self._pid_file is not None:
            self._pid_file.unlink(missing_ok=True)
            self._pid_file = None


def reap_orphans(pid_dir: Path) -> list[int]:
    """Stop recorded ``agy acp`` processes whose owning KT process is gone.

    Can be to_thread. A record is acted on only when its process is proven to be
    the same one; stale records are deleted. Returns the pids that were ended.
    """
    reaped: list[int] = []
    if not pid_dir.is_dir():
        return reaped
    for record_file in pid_dir.glob("*.json"):
        try:
            record = json.loads(record_file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            record_file.unlink(missing_ok=True)
            continue
        if not isinstance(record, dict) or record.get("marker") != PID_MARKER:
            continue
        if runs(record, "owner"):
            continue
        if proven(record):
            pid = int(record["pid"])
            end_recorded(pid)
            reaped.append(pid)
            logger.info("Stopped an orphaned agy acp", pid=pid)
        record_file.unlink(missing_ok=True)
    return reaped
