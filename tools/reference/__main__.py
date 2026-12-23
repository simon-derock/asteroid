"""python -m reference [--check] [name ...], run inside tools/.

Writes the golden files, or with --check compares them with a fresh calculation.
"""

import sys

from reference.golden import FOLDER, NAMES, build, matches_file
from reference.layout import dump


def main(arguments: list[str]) -> int:
    check = "--check" in arguments
    names = [name for name in arguments if name != "--check"] or list(NAMES)
    if unknown := set(names) - set(NAMES):
        print(f"unknown: {', '.join(sorted(unknown))}; choose from {', '.join(NAMES)}")
        return 2
    stale = 0
    for name in names:
        path = FOLDER / f"{name}.json"
        document = build(name)
        if check:
            same = matches_file(name, document)
            stale += not same
            print(f"{name}: {'same' if same else 'DIFFERENT'}")
        else:
            path.write_text(dump(document), "utf-8")
            print(f"{name}: {path.stat().st_size / 1024:.0f} KiB")
    return 1 if stale else 0


sys.exit(main(sys.argv[1:]))
