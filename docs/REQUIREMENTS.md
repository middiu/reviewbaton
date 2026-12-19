# reviewbaton requirements

`reviewbaton` is a terminal application that automates the developer → reviewer → fix loop you currently run by pasting three prompts between two AI CLI tools.

The shared file `HANDOFF.md` is the source of truth. Agents do not talk to each other directly. The human watches a **terminal UI** in the same shell. There is no web UI, browser dashboard, or local HTTP server.

## 1. Goals

- Replace the manual paste cycle: prompt 01, prompt 02, prompt 03, repeat.
- Let the developer and reviewer be **different CLI tools**, models, and effort levels.
- Keep the original developer session alive across fix rounds when the chosen CLI supports resume.
- Make progress obvious in the terminal: iteration number, current role, handoff status, findings recap.
- Stop cleanly: done, max iterations, blocked, failed, or interrupted.
- Install with one bash command, keep the CLI updated, keep `HANDOFF.md` out of git unless the user wants otherwise, and let the user edit the three prompts.

## 2. Non-goals for v1

- Not a general multi-agent swarm or chat room.
- Not a replacement for the underlying CLIs, logins, or billing.
- Not a hosted service. Everything runs on the local machine, in the target project folder.
- Not a web app. The live view is a terminal UI only.
- Not an automatic merge, deploy, or PR bot.
- Not a requirement that every CLI expose identical flags. Adapters hide those differences.
- No more than one reviewer in v1. A reviewer panel is a later feature.

## 3. Users and roles

| Role | Who | Writes code? | Writes `HANDOFF.md`? |
|---|---|---|---|
| Human | You, at the terminal | Optional, outside the loop | May edit between rounds |
| Developer agent | CLI chosen with `--developer` | Yes | Plan, progress, fix report, status |
| Reviewer agent | CLI chosen with `--reviewer` | No | Review report and status only |
| reviewbaton | This app | No | Creates the template, validates status, never invents findings |

The developer and reviewer **may** be the same CLI binary if you want that, but they must still be separate sessions. The default assumption is two different tools.

## 4. Supported agent CLIs (v1)

v1 adapters:

| ID | Binary | Headless invoke | Model | Effort | Resume |
|---|---|---|---|---|---|
| `claude` | `claude` | `claude -p` | `--model` | `--effort` (`low` `medium` `high` `xhigh` `max`) | `--resume <session>` |
| `copilot` | `copilot` | `copilot -p` | `--model` | `--effort` / `--reasoning-effort` | `--resume=<session>` |
| `grok` | `grok` | `grok -p` | `--model` | `--effort` | `--resume <session>` |
| `cursor` | `cursor-agent` or `agent` | adapter probes `--help` | yes, if the installed CLI exposes it | if exposed | if exposed |
| `codex` | `codex` | `codex exec` | `--model` | `--effort` | `codex exec resume <session>` |
| `opencode` | `opencode` | `opencode run` | `--model` | `--variant`, and `#effort` on the model string | `--session <id>` |
| `antigravity` | `agy` or `antigravity` | `agy -p` | `--model` | `--effort` | `--resume <id>` |

Rules:

- Detect binaries on `PATH`. `reviewbaton doctor` reports missing tools, versions, and login state when the CLI can say.
- If a requested flag is not supported by the installed version, fail before the loop starts, with the adapter name and the missing capability.
- Effort is passed through when the adapter supports it. If the user sets effort on a CLI that has no effort flag, fail with a clear error rather than silently dropping it.
- Resume is **developer-only**, as requested. Reviewer sessions start fresh each review pass so the reviewer is not anchored on its previous findings. This matches the “review from scratch” practice used by other review loops.
- Capture the developer session id after the first successful developer turn and reuse it on later developer turns unless `--no-resume` is set.

## 5. Command line

```text
reviewbaton run [options]
reviewbaton doctor
reviewbaton status
reviewbaton init
reviewbaton update
reviewbaton prompts [list|path|reset]
reviewbaton --help
reviewbaton --version
```

### `reviewbaton run`

Required for a normal loop:

