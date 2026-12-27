"""Version floor, launch flags, process stop and orphan reaping."""

import asyncio
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from kt_agy.acp.process import (
    AgyLaunch,
    AgyProcess,
    find_agy,
    locate_agy,
    reap_orphans,
)
from kt_agy.errors import AgyNotFoundError, AgyProcessError, AgyVersionError
from kt_agy.kt.programs import ENDS_ALL, identity_of, runs
from kt_agy.version import (
    check_agy_version,
    parse_version,
    read_version,
    require_supported,
)


def test_parse_and_floor():
    assert parse_version("agy 1.5.20\n") == (1, 5, 20)
    assert parse_version("Antigravity CLI v2.0.1 (abc)") == (2, 0, 1)
    with pytest.raises(AgyVersionError):
        parse_version("unknown")
    require_supported((1, 5, 0))
    require_supported((2, 0, 0))
    with pytest.raises(
        AgyVersionError, match=r"1\.4\.99 is too old.*>= 1\.5\.0"
    ) as old:
        require_supported((1, 4, 99))
    assert old.value.refusal == {"kind": "program", "note": str(old.value)}


async def test_read_version_from_binary(fake_agy):
    assert await read_version(str(fake_agy.binary)) == (1, 5, 20)
    fake_agy.version("0.9.1")
    with pytest.raises(AgyVersionError):
        await check_agy_version(str(fake_agy.binary))
    with pytest.raises(AgyProcessError):
        await read_version("/no/such/agy")


def test_find_agy(fake_agy, monkeypatch, tmp_path):
    assert find_agy(str(fake_agy.binary)) == str(fake_agy.binary)
    monkeypatch.setenv("KT_AGY_BIN", str(fake_agy.binary))
    assert find_agy() == str(fake_agy.binary)
    monkeypatch.delenv("KT_AGY_BIN")
    monkeypatch.setenv("PATH", str(tmp_path / "empty"))
    monkeypatch.setenv("HOME", str(tmp_path / "home"))
    with pytest.raises(AgyNotFoundError) as missing:
        find_agy()
    assert missing.value.refusal["kind"] == "program"
    monkeypatch.setenv("KT_AGY_BIN", str(fake_agy.binary))
    with pytest.raises(AgyNotFoundError, match="agy_path"):
        find_agy(str(tmp_path / "missing" / "agy"))


@pytest.mark.skipif(os.name == "nt", reason="links and names are those of POSIX")
def test_locate_agy_names_its_source(fake_agy, monkeypatch, tmp_path):
    binary = str(fake_agy.binary)
    monkeypatch.setenv("HOME", str(tmp_path / "home"))
    monkeypatch.setenv("PATH", str(tmp_path / "empty"))
    assert locate_agy(binary) == (binary, "agy_path")
    monkeypatch.setenv("KT_AGY_BIN", binary)
    assert locate_agy() == (binary, "KT_AGY_BIN")
    monkeypatch.delenv("KT_AGY_BIN")
    monkeypatch.setenv("PATH", str(fake_agy.binary.parent))
    assert locate_agy() == (binary, "PATH")
    monkeypatch.setenv("PATH", str(tmp_path / "empty"))
    local = tmp_path / "home" / ".local" / "bin"
    local.mkdir(parents=True)
    (local / "agy").symlink_to(fake_agy.binary)
    assert locate_agy() == (str(local / "agy"), "~/.local/bin")


def test_launch_argv_and_env(tmp_path):
    launch = AgyLaunch(
        binary="/bin/agy",
        cwd=tmp_path,
        add_dirs=[Path("/a"), Path("/b")],
        agent="kt-main",
        gemini_dir=Path("/g"),
        app_data_dir="appdata",
        include_default_customizations=False,
        sandbox=True,
        disable_telemetry=True,
        process_per_session=True,
        log_file=Path("/l.log"),
        extra_args=["--x"],
        env={"K": "V"},
    )
    assert launch.argv() == [
        "/bin/agy",
        "acp",
        "--add-dir",
        str(Path("/a")),
        "--add-dir",
        str(Path("/b")),
        "--agent",
        "kt-main",
        "--gemini-dir",
        str(Path("/g")),
        "--app-data-dir",
        "appdata",
        "--include-default-customizations=false",
        "--sandbox",
        "--disable-telemetry",
        "--process-per-session",
        "--log-file",
        str(Path("/l.log")),
        "--x",
    ]
    assert "--dangerously-skip-permissions" not in launch.argv()
    assert AgyLaunch(binary="a", cwd=tmp_path).argv() == ["a", "acp"]
    assert launch.environment()["K"] == "V"


