#!/usr/bin/env python3
"""PreToolUse guard. Reads the hook JSON on stdin; exit 2 blocks the call.

Enforces the standing rules in CLAUDE.md that must not depend on an agent
remembering them: MICHAEL.md is owner-only, nothing touches .env, and
production is read-only (no deploys, no variable changes, no raw
`railway ssh`, no pushes to main).
"""

import json
import re
import sys

data = json.load(sys.stdin)
tool = data.get("tool_name", "")
inp = data.get("tool_input", {}) or {}


def block(msg: str) -> None:
    print(f"BLOCKED: {msg}", file=sys.stderr)
    sys.exit(2)


if tool in ("Edit", "Write", "NotebookEdit"):
    path = inp.get("file_path", "")
    name = path.rsplit("/", 1)[-1]
    if name == "MICHAEL.md":
        block("MICHAEL.md is owner-only. Draft the change as a diff in your reply.")
    if name == ".env" or (name.startswith(".env.") and name != ".env.example"):
        block("Never write .env files. Update .env.example (placeholders only) instead.")

if tool == "Bash":
    cmd = inp.get("command", "")
    if re.search(r"\brailway\s+ssh\b", cmd):
        block("No direct `railway ssh`. Use .orca/ro.sh for read-only access.")
    mutating = (
        r"\brailway\s+(up|deploy|redeploy|restart|down|"
        r"variables?\s+(set|delete)|run|volume|delete)\b"
    )
    if re.search(mutating, cmd):
        block("Production changes need Ali's explicit OK. Report what you would run and stop.")
    push_main = re.search(r"git\s+push\b[^|;&]*\b(main|master)\b", cmd)
    if push_main or re.search(r"git\s+push\b.*--force", cmd):
        block("No pushes to main and no force-pushes. Push a feature branch and open a draft PR.")
    if re.search(r"\bcat\b[^|;&]*\.env\b(?!\.example)", cmd):
        block("Do not print .env contents.")

sys.exit(0)
