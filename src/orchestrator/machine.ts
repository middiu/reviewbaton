import path from "node:path";
import { getAdapter, assertCapabilities } from "../adapters/index.js";
import { changedPaths, gitInfo, gitSnapshot, isAllowedReviewPath } from "../git/info.js";
import { captureWorktree, type WorktreeSnapshot } from "../git/worktree.js";
import { ensureHandoff, markFailed } from "../handoff/template.js";
import { validateHandoffText } from "../handoff/validate.js";
import { parseHandoff } from "../handoff/parse.js";
import { appendEvent, appendLog, createRunDir, snapshotHandoff, writeRunConfig } from "../log/runDir.js";
import { summarizeAgentLine } from "../ui/activity.js";
import { addCounts, diffFindings, emptyStats } from "../handoff/stats.js";
import { loadUserPrompt, seedPrompts } from "../prompts/seed.js";
import { orchestratorFooter, renderPrompt, type PromptVars } from "../prompts/render.js";
import { pathExists, readText, writeText } from "../util/fs.js";
import { InterruptedError, ReviewbatonError } from "../errors.js";
import { gatePassed } from "./gates.js";
import { formatCommand, launchAgent } from "./launch.js";
import type { AppConfig, Role, Status } from "../types.js";
import type { Ui, UiState } from "../ui/types.js";

export interface RunOptions {
  cwd: string;
  config: AppConfig;
  goal?: string;
  plan?: string;
  scope?: string;
  resume?: string;
  noResume?: boolean;
  skipDevelop?: boolean;
  reviewOnly?: boolean;
  fixOnly?: boolean;
  dryRun?: boolean;
  timeoutMs: number;
  developerYolo?: boolean;
  ui: Ui;
  abort: AbortSignal;
  progress?: RunProgress;
}

export interface RunProgress {
  baseline?: WorktreeSnapshot;
  reviewerPaths: string[];
}

export interface RunResult {
  exitCode: number;
  state: UiState;
  runId: string;
}

