import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execa } from "execa";
import { describe, expect, it } from "vitest";
import { captureWorktree, commitPaths, developerChanges } from "../src/git/worktree.js";

async function repo(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rb-commit-"));
  await execa("git", ["init"], { cwd: dir });
  await execa("git", ["config", "user.email", "test@example.com"], { cwd: dir });
  await execa("git", ["config", "user.name", "Test"], { cwd: dir });
  await fs.writeFile(path.join(dir, "README.md"), "sample\n");
  await fs.writeFile(path.join(dir, "keep.txt"), "keep\n");
  await execa("git", ["add", "README.md", "keep.txt"], { cwd: dir });
  await execa("git", ["commit", "-m", "init"], { cwd: dir });
  return dir;
}

describe("developer commit", () => {
  it("lists only files changed during the session", async () => {
    const dir = await repo();
    await fs.writeFile(path.join(dir, "keep.txt"), "already dirty\n");
    const before = await captureWorktree(dir);

    await fs.writeFile(path.join(dir, "README.md"), "developer edit\n");
    await fs.mkdir(path.join(dir, "src"));
    await fs.writeFile(path.join(dir, "src", "new.ts"), "export const n = 1;\n");
    await fs.writeFile(path.join(dir, "HANDOFF.md"), "handoff\n");
    await fs.mkdir(path.join(dir, ".reviewbaton"));
    await fs.writeFile(path.join(dir, ".reviewbaton", "lock"), "1\n");
    await fs.writeFile(path.join(dir, "reviewer.ts"), "nope\n");

    const changes = await developerChanges({
      cwd: dir,
      before,
      handoffPath: path.join(dir, "HANDOFF.md"),
      reviewerPaths: ["reviewer.ts"],
    });

    expect(changes).toEqual(["README.md", "src/new.ts"]);
  });

  it("commits only the selected developer files", async () => {
    const dir = await repo();
    await fs.writeFile(path.join(dir, "README.md"), "developer edit\n");
    await fs.writeFile(path.join(dir, "keep.txt"), "leave me\n");

    const hash = await commitPaths(dir, ["README.md"], "reviewbaton: developer changes");
    expect(hash).toMatch(/^[0-9a-f]+$/);

    const log = await execa("git", ["log", "-1", "--pretty=%s"], { cwd: dir });
    expect(log.stdout.trim()).toBe("reviewbaton: developer changes");
    const status = await execa("git", ["status", "--porcelain"], { cwd: dir });
    expect(status.stdout).toContain("keep.txt");
    expect(status.stdout).not.toContain("README.md");
  });
});
