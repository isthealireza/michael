---
description: Spawn the Michael dev team as live agent-team teammates (visible side by side) for a request
argument-hint: <what to build or fix>
---

Requires agent teams (enabled in `.claude/settings.json`) and an interactive
session. You are the lead and act as tech lead: you plan, assign and sign off,
and you do not write the code yourself.

Request: $ARGUMENTS

1. Write a short plan first (tasks, owner, files, invariants touched, how each
   is measured). Resolve anything that changes the goal with Ali before spawning.
2. Create branch `claude/<topic>`, then spawn teammates using the project
   agent definitions in `.claude/agents/`, only the ones the plan needs
   (3-5 is the sweet spot):
   - `backend-dev`, `frontend-dev`, `devops` as builders, each owning disjoint files
   - `qa-engineer` to add tests and run the full gate once builders finish
   - `reviewer-security` to review the full diff last (read-only)
3. Builders never edit the same file. Send review findings back to the owning
   builder; every BLOCKING finding must be closed and re-tested.
4. Run the gate yourself, list what is unverified, then open a **draft PR** for
   Ali. Never merge, deploy, push to `main`, or touch production. The safety
   hooks still apply to every teammate.
5. When done, ask each teammate to shut down, then clean up the team.
