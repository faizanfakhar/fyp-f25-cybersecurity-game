"""Versioned prompt templates.

Each prompt is a file named ``<name>.v<N>.md``. The highest version is used,
and its version string is stored with everything it produces, so an admin
can tell which prompt wrote a variant.
"""

from __future__ import annotations

import re
from functools import cache
from pathlib import Path

PROMPT_DIR = Path(__file__).parent
_NAME = re.compile(r"^(?P<name>[a-z]+)\.v(?P<version>\d+)\.md$")


@cache
def load_prompt(name: str) -> tuple[str, str]:
    """Return ``(version, text)`` for the newest version of a prompt."""
    found: list[tuple[int, Path]] = []
    for path in PROMPT_DIR.iterdir():
        match = _NAME.match(path.name)
        if match and match["name"] == name:
            found.append((int(match["version"]), path))
    if not found:
        raise FileNotFoundError(f"No prompt named {name!r}")
    version, path = max(found)
    return f"{name}.v{version}", path.read_text(encoding="utf-8").strip()
