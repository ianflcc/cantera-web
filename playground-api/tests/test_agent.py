import pytest

from app.agent import TurnResult, parse_reply, run_turn
from app.sandbox import BuildError
from app.sessions import Session

GOOD = 'import cantera as c\nw = c.World()\nw.box((0,0,0),(2,2,2),"stone")'
GOOD2 = 'import cantera as c\nw = c.World()\nw.box((0,0,0),(2,5,2),"stone")'
BAD = "w = ("


def reply(code, text="Listo."):
    return f"{text}\n\n```python\n{code}\n```"


class Fake:
    """Scripted `complete`: returns the replies in order and records each call."""

    def __init__(self, *replies):
        self.replies = list(replies)
        self.calls = []

    def __call__(self, system, messages):
        self.calls.append((system, [dict(m) for m in messages]))
        return self.replies.pop(0)


def new_session(tmp_path):
    return Session(id="s", dir=tmp_path)


def test_parse_reply_extracts_code():
    text, code = parse_reply("Una torre.\n```python\nw = 1\n```\n")
    assert text == "Una torre." and code == "w = 1"


def test_parse_reply_without_block_raises():
    with pytest.raises(ValueError):
        parse_reply("no code here")


def test_successful_turn_updates_session_code_and_history(tmp_path):
    s = new_session(tmp_path)
    res = run_turn(s, "una torre", tmp_path, Fake(reply(GOOD, "Hecho.")))
    assert isinstance(res, TurnResult) and res.reply == "Hecho." and res.code == GOOD
    assert res.build.blocks == 27
    assert s.code == GOOD and s.last_result is res.build
    assert [m["role"] for m in s.history] == ["user", "assistant"]


def test_failed_build_retries_with_error_then_succeeds(tmp_path):
    fake = Fake(reply(BAD), reply(GOOD))
    s = new_session(tmp_path)
    res = run_turn(s, "una torre", tmp_path, fake)
    assert res.code == GOOD and len(fake.calls) == 2
    last = fake.calls[1][1][-1]
    assert last["role"] == "user" and "Syntax error" in last["content"]
    assert len(s.history) == 2  # retries are not kept in the history


def test_reply_without_code_block_is_retried(tmp_path):
    fake = Fake("lo siento", reply(GOOD))
    assert run_turn(new_session(tmp_path), "x", tmp_path, fake).code == GOOD


def test_gives_up_after_two_retries(tmp_path):
    fake = Fake(reply(BAD), reply(BAD), reply(BAD))
    s = new_session(tmp_path)
    s.code = GOOD
    with pytest.raises(BuildError):
        run_turn(s, "x", tmp_path, fake)
    assert len(fake.calls) == 3 and s.code == GOOD and s.history == []


def test_edit_turn_sends_current_code(tmp_path):
    fake = Fake(reply(GOOD), reply(GOOD2))
    s = new_session(tmp_path)
    run_turn(s, "una torre", tmp_path, fake)
    run_turn(s, "más alta", tmp_path, fake)
    assert GOOD in fake.calls[1][1][-1]["content"] and "más alta" in fake.calls[1][1][-1]["content"]
    assert s.code == GOOD2
