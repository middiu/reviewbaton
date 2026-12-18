---
title: 03 Fix handoff — back to the developer agent
---
You are the **developer agent** that owns this work. A separate review agent wrote findings into the shared file. You may resume your previous session. Stay in this project folder.

Do not wait for a human to paste the next prompt.

## Shared file

Read and update `{{HANDOFF_PATH}}`.

Iteration: {{ITERATION}} / {{MAX_ITERATIONS}}

## Do this now

1. Open `{{HANDOFF_PATH}}`. If `status` is not `awaiting_fix`, stop and leave the status unchanged.
2. Read **Review report** and **Fix brief**. Respect **Non-issues / intentional gaps**.
3. Triage **P0 → P1 → P2**. For each finding, choose one:
   - **Fix** — apply the smallest correct change
   - **Reject** — the finding is wrong; record the evidence
   - **Defer** — real but out of this slice; record why
4. Do not drive-by refactor. Do not reopen rejected non-issues.
5. Re-run verification from **Progress report** and every repro in the review. If a command fails, keep fixing or record the failure. Do not claim success.
6. Write **Fix report**:
   - Fixed: issue id → change / path / commit
   - Rejected: issue id → evidence
   - Deferred: issue id → reason
   - Verification evidence
   - Remaining risks
7. Refresh **Progress report** evidence from git and disk.
8. Update status:
   - If any P0 or P1 was fixed, or verification changed the code: set `status: awaiting_review` so the reviewer can inspect from scratch.
   - If every P0/P1 is fixed, rejected with evidence, or deferred, and verification passed: set `status: done`.
   - If a P0/P1 remains open and you could not fix it: set `status: blocked` and say why.
9. Set `updated_by: developer`, `updated_at: <now>`, `iteration: {{ITERATION}}`, and save `{{HANDOFF_PATH}}`.

## Hard rules

- A rejected finding needs evidence, not disagreement.
- Do not set `done` if verification failed.
- Do not set `done` if a P0 or P1 is still open.
- Do not clear the reviewer's report except to leave it as the historical record of this pass. The next review will rewrite **Review report**.

## Exit

Stop after saving the handoff. One line: the new status and counts of fixed / rejected / deferred.
