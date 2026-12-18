import path from "node:path";
import { configSchema, type FileConfig } from "./schema.js";
import { userConfigPath } from "./paths.js";
import { pathExists, readJson } from "../util/fs.js";
import { parseDuration } from "../util/duration.js";
import type { AppConfig, CliId, Effort, Gate, RoleConfig } from "../types.js";

export interface RunFlags {
  developer?: string;
  reviewer?: string;
  developerModel?: string;
  reviewerModel?: string;
  developerEffort?: string;
  reviewerEffort?: string;
  maxIterations?: string;
  until?: string;
  handoff?: string;
  timeout?: string;
  cwd?: string;
}

const DEFAULTS: AppConfig = {
  developer: {},
  reviewer: {},
  maxIterations: 3,
  until: "no-p0-p1",
  handoff: "HANDOFF.md",
  timeoutMs: 30 * 60_000,
};

async function readConfigFile(file: string): Promise<FileConfig> {
  if (!(await pathExists(file))) return {};
  const raw = await readJson<unknown>(file);
  const parsed = configSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid config ${file}: ${parsed.error.message}`);
  }
  return parsed.data;
}

function mergeRole(base: RoleConfig, extra?: RoleConfig): RoleConfig {
  return { ...base, ...extra };
}

function applyFile(config: AppConfig, file: FileConfig): AppConfig {
  return {
    developer: mergeRole(config.developer, file.developer),
    reviewer: mergeRole(config.reviewer, file.reviewer),
    maxIterations: file.maxIterations ?? config.maxIterations,
    until: file.until ?? config.until,
    handoff: file.handoff ?? config.handoff,
    timeoutMs: file.timeout ? parseDuration(file.timeout) : config.timeoutMs,
  };
}

export async function loadConfig(cwd: string, flags: RunFlags = {}): Promise<AppConfig> {
  let config = { ...DEFAULTS, developer: { ...DEFAULTS.developer }, reviewer: { ...DEFAULTS.reviewer } };
  config = applyFile(config, await readConfigFile(userConfigPath()));
  config = applyFile(config, await readConfigFile(path.join(cwd, ".reviewbaton.json")));

  if (flags.developer) config.developer.cli = flags.developer as CliId;
  if (flags.reviewer) config.reviewer.cli = flags.reviewer as CliId;
  if (flags.developerModel) config.developer.model = flags.developerModel;
  if (flags.reviewerModel) config.reviewer.model = flags.reviewerModel;
  if (flags.developerEffort) config.developer.effort = flags.developerEffort as Effort;
  if (flags.reviewerEffort) config.reviewer.effort = flags.reviewerEffort as Effort;
  if (flags.maxIterations) config.maxIterations = Number(flags.maxIterations);
  if (flags.until) config.until = flags.until as Gate;
  if (flags.handoff) config.handoff = flags.handoff;
  if (flags.timeout) config.timeoutMs = parseDuration(flags.timeout);

  if (!Number.isInteger(config.maxIterations) || config.maxIterations < 1) {
    throw new Error("--max-iterations must be a positive integer");
  }
  return config;
}
