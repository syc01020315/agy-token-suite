#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_PLUGINS=(agy-codemap agy-handoff agy-terse)
ALL_PLUGINS=(agy-rtk agy-codemap agy-handoff agy-terse)
DEST_ROOT="${HOME}/.gemini/config/plugins"

if [ "$#" -gt 0 ]; then
  SELECTED=("$@")
else
  SELECTED=("${DEFAULT_PLUGINS[@]}")
fi

mkdir -p "${DEST_ROOT}"

for name in "${SELECTED[@]}"; do
  valid=0
  for p in "${ALL_PLUGINS[@]}"; do
    if [ "$p" = "$name" ]; then valid=1; break; fi
  done
  if [ "$valid" -eq 0 ]; then
    echo "Unknown plugin: ${name} (valid: ${ALL_PLUGINS[*]})" >&2
    exit 1
  fi
  rm -rf "${DEST_ROOT:?}/${name}"
  cp -R "${SCRIPT_DIR}/${name}" "${DEST_ROOT}/${name}"
  echo "[installed] ${name} -> ${DEST_ROOT}/${name}"
done

echo ""
echo "Done! Enable the installed plugin(s) in Antigravity Customizations."
