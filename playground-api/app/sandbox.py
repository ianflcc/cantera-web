"""Validation and execution of LLM-generated cantera scripts."""
import ast

ALLOWED_IMPORTS = {"cantera", "math", "random", "numpy"}
BANNED_NAMES = {
    "open", "exec", "eval", "compile", "__import__", "input",
    "globals", "locals", "getattr", "setattr",
}
# numpy can read and write files; the build script never needs to.
BANNED_ATTRS = {
    "load", "loadtxt", "genfromtxt", "fromfile", "memmap", "save", "savez",
    "savetxt", "tofile", "ctypeslib", "f2py", "lib", "testing",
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
        elif isinstance(node, ast.Name) and node.id in BANNED_NAMES:
            raise CodeRejected(f"`{node.id}` is not allowed")
        elif isinstance(node, ast.Attribute):
            if node.attr.startswith("__"):
                raise CodeRejected("Dunder attributes are not allowed")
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
