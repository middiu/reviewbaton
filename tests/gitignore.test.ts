import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execa } from "execa";
import { describe, expect, it } from "vitest";
import { appendIgnore, inspectIgnore } from "../src/gitignore/check.js";

describe("gitignore check", () => {
  it("detects an ignored handoff and can append a missing rule", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rb-git-"));
    await execa("git", ["init"], { cwd: dir });
    await fs.writeFile(path.join(dir, "HANDOFF.md"), "x\n");
    let state = await inspectIgnore(dir, "HANDOFF.md");
    expect(state.inRepo).toBe(true);
    expect(state.ignored).toBe(false);
    await appendIgnore(path.join(dir, ".gitignore"), "HANDOFF.md");
    state = await inspectIgnore(dir, "HANDOFF.md");
    expect(state.ignored).toBe(true);
  });
});