| Flag | Meaning |
|---|---|
| `--developer <cli>` | Developer CLI id: `claude`, `copilot`, `grok`, `cursor` |
| `--reviewer <cli>` | Reviewer CLI id |

Optional:

| Flag | Meaning | Default |
|---|---|---|
| `--developer-model <id>` | Model for the developer | CLI default |
| `--reviewer-model <id>` | Model for the reviewer | CLI default |
| `--developer-effort <level>` | Developer effort | CLI default |
| `--reviewer-effort <level>` | Reviewer effort | CLI default |
| `--resume <session>` | Resume this developer session on the first developer turn | start a new session |
| `--no-resume` | Never resume; every developer turn is a new session | resume after first turn |
| `--cwd <path>` | Project folder | current directory |
| `--handoff <path>` | Shared markdown file | `HANDOFF.md` in `--cwd` |
| `--goal <text>` | Goal injected into prompt 01 | empty, developer infers |
| `--plan <text>` | Plan / acceptance criteria | empty |
| `--scope <text>` | Scope | empty |
| `--max-iterations <n>` | Review/fix cycles | `3` |
| `--until <gate>` | Stop rule: `done`, `no-p0-p1`, `no-findings` | `no-p0-p1` |
| `--skip-develop` | Code already exists; start at review | off |
| `--review-only` | One review pass, no fixes | off |
| `--fix-only` | One fix pass from an existing `awaiting_fix` handoff | off |
| `--yes` | Accept confirmation prompts, including the resolved-plan check and adding `HANDOFF.md` to `.gitignore` | off |
| `--no-update` | Skip the startup update check | off |
| `--no-gitignore-prompt` | Do not ask about `.gitignore`; warn and continue | off |
| `--dry-run` | Print resolved commands and prompts, do not launch agents | off |
| `--plain` | Line-oriented output, no full-screen TUI | auto if not a TTY |
| `--timeout <duration>` | Per-agent-turn timeout | `30m` |
| `--keep-logs` | Keep raw transcripts under `.reviewbaton/runs/` | on |

Example:

```bash
reviewbaton run \
  --developer claude \
  --developer-model opus \
  --developer-effort high \
  --reviewer copilot \
  --reviewer-model gpt-6-astra \
  --reviewer-effort xhigh \
  --goal "Add retry to the payment client" \
  --max-iterations 3
```

Resume example:

```bash
reviewbaton run \
  --developer claude \
  --resume 7c5dcf5d \
  --reviewer grok \
  --skip-develop
```

### `reviewbaton doctor`

Print a table:

- CLI id, binary path, version
- login/auth status if available
- whether model, effort, resume, and headless mode work
- whether the current folder is a git repo
- installed `reviewbaton` version and whether a newer release exists
- user prompt paths, missing files, and whether each prompt is customized
- whether `HANDOFF.md` is gitignored in the current repo

Exit `0` if every **requested** CLI is usable. With no extra flags, check all known adapters and exit `0` if at least one is usable.

### `reviewbaton init`

Write `HANDOFF.md` from the template if it does not exist. Do not overwrite an existing file unless `--force`.

### `reviewbaton status`

Read `HANDOFF.md` and the latest run state. Print status, iteration, P0/P1/P2 counts, and the last updater. No agents are launched.

### `reviewbaton update`

Check the release channel and install the newest version if one exists. Same mechanism as auto-update. Exit `0` if already current or update succeeded.

### `reviewbaton prompts`

- `reviewbaton prompts` or `reviewbaton prompts list` — print the three user prompt paths and whether each file is still the shipped default or customized
- `reviewbaton prompts path` — print `~/.reviewbaton/prompts`
- `reviewbaton prompts reset` — restore the shipped defaults; ask first unless `--yes`. `--force` overwrites customized files

## 6. Install, update, user config, and prompts

### 6.1 One-line install

Primary install paths:

Linux and macOS, bash:

```bash
curl -fsSL https://raw.githubusercontent.com/middiu/reviewbaton/main/install.sh | bash
```

Windows, PowerShell:

```powershell
irm https://raw.githubusercontent.com/middiu/reviewbaton/main/install.ps1 | iex
```

