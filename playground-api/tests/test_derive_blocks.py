import importlib.util
import json
from pathlib import Path

import pytest

pytest.importorskip("PIL")
ROOT = Path(__file__).resolve().parents[2]


def test_derive_blocks_matches_shared_fixture():
    spec = importlib.util.spec_from_file_location("build_atlas", ROOT / "tools" / "build_atlas.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    fx = json.loads((ROOT / "tests" / "fixtures" / "derive_blocks.json").read_text(encoding="utf-8"))
    got = {n: list(f) for n, f in mod.derive_blocks(set(fx["stems"])).items()}
    assert got == fx["blocks"]
