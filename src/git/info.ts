import fs from "node:fs/promises";
import { execa } from "execa";
import path from "node:path";

export async function realpathOrResolve(target: string): Promise<string> {
  try {
    return await fs.realpath(target);
  } catch {
    return path.resolve(target);
  }
}

export interface GitInfo {
  repo: boolean;
  root?: string;
  branch?: string;
  dirty: boolean;
}

export async function gitInfo(cwd: string): Promise<GitInfo> {
  const resolvedCwd = await realpathOrResolve(cwd);
  const root = await execa("git", ["-C", resolvedCwd, "rev-parse", "--show-toplevel"], { reject: false });
  if (root.exitCode !== 0) return { repo: false, dirty: false };
  const branch = await execa("git", ["-C", resolvedCwd, "rev-parse", "--abbrev-ref", "HEAD"], { reject: false });
  const status = await execa("git", ["-C", resolvedCwd, "status", "--porcelain"], { reject: false });
  return {
    repo: true,
    root: await realpathOrResolve(root.stdout.trim()),
    branch: branch.stdout.trim() || "HEAD",
    dirty: status.stdout.trim().length > 0,
  };
}

export async function gitSnapshot(cwd: string): Promise<string[]> {
  const result = await execa("git", ["-C", cwd, "status", "--porcelain=v1", "-uall"], { reject: false });
  if (result.exitCode !== 0) return [];
  return result.stdout
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean);
}

export function changedPaths(before: string[], after: string[]): string[] {
  const prev = new Set(before);
  return after.filter((line) => !prev.has(line)).map(statusPath);
}

export function statusPath(line: string): string {
  const raw = line.slice(3).trim();
  const renamed = raw.split(" -> ");
  return renamed[renamed.length - 1].replace(/^"+|"+$/g, "");
}

export function isAllowedReviewPath(file: string, handoffPath: string, cwd: string): boolean {
  const normalized = file.replace(/\\/g, "/");
  const handoff = path.relative(cwd, handoffPath).replace(/\\/g, "/") || path.basename(handoffPath);
  if (normalized === handoff || normalized === path.basename(handoffPath)) return true;
  if (normalized === ".reviewbaton" || normalized.startsWith(".reviewbaton/")) return true;
  return false;
}