Until the public GitHub repo exists, the same scripts are served from the Origin repo raw URL.

Both installers must work on the current stable OS releases:

| OS | Shell | Arch |
|---|---|---|
| Linux | bash | x86_64, arm64 |
| macOS | bash | x86_64, arm64 |
| Windows 10/11 | PowerShell 5.1+ and PowerShell 7+ | x86_64, arm64 |

WSL uses `install.sh` as Linux. Git Bash on Windows may use `install.sh`, but the supported Windows path is `install.ps1`.

Shared installer requirements:

- Detect OS/arch, download the matching release artifact, verify a checksum
- Install into the user config folder:
  - Unix: `~/.reviewbaton/`
  - Windows: `%USERPROFILE%\.reviewbaton\`
- Layout:
  - `bin/reviewbaton` launcher (`reviewbaton.cmd` on Windows)
  - `versions/<version>/` unpacked release
  - `prompts/` default prompt files, copied only if missing
  - `config.json` created only if missing
- Put `reviewbaton` on `PATH`:
  - Unix: `~/.local/bin`
  - Windows: `%USERPROFILE%\.reviewbaton\bin`, and add that directory to the user `PATH` if missing
- Print how to open a new terminal if `PATH` was just changed
- Idempotent: re-running upgrades the binary and **does not** overwrite customized prompts or `config.json`
- `REVIEWBATON_VERSION=x.y.z` pins a version; default is latest stable
- Uninstall leaves prompts and config unless `--purge` / `-Purge`

`install.sh`:

- `#!/usr/bin/env bash`, `set -euo pipefail`

`install.ps1`:

- Runs in Windows PowerShell 5.1 and PowerShell 7
- Uses `Invoke-WebRequest` / `Invoke-RestMethod`, not `curl` aliases
- Sets `$ErrorActionPreference = 'Stop'`
- Does not require admin rights
- Uninstall: `irm .../install.ps1 | iex` is install; uninstall is `powershell -File install.ps1 -Uninstall`

npm global install may exist later. It is not the v1 install path.

### 6.2 Auto-update

- On `reviewbaton run`, check for a newer stable release before the loop starts
- Cache the last check in `~/.reviewbaton/update-check.json`; skip the network if the last successful check was under 24 hours ago, unless `reviewbaton update` is invoked
- Network timeout for the check: 3 seconds. A failed check never blocks the run; print a one-line warning in `--plain` or the activity pane
- If a newer version exists, install it automatically, then re-exec the new binary with the original argv so the current command runs on the new version
- Do not auto-update in the middle of a developer/reviewer turn
- Skip auto-update when any of these is true: `--no-update`, `REVIEWBATON_NO_UPDATE=1`, stdout is not a TTY, CI env (`CI=true`)
- Customized prompts and config are never overwritten by an update
- After update, if shipped default prompts changed, leave customized files alone. If a prompt file is still byte-identical to the previous default, replace it with the new default

### 6.3 User config folder

All user-level files live in the user config folder: `~/.reviewbaton/` on Unix, `%USERPROFILE%\.reviewbaton\` on Windows.

```text
~/.reviewbaton/
  bin/reviewbaton
  versions/<version>/
  config.json
  update-check.json
  prompts/
    01-ask-the-developer-agent.md
    02-reviewer-prompt.md
    03-fix-handoff.md
  archives/<run-id>-<project>/
    HANDOFF.md
    meta.json
