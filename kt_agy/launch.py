"""Command lines that run a ``kt_agy`` module in a process of its own.

agy starts the MCP bridge and the hook command itself, with the Python that runs
KohakuTerrarium. That Python imports installed KT packages through KT's package
loader, not through its own path, so each command first puts this package's
folder on the import path and then runs the module.

KohakuTerrarium's app on a phone has no Python that could be started. There bash runs
``shell/helper.sh``, which carries the lines to KohakuTerrarium and back.
"""

import os
import shutil
import sys
from pathlib import Path

PACKAGE_ROOT = str(Path(__file__).resolve().parent.parent)
HELPER = Path(__file__).resolve().parent / "shell" / "helper.sh"


def starts_python() -> bool:
    """Whether another program can start the Python that runs KohakuTerrarium."""
    return os.environ.get("KT_PROFILE", "").strip().lower() != "mobile"


def helper_argv(role: str, args: list[str]) -> tuple[str, list[str]]:
    """The command and arguments that run the shell helper as ``role``."""
    return shutil.which("bash") or "bash", [str(HELPER), role, *args]


def bootstrap(module: str) -> str:
    """Python source that makes ``kt_agy`` importable and runs ``module`` as ``__main__``."""
    return (
        "import runpy, sys; "
        f"sys.path.insert(0, {PACKAGE_ROOT!r}); "
        f"runpy.run_module({module!r}, run_name='__main__', alter_sys=True)"
    )


def module_argv(
    module: str, args: list[str], python: str | None = None
) -> tuple[str, list[str]]:
    """The command and arguments that run ``module`` with ``args``."""
    return python or sys.executable, ["-c", bootstrap(module), *args]
