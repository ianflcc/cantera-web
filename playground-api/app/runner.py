"""Subprocess entry point: python -I runner.py <code_file> <out_dir>

Runs one generated script, then writes renders, exports and result.json into
out_dir. Failures exit non-zero with a short reason on stderr. Imports only the
stdlib and cantera so it works under `-I` from any directory.
"""
import json
import shutil
import sys
import traceback
from pathlib import Path

MAX_BLOCKS = 1_000_000
SHELL_CAP = 20_000  # the web viewer is for small builds
RENDER_SIZE = (640, 480)


def fail(msg: str) -> None:
    print(msg, file=sys.stderr)
    sys.exit(1)


def block_network() -> None:
    import socket

    def blocked(*_a, **_k):
        raise OSError("Network access is blocked in the sandbox")

    socket.socket = blocked
    socket.create_connection = blocked
    socket.getaddrinfo = blocked


def limit_memory() -> None:
    try:
        import resource
    except ImportError:  # Windows
        return
    two_gb = 2 * 1024**3
    resource.setrlimit(resource.RLIMIT_AS, (two_gb, two_gb))


def run_script(code: str, filename: str):
    import cantera

    scope = {"__name__": "__build__", "c": cantera}
    try:
        exec(compile(code, filename, "exec"), scope)
    except Exception as e:
        line = next((f.lineno for f in reversed(traceback.extract_tb(e.__traceback__)) if f.filename == filename), None)
        where = f" (line {line})" if line else ""
        fail(f"{type(e).__name__}: {e}{where}")
    w = scope.get("w")
    if w is None or not hasattr(w, "stats"):
        fail("`w` is not a cantera World")
    return w


def base_name(name: str) -> str:
    return name.removeprefix("minecraft:").split("[")[0]


# Only these carry states into the viewer palette, with Minecraft's defaults filled in.
SHAPE_STATES = {
    "_stairs": (("facing", "north"), ("half", "bottom"), ("shape", "straight")),
    "_slab": (("type", "bottom"),),
}


def palette_key(block) -> str:
    """`oak_stairs[facing=north,half=bottom,shape=straight]` for stairs and slabs, else the plain name."""
    name = base_name(str(block))
    for suffix, states in SHAPE_STATES.items():
        if name.endswith(suffix):
            props = dict(block.properties)
            return f"{name}[{','.join(f'{k}={props.get(k, d)}' for k, d in states)}]"
    return name


def grouped_materials(w) -> list:
    """Block counts by name: stairs facing north and east are both `oak_stairs`."""
    counts: dict = {}
    for name, k in w.materials():
        base = base_name(name)
        counts[base] = counts.get(base, 0) + k
    return sorted(counts.items(), key=lambda m: -m[1])


def shell_data(w, cap: int = SHELL_CAP) -> dict:
    """Blocks that touch air, for the browser viewer. `w.exposed()` yields only
    (N, 3) coordinates, so names come from `w.get`. Past `cap` the build is not
    drawn at all: `{"too_large": True, "total": N}`."""
    coords = w.exposed()
    total = len(coords)
    if total > cap:
        return {"too_large": True, "total": total}
    palette: dict = {}
    blocks = []
    for x, y, z in coords.tolist():
        i = palette.setdefault(palette_key(w.get((x, y, z))), len(palette))
        blocks.append([x, y, z, i])
    return {"palette": list(palette), "blocks": blocks, "total": total, "too_large": False}


def main() -> None:
    code_file, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
    code = code_file.read_text(encoding="utf-8")
    block_network()
    limit_memory()
    w = run_script(code, "<build>")

    stats = w.stats()
    if stats.blocks == 0:
        fail("The world is empty: the script placed no blocks")
    if stats.blocks > MAX_BLOCKS:
        fail(f"Build too large: {stats.blocks} blocks (max {MAX_BLOCKS}). Make it smaller")

    size = stats.bounds.size
    issues = [str(i) for i in w.check().issues]
    shell = shell_data(w)
    if not shell["too_large"]:
        w.render(str(out_dir / "iso.png"), view="iso", size=RENDER_SIZE)
    (out_dir / "shell.json").write_text(json.dumps(shell), encoding="utf-8")
    w.save(str(out_dir / "build.schem"))
    w.save(str(out_dir / "build.litematic"))
    if code_file.resolve() != (out_dir / "build.py").resolve():
        shutil.copyfile(code_file, out_dir / "build.py")

    result = {
        "dims": [size.x, size.y, size.z],
        "blocks": stats.blocks,
        "materials": grouped_materials(w),
        "issues": issues,
    }
    (out_dir / "result.json").write_text(json.dumps(result), encoding="utf-8")


if __name__ == "__main__":
    main()