```

Project-level run state stays in `<project>/.reviewbaton/` and is separate from this user folder.

Config merge order, later wins:

1. Built-in defaults
2. `~/.reviewbaton/config.json`
3. `./.reviewbaton.json`
4. CLI flags

### 6.4 Customizable prompts

The CLI **always** loads the three prompts from the user prompts folder (`~/.reviewbaton/prompts/` or `%USERPROFILE%\.reviewbaton\prompts\`). It does not read prompts from the project folder or from the install package at runtime, except to seed or reset defaults.

On first `run`, `init`, or `doctor`, if a prompt file is missing, copy the shipped default into place.

The user may edit those files. The next run uses the edited text.

Required placeholders, which the renderer still substitutes when present:

- `{{GOAL}}`, `{{PLAN}}`, `{{SCOPE}}`, `{{KEY_FILES}}`, `{{COMMITS}}`, `{{RISKS}}`
- `{{ITERATION}}`, `{{MAX_ITERATIONS}}`
- `{{HANDOFF_PATH}}`

If a customized prompt drops a placeholder, that is allowed. If a required prompt file is empty or unreadable, fail before launching an agent.

`reviewbaton doctor` reports prompt path, missing files, and whether each file differs from the shipped default.

## 7. Configuration file

```json
{
  "developer": { "cli": "claude", "model": "opus", "effort": "high" },
  "reviewer": { "cli": "copilot", "model": "gpt-6-astra", "effort": "xhigh" },
  "maxIterations": 3,
  "until": "no-p0-p1",
  "handoff": "HANDOFF.md"
}
```

## 8. Handoff protocol

`HANDOFF.md` keeps the sections from the current manual process:

- Header: `status`, `updated_by`, `updated_at`, plus `iteration`
- Plan / requirements
- Progress report
- Review brief
- Review report
- Fix brief
- Fix report

Allowed status values:

| Status | Meaning | Next actor |
|---|---|---|
| `draft` | Template created, work not handed off | developer |
| `awaiting_review` | Developer finished a pass | reviewer |
| `awaiting_fix` | Reviewer wrote findings | developer |
| `done` | Developer closed the loop | none |
| `blocked` | Agent or human stopped the loop | human |
| `failed` | Orchestrator could not continue | human |

### Loop

```text
init HANDOFF.md if needed
        │
        ▼
[optional] developer prompt 01     → status must become awaiting_review
        │
        ▼
   iteration N reviewer prompt 02  → status must become awaiting_fix
        │
        ▼
   parse Review report → recap P0/P1/P2
        │
        ├── gate passed? → developer may set done, or orchestrator stops
        │
        ▼
   developer prompt 03 (resume session if possible)
        │
        ├── status done → stop
        ├── status awaiting_review → next iteration
        └── anything else → fail closed
