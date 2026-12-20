# reviewbaton

`reviewbaton` is a local CLI that runs a developer AI coding agent and a reviewer AI coding agent as two separate tools, then keeps them in a review loop until the work is ready.

The two agents do not chat with each other. They share one markdown file, `HANDOFF.md`. You watch the loop in the terminal.

## The problem

A common way to get better AI-written code is to split the work:

1. One agent implements the change.
2. A different agent reviews it and writes findings.
3. The first agent fixes those findings.
4. Repeat until the review is clean enough.

Doing that by hand means opening two CLIs, pasting the next prompt, waiting, reading `HANDOFF.md`, and switching tools again. It is easy to lose the iteration count, forget which agent is working, or let the author review their own work.

`reviewbaton` automates that paste cycle. You choose the developer tool, the reviewer tool, and optionally a model and effort level for each. The CLI launches the right agent, checks `HANDOFF.md`, and stops when the review gate passes, the iteration limit is hit, or you quit.

This is useful when you want a second opinion from a different product, for example Claude as the developer and Copilot as the reviewer, without turning the session into a general multi-agent chat.

## What it does

- Runs a developer turn, a reviewer turn, and a fix turn from the prompts in [`prompts/`](prompts/).
- Lets the developer and reviewer be different CLIs: `claude`, `copilot`, `grok`, `cursor`, `codex`, `opencode`, `antigravity`.
- Keeps the developer session alive across fix rounds when that CLI supports resume.
- Shows a live terminal dashboard: who is working, the iteration, and remaining or resolved P0/P1/P2 findings.
- Archives `HANDOFF.md` under `~/.reviewbaton/archives/` when the session ends.
- Asks whether to commit the developer's file changes. The default answer is no.

It does not replace the underlying CLIs, their logins, or their billing. It does not open a web UI, merge a pull request, or deploy anything.

## Install

Linux and macOS:

```bash
curl -fsSL https://raw.githubusercontent.com/middiu/reviewbaton/main/install.sh | bash
```

Windows PowerShell:

```powershell
irm https://raw.githubusercontent.com/middiu/reviewbaton/main/install.ps1 | iex
```

The installer writes the binary, default config, and prompts under `~/.reviewbaton/` (`%USERPROFILE%\.reviewbaton\` on Windows). Re-running it upgrades the CLI and leaves customized prompts alone. Node 22+ is required. If no GitHub release is published yet, the installer builds the current `main` branch from source.

From a checkout:

```bash
npm ci
npm run build
node dist/cli.js --help
```

`reviewbaton run` checks for updates on an interactive terminal and installs a newer release before the loop starts. Skip with `--no-update` or `REVIEWBATON_NO_UPDATE=1`. Force a check with `reviewbaton update`.

## Use

```bash
reviewbaton run \
  --developer claude \
  --developer-model opus \
  --developer-effort high \
  --reviewer copilot \
  --reviewer-model gpt-6-astra \
  --reviewer-effort xhigh \
  --goal "Add retry to the payment client"
```

Resume a developer session:

```bash
reviewbaton run \
  --developer claude \
  --resume 7c5dcf5d \
  --reviewer grok \
  --skip-develop
```

Codex developer and OpenCode reviewer:

```bash
reviewbaton run \
  --developer codex \
  --developer-model gpt-6.2-sol \
  --developer-effort high \
  --reviewer opencode \
  --reviewer-model anthropic/claude-sonnet-5-5 \
  --reviewer-effort high
```

Other commands: `reviewbaton doctor`, `reviewbaton init`, `reviewbaton status`, `reviewbaton update`.

## Loop

1. The developer CLI writes the plan and progress to `HANDOFF.md` and sets `awaiting_review`.
2. The reviewer CLI inspects the code, writes P0/P1/P2 findings, and sets `awaiting_fix`.
3. The developer CLI resumes, fixes, and either sets `done` or `awaiting_review`.
4. The terminal UI shows the iteration, phase, and findings recap throughout.
5. If `HANDOFF.md` is not gitignored, the CLI asks to add it before the agents start.
6. When the session ends, `HANDOFF.md` is copied to `~/.reviewbaton/archives/` for later audit.
7. If the developer changed files, the CLI lists them and asks whether to commit.

## Prompts

After install, edit the copies the CLI actually reads:

```text
~/.reviewbaton/prompts/01-ask-the-developer-agent.md
~/.reviewbaton/prompts/02-reviewer-prompt.md
~/.reviewbaton/prompts/03-fix-handoff.md
```

`reviewbaton prompts` lists them. `reviewbaton prompts reset` restores the shipped defaults.

## Contributing

Pull requests are welcome. Bug fixes, clearer docs, adapter fixes, tests, and small improvements to the loop or terminal UI are all useful.

1. Fork the repo and create a branch.
2. Make the change.
3. Run `npm test` and `npm run lint`.
4. Open a pull request that says what changed and why.

If you are not sure whether an idea fits, open an issue or a pull request anyway. A focused change is easier to review than a large rewrite.

## Development

```bash
npm ci
npm test
npm run lint
```

Tests use fake agent binaries. They do not call paid CLIs.

More detail:

- [Requirements](docs/REQUIREMENTS.md)
- [Technical design](docs/DESIGN.md)
- [Landscape: what already exists](docs/LANDSCAPE.md)
- [Prompt review](docs/PROMPTS.md)

## License

MIT
