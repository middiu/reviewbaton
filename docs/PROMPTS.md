# Prompt review

The original three prompts work as a **manual** paste protocol. They are weaker as unattended CLI prompts. Community practice for implementer/reviewer loops is consistent on a few points, and the defaults in `prompts/` now follow those points.

## What the originals already got right

- Separate developer and reviewer roles
- Shared `HANDOFF.md` as the bus
- Status machine: `awaiting_review` → `awaiting_fix` → `done`
- Reviewer must not implement fixes
- Severity P0/P1/P2
- Smallest-fix bias on the way back
- Ask for verification evidence, not a vibe summary

Keep that contract.

## Community feedback this process keeps hitting

Sources: implementer/reviewer loops such as [review-loop](https://github.com/bransbury/review-loop), Copilot/Claude review skills, and the usual complaints about AI review.

| Community point | Original prompt gap | Change |
|---|---|---|
| The loop must not depend on a human pasting the next prompt | Each prompt ends by telling the human to switch agents and paste the next file | Prompts tell the agent to save `HANDOFF.md` and exit. The CLI owns the next step. |
| Reviewers rubber-stamp the author's self-assessment | Reviewer is told to read the progress report, but not to distrust it | Reviewer must verify claims against disk, git, and commands. |
| "Did you fix ARCH-001?" anchors the next review and hides regressions | Fix prompt can send the work back to review, but the reviewer prompt never says to start from scratch | Reviewer prompt: every round is a fresh review of current code. |
| AI reviewers invent nits and speculative refactors | "Find real issues only" is present, but the reject list is thin | Explicit non-findings: style, taste, out-of-scope pre-existing issues, no-evidence claims. |
| A finding without a location is not actionable | Issues ask for Where, but IDs are missing | Stable ids `R<iteration>-<nn>` so the fix report can map each item. |
| False positives need a legal exit | Fix prompt says "accepted issue" but never says the developer may reject | Fix / reject / defer, with evidence required to reject. |
| Failed or skipped verification is not a pass | "Walk How to verify when you can" is easy to skip | Record commands run and not run. Developer cannot set `done` after a failed check. |
| Empty or unread review must not count as clean | Status can become `awaiting_fix` even if the reviewer barely looked | If inspection did not happen, say so and do not write "no issues". |
| Developer prompt assumed the human already finished the code | Prompt 01 only fills the handoff | If the slice is not on disk, implement it first, then hand off. |
| Cross-tool review is the point | Originals assume two human-opened sessions | Prompts stay tool-agnostic. The CLI picks the binaries. |

## What was deliberately not changed

- The three-file split stays. Users can still customize each role separately.
- `HANDOFF.md` stays human-readable markdown, not JSON.
- The reviewer still reads Plan and Progress. That is your protocol. The fix is to treat those sections as claims.
- Placeholders stay: `{{GOAL}}`, `{{PLAN}}`, `{{SCOPE}}`, `{{KEY_FILES}}`, `{{COMMITS}}`, `{{RISKS}}`, `{{ITERATION}}`, `{{MAX_ITERATIONS}}`, `{{HANDOFF_PATH}}`.

## Manual use

The optimized prompts still work if you paste them yourself. They no longer instruct the agent to ask you to open the other tool. After a turn, read `HANDOFF.md` and launch the other agent.
