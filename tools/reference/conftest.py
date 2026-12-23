import pytest

from reference.sky import Sky


@pytest.fixture(scope="session")
def sky() -> Sky:
    try:
        return Sky()
    except FileNotFoundError as missing:
        pytest.skip(str(missing))
