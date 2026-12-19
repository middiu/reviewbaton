# reviewbaton technical design

## 1. Language and libraries

**Choice: TypeScript on Node.js 22, installed by `install.sh` into `~/.reviewbaton`.**

npm remains a build format. The user-facing install path is a bash one-liner, not `npm install -g`.

This app spends its time spawning other CLIs, streaming their output, parsing markdown, and drawing a live terminal UI. There is no web UI. TypeScript is a good fit for that, and it matches the stack already used in other middiu projects.

| Concern | Library | Why |
|---|---|---|
| CLI flags | `commander` | Small, standard, good `--help` |
| Live UI | `ink` + `react` | Terminal UI in the current console, including Windows Terminal |
| Plain fallback | built-in | `--plain`, non-TTY, or a console that cannot host the TUI |
| Child processes | `execa` | Timeouts, process groups, streaming, cancellation |
| Config / validation | `zod` | Flags, config file, adapter capabilities |
| Markdown sections | `unified` / `remark-parse` or a small section parser | Split `HANDOFF.md` on `##` headings |
| Tests | `vitest` | Fast unit tests for parsers and argv builders |
| Lint | `eslint` + `typescript-eslint` | Keep adapters honest |
| Package | `tsup` or `tsc` | Build `dist/cli.js` |
| Install | `install.sh` + `install.ps1` | bash on Linux/macOS, PowerShell on Windows |
| Update | release manifest + checksum | Auto-update and `reviewbaton update` |

### Why not the alternatives

| Option | Strength | Why it is not the v1 choice |
|---|---|---|
| Go + Bubble Tea | Best-in-class TUI, single binary | Extra language for a tool whose hard part is CLI adapters and markdown contracts, not rendering |
| Rust + ratatui | Same as Go, stricter | Slower to iterate on adapter quirks |
| Python + Textual | Fine TUI | Weaker default packaging story for a Node-heavy agent-CLI world; still viable if you prefer Python |
| Ink vs blessed | Ink is maintained and React-shaped | blessed is older and harder to test |

If a single static binary later matters more than development speed, the adapter and handoff contracts in this document can be reimplemented in Go without changing the user-facing protocol.

## 2. Runtime shape

```text
CLI (commander)
  ├─ doctor
  ├─ init
  ├─ status
  ├─ update
  ├─ prompts
  └─ run
       ├─ auto-update check / re-exec
       ├─ seed ~/.reviewbaton/prompts if missing
       ├─ load config + flags
       ├─ gitignore check for HANDOFF.md
       ├─ resolve adapters
       ├─ lock project
       ├─ UI (Ink or plain)
       └─ orchestrator state machine
              ├─ load user prompt files
              ├─ render prompt
              ├─ adapter.launch(role)
              ├─ stream logs to UI
              ├─ validate HANDOFF.md
              ├─ parse findings
              └─ decide next state
```

The orchestrator is a deterministic state machine. Models are workers. The markdown file is the bus.

## 3. Source layout

```text
reviewbaton/
  install.sh
  install.ps1
  package.json
  tsconfig.json
  src/
    cli.ts
    commands/{run,doctor,init,status,update,prompts}.ts
    config/{load,schema,paths}.ts
    install/{update,manifest}.ts
    gitignore/{check,prompt}.ts
    orchestrator/{machine,gates,lock,timeout}.ts
    handoff/{parse,validate,template,findings}.ts
    prompts/{seed,load,render,footer}.ts
    adapters/{types,detect,claude,copilot,grok,cursor,codex,opencode,antigravity}.ts
    ui/{App,Plain,theme}.tsx
    log/{runDir,redact}.ts
  prompts/                  # shipped defaults only
  templates/HANDOFF.md
  docs/
  tests/
```

## 4. Adapter contract

```ts
type CliId = "claude" | "copilot" | "grok" | "cursor" | "codex" | "opencode" | "antigravity";
type Role = "developer" | "reviewer";
type Effort = "low" | "medium" | "high" | "xhigh" | "max";

interface Adapter {
  id: CliId;
  detect(): Promise<DetectResult>;
  capabilities(): Capabilities; // model, effort, resume, readOnly, write
  buildArgv(input: LaunchInput): { cmd: string; args: string[]; stdin?: string };
  parseSessionId(output: string): string | undefined;
}

interface LaunchInput {
  role: Role;
  prompt: string;
  cwd: string;
  model?: string;
  effort?: Effort;
  resumeSessionId?: string;
  permission: "read_only" | "write";
}
```

