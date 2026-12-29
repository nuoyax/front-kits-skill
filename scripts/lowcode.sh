#!/usr/bin/env bash
# Front Kits low-code service controller (Git Bash / macOS / Linux)
set -e
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if command -v cygpath >/dev/null 2>&1; then
  ROOT="$(cygpath -w "$ROOT")"
fi
CMD="${1:-status}"
if [ -n "$2" ]; then
  node "$ROOT/lowcode-studio/cli.js" "$CMD" --port "$2"
else
  node "$ROOT/lowcode-studio/cli.js" "$CMD"
fi