def _dead_pid() -> int:
    proc = subprocess.Popen([sys.executable, "-c", "pass"])
    proc.wait()
    return proc.pid


# A KT with one agy, which hangs until it is ended by force.
KT = """
import asyncio, sys, time
from pathlib import Path
from kt_agy.acp.process import AgyLaunch, AgyProcess

async def main():
    agy = AgyProcess(AgyLaunch(binary=sys.argv[1], cwd=Path(sys.argv[2])))
    await agy.start(check_version=False)
    print("ready", flush=True)
    time.sleep(60)

asyncio.run(main())
"""


def is_running(pid: int) -> bool:
    return runs({"pid": pid}, "pid")


async def _left(fake_agy) -> int:
    def told() -> list[int]:
        return [m["left"] for m in fake_agy.received() if "left" in m]

    await _until(told)
    return told()[0]


async def _until(holds) -> None:
    end = asyncio.get_running_loop().time() + 20
    while not holds():
        assert asyncio.get_running_loop().time() < end
        await asyncio.sleep(0.05)


@pytest.mark.skipif(not ENDS_ALL, reason="this KohakuTerrarium cannot do it")
@pytest.mark.parametrize("ended", ["agy is closed", "KT is killed"])
async def test_what_agy_started_ends_with_it(fake_agy, tmp_path, ended):
    fake_agy.mode("leaves")
    if ended == "agy is closed":
        agy = AgyProcess(AgyLaunch(binary=str(fake_agy.binary), cwd=tmp_path))
        await agy.start(check_version=False)
        left = await _left(fake_agy)
        assert is_running(left)
        assert await agy.close() == 0
    else:
        kt = subprocess.Popen(
            [sys.executable, "-c", KT, str(fake_agy.binary), str(tmp_path)]
        )
        left = await _left(fake_agy)
        assert is_running(left)
        kt.kill()
        kt.wait()
    await _until(lambda: not is_running(left))


@pytest.mark.skipif(
    os.name == "nt" and identity_of(os.getpid()) is None,
    reason="2.2 does not know a process again on Windows",
)
@pytest.mark.parametrize("written_by", ["this version", "0.1.2"])
async def test_reap_orphans_stops_only_orphaned_agy(fake_agy, tmp_path, written_by):
    fake_agy.mode("idle")
    pid_dir = tmp_path / "pids"
    orphan = AgyProcess(AgyLaunch(binary=str(fake_agy.binary), cwd=tmp_path), pid_dir)
    await orphan.start(check_version=False)
    record = pid_dir / f"{orphan.pid}.json"
    data = json.loads(record.read_text())
    assert data["owner"] == os.getpid()
    assert reap_orphans(pid_dir) == []
    data["owner"] = _dead_pid()
    if written_by == "0.1.2":
        del data["identity"]
    record.write_text(json.dumps(data))
    (pid_dir / "999999.json").write_text(
        json.dumps(
            {"marker": "kt-agy", "pid": 999999, "owner": _dead_pid(), "binary": "x"}
        )
    )
    (pid_dir / "broken.json").write_text("{")
    live_owner = dict(data, pid=1, owner=os.getppid())
    (pid_dir / "1.json").write_text(json.dumps(live_owner))
    reaped = await asyncio.to_thread(reap_orphans, pid_dir)
    assert reaped == [orphan.pid]
    await asyncio.wait_for(orphan.proc.wait(), 10)
    assert sorted(p.name for p in pid_dir.iterdir()) == ["1.json"]
    await orphan.close()


async def test_reap_ignores_a_reused_pid(tmp_path):
    pid_dir = tmp_path / "pids"
    pid_dir.mkdir()
    sleeper = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
    try:
        record = {
            "marker": "kt-agy",
            "pid": sleeper.pid,
            "owner": _dead_pid(),
            "binary": "/x/agy",
        }
        (pid_dir / f"{sleeper.pid}.json").write_text(json.dumps(record))
        assert reap_orphans(pid_dir) == []
        assert is_running(sleeper.pid)
        assert list(pid_dir.iterdir()) == []
    finally:
        sleeper.kill()
        sleeper.wait()
