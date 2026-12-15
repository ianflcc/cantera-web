"""Rewrites the ?v=<sha1 of LF-normalized file, 8 hex> cache-busters: shapes/packs in viewer.js, viewer.js and
packs.js in playground.js, playground.js and styles.css in playground.html.  python tools/bust.py"""
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def h(name):
    return hashlib.sha1(ROOT.joinpath(name).read_bytes().replace(b"\r\n", b"\n")).hexdigest()[:8]


def bust(target, names):
    p = ROOT / target
    raw = p.read_bytes().decode("utf-8")
    for n in names:
        file, label = n if isinstance(n, tuple) else (n, n)
        if ROOT.joinpath(file).exists():
            raw = re.sub(rf"({re.escape(label)}\?v=)[0-9a-f]{{8}}", rf"\g<1>{h(file)}", raw)
    p.write_bytes(raw.encode("utf-8"))


bust("viewer.js", ["shapes.js", "packs.js", ("textures/atlas.png", "atlas.png"), ("textures/atlas.json", "atlas.json")])
bust("playground.js", ["viewer.js", "packs.js"])
bust("playground.html", ["playground.js", "styles.css"])
