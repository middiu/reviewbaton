#!/usr/bin/env node
import { Command } from "commander";
import { doctorCommand } from "./commands/doctor.js";
import { initCommand } from "./commands/init.js";
import { promptsCommand } from "./commands/prompts.js";
import { runCommand } from "./commands/run.js";
import { statusCommand } from "./commands/status.js";
import { updateCommand } from "./commands/update.js";
import { InterruptedError, ReviewbatonError } from "./errors.js";
import { VERSION } from "./version.js";
import { loadConfig } from "./config/load.js";
import path from "node:path";

const program = new Command();

program
  .name("reviewbaton")
  .description("Pass the review baton between two AI coding CLIs.")
  .version(VERSION);

program
  .command("run")
  .description("Run the developer / reviewer loop")
  .option("--developer <cli>", "Developer CLI: claude, copilot, grok, cursor, codex, opencode, antigravity")
  .option("--reviewer <cli>", "Reviewer CLI: claude, copilot, grok, cursor, codex, opencode, antigravity")
  .option("--developer-model <id>", "Developer model")
  .option("--reviewer-model <id>", "Reviewer model")
  .option("--developer-effort <level>", "Developer effort")
  .option("--reviewer-effort <level>", "Reviewer effort")
  .option("--resume <session>", "Resume this developer session")
  .option("--no-resume", "Never resume the developer session")
  .option("--cwd <path>", "Project folder")
  .option("--handoff <path>", "Shared markdown file")
  .option("--goal <text>", "Goal injected into prompt 01")
  .option("--plan <text>", "Plan / acceptance criteria")
  .option("--scope <text>", "Scope")
  .option("--max-iterations <n>", "Review/fix cycles")
  .option("--until <gate>", "Stop rule: done, no-p0-p1, no-findings")
  .option("--skip-develop", "Start at review")
  .option("--review-only", "One review pass, no fixes")
  .option("--fix-only", "One fix pass")
  .option("--yes", "Accept confirmation prompts")
  .option("--no-update", "Skip the startup update check")
  .option("--no-gitignore-prompt", "Do not ask about .gitignore")
  .option("--dry-run", "Print resolved commands and exit")
  .option("--plain", "Line-oriented output")
  .option("--timeout <duration>", "Per-agent-turn timeout")
  .option("--developer-yolo", "Allow the developer CLI bypass mode")
  .option("--require-clean", "Refuse to start on a dirty git tree")
  .action(async (flags) => {
    process.exitCode = await runCommand({
      ...flags,
      resume: typeof flags.resume === "string" ? flags.resume : undefined,
      noResume: flags.resume === false || flags.noResume === true,
      noUpdate: flags.update === false || flags.noUpdate === true,
      noGitignorePrompt: flags.gitignorePrompt === false || flags.noGitignorePrompt === true,
    });
  });

program
  .command("doctor")
  .description("Check CLIs, prompts, gitignore, and updates")
  .option("--cwd <path>", "Project folder")
  .option("--handoff <path>", "Shared markdown file")
  .option("--developer <cli>", "Require this developer CLI")
  .option("--reviewer <cli>", "Require this reviewer CLI")
  .action(async (flags) => {
    const cwd = path.resolve(flags.cwd ?? process.cwd());
    const config = await loadConfig(cwd, flags);
    process.exitCode = await doctorCommand({
      cwd,
      handoff: flags.handoff ?? config.handoff,
      developer: flags.developer,
      reviewer: flags.reviewer,
    });
  });

program
  .command("init")
  .description("Write HANDOFF.md from the template")
  .option("--cwd <path>", "Project folder")
  .option("--handoff <path>", "Shared markdown file")
  .option("--force", "Overwrite an existing handoff")
  .option("--yes", "Add gitignore entries without asking")
  .option("--no-gitignore-prompt", "Do not ask about .gitignore")
  .action(async (flags) => {
    const cwd = path.resolve(flags.cwd ?? process.cwd());
    const config = await loadConfig(cwd, flags);
    process.exitCode = await initCommand({
      cwd,
      handoff: flags.handoff ?? config.handoff,
      force: flags.force,
      yes: flags.yes,
      noGitignorePrompt: flags.noGitignorePrompt,
    });
  });

program
  .command("status")
  .description("Print the current handoff status")
  .option("--cwd <path>", "Project folder")
  .option("--handoff <path>", "Shared markdown file")
  .action(async (flags) => {
    const cwd = path.resolve(flags.cwd ?? process.cwd());
    const config = await loadConfig(cwd, flags);
    process.exitCode = await statusCommand(cwd, flags.handoff ?? config.handoff);
  });

program.command("update").description("Install the newest release").action(async () => {
  process.exitCode = await updateCommand();
});

program
  .command("prompts")
  .description("List, locate, or reset user prompts")
  .argument("[action]", "list, path, or reset")
  .option("--yes", "Do not ask before reset")
  .option("--force", "Overwrite customized prompts")
  .action(async (action, flags) => {
    process.exitCode = await promptsCommand(action, flags);
  });

try {
  await program.parseAsync(process.argv);
} catch (error) {
  if (error instanceof InterruptedError) {
    console.error(error.message);
    process.exit(130);
  }
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(error instanceof ReviewbatonError ? error.exitCode : 1);
}