Each adapter maps the portable permission to native flags:

| Adapter | Reviewer (`read_only`) | Developer (`write`) |
|---|---|---|
| Claude | `--permission-mode plan` | `--permission-mode acceptEdits` |
| Copilot | allow read tools, deny write/shell where flags allow | `--allow-all-tools` or equivalent write profile, not `--yolo` unless asked |
| Grok | plan / ask mode if the installed CLI supports it | `--always-approve` only with `--developer-yolo` |
| Cursor | ask / sandbox profile | agent profile with workspace write |
| Codex | `workspace-write` so `HANDOFF.md` can be saved; source edits fail the run | `--sandbox workspace-write`, or `danger-full-access` with `--developer-yolo` |
| OpenCode | `--agent build --auto`; plan agent cannot save `HANDOFF.md` | `--agent build --auto` |
| Antigravity | `--mode accept-edits`; plan mode cannot save `HANDOFF.md` | `--mode accept-edits` |

Argv builders are pure functions and unit-tested. Live `--help` probes belong in `doctor`, not in the hot path of every turn. Cache probe results for the process lifetime.

Headless invocation examples the adapters should produce:

```bash
claude -p --model opus --effort high --permission-mode acceptEdits --resume "$SESSION" -- "$PROMPT"

copilot -p "$PROMPT" --model gpt-6-astra --effort xhigh --resume="$SESSION"

grok -p "$PROMPT" --model grok-4.7 --effort high --resume "$SESSION"

codex exec --json --model gpt-6.2-sol --effort high --sandbox workspace-write resume "$SESSION" "$PROMPT"

opencode run --format json --model anthropic/claude-sonnet-5-5#high --variant high --session "$SESSION" "$PROMPT"

agy -p --model gemini-4-neon-high --effort high --resume "$SESSION" "$PROMPT"
```

Exact flags must follow the installed CLI. If `--effort` is missing on an older binary, `doctor` and `run` fail before the first paid turn.

Session id capture:

- Prefer machine-readable output when the CLI has `--output-format json` or `stream-json`.
- Otherwise parse the CLI’s own resume hint, for example Copilot’s `copilot --resume=SESSION-ID` summary line.
- Store the developer session id in `.reviewbaton/runs/<id>/config.json`.

## 5. Orchestrator state machine

States:

```text
idle
resolving
developing          # prompt 01, skipped by --skip-develop
awaiting_review
reviewing           # prompt 02
awaiting_fix
fixing              # prompt 03
validating
succeeded
stopped_with_findings
failed
interrupted
```

Transitions are allowed only when `HANDOFF.md` validation passes. The UI subscribes to state events; it does not own the loop.

Repair retry: one extra launch of the **same** role with a short repair prompt. The repair prompt includes the validator error and tells the agent to fix `HANDOFF.md` only.

## 6. Handoff parser

Do not require YAML front matter. The current files use a markdown list header:

```markdown
- status: awaiting_review
- updated_by: developer
- updated_at: 2026-12-19T08:00:00+11:00
- iteration: 1
```

Parser output:

```ts
interface Handoff {
  status: Status;
  updatedBy: "developer" | "reviewer" | "reviewbaton" | "human";
  updatedAt?: string;
  iteration?: number;
  sections: Record<string, string>;
  findings: Finding[];
  raw: string;
}
```

Section split is by `## ` headings. Findings parse lines under **Review report** that start with `[P0]`, `[P1]`, or `[P2]`, with or without a leading `-`. Optional issue ids such as `R1-01` are captured when present.

Keep a snapshot of `HANDOFF.md` before and after each turn so a bad agent write can be diagnosed.

When a real session ends, copy the final handoff into the user folder:

```text
~/.reviewbaton/archives/<run-id>-<project>/HANDOFF.md
~/.reviewbaton/archives/<run-id>-<project>/meta.json
```

Do this for successful, failed, and interrupted runs. Leave the project file in place. Print the archive path. Skip `--dry-run`.

