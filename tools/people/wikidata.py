"""Asks the public Wikidata query service one small question at a time and keeps every answer.

An answer is stored compressed under its name and never fetched twice. SOURCE.json in the same
folder records the query, date, size and hash of each one.
"""

import hashlib
import http.client
import json
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Iterator, Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ENDPOINT = "https://query.wikidata.org/sparql"
USER_AGENT = "asteroid-data-builder/0.1"
LICENCE = "CC0-1.0"
PAUSE_SECONDS = 1.5
# The service stops a query after 60 seconds.
TIMEOUT_SECONDS = 75
WAITS_SECONDS = (10, 30, 60, 120, 300)
RETRY_CODES = (429, 500, 502, 503, 504)

Row = dict[str, str]


class Store:
    """The folder that holds the answers."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        self.index_file = folder / "SOURCE.json"
        self.index: dict[str, Any] = (
            json.loads(self.index_file.read_text())
            if self.index_file.exists()
            else {"source": "Wikidata", "url": ENDPOINT, "licence": LICENCE, "files": {}}
        )

    def rows(self, name: str, query: str) -> list[Row]:
        """The answer to a query, from the folder when it is there, otherwise from the service."""
        file = self.folder / f"{name}.json.zst"
        known = self.index["files"].get(file.name)
        if known is None or known["query"] != query:
            self._save(file, query, fetch(query))
        return plain_rows(json.loads(unpack(file)))

    def _save(self, file: Path, query: str, body: bytes) -> None:
        plain_rows(json.loads(body))  # An answer that was cut off is not kept.
        packed = subprocess.run(
            ["zstd", "-19", "-q", "-c"], input=body, capture_output=True, check=True
        ).stdout
        _write(file, packed)
        self.index["files"][file.name] = {
            "query": query,
            "fetched": datetime.now(UTC).isoformat(timespec="seconds"),
            "bytes": len(packed),
            "sha256": hashlib.sha256(packed).hexdigest(),
        }
        _write(self.index_file, json.dumps(self.index, indent=1, ensure_ascii=False).encode())

    def last_day(self) -> str:
        return str(max(entry["fetched"] for entry in self.index["files"].values())[:10])

    def digest(self) -> str:
        """One hash for all answers together, so a build can name exactly what it read."""
        files = self.index["files"]
        lines = "".join(f"{name} {files[name]['sha256']}\n" for name in sorted(files))
        return hashlib.sha256(lines.encode()).hexdigest()


def _write(file: Path, content: bytes) -> None:
    """Replaces a file in one step, so stopping the tool never leaves half of one."""
    part = file.with_suffix(".part")
    part.write_bytes(content)
    part.replace(file)


def unpack(file: Path) -> bytes:
    return subprocess.run(["zstd", "-dcq", str(file)], capture_output=True, check=True).stdout


def plain_rows(answer: dict[str, Any]) -> list[Row]:
    return [
        {name: str(cell["value"]) for name, cell in row.items()}
        for row in answer["results"]["bindings"]
    ]


def fetch(query: str) -> bytes:
    request = urllib.request.Request(
        ENDPOINT,
        data=urllib.parse.urlencode({"query": query}).encode(),
        headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json"},
    )
    for wait in (*WAITS_SECONDS, None):
        time.sleep(PAUSE_SECONDS)
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
                return bytes(response.read())
        except urllib.error.HTTPError as error:
            if wait is None or error.code not in RETRY_CODES:
                raise
            asked = error.headers.get("Retry-After", "")
            time.sleep(max(wait, int(asked) if asked.isdigit() else 0))
        # HTTPException is an answer that stopped halfway.
        except (urllib.error.URLError, http.client.HTTPException, TimeoutError):
            if wait is None:
                raise
            time.sleep(wait)
    raise AssertionError("unreachable")


def item(uri: str) -> str:
    """Q-number from an entity address."""
    return uri.rsplit("/", 1)[-1]


def items(text: str) -> frozenset[str]:
    """Q-numbers written with spaces between them."""
    return frozenset(text.split())


def batches(items: Sequence[str], size: int) -> Iterator[Sequence[str]]:
    for start in range(0, len(items), size):
        yield items[start : start + size]