export async function runLoop(options: RunOptions): Promise<RunResult> {
  const { cwd, config, ui } = options;
  await seedPrompts();
  const handoffPath = path.resolve(cwd, config.handoff);
  await ensureHandoff(handoffPath);

  const git = await gitInfo(cwd);
  const developer = getAdapter(config.developer.cli ?? "");
  const reviewer = getAdapter(config.reviewer.cli ?? "");
  assertCapabilities(developer, {
    model: config.developer.model,
    effort: config.developer.effort,
    resume: Boolean(options.resume) && !options.noResume,
  });
  assertCapabilities(reviewer, {
    model: config.reviewer.model,
    effort: config.reviewer.effort,
  });

  const developerDetect = await developer.detect();
  const reviewerDetect = await reviewer.detect();
  if (!developerDetect.available || !developerDetect.binary) {
    throw new ReviewbatonError(`Developer CLI '${developer.id}' is not available`);
  }
  if (!reviewerDetect.available || !reviewerDetect.binary) {
    throw new ReviewbatonError(`Reviewer CLI '${reviewer.id}' is not available`);
  }

  const run = await createRunDir(cwd);
  await writeRunConfig(run, { config, options: { ...options, ui: undefined, abort: undefined, progress: undefined } });
  if (options.progress) {
    options.progress.baseline = await captureWorktree(cwd);
    options.progress.reviewerPaths = [];
  }

  let session = options.resume;
  let iteration = 1;
  let resolvedTotal = emptyStats().resolved;
  const state: UiState = {
    project: path.basename(cwd),
    branch: git.branch ?? "",
    startedAt: Date.now(),
    developer: label(config.developer),
    reviewer: label(config.reviewer),
    session,
    iteration,
    maxIterations: config.maxIterations,
    phase: "resolve",
    status: "draft",
    counts: null,
    resolved: emptyStats().resolved,
    opened: emptyStats().opened,
    unparsed: false,
    findings: [],
    activity: [],
  };
  const live: UiState = state;
  const patch = (next: Partial<UiState>) => {
    Object.assign(live, next);
    ui.update(next);
  };
  ui.start(live);

  const handoffNow = async () => parseHandoff(await readText(handoffPath));

  if (options.dryRun) {
    const varsBase = {
      GOAL: options.goal ?? "",
      PLAN: options.plan ?? "",
      SCOPE: options.scope ?? "",
      KEY_FILES: "",
      COMMITS: "",
      RISKS: "",
      ITERATION: "1",
      MAX_ITERATIONS: String(config.maxIterations),
      HANDOFF_PATH: config.handoff,
    };
    const plans: Array<{
      role: Role;
      file: "01-ask-the-developer-agent.md" | "02-reviewer-prompt.md" | "03-fix-handoff.md";
    }> = [];
    if (!options.skipDevelop && !options.fixOnly) {
      plans.push({ role: "developer", file: "01-ask-the-developer-agent.md" });
    }
    if (!options.fixOnly) plans.push({ role: "reviewer", file: "02-reviewer-prompt.md" });
    if (!options.reviewOnly) plans.push({ role: "developer", file: "03-fix-handoff.md" });
    for (const plan of plans) {
      const adapter = plan.role === "developer" ? developer : reviewer;
      const detect = plan.role === "developer" ? developerDetect : reviewerDetect;
      const roleConfig = plan.role === "developer" ? config.developer : config.reviewer;
      const prompt = `${renderPrompt(await loadUserPrompt(plan.file), varsBase)}\n${orchestratorFooter({
        role: plan.role,
        iteration: 1,
        maxIterations: config.maxIterations,
        until: config.until,
      })}`;
      const spec = adapter.buildArgv(
        {
          role: plan.role,
          prompt,
          cwd,
          model: roleConfig.model,
          effort: roleConfig.effort,
          resumeSessionId: plan.role === "developer" && !options.noResume ? session : undefined,
          permission: plan.role === "reviewer" ? "read_only" : "write",
          yolo: plan.role === "developer" ? options.developerYolo : false,
          handoffPath,
        },
        detect.path ?? detect.binary!,
      );
      ui.log(formatCommand(spec.cmd, spec.args));
    }
    await ui.stop();
    return { exitCode: 0, state: live, runId: run.id };
  }

  try {
    let current = await handoffNow();
    patch({ status: current.status, branch: git.branch ?? "" });

    if (options.fixOnly) {
      if (current.status !== "awaiting_fix") {
        throw new ReviewbatonError(`--fix-only requires status awaiting_fix, got ${current.status}`);
      }
      await turn("developer", "fix", "03-fix-handoff.md", ["awaiting_review", "done", "blocked"]);
      current = await handoffNow();
      return await finish(
        current.status === "done" || current.status === "awaiting_review" ? 0 : 2,
        current.status,
      );
    }

    if (!options.skipDevelop) {
      await turn("developer", "develop", "01-ask-the-developer-agent.md", ["awaiting_review"]);
    } else if ((await handoffNow()).status !== "awaiting_review") {
      throw new ReviewbatonError("--skip-develop requires status awaiting_review");
    }

    for (iteration = 1; iteration <= config.maxIterations; iteration += 1) {
      patch({ iteration });
      await turn("reviewer", "review", "02-reviewer-prompt.md", ["awaiting_fix"]);
      current = await handoffNow();
      const stats = diffFindings(live.findings, current.findings.findings);
      resolvedTotal = addCounts(resolvedTotal, stats.resolved);
      patch({
        counts: current.findings.counts,
        resolved: resolvedTotal,
        opened: stats.opened,
        unparsed: current.findings.unparsed,
        findings: current.findings.findings,
        status: current.status,
      });

      if (current.findings.unparsed) {
        throw new ReviewbatonError("Review report could not be parsed; refusing to treat it as clean");
      }

      if (options.reviewOnly) {
        return await finish(0, current.status);
      }

      const passed = gatePassed(config.until, current.findings.counts, false);
      await turn("developer", "fix", "03-fix-handoff.md", ["awaiting_review", "done", "blocked"]);
      current = await handoffNow();
      patch({ status: current.status, session });

      if (current.status === "blocked") {
        return await finish(2, current.status);
      }
      if (current.status === "done") {
        return await finish(0, current.status);
      }
      if (passed && config.until !== "done") {
        // Close turn ran; if developer sent it back for review, continue unless this was the last iteration.
        if (current.status === "awaiting_review" && iteration === config.maxIterations) {
          return await finish(2, current.status);
        }
      }
      if (current.status !== "awaiting_review") {
        throw new ReviewbatonError(`Unexpected status after fix: ${current.status}`);
      }
    }

    current = await handoffNow();
    return await finish(2, current.status);
  } catch (error) {
    if (error instanceof InterruptedError || options.abort.aborted) {
      patch({ phase: "failed", message: "interrupted" });
      await ui.stop();
      throw new InterruptedError();
    }
    const message = error instanceof Error ? error.message : String(error);
    if (await pathExists(handoffPath)) {
      const raw = await readText(handoffPath);
      await writeText(handoffPath, markFailed(raw, message));
    }
    patch({ phase: "failed", status: "failed", message });
    await ui.stop();
    if (error instanceof ReviewbatonError) throw error;
    throw new ReviewbatonError(message);
  }

  async function turn(
    role: Role,
    phase: UiState["phase"],
    promptFile: "01-ask-the-developer-agent.md" | "02-reviewer-prompt.md" | "03-fix-handoff.md",
    allowed: Status[],
  ): Promise<void> {
    patch({ phase, iteration, activeRole: role });
    const adapter = role === "developer" ? developer : reviewer;
    const detect = role === "developer" ? developerDetect : reviewerDetect;
    const roleConfig = role === "developer" ? config.developer : config.reviewer;
    const vars = await promptVars();
    const body = renderPrompt(await loadUserPrompt(promptFile), vars);
    const prompt = `${body}\n${orchestratorFooter({
      role,
      iteration,
      maxIterations: config.maxIterations,
      until: config.until,
    })}`;

    const spec = adapter.buildArgv(
      {
        role,
        prompt,
        cwd,
        model: roleConfig.model,
        effort: roleConfig.effort,
        resumeSessionId: role === "developer" && !options.noResume ? session : undefined,
        permission: role === "reviewer" ? "read_only" : "write",
        yolo: role === "developer" ? options.developerYolo : false,
        handoffPath,
      },
      detect.path ?? detect.binary!,
    );

    if (options.dryRun) {
      ui.log(formatCommand(spec.cmd, spec.args));
      await appendEvent(run, { type: "dry-run", role, command: formatCommand(spec.cmd, spec.args) });
      return;
    }

      let attempt = 0;
    let lastErrors = "";
    const reviewBaseline = role === "reviewer" ? await gitSnapshot(cwd) : [];
    while (attempt < 2) {
      attempt += 1;
      const beforeRaw = (await pathExists(handoffPath)) ? await readText(handoffPath) : "";
      await snapshotHandoff(run, `handoff-before-${role}-${iteration}-${attempt}`, beforeRaw);
      const beforeGit = reviewBaseline;
      const launchPrompt =
        attempt === 1
          ? prompt
          : `${prompt}\n${orchestratorFooter({
              role,
              iteration,
              maxIterations: config.maxIterations,
              until: config.until,
              repairError: lastErrors || "previous validation failed",
            })}`;
      const launchSpec =
        attempt === 1
          ? spec
          : adapter.buildArgv(
              {
                role,
                prompt: launchPrompt,
                cwd,
                model: roleConfig.model,
                effort: roleConfig.effort,
                resumeSessionId: role === "developer" && !options.noResume ? session : undefined,
                permission: role === "reviewer" ? "read_only" : "write",
                yolo: role === "developer" ? options.developerYolo : false,
                handoffPath,
              },
              detect.path ?? detect.binary!,
            );

      patch({ phase });
      const result = await launchAgent({
        cmd: launchSpec.cmd,
        args: launchSpec.args,
        cwd,
        timeoutMs: options.timeoutMs,
        stdin: launchSpec.stdin,
        signal: options.abort,
        onLine: (line) => {
          void appendLog(run, role, line);
          const summary = summarizeAgentLine(adapter.id, line);
          if (summary) ui.log(summary);
        },
      });
      await appendEvent(run, {
        type: "turn",
        role,
        attempt,
        exitCode: result.exitCode,
        timedOut: result.timedOut,
      });

      if (role === "reviewer") {
        const afterGit = await gitSnapshot(cwd);
        const changed = changedPaths(reviewBaseline, afterGit).filter(
          (file) => !isAllowedReviewPath(file, handoffPath, cwd),
        );
        if (options.progress && changed.length > 0) {
          options.progress.reviewerPaths = [...new Set([...options.progress.reviewerPaths, ...changed])];
        }
      }

      if (result.interrupted || options.abort.aborted) throw new InterruptedError();
      if (result.timedOut) throw new ReviewbatonError(`${role} turn timed out`);

      if (role === "developer" && !options.noResume) {
        const parsed = adapter.parseSessionId(result.output);
        if (parsed) {
          session = parsed;
          patch({ session });
        }
      }

      const afterRaw = (await pathExists(handoffPath)) ? await readText(handoffPath) : "";
      await snapshotHandoff(run, `handoff-after-${role}-${iteration}-${attempt}`, afterRaw);
      patch({ phase: "validate" });

      const errors: string[] = [];
      if (result.exitCode !== 0) {
        errors.push(`${adapter.id} exited ${result.exitCode}`);
        const hint = agentFailureHint(result.output);
        if (hint) errors.push(hint);
      }
      const validation = validateHandoffText(afterRaw, role, allowed);
      if (!validation.ok) errors.push(...validation.errors);
      if (role === "reviewer") {
        const afterGit = await gitSnapshot(cwd);
        const changed = changedPaths(beforeGit, afterGit).filter(
          (file) => !isAllowedReviewPath(file, handoffPath, cwd),
        );
        if (changed.length > 0) {
          errors.push(`reviewer changed application source: ${changed.join(", ")}`);
        }
      }

      if (errors.length === 0) {
        if (validation.handoff) patch({ status: validation.handoff.status });
        return;
      }
      lastErrors = errors.join("; ");
      ui.log(`validation failed: ${lastErrors}`);
      if (attempt === 2) {
        throw new ReviewbatonError(`Turn failed validation twice: ${lastErrors}`);
      }
    }
  }

  async function promptVars(): Promise<PromptVars> {
    return {
      GOAL: options.goal ?? "",
      PLAN: options.plan ?? "",
      SCOPE: options.scope ?? "",
      KEY_FILES: "",
      COMMITS: "",
      RISKS: "",
      ITERATION: String(iteration),
      MAX_ITERATIONS: String(config.maxIterations),
      HANDOFF_PATH: config.handoff,
    };
  }

  async function finish(exitCode: number, status: string): Promise<RunResult> {
    const phase = exitCode === 0 ? "done" : "failed";
    patch({ phase, status, session, iteration });
    await ui.stop();
    return { exitCode, state: live, runId: run.id };
  }
}

function label(role: { cli?: string; model?: string; effort?: string }): string {
  return [role.cli, role.model, role.effort].filter(Boolean).join("  ");
}

function agentFailureHint(output: string): string | undefined {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const interesting = lines.find((line) =>
    /^(error:|unknown option|not logged in|invalid |failed)/i.test(line),
  );
  const hint = interesting ?? lines[0];
  return hint ? hint.slice(0, 300) : undefined;
}
