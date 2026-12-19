import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { execa } from "execa";
import { gitInfo, statusPath } from "./info.js";

export type WorktreeSnapshot = Map<string, string>;

export async function captureWorktree(cwd: string): Promise<WorktreeSnapshot> {
  const snapshot: WorktreeSnapshot = new Map();
  const info = await gitInfo(cwd);
  if (!info.repo || !info.root) return snapshot;

  const status = await execa("git", ["-C", cwd, "status", "--porcelain=v1", "-uall"], { reject: false });
  if (status.exitCode !== 0) return snapshot;

  for (const line of status.stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const relative = statusPath(line);
    snapshot.set(relative, await hashPath(path.resolve(cwd, relative)));
  }
  return snapshot;
}

export async function changedSince(cwd: string, before: WorktreeSnapshot): Promise<string[]> {
  const after = await captureWorktree(cwd);
  const changed: string[] = [];
  for (const [relative, hash] of after) {
    if (!before.has(relative) || before.get(relative) !== hash) changed.push(relative);
  }
  return changed.sort();
}

export function isSessionArtifact(file: string, handoffPath: string, cwd: string): boolean {
  const normalized = file.replace(/\\/g, "/");
  const handoff = path.relative(cwd, handoffPath).replace(/\\/g, "/") || path.basename(handoffPath);
  if (normalized === handoff || normalized === path.basename(handoffPath)) return true;
  if (normalized === ".reviewbaton" || normalized.startsWith(".reviewbaton/")) return true;
  return false;
}

export async function developerChanges(options: {
  cwd: string;
  before: WorktreeSnapshot;
  handoffPath: string;
  reviewerPaths?: string[];
}): Promise<string[]> {
  const reviewer = new Set((options.reviewerPaths ?? []).map((file) => file.replace(/\\/g, "/")));
  const changed = await changedSince(options.cwd, options.before);
  return changed.filter(
    (file) => !isSessionArtifact(file, options.handoffPath, options.cwd) && !reviewer.has(file.replace(/\\/g, "/")),
  );
}

export async function commitPaths(cwd: string, paths: string[], message: string): Promise<string> {
  if (paths.length === 0) throw new Error("No paths to commit");
  const add = await execa("git", ["-C", cwd, "add", "--", ...paths], { reject: false });
  if (add.exitCode !== 0) {
    throw new Error(add.stderr.trim() || "git add failed");
  }
  const commit = await execa("git", ["-C", cwd, "commit", "-m", message, "--", ...paths], { reject: false });
  if (commit.exitCode !== 0) {
    throw new Error(commit.stderr.trim() || commit.stdout.trim() || "git commit failed");
  }
  const hash = await execa("git", ["-C", cwd, "rev-parse", "--short", "HEAD"], { reject: false });
  return hash.stdout.trim();
}

async function hashPath(target: string): Promise<string> {
  try {
    const stat = await fs.stat(target);
    if (!stat.isFile()) return `other:${stat.mtimeMs}:${stat.size}`;
    const contents = await fs.readFile(target);
    return createHash("sha256").update(contents).digest("hex");
  } catch {
    return "missing";
  }
}
