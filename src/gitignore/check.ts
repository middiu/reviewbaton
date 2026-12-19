import fs from "node:fs/promises";
import path from "node:path";
import { execa } from "execa";
import { gitInfo, realpathOrResolve } from "../git/info.js";
import { pathExists, readText } from "../util/fs.js";

export interface IgnoreState {
  inRepo: boolean;
  ignored: boolean;
  tracked: boolean;
  relativePath: string;
  gitignorePath?: string;
}

export async function inspectIgnore(cwd: string, targetPath: string): Promise<IgnoreState> {
  const info = await gitInfo(cwd);
  if (!info.repo || !info.root) {
    return { inRepo: false, ignored: false, tracked: false, relativePath: targetPath };
  }
  const cwdReal = await realpathOrResolve(cwd);
  const targetReal = await realpathOrResolve(path.resolve(cwdReal, targetPath));
  const relativePath = path.relative(info.root, targetReal) || path.basename(targetPath);
  if (relativePath.startsWith("..")) {
    return { inRepo: false, ignored: false, tracked: false, relativePath };
  }
  const ignored = await execa("git", ["-C", info.root, "check-ignore", "-q", "--", relativePath], {
    reject: false,
  });
  const tracked = await execa("git", ["-C", info.root, "ls-files", "--error-unmatch", "--", relativePath], {
    reject: false,
  });
  return {
    inRepo: true,
    ignored: ignored.exitCode === 0,
    tracked: tracked.exitCode === 0,
    relativePath,
    gitignorePath: path.join(info.root, ".gitignore"),
  };
}

export async function appendIgnore(gitignorePath: string, pattern: string): Promise<void> {
  let current = "";
  if (await pathExists(gitignorePath)) current = await readText(gitignorePath);
  const lines = current.split(/\r?\n/).map((line) => line.trim());
  if (lines.includes(pattern)) return;
  const prefix = current.length === 0 || current.endsWith("\n") ? current : `${current}\n`;
  await fs.writeFile(gitignorePath, `${prefix}${pattern}\n`, "utf8");
}
