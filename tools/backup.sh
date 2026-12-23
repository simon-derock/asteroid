#!/usr/bin/env bash
# Saves the whole project to another drive: every Git branch, plus files Git does not hold
# (PLAN.md and unfinished work). Old snapshots are never changed or deleted.
#
#   bash tools/backup.sh /path/on/another/drive
set -euo pipefail

root=$(dirname "$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir)")
target=${1:?give the backup folder}

if [ "$(stat -c %d "$(dirname "$target")")" = "$(stat -c %d "$root")" ]; then
  echo "The backup folder is on the same drive as the project, or its drive is not mounted." >&2
  exit 1
fi

snapshot="$target/$(date +%Y-%m-%d_%H%M%S)"
mkdir -p "$target"
mkdir "$snapshot"

git -C "$root" bundle create --quiet "$snapshot/history.bundle" --all

# Exit code 1 only means that a file changed while it was being read.
tar -czf "$snapshot/files.tar.gz" -C "$root" \
  --exclude=./.git --exclude=./.cache --exclude=./.venv --exclude=node_modules \
  --exclude=dist --exclude=__pycache__ --exclude='.*_cache' . || [ $? -eq 1 ]

(cd "$snapshot" && sha256sum history.bundle files.tar.gz > SHA256SUMS)
sync -f "$snapshot"

(cd "$snapshot" && sha256sum --check --quiet SHA256SUMS)
git -C "$root" bundle verify --quiet "$snapshot/history.bundle"
tar -tzf "$snapshot/files.tar.gz" > /dev/null
echo "Saved and checked: $snapshot ($(du -sh "$snapshot" | cut -f1))"