```

`--skip-develop` starts at the reviewer and requires `status: awaiting_review`.

`--review-only` runs one reviewer turn and stops.

`--fix-only` runs one developer fix turn and stops.

### Prompt rendering

Load the three prompts from `~/.reviewbaton/prompts/`. Seed them from the shipped defaults on first use. Before launch, replace:

- `{{GOAL}}`, `{{PLAN}}`, `{{SCOPE}}`, `{{KEY_FILES}}`, `{{COMMITS}}`, `{{RISKS}}`
- `{{ITERATION}}`, `{{MAX_ITERATIONS}}`
- `{{HANDOFF_PATH}}`

Append an orchestrator footer the human currently provides by switching windows:

- work in this folder
- the other agent is a different tool
- do not wait for the human to paste the next prompt
- reviewer: do not edit application source
- developer: do not mark `done` if the stop gate still fails, unless `--until done` and the review has no remaining blocking issues

The original short chat-reply instructions stay, but the TUI is the human interface. Agent chat output is captured in logs, not treated as the source of truth.

## 9. Functional requirements

### FR-1 Resolve the run

Before launching anything, print or show:

- project path, git branch, dirty/clean
- developer CLI, model, effort, resume id
- reviewer CLI, model, effort
- max iterations and stop gate
- handoff path and current status
- prompt files in use

If `--yes` is absent and stdin is a TTY, ask to proceed.

Also run the update check, prompt seed, and `HANDOFF.md` gitignore check in this phase, before any agent starts.

### FR-2 Launch agents non-interactively

Each turn:

- cwd is the project folder
- prompt is passed on argv or stdin, never by opening the interactive TUI
- stdout/stderr are streamed into the UI and a log file
- timeout kills the process group
- Ctrl+C cancels the current agent, writes `blocked` only if the handoff was left mid-write, and exits `130`

### FR-3 Enforce role permissions

Best-effort, using each CLI’s native flags:

- Reviewer: read-only / plan / ask mode. Deny write, edit, and unconstrained shell where the CLI can express that.
- Developer: workspace write. Do not enable the most dangerous bypass unless `--developer-yolo` is set.

If a CLI cannot enforce reviewer read-only, still run it, but show a warning in the UI and in `doctor`. Prompt instructions remain mandatory either way.

After a reviewer turn, if git shows application source changes, fail the turn. Changes to `HANDOFF.md` and files under `.reviewbaton/` are allowed.

### FR-4 Validate the handoff after every turn

The orchestrator, not the agent, decides whether the turn succeeded.

After a developer prepare/fix turn, require:

- file exists and parses
- `updated_by: developer`
- status is one of `awaiting_review` or `done`
- required sections still present

After a reviewer turn, require:

- `updated_by: reviewer`
- status `awaiting_fix`
- Review report present
- application source unchanged

If validation fails, retry the same turn once with a repair prompt that quotes the validation error. If it fails again, stop with `failed`.

A missing or unparsable review is **not** treated as “no issues”.

### FR-5 Parse findings for the UI

Parse Review report issues of the form:

```text
- [P0] R1-01 — title
- [P1] ...
- [P2] ...
```

Also accept `_None_`.

Show counts and a short list: severity, title/first line, location if present.

If parsing is incomplete, show “unparsed review” and still display the raw Review report section. Do not invent counts of zero.

### FR-6 Stop gates

| `--until` | Stop successfully when |
|---|---|
| `done` | Developer sets `status: done` |
| `no-p0-p1` | Latest review has zero P0 and zero P1, then run one fix/close turn so the developer can set `done` or defer P2s |
| `no-findings` | Latest review has zero P0/P1/P2 |

If `max-iterations` is reached first, stop with exit `2` and leave the last handoff intact.

### FR-7 Live terminal UI

The live view is a **terminal UI** drawn in the current console. It is not a web page, Electron window, or browser dashboard. No port is opened.

On a TTY, including Windows Terminal and PowerShell, show a stable terminal UI, not a raw log dump. If the console cannot support the TUI, fall back to `--plain`.

Required regions:

1. **Header** — `reviewbaton`, project name, branch, elapsed time
2. **Cast** — developer CLI/model/effort/session, reviewer CLI/model/effort
3. **Progress** — iteration `N / max`, phase (`develop` `review` `fix` `validate`), handoff status
4. **Findings recap** — P0/P1/P2 counts for this iteration and a running total of opened/fixed if parseable
5. **Current issue list** — latest review, truncated with “+N more”
6. **Activity** — last agent log lines, spinner, timeout remaining
7. **Footer** — keys: `q` quit, `l` toggle full log, `h` show handoff path

On completion, print a final recap that remains in the scrollback:

```text
reviewbaton  done
iterations   2 / 3
developer    claude  opus  high  session 7c5dcf5d
reviewer     copilot gpt-6-astra xhigh
findings     P0 0  P1 0  P2 1
handoff      HANDOFF.md  status=done
```

`--plain` prints the same facts as lines, for CI and dumb terminals.

### FR-8 Logs and state

Each run writes:

```text
.reviewbaton/runs/<timestamp>/
  config.json
  events.jsonl
  handoff-before-*.md
  handoff-after-*.md
  developer-*.log
  reviewer-*.log
