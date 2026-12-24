"""The client is tested without the network: a stand-in answers in place of the service."""

import hashlib
import http.client
import io
import json
import urllib.error
from email.message import Message
from pathlib import Path
from typing import Any

import pytest
import wikidata
from collect_people import by_number
from wikidata import Store, batches, fetch, item, unpack

ANSWER = {"results": {"bindings": [{"p": {"type": "uri", "value": "http://x/entity/Q7"}}]}}


@pytest.fixture
def asked(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    queries: list[str] = []

    def answer(query: str) -> bytes:
        queries.append(query)
        return json.dumps(ANSWER).encode()

    monkeypatch.setattr(wikidata, "fetch", answer)
    return queries


def test_an_answer_is_fetched_once_and_then_read_from_the_folder(
    asked: list[str], tmp_path: Path
) -> None:
    first = Store(tmp_path).rows("some", "SELECT 1")
    again = Store(tmp_path).rows("some", "SELECT 1")
    assert first == again == [{"p": "http://x/entity/Q7"}]
    assert asked == ["SELECT 1"]


def test_a_changed_question_is_asked_again(asked: list[str], tmp_path: Path) -> None:
    Store(tmp_path).rows("some", "SELECT 1")
    Store(tmp_path).rows("some", "SELECT 2")
    assert asked == ["SELECT 1", "SELECT 2"]


def test_data_001_every_answer_is_recorded_with_its_licence_and_hash(
    asked: list[str], tmp_path: Path
) -> None:
    """DATA-001"""
    store = Store(tmp_path)
    store.rows("some", "SELECT 1")
    index = json.loads((tmp_path / "SOURCE.json").read_text())
    entry = index["files"]["some.json.zst"]
    content = (tmp_path / "some.json.zst").read_bytes()
    assert index["licence"] == "CC0-1.0"
    assert index["url"] == "https://query.wikidata.org/sparql"
    assert entry["query"] == "SELECT 1"
    assert entry["sha256"] == hashlib.sha256(content).hexdigest()
    assert json.loads(unpack(tmp_path / "some.json.zst")) == ANSWER


def test_an_answer_that_was_cut_off_is_not_kept(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setattr(wikidata, "fetch", lambda _: b'{"results": {"bind')
    with pytest.raises(json.JSONDecodeError):
        Store(tmp_path).rows("some", "SELECT 1")
    assert list(tmp_path.iterdir()) == []


def refusal(code: int, retry_after: str | None = None) -> urllib.error.HTTPError:
    headers = Message()
    if retry_after is not None:
        headers["Retry-After"] = retry_after
    return urllib.error.HTTPError("https://example.org", code, "no", headers, io.BytesIO())


def serve(monkeypatch: pytest.MonkeyPatch, outcomes: list[Any]) -> list[float]:
    """Plays the outcomes in order and returns the list that collects the waits."""
    waits: list[float] = []

    def open_url(_request: object, timeout: float) -> Any:
        outcome = outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return io.BytesIO(outcome)

    monkeypatch.setattr("urllib.request.urlopen", open_url)
    monkeypatch.setattr("time.sleep", waits.append)
    return waits


def test_a_busy_service_is_given_the_time_it_asks_for(monkeypatch: pytest.MonkeyPatch) -> None:
    cut_off = http.client.IncompleteRead(b"half")
    waits = serve(monkeypatch, [refusal(429, "45"), refusal(503), cut_off, b"done"])
    assert fetch("SELECT 1") == b"done"
    pause = wikidata.PAUSE_SECONDS
    assert waits == [pause, 45, pause, 30, pause, 60, pause]


def test_a_question_the_service_calls_wrong_is_not_repeated(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    serve(monkeypatch, [refusal(400)])
    with pytest.raises(urllib.error.HTTPError):
        fetch("SELECT")


def test_items_are_read_from_addresses_and_put_in_order() -> None:
    assert item("http://www.wikidata.org/entity/Q1001") == "Q1001"
    assert by_number(["Q10", "Q9", "Q10", "a3f0unknown"]) == ["Q9", "Q10"]
    assert [list(batch) for batch in batches(["a", "b", "c"], 2)] == [["a", "b"], ["c"]]
