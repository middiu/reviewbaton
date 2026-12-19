import path from "node:path";
import { spawn } from "node:child_process";
import { loadConfig } from "../config/load.js";
import { gitInfo } from "../git/info.js";
import { appendIgnore, inspectIgnore } from "../gitignore/check.js";
import { commitPaths, developerChanges } from "../git/worktree.js";
import { archiveHandoff } from "../handoff/archive.js";
import { acquireLock } from "../orchestrator/lock.js";
import { runLoop, type RunProgress } from "../orchestrator/machine.js";
import { seedPrompts } from "../prompts/seed.js";
import { checkForUpdate, currentVersion, installLatest, isNewer, shouldSkipAutoUpdate } from "../install/update.js";
import { InkUi, canUseTui } from "../ui/InkUi.js";
import { PlainUi, printRecap } from "../ui/Plain.js";
import { InterruptedError, ReviewbatonError } from "../errors.js";
import { pathExists } from "../util/fs.js";
import type { Ui } from "../ui/types.js";

export interface RunCliOptions {
  developer?: string;
  reviewer?: string;
  developerModel?: string;
  reviewerModel?: string;
  developerEffort?: string;
  reviewerEffort?: string;
  resume?: string | boolean;
  noResume?: boolean;
  cwd?: string;
  handoff?: string;
  goal?: string;
  plan?: string;
  scope?: string;
  maxIterations?: string;
  until?: string;
  skipDevelop?: boolean;
  reviewOnly?: boolean;
  fixOnly?: boolean;
  yes?: boolean;
  noUpdate?: boolean;
  noGitignorePrompt?: boolean;
  dryRun?: boolean;
  plain?: boolean;
  timeout?: string;
  developerYolo?: boolean;
  requireClean?: boolean;
}

export async function maybeGitignore(options: {
  cwd: string;
  handoff: string;
  yes?: boolean;
  noGitignorePrompt?: boolean;
  ui?: Ui;
}): Promise<void> {
  const ui = options.ui ?? new PlainUi();
  for (const target of [options.handoff, ".reviewbaton/"]) {
    const state = await inspectIgnore(options.cwd, target);
    if (!state.inRepo || state.ignored) continue;
    const question =
      target === options.handoff
        ? `${state.relativePath} is not in .gitignore. Add it?${state.tracked ? " It is already tracked; ignoring it will not untrack it." : ""}`
        : ".reviewbaton/ is not in .gitignore. Add it?";
    let add = Boolean(options.yes);
    if (!add) {
      if (options.noGitignorePrompt || !process.stdin.isTTY) {
        console.warn(`warning: ${state.relativePath} is not gitignored`);
        continue;
      }
      add = await ui.confirm!(question, true);
    }
    if (!add) continue;
    await appendIgnore(state.gitignorePath!, state.relativePath.endsWith("/") ? state.relativePath : state.relativePath);
    if (state.tracked) {
      console.warn(`Added ignore for ${state.relativePath}. Run git rm --cached ${state.relativePath} if you want it untracked.`);
    }
  }
}