```

Project run logs live in `<cwd>/.reviewbaton/`. User config and prompts live in `~/.reviewbaton/`. Do not commit transcripts by default.

At the end of every real session, including failed and interrupted runs, copy the final `HANDOFF.md` into `~/.reviewbaton/archives/<run-id>-<project>/` with a `meta.json` sidecar. Leave the project `HANDOFF.md` in place. Print `HANDOFF.md archived for audit: <path>`. Skip the archive on `--dry-run`.

When a real session finishes or the user quits, list the files the developer changed and ask `Commit these developer changes? [y/N]`. Default is no. Commit only those files, with message `reviewbaton: developer changes`. Do not include `HANDOFF.md`, `.reviewbaton/`, files that were already dirty and unchanged, or files the reviewer changed. `--yes` does not auto-commit. If the session is not a TTY, leave the changes uncommitted and warn. Skip this prompt on `--dry-run`.

### FR-8a Keep `HANDOFF.md` out of git

On `reviewbaton run` and `reviewbaton init`, if `--cwd` is a git work tree:

1. Resolve the handoff path relative to the repo root. Default `HANDOFF.md`.
2. Treat the file as ignored if `git check-ignore -q -- <path>` succeeds, including ignore rules from `.gitignore`, `.git/info/exclude`, and global excludes.
3. If it is already ignored, continue silently.
4. If it is **not** ignored:
   - TTY and no `--yes`: ask `HANDOFF.md is not in .gitignore. Add it? [Y/n]`
   - Yes: append a newline if needed, then append the ignore pattern for that path, and continue
   - No: continue the run; do not modify `.gitignore`
   - `--yes`: add the ignore rule without asking
   - `--no-gitignore-prompt` or non-TTY without `--yes`: warn and continue; do not modify `.gitignore`
5. If `.gitignore` does not exist and the user accepts, create it with the ignore line.
6. Do not commit the `.gitignore` change. The user commits it.
7. If the handoff path is outside the repo, skip this check.

Also offer, in the same prompt or a second one, to ignore `.reviewbaton/` project logs. Default answer yes. This is separate from the `HANDOFF.md` rule.

### FR-8b Install and auto-update

Covered in section 6. `run` must not start agents until the update check has finished or been skipped.

### FR-8c User prompts

Covered in section 6.4. A run fails if any of the three user prompt files cannot be read after the seed step.

### FR-9 Resume and interrupt

- `reviewbaton status` works after a crash.
- `reviewbaton run --resume <session>` continues the developer CLI session.
- If a run died during review, the next `run --skip-develop` can start from `awaiting_review`.
- If it died during fix, next `run` with the saved developer session continues from `awaiting_fix`.

v1 does not need a background daemon. Foreground is enough.

### FR-10 Safety

- Never print API keys or tokens. Redact known env vars in logs.
- Do not send the whole repo as prompt text. Agents read the disk themselves.
- Refuse to start if `--cwd` is missing.
- Warn if the git tree is dirty, because review evidence becomes harder to read. Do not refuse unless `--require-clean` is set.
- One run lock per project folder.

## 10. Exit codes

| Code | Meaning |
|---|---|
| `0` | Stop gate passed |
| `1` | Could not start or a turn failed validation twice |
| `2` | Loop finished with blocking findings or hit max iterations |
| `3` | `doctor` found a requested CLI unusable |
| `130` | Interrupted |

## 11. Acceptance criteria for v1

- A user can run the example command in a real repo and watch iteration, phase, and findings without reading raw agent transcripts.
- Claude developer + Copilot reviewer works, and the reverse works.
- Grok can be either role.
- `--developer-model`, `--reviewer-model`, `--developer-effort`, `--reviewer-effort` reach the child CLI.
- `--resume` continues the developer session on the fix turn.
- Reviewer cannot leave source edits behind; if it does, the run fails.
- `HANDOFF.md` after a successful review contains P0/P1/P2 findings or `_None_`, and `status: awaiting_fix`.
- `--plain --dry-run` prints the exact child commands.
- Unit tests cover handoff parse/validate, findings parse, stop gates, and adapter argv building.
- `curl .../install.sh | bash` installs `reviewbaton` on macOS and Linux and leaves customized prompts untouched on reinstall.
- `irm .../install.ps1 | iex` installs `reviewbaton` on Windows PowerShell and leaves customized prompts untouched on reinstall.
- The live view is a terminal UI. The process does not start a web server.
- A newer release is auto-installed at the start of `run` on a TTY, unless `--no-update` or `REVIEWBATON_NO_UPDATE=1`.
- If `HANDOFF.md` is not gitignored, a TTY run asks to add it; `--yes` adds it without asking.
- Editing `~/.reviewbaton/prompts/02-reviewer-prompt.md` changes the next reviewer turn.

## 12. Later, not v1

- Reviewer panel (two or more reviewers, merged findings)
- Codex, Gemini CLI, and other adapters
- HTML or markdown run report
- Optional auto-commit without asking
- Config wizard
- npm global install as a secondary path
