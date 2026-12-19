import fs from "node:fs/promises";
import path from "node:path";
import { userArchivesDir } from "../config/paths.js";
import { pathExists, readText, writeJson, writeText } from "../util/fs.js";

export interface ArchiveInput {
  handoffPath: string;
  cwd: string;
  runId?: string;
  branch?: string;
  developer?: string;
  reviewer?: string;
  status?: string;
  exitCode?: number;
}

export async function archiveHandoff(input: ArchiveInput): Promise<string | undefined> {
  if (!(await pathExists(input.handoffPath))) return undefined;

  const stamp = input.runId ?? new Date().toISOString().replace(/[:.]/g, "-");
  const project = safeName(path.basename(input.cwd));
  const dir = path.join(userArchivesDir(), `${stamp}-${project}`);
  await fs.mkdir(dir, { recursive: true });

  const archived = path.join(dir, path.basename(input.handoffPath) || "HANDOFF.md");
  await writeText(archived, await readText(input.handoffPath));
  await writeJson(path.join(dir, "meta.json"), {
    archivedAt: new Date().toISOString(),
    project: input.cwd,
    branch: input.branch ?? "",
    runId: input.runId ?? null,
    handoff: input.handoffPath,
    status: input.status ?? null,
    developer: input.developer ?? null,
    reviewer: input.reviewer ?? null,
    exitCode: input.exitCode ?? null,
  });
  return archived;
}

function safeName(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned || "project";
}
