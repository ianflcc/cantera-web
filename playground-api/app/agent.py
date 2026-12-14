"""The agent: ask the model for a full script, build it, feed errors back."""
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import cantera

from app.sandbox import BuildError, BuildResult, run_build
from app.sessions import Session

MODEL = "claude-sonnet-5-5"
MAX_TOKENS = 4000
MAX_RETRIES = 2
HISTORY_KEEP = 8  # messages kept per session (4 exchanges)

RULES = """

# Playground rules

You are the build agent of the cantera playground. The user describes a Minecraft
structure in natural language and you build it with cantera.

- Reply in the user's language with 1-3 short sentences, then exactly ONE ```python block.
- The script must start with `import cantera as c`, create the world as `w = c.World()`
  and build everything on `w`. Do NOT call w.save or w.render: the playground does it.
- Allowed imports: cantera, math, random, numpy. No files, network, open, exec or eval.
- Keep the build under 1,000,000 blocks and aim for a size that reads well in a picture.
- When the user asks to change the current build, return the FULL updated script (not a diff).
  The current script is provided with each request.
"""

_system = None


def system_prompt() -> str:
    global _system
    if _system is None:
        _system = cantera.guide() + RULES
    return _system


class LLMUnavailable(Exception):
    """The model API failed or is not configured."""


@dataclass
class TurnResult:
    reply: str
    code: str
    build: BuildResult


_BLOCK = re.compile(r"```python\s*\n(.*?)```", re.S)


def parse_reply(text: str) -> tuple[str, str]:
    m = _BLOCK.search(text)
    if not m:
        raise ValueError("The reply has no ```python block")
    return _BLOCK.sub("", text).strip(), m.group(1).strip()


def _user_message(message: str, code: str) -> str:
    if not code:
        return message
    return f"Current script:\n```python\n{code}\n```\n\nRequest: {message}"


def run_turn(session: Session, message: str, out_dir: Path,
             complete: Callable[[str, list], str]) -> TurnResult:
    """One chat turn: model → build → on failure show the model the error, up to MAX_RETRIES."""
    with session.lock:
        messages = session.history[-HISTORY_KEEP:] + [
            {"role": "user", "content": _user_message(message, session.code)}
        ]
        error = None
        for _ in range(MAX_RETRIES + 1):
            text = complete(system_prompt(), messages)
            try:
                explanation, code = parse_reply(text)
                build = run_build(code, out_dir)
            except (ValueError, BuildError) as e:
                error = e if isinstance(e, BuildError) else BuildError(str(e))
                messages += [
                    {"role": "assistant", "content": text},
                    {"role": "user", "content": f"That failed: {error}\nReturn the full corrected script in one ```python block."},
                ]
                continue
            session.code = code
            session.last_result = build
            session.history = (session.history + [
                {"role": "user", "content": message},
                {"role": "assistant", "content": text},
            ])[-HISTORY_KEEP:]
            return TurnResult(explanation, code, build)
        raise error


def anthropic_complete(api_key: str) -> Callable[[str, list], str]:
    """The real `complete`, backed by the Anthropic API."""
    import anthropic

    client = anthropic.Anthropic(api_key=api_key, max_retries=1, timeout=60) if api_key else None

    def complete(system: str, messages: list) -> str:
        if client is None:
            raise LLMUnavailable("ANTHROPIC_API_KEY is not set")
        try:
            r = client.messages.create(model=MODEL, max_tokens=MAX_TOKENS, system=system, messages=messages)
        except anthropic.APIError as e:
            raise LLMUnavailable(str(e)) from None
        return "".join(b.text for b in r.content if b.type == "text")

    return complete


def openrouter_complete(api_key: str, model: str, transport=None) -> Callable[[str, list], str]:
    """`complete` backed by OpenRouter (OpenAI-style API), for testing with free models."""
    import httpx

    def complete(system: str, messages: list) -> str:
        try:
            with httpx.Client(transport=transport, timeout=120) as client:
                r = client.post(
                    "https://openrouter.ai/api/v1/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}"},
                    json={"model": model, "max_tokens": MAX_TOKENS,
                          "messages": [{"role": "system", "content": system}] + messages},
                )
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"] or ""
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
            raise LLMUnavailable(str(e)) from None

    return complete


def default_complete() -> Callable[[str, list], str]:
    """OpenRouter when OPENROUTER_API_KEY is set (model: PLAYGROUND_MODEL), else Anthropic."""
    import os

    if os.environ.get("OPENROUTER_API_KEY"):
        model = os.environ.get("PLAYGROUND_MODEL", "nvidia/nemotron-3-ultra-550b-a55b:free")
        return openrouter_complete(os.environ["OPENROUTER_API_KEY"], model)
    return anthropic_complete(os.environ.get("ANTHROPIC_API_KEY", ""))
