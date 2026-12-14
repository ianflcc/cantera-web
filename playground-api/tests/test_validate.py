import pytest

from app.sandbox import CodeRejected, validate_code

OK = 'import cantera as c\nw = c.World()\nw.box((0,0,0),(3,3,3),"stone")'


def test_accepts_plain_build():
    validate_code(OK)


def test_rejects_import_os():
    with pytest.raises(CodeRejected):
        validate_code("import os\n" + OK)


def test_rejects_from_import_subprocess():
    with pytest.raises(CodeRejected):
        validate_code("from subprocess import run\n" + OK)


def test_rejects_open_call():
    with pytest.raises(CodeRejected):
        validate_code(OK + '\nopen("/etc/passwd")')


def test_rejects_dunder_attribute():
    with pytest.raises(CodeRejected):
        validate_code(OK + "\n().__class__")


@pytest.mark.parametrize("call", ["exec('1')", "eval('1')", "__import__('os')"])
def test_rejects_exec_eval_import(call):
    with pytest.raises(CodeRejected):
        validate_code(OK + "\n" + call)


def test_rejects_numpy_file_io():
    with pytest.raises(CodeRejected):
        validate_code("import numpy as np\n" + OK + '\nnp.loadtxt("/etc/passwd")')


def test_rejects_missing_w():
    with pytest.raises(CodeRejected):
        validate_code("import cantera as c\nworld = c.World()")


def test_rejects_syntax_error():
    with pytest.raises(CodeRejected):
        validate_code("w = (")


def test_allows_math_random_numpy_imports():
    validate_code("import math, random\nimport numpy as np\nfrom math import pi\n" + OK)


@pytest.mark.parametrize("hostile", [
    'random._os.system("echo hi")',
    'vars(random)["_os"].system("echo hi")',
    'type(w)',
    'dir(w)',
    '__builtins__',
    'np.os.system("echo hi")',
])
def test_rejects_known_escape_routes(hostile):
    with pytest.raises(CodeRejected):
        validate_code("import random\nimport numpy as np\n" + OK + "\n" + hostile)
