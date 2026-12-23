"""Writes JSON the way the repository's formatter wants it, one row to a line where it fits."""

import json
from typing import Any

_WIDTH = 100


def dump(document: dict[str, Any]) -> str:
    return _block(document, "") + "\n"


def _block(value: Any, indent: str, lead: int = 0) -> str:
    """`lead` is how much of the first line is already taken by the indent and the key."""
    deeper = indent + "  "
    if isinstance(value, dict) and value:
        lines = [
            f"{deeper}{json.dumps(key)}: "
            + _block(item, deeper, len(deeper) + len(json.dumps(key)) + 2)
            for key, item in value.items()
        ]
        return "{\n" + ",\n".join(lines) + f"\n{indent}}}"
    short = json.dumps(value, ensure_ascii=False)
    # One more character for the comma that may follow.
    if not isinstance(value, list) or (_plain(value) and lead + len(short) + 1 <= _WIDTH):
        return short
    if all(isinstance(item, int) for item in value):
        body = _filled(value, deeper)
    else:
        body = ",\n".join(deeper + _block(item, deeper, len(deeper)) for item in value)
    return f"[\n{body}\n{indent}]"


def _plain(row: list[Any]) -> bool:
    return not any(isinstance(item, list | dict) for item in row)


def _filled(numbers: list[int], indent: str) -> str:
    lines, line = [], indent
    for i, number in enumerate(numbers):
        text = str(number) + ("," if i < len(numbers) - 1 else "")
        gap = " " if line != indent else ""
        if gap and len(line) + 1 + len(text) > _WIDTH:
            lines.append(line)
            line, gap = indent, ""
        line += gap + text
    return "\n".join([*lines, line])
