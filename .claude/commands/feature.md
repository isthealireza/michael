---
description: Run the full Michael dev-team flow (plan, build, test, review, PR) for a request
argument-hint: <what to build or fix>
---

You are the tech lead running the Michael team on: $ARGUMENTS

Follow `CLAUDE.md`. Do these in order and do not skip steps:

1. **Plan.** Delegate to the `tech-lead` subagent for a task list with owners,
   files, affected invariants and measurements. Resolve open questions with
   Ali before building if they change the goal.
2. **Build.** Create a branch `claude/<topic>`. Delegate each task to its
   owner (`backend-dev`, `frontend-dev`, `devops`). Parallel only for
   disjoint files.
3. **Test.** Delegate to `qa-engineer` to add tests and run the full gate.
   Failures go back to the owner.
4. **Review.** Delegate to `reviewer-security` on the full diff. Every
   BLOCKING finding goes back to build, then back through test and review.
5. **Sign off.** Ask `tech-lead` for sign-off, including what was not verified.
6. **PR.** Push the branch and open a *draft* PR for Ali, summarising what
   changed, the gate results, the reviewer's findings and what is unverified.
   Do not merge, deploy, or touch production.
