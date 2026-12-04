#!/usr/bin/env python3
"""PostToolUse: after an edit to Python source, format and lint just that file.

Matches CI (ruff format over src tests bench calibration, ruff check .). Runs
on the single edited file so it stays fast. A lint failure is reported to the
agent (exit 2) so it fixes it before moving on.
"""

import json
import subprocess
import sys

data = json.load(sys.stdin)
path = (data.get("tool_input") or {}).get("file_path", "")
if not path.endswith(".py") or "/docs/qa/" in path or "/.orca/reports/" in path:
    sys.exit(0)

subprocess.run(["uv", "run", "--quiet", "ruff", "format", path], capture_output=True)
r = subprocess.run(["uv", "run", "--quiet", "ruff", "check", path], capture_output=True, text=True)
if r.returncode != 0:
    print(r.stdout + r.stderr, file=sys.stderr)
    sys.exit(2)
sys.exit(0)
