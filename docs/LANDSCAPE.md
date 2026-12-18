# Landscape: does this already exist?

Short answer: **the review loop exists in several forms. The exact product you described does not.**

You want a terminal app that:

1. Runs **two different installed AI CLIs** (Claude Code, Copilot CLI, Grok/Cursor agent, and similar).
2. Gives them **developer** and **reviewer** roles.
3. Uses a shared **`HANDOFF.md`** as the only conversation between them.
4. Lets you pick **tool, model, and effort** per role, and **resume a developer session**.
5. Shows a live terminal UI, not a web dashboard: iteration, current phase, findings recap.

Nearby tools cover pieces of that. None of them is a drop-in replacement for this workflow.

## Closest existing tools

| Tool | What it does | Gap versus this CLI |
|---|---|---|
| [bransbury/review-loop](https://github.com/bransbury/review-loop) | Implementer + parallel reviewer personas. Works with Claude Code, Copilot CLI, Codex. Live progress tree. Model and effort per slot. | Skill/plugin first, not a dedicated two-CLI handoff app. Reviewers are personas, not a second vendor CLI by default. Does not use your `HANDOFF.md` protocol. |
| [mco-org/mco](https://github.com/mco-org/mco) | CLI orchestrator for many agent CLIs, including Claude, Copilot, Cursor, Grok. Can run review or implementation. | Compares raw answers. Does not run a developer → reviewer → fix loop through a shared markdown file. |
| [wikieden/vloop](https://github.com/wikieden/vloop) | Plan / execute / review loops across many backends, including Claude, Copilot, Cursor agent. | Broader loop engine. Not your three-prompt handoff. |
| [StudyPP/AGA](https://github.com/StudyPP/AGA) | Desktop/VS Code app: agents plan, build, and review each other. | GUI, not a focused terminal handoff CLI. |
| [CodeAlive-AI/pragmatic-orchestration](https://github.com/CodeAlive-AI/pragmatic-orchestration) | Independent review and delegation across Codex, Claude, Grok Build, and others. | General orchestration, not a `HANDOFF.md` status machine. |
| [EvilFreelancer/crossreview](https://github.com/EvilFreelancer/crossreview) | Parallel independent reviews from several agents. | Review only. No developer fix loop. |
| Claude Code / Copilot / Cursor built-in review | One product reviewing its own work, or a PR. | Same vendor, same session family. No cross-CLI baton pass. |

## What is unique here

The distinctive part is the **manual protocol you already use**:

- Developer writes plan + progress into `HANDOFF.md` and sets `awaiting_review`.
- A **separate** reviewer, preferably a different tool, writes P0/P1/P2 findings and sets `awaiting_fix`.
- The original developer session resumes, fixes, and either sets `done` or asks for another review.

That protocol is a good product boundary. Keep it. Do not turn this into a general multi-agent swarm.

## Recommendation

Build **reviewbaton**. Reuse ideas from `review-loop` (iteration cap, severity gate, live progress, permission isolation) and from `mco` (provider adapters). Keep your markdown handoff as the source of truth.
