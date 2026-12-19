# reviewbaton

Pass the review baton between two AI coding CLIs.

`reviewbaton` runs a developer agent and a reviewer agent as separate tools. They share one markdown file, `HANDOFF.md`. The developer writes progress, the reviewer writes findings, the developer fixes, and the loop repeats until the stop gate passes.

This automates the manual prompt cycle in [`prompts/`](prompts/). After install, the CLI reads the editable copies in `~/.reviewbaton/prompts/`.

## Status

v0.1 implements the terminal CLI, adapters, handoff protocol, installers, and auto-update.

Supported CLIs: `claude`, `copilot`, `grok`, `cursor`, `codex`, `opencode`, `antigravity`.

- [Requirements](docs/REQUIREMENTS.md)
- [Technical design](docs/DESIGN.md)
- [Landscape: what already exists](docs/LANDSCAPE.md)
- [Prompt review](docs/PROMPTS.md)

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

The live view is a terminal UI in the current console. There is no web dashboard.

`reviewbaton run` checks for updates on an interactive terminal and installs a newer release before the loop starts. Skip with `--no-update` or `REVIEWBATON_NO_UPDATE=1`. Force a check with `reviewbaton update`.

## Prompts

Edit:

```text
~/.reviewbaton/prompts/01-ask-the-developer-agent.md
~/.reviewbaton/prompts/02-reviewer-prompt.md
~/.reviewbaton/prompts/03-fix-handoff.md
```

`reviewbaton prompts` lists them. `reviewbaton prompts reset` restores the shipped defaults.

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

1. Developer CLI writes plan and progress to `HANDOFF.md` and sets `awaiting_review`.
2. Reviewer CLI inspects the code, writes P0/P1/P2 findings, and sets `awaiting_fix`.
3. Developer CLI resumes, fixes, and either sets `done` or `awaiting_review`.
4. The terminal UI shows iteration, phase, and a findings recap throughout. No browser is opened.
5. If `HANDOFF.md` is not gitignored, the CLI asks to add it before agents start.
6. When the session ends, `HANDOFF.md` is copied to `~/.reviewbaton/archives/` for later audit, and the CLI prints that path.
7. If the developer changed files, the CLI lists them and asks whether to commit. The default answer is no.

## Development

```bash
npm ci
npm test
npm run lint
```

Tests use fake `claude` and `copilot` binaries. They do not call paid CLIs.

## License

MIT