export async function runCommand(flags: RunCliOptions): Promise<number> {
  const cwd = path.resolve(flags.cwd ?? process.cwd());
  if (!(await pathExists(cwd))) {
    throw new ReviewbatonError(`--cwd does not exist: ${cwd}`);
  }

  const skip = shouldSkipAutoUpdate({ noUpdate: Boolean(flags.noUpdate) });
  if (!skip) {
    const check = await checkForUpdate(false);
    if (check.error) {
      console.warn(`warning: update check failed: ${check.error}`);
    } else if (check.latest && isNewer(check.latest, currentVersion())) {
      try {
        await installLatest();
        const child = spawn(process.execPath, process.argv.slice(1), {
          stdio: "inherit",
          env: { ...process.env, REVIEWBATON_UPDATED: "1" },
        });
        const code: number = await new Promise((resolve) => child.on("exit", (value) => resolve(value ?? 1)));
        return code;
      } catch (error) {
        console.warn(`warning: auto-update failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  await seedPrompts();
  const config = await loadConfig(cwd, flags);
  if (!config.developer.cli || !config.reviewer.cli) {
    throw new ReviewbatonError("run requires --developer and --reviewer, or the same keys in config");
  }

  const git = await gitInfo(cwd);
  if (git.dirty) {
    console.warn("warning: git tree is dirty; review evidence may be harder to read");
    if (flags.requireClean) throw new ReviewbatonError("git tree is dirty and --require-clean is set");
  }

  const usePlain = Boolean(flags.plain) || !canUseTui();
  const abort = new AbortController();
  const onInt = () => abort.abort();
  process.on("SIGINT", onInt);

  const handoffPath = path.resolve(cwd, config.handoff);
  const ui: Ui = usePlain ? new PlainUi() : new InkUi(handoffPath, () => abort.abort());

  await maybeGitignore({
    cwd,
    handoff: config.handoff,
    yes: flags.yes,
    noGitignorePrompt: Boolean(flags.noGitignorePrompt),
    ui,
  });

  if (!flags.yes && process.stdin.isTTY && !flags.dryRun) {
    console.log(`project     ${cwd}${git.repo ? `  ${git.branch}` : ""}`);
    console.log(`developer   ${config.developer.cli}  ${config.developer.model ?? ""}  ${config.developer.effort ?? ""}`);
    console.log(`reviewer    ${config.reviewer.cli}  ${config.reviewer.model ?? ""}  ${config.reviewer.effort ?? ""}`);
    console.log(`stop        ${config.until}  max ${config.maxIterations}`);
    const ok = await ui.confirm!("Start reviewbaton?", true);
    if (!ok) return 1;
  }

  const release = await acquireLock(cwd);
  const progress: RunProgress = { reviewerPaths: [] };
  let exitCode = 1;
  let thrown: unknown;
  try {
    const result = await runLoop({
      cwd,
      config,
      goal: flags.goal,
      plan: flags.plan,
      scope: flags.scope,
      resume: typeof flags.resume === "string" ? flags.resume : undefined,
      noResume: Boolean(flags.noResume) || flags.resume === false,
      skipDevelop: flags.skipDevelop,
      reviewOnly: flags.reviewOnly,
      fixOnly: flags.fixOnly,
      dryRun: flags.dryRun,
      timeoutMs: config.timeoutMs,
      developerYolo: flags.developerYolo,
      ui,
      abort: abort.signal,
      progress,
    });
    printRecap(result.state, handoffPath);
    if (!flags.dryRun) {
      await printArchive({
        handoffPath,
        cwd,
        runId: result.runId,
        branch: git.branch,
        developer: labelRole(config.developer),
        reviewer: labelRole(config.reviewer),
        status: result.state.status,
        exitCode: result.exitCode,
      });
    }
    exitCode = result.exitCode;
  } catch (error) {
    thrown = error;
    if (!flags.dryRun) {
      const interrupted = error instanceof InterruptedError;
      await printArchive({
        handoffPath,
        cwd,
        branch: git.branch,
        developer: labelRole(config.developer),
        reviewer: labelRole(config.reviewer),
        status: interrupted ? "interrupted" : "failed",
        exitCode: interrupted ? 130 : error instanceof ReviewbatonError ? error.exitCode : 1,
      });
    }
  } finally {
    process.off("SIGINT", onInt);
  }

  try {
    if (!flags.dryRun) {
      await offerCommit({
        cwd,
        handoffPath,
        progress,
        ui,
      });
    }
  } finally {
    await release();
  }

  if (thrown) throw thrown;
  return exitCode;
}

async function offerCommit(options: {
  cwd: string;
  handoffPath: string;
  progress: RunProgress;
  ui: Ui;
}): Promise<void> {
  if (!options.progress.baseline) return;
  const paths = await developerChanges({
    cwd: options.cwd,
    before: options.progress.baseline,
    handoffPath: options.handoffPath,
    reviewerPaths: options.progress.reviewerPaths,
  });
  if (paths.length === 0) return;

  console.log("Developer changes:");
  for (const file of paths) console.log(`  ${file}`);

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.warn("warning: developer changes were left uncommitted");
    return;
  }

  const commit = await options.ui.confirm!("Commit these developer changes?", false);
  if (!commit) {
    console.log("Developer changes were left uncommitted.");
    return;
  }

  try {
    const hash = await commitPaths(options.cwd, paths, "reviewbaton: developer changes");
    console.log(`Committed developer changes as ${hash}.`);
  } catch (error) {
    console.warn(`warning: could not commit developer changes: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function printArchive(input: {
  handoffPath: string;
  cwd: string;
  runId?: string;
  branch?: string;
  developer?: string;
  reviewer?: string;
  status?: string;
  exitCode?: number;
}): Promise<void> {
  try {
    const archived = await archiveHandoff(input);
    if (archived) console.log(`HANDOFF.md archived for audit: ${archived}`);
  } catch (error) {
    console.warn(`warning: could not archive HANDOFF.md: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function labelRole(role: { cli?: string; model?: string; effort?: string }): string {
  return [role.cli, role.model, role.effort].filter(Boolean).join("  ");
}
