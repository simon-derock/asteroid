from pathlib import Path

import pytest
from day_features import Positions

KERNEL_NAME = "de440s.bsp"


@pytest.fixture(scope="session")
def positions() -> Positions:
    """The planets from 1849 to 2150, from the local copy that the main worktree shares."""
    for folder in Path(__file__).resolve().parents:
        if (kernel := folder / ".cache" / KERNEL_NAME).exists():
            return Positions(kernel)
    pytest.skip(f"{KERNEL_NAME} is not in any .cache folder")