## 7. User prompts and footer

Shipped defaults live in the repo `prompts/` directory and inside each release artifact. Runtime always reads:

```text
~/.reviewbaton/prompts/01-ask-the-developer-agent.md
~/.reviewbaton/prompts/02-reviewer-prompt.md
~/.reviewbaton/prompts/03-fix-handoff.md
```

Seed rules:

- Installer and first CLI launch copy a default only when that file is missing
- Updates replace a prompt only when it is still identical to the previously shipped default
- Customized files are left alone
- `reviewbaton prompts reset --force` restores defaults

The loaded prompts are the optimized defaults in `prompts/`. They tell the agent to update `HANDOFF.md` and exit. They do not ask a human to paste the next prompt. See [PROMPTS.md](PROMPTS.md). The orchestrator still appends:

```text
## Orchestrator

You were launched by reviewbaton. Do not wait for a human to paste the next prompt.
Update HANDOFF.md, set the required status, and exit.
Iteration: {{ITERATION}} / {{MAX_ITERATIONS}}
Role: developer | reviewer
```

For the reviewer, also append: do not modify application source; only `HANDOFF.md` may change.

## 8. Terminal UI design

The live view is a terminal UI only. Ink renders it in the current console. Do not add a web server, browser view, or desktop window.

Ink renders a column layout that fits 80×24 and grows on larger terminals. Windows Terminal and PowerShell are supported targets. If raw mode or ANSI is unavailable, use `--plain`.

```text
 reviewbaton  ·  v0.1.6  ·  MIT  ·  middiu  ·  github.com/middiu/reviewbaton
 payments-api   main   04:12

 NOW   REVIEWER   copilot  gpt-6-astra  xhigh
 iteration 2 / 3    phase review    status awaiting_review
 developer  claude   opus   high   session 7c5dcf5d
 reviewer   copilot  gpt-6-astra  xhigh

 findings
   remaining   P0 1    P1 2    P2 1
   resolved    P0 0    P1 1    P2 0
   opened      P0 1    P1 1    P2 1
   P0  refund path charges twice     src/pay/refund.ts

 recent
   copilot  Read  src/pay/refund.ts
   copilot  writing HANDOFF.md

 q quit   l more   h handoff
```

Rules:

- Never rely on colour alone. Pair colour with labels `P0` `P1` `P2`.
- Colour the live dashboard: developer cyan, reviewer magenta, P0 red, P1 yellow, P2 blue, resolved green.
- The first dashboard line is the app banner: name, version, license, author, and repo URL.
- Keep the header and findings recap visible while the activity pane scrolls.
- Show who is working as `DEVELOPER` or `REVIEWER`, plus the current iteration.
- Summarize agent JSON into short activity lines. Do not dump `stream-json` into the live view.
- When the run ends, unmount the live UI and print the recap so it stays in the terminal history.
- After the recap, if the developer changed files, list them and ask whether to commit. Default no. Do this on finish and on quit.

## 9. Process control

- Launch each agent in its own process group.
- Stream stdout and stderr separately into the log and the activity pane.
- On timeout or Ctrl+C, send `SIGTERM` to the group, then `SIGKILL` after 5 seconds.
- Hold an exclusive lock file at `.reviewbaton/lock` with pid and start time. Stale locks from dead pids can be broken.

## 10. Testing strategy

Unit:

- flag parsing and config merge order
- each adapter’s argv for model, effort, resume, read-only, write
- handoff parse, missing section, wrong status
- findings parse, `_None_`, unparsed review
- stop gates and max iterations
- prompt placeholder rendering
- prompt seed does not overwrite a customized file
- gitignore detection via `git check-ignore`
- update skip rules and checksum failure

Integration, with fake CLIs on `PATH`:

- fake developer writes a valid handoff
- fake reviewer writes findings
- fake developer fixes and sets `done`
- reviewer that edits `src/` fails the run
- timeout kills the fake process

Do not call real paid CLIs in CI. A manual checklist covers Claude, Copilot, and Grok on a sample repo.

## 11. Install and update design

### Release layout

Each GitHub/Origin release publishes:

```text
reviewbaton-<version>-darwin-arm64.tar.gz
reviewbaton-<version>-darwin-x64.tar.gz
reviewbaton-<version>-linux-arm64.tar.gz
reviewbaton-<version>-linux-x64.tar.gz
reviewbaton-<version>-win32-arm64.zip
reviewbaton-<version>-win32-x64.zip
SHA256SUMS
```

Each tarball contains the built CLI, production `node_modules` or a bundled runtime, default `prompts/`, and a `reviewbaton` launcher. Prefer bundling Node so the one-liner does not require a separate Node install. If bundling slips, `install.sh` must fail with a clear “Node 22+ required” message.

`latest.json` on the release channel:

```json
{
  "version": "0.2.0",
  "assets": {
    "linux-x64": { "url": "...", "sha256": "..." }
  }
}
```

### `install.sh`

Bash, not POSIX-only. Linux and macOS. Pattern:

```bash
curl -fsSL https://raw.githubusercontent.com/middiu/reviewbaton/main/install.sh | bash
```

The script:

1. Detects `uname -s` / `uname -m`
2. Resolves version from `REVIEWBATON_VERSION` or `latest.json`
3. Downloads the tarball and `SHA256SUMS`
4. Verifies checksum
5. Extracts to `~/.reviewbaton/versions/<version>`
6. Writes `~/.reviewbaton/bin/reviewbaton` to exec the current version
7. Seeds missing prompt files
8. Links `~/.local/bin/reviewbaton`

### `install.ps1`

Windows PowerShell 5.1 and PowerShell 7. Pattern:

```powershell
irm https://raw.githubusercontent.com/middiu/reviewbaton/main/install.ps1 | iex
```

The script:

1. Detects Windows arch (`AMD64` / `ARM64`)
2. Resolves version from `$env:REVIEWBATON_VERSION` or `latest.json`
3. Downloads the zip and `SHA256SUMS`
4. Verifies checksum with `Get-FileHash`
5. Extracts to `%USERPROFILE%\.reviewbaton\versions\<version>`
6. Writes `%USERPROFILE%\.reviewbaton\bin\reviewbaton.cmd`
7. Seeds missing prompt files
8. Adds `%USERPROFILE%\.reviewbaton\bin` to the user `PATH` if needed

No admin rights. Do not use `curl | bash` as the Windows path.

Re-running either script is an upgrade path. Prefer the TypeScript updater for `reviewbaton update` so it does not depend on `curl` or PowerShell after install; keep checksum verification in the CLI and in both installers.

### Auto-update flow

```text
run starts
  → skip if --no-update / REVIEWBATON_NO_UPDATE / CI / non-TTY
  → skip network if update-check.json is < 24h old
  → fetch latest.json (3s timeout)
  → if newer: download, verify, switch current version, re-exec argv
  → continue with prompts, gitignore, loop
```

Failed checks warn and continue. Failed installs of a new version warn, keep the current version, and continue.

### Gitignore check

Use `git -C <cwd> rev-parse --show-toplevel` and `git check-ignore -q -- HANDOFF.md`.

If the file is tracked already, still ask: ignoring a tracked file does not untrack it. The prompt should say that, and if the user accepts, add the ignore line and tell them to `git rm --cached HANDOFF.md` if they want it untracked. Do not run `git rm` automatically.

## 12. Implementation order

1. Repo scaffold, `doctor`, adapter argv builders
2. User config paths, prompt seed/load/reset
3. Handoff template, parser, validator, findings parser
4. Gitignore check
5. Orchestrator with fake adapters and `--plain`
6. Real Claude / Copilot / Grok adapters
7. Terminal UI
8. Resume, timeouts, lock, logs
9. `install.sh`, `install.ps1`, release artifacts, auto-update
10. Cursor adapter once `--help` on the target machine is confirmed

## 13. Open decisions

These can stay defaulted unless you want to change them before coding:

- Stop gate default `no-p0-p1` rather than waiting for the developer to say `done`
- Reviewer never resumes; developer does
- Dirty git tree warns, does not block
- Private repo, MIT license
- Auto-update is on for interactive `run`, off in CI and non-TTY
- `HANDOFF.md` gitignore prompt defaults to yes
- User prompts live in `~/.reviewbaton/prompts`, not in the project
