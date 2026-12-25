import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execa } from "execa";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fake = path.join(root, "tests/fakes/agent.mjs");
const cli = path.join(root, "dist/cli.js");

async function setupProject() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rb-loop-"));
  const bin = path.join(dir, "bin");
  await fs.mkdir(bin);
  for (const name of ["claude", "copilot", "codex", "opencode", "agy"]) {
    if (process.platform === "win32") {
      await fs.writeFile(
        path.join(bin, `${name}.cmd`),
        `@echo off\r\nnode "${fake}" %*\r\n`,
      );
    } else {
      const target = path.join(bin, name);
      await fs.writeFile(target, `#!/usr/bin/env bash\nexec node ${JSON.stringify(fake)} "$@"\n`);
      await fs.chmod(target, 0o755);
    }
  }
  await execa("git", ["init"], { cwd: dir });
  await execa("git", ["config", "user.email", "test@example.com"], { cwd: dir });
  await execa("git", ["config", "user.name", "Test"], { cwd: dir });
  await fs.writeFile(path.join(dir, "README.md"), "sample\n");
  await execa("git", ["add", "README.md"], { cwd: dir });
  await execa("git", ["commit", "-m", "init"], { cwd: dir });
  return { dir, bin };
}

async function runLoop(dir: string, bin: string, extra: string[], env: Record<string, string> = {}) {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "rb-home-"));
  const run = await execa(
    process.execPath,
    [
      cli,
      "run",
      "--cwd",
      dir,
      "--developer",
      "claude",
      "--reviewer",
      "copilot",
      "--plain",
      "--yes",
      "--no-update",
      ...extra,
    ],
    {
      cwd: root,
      reject: false,
      env: {
        ...process.env,
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        REVIEWBATON_HOME: home,
        REVIEWBATON_NO_UPDATE: "1",
        CI: "true",
        ...env,
      },
    },
  );
  return { ...run, home };
}

async function archivedHandoffs(home: string): Promise<string[]> {
  const root = path.join(home, "archives");
  try {
    const entries = await fs.readdir(root);
    const files: string[] = [];
    for (const entry of entries) {
      files.push(path.join(root, entry, "HANDOFF.md"));
    }
    return files;
  } catch {
    return [];
  }
}

describe("orchestrator loop", () => {
  it("runs a fake developer and reviewer through to done", async () => {
    const { dir, bin } = await setupProject();
    const run = await runLoop(dir, bin, ["--until", "done"], { FAKE_REVIEW: "clean" });
    if (run.exitCode !== 0) {
      console.error(run.stdout);
      console.error(run.stderr);
    }
    expect(run.exitCode).toBe(0);
    const handoff = await fs.readFile(path.join(dir, "HANDOFF.md"), "utf8");
    expect(handoff).toContain("status: done");
    expect(run.stdout).toContain("reviewbaton");
    const branch = (await execa("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: dir })).stdout.trim();
    expect(run.stdout).toContain(branch);
    expect(run.stdout).not.toContain("no branch");
    expect(run.stdout).toMatch(/status=done\nHANDOFF\.md archived for audit:/);
    const archives = await archivedHandoffs(run.home);
    expect(archives).toHaveLength(1);
    expect(await fs.readFile(archives[0]!, "utf8")).toContain("status: done");
    expect(run.stdout).toContain(`HANDOFF.md archived for audit: ${archives[0]}`);
  }, 60_000);

  it("leaves developer changes uncommitted when the session cannot ask", async () => {
    const { dir, bin } = await setupProject();
    const run = await runLoop(dir, bin, ["--until", "done"], {
      FAKE_REVIEW: "clean",
      FAKE_DEVELOPER_EDIT: "1",
    });
    expect(run.exitCode).toBe(0);
    expect(run.stdout).toContain("Developer changes:");
    expect(run.stdout).toContain("src/change.ts");
    expect(`${run.stdout}\n${run.stderr}`).toContain("developer changes were left uncommitted");
    const status = await execa("git", ["status", "--porcelain", "-uall"], { cwd: dir });
    expect(status.stdout).toContain("src/change.ts");
    expect(await fs.readFile(path.join(dir, "src", "change.ts"), "utf8")).toContain("changed");
  }, 60_000);

  it("fails when the reviewer edits application source", async () => {
    const { dir, bin } = await setupProject();
    const run = await runLoop(dir, bin, [], { FAKE_REVIEWER_EDIT: "1", FAKE_REVIEW: "clean" });
    expect(run.exitCode).not.toBe(0);
    expect(`${run.stdout}\n${run.stderr}`).toMatch(/reviewer changed application source|validation/i);
    const archives = await archivedHandoffs(run.home);
    expect(archives).toHaveLength(1);
    expect(`${run.stdout}\n${run.stderr}`).toContain("HANDOFF.md archived for audit:");
  }, 60_000);

  it("times out a hung agent", async () => {
    const { dir, bin } = await setupProject();
    const run = await runLoop(dir, bin, ["--timeout", "1s"], { FAKE_SLEEP_MS: "5000" });
    expect(run.exitCode).not.toBe(0);
    expect(`${run.stdout}\n${run.stderr}`).toMatch(/timed out/i);
  }, 60_000);

  it("runs a Codex developer and OpenCode reviewer through to done", async () => {
    const { dir, bin } = await setupProject();
    const home = await fs.mkdtemp(path.join(os.tmpdir(), "rb-home-"));
    const run = await execa(
      process.execPath,
      [
        cli,
        "run",
        "--cwd",
        dir,
        "--developer",
        "codex",
        "--reviewer",
        "opencode",
        "--plain",
        "--yes",
        "--no-update",
        "--until",
        "done",
      ],
      {
        cwd: root,
        reject: false,
        env: {
          ...process.env,
          PATH: `${bin}${path.delimiter}${process.env.PATH}`,
          REVIEWBATON_HOME: home,
          REVIEWBATON_NO_UPDATE: "1",
          CI: "true",
          FAKE_REVIEW: "clean",
        },
      },
    );
    if (run.exitCode !== 0) {
      console.error(run.stdout);
      console.error(run.stderr);
    }
    expect(run.exitCode).toBe(0);
    const handoff = await fs.readFile(path.join(dir, "HANDOFF.md"), "utf8");
    expect(handoff).toContain("status: done");
  }, 60_000);

  it("prints child commands in dry-run", async () => {
    const { dir, bin } = await setupProject();
    const run = await runLoop(dir, bin, ["--dry-run"]);
    expect(run.exitCode).toBe(0);
    expect(run.stdout).toContain("claude");
    expect(run.stdout).toContain("copilot");
    expect(await archivedHandoffs(run.home)).toHaveLength(0);
  }, 60_000);
});
