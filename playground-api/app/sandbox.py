"""Validation and execution of LLM-generated cantera scripts."""
import ast

ALLOWED_IMPORTS = {"cantera", "math", "random", "numpy"}
BANNED_NAMES = {
    "open", "exec", "eval", "compile", "__import__", "input",
    "globals", "locals", "getattr", "setattr",
    "vars", "dir", "type", "delattr", "breakpoint", "help", "exit", "quit",
}
# numpy can read and write files; the build script never needs to.
BANNED_ATTRS = {
    "load", "loadtxt", "genfromtxt", "fromfile", "memmap", "save", "savez",
    "savetxt", "tofile", "ctypeslib", "f2py", "lib", "testing",
    "os", "sys", "system", "popen", "subprocess", "builtins", "modules",
}


class CodeRejected(Exception):
    """The script breaks a rule; the message is safe to show the LLM."""


def validate_code(code: str) -> None:
    try:
        tree = ast.parse(code)
    except SyntaxError as e:
        raise CodeRejected(f"Syntax error on line {e.lineno}: {e.msg}") from None

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for a in node.names:
                _check_module(a.name)
        elif isinstance(node, ast.ImportFrom):
            if node.level or not node.module:
                raise CodeRejected("Relative imports are not allowed")
            _check_module(node.module)
        elif isinstance(node, ast.Name) and (node.id in BANNED_NAMES or node.id.startswith("__")):
            raise CodeRejected(f"`{node.id}` is not allowed")
        elif isinstance(node, ast.Attribute):
            if node.attr.startswith("_"):  # random._os, numpy._core, __class__ ...
                raise CodeRejected("Private and dunder attributes are not allowed")
            if node.attr in BANNED_ATTRS:
                raise CodeRejected(f"`.{node.attr}` is not allowed")

    if not any(_assigns_w(n) for n in tree.body):
        raise CodeRejected("The script must assign the world to a variable named `w` (w = c.World())")


def _check_module(name: str) -> None:
    if name.split(".")[0] not in ALLOWED_IMPORTS:
        raise CodeRejected(f"Import of `{name}` is not allowed; only cantera, math, random and numpy")


def _assigns_w(node: ast.stmt) -> bool:
    targets = []
    if isinstance(node, ast.Assign):
        targets = node.targets
    elif isinstance(node, (ast.AnnAssign, ast.AugAssign)):
        targets = [node.target]
    return any(isinstance(t, ast.Name) and t.id == "w" for t in targets)


# --- execution -------------------------------------------------------------

import json
import os
import shutil
import subprocess
import sys
import tempfile
import uuid
from dataclasses import dataclass
from pathlib import Path

TIMEOUT_S = 20
RUNNER = Path(__file__).with_name("runner.py")
FILE_NAMES = ("iso.png", "build.schem", "build.litematic", "build.py")
OPTIONAL = {"iso.png"}  # not drawn when the build is too big for the web viewer


class BuildError(Exception):
    """The build failed; the message is safe to show the LLM and the user."""


@dataclass
class BuildResult:
    dims: tuple[int, int, int]
    blocks: int
    materials: list[tuple[str, int]]
    issues: list[str]
    files: dict[str, Path]
    shell: dict


def _child_env() -> dict[str, str]:
    """Nothing from the parent env except what Windows needs to start Python."""
    return {k: os.environ[k] for k in ("SYSTEMROOT", "TEMP", "TMP") if k in os.environ}


def run_build(code: str, out_dir: Path, *, _validate: bool = True) -> BuildResult:
    """Validate and run `code`; on success the artifacts replace those in out_dir."""
    if _validate:
        try:
            validate_code(code)
        except CodeRejected as e:
            raise BuildError(str(e)) from None

    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix=f".build-{uuid.uuid4().hex[:8]}-", dir=out_dir))
    try:
        script = work / "build.py"
        script.write_text(code, encoding="utf-8", newline="\n")
        try:
            proc = subprocess.run(
                [sys.executable, "-I", str(RUNNER), str(script), str(work)],
                env=_child_env(), cwd=work, timeout=TIMEOUT_S,
                capture_output=True, text=True,
            )
        except subprocess.TimeoutExpired:
            raise BuildError(
                f"The script took longer than {TIMEOUT_S} seconds and was stopped: "
                "the build is too big for the playground, make it much smaller"
            ) from None
        if proc.returncode != 0:
            reason = (proc.stderr or "").strip().splitlines()
            raise BuildError("\n".join(reason[-5:])[:1500] or "The build crashed")

        data = json.loads((work / "result.json").read_text(encoding="utf-8"))
        shell = json.loads((work / "shell.json").read_text(encoding="utf-8"))
        names = [n for n in FILE_NAMES if n not in OPTIONAL or (work / n).exists()]
        for name in FILE_NAMES:
            if name in names:
                os.replace(work / name, out_dir / name)
            else:
                (out_dir / name).unlink(missing_ok=True)
        return BuildResult(
            dims=tuple(data["dims"]), blocks=data["blocks"],
            materials=[tuple(m) for m in data["materials"]], issues=data["issues"],
            files={n: out_dir / n for n in names}, shell=shell,
        )
    finally:
        shutil.rmtree(work, ignore_errors=True)
