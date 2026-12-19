import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { archiveHandoff } from "../src/handoff/archive.js";
import { userArchivesDir } from "../src/config/paths.js";

const originalHome = process.env.REVIEWBATON_HOME;

afterEach(() => {
  if (originalHome === undefined) delete process.env.REVIEWBATON_HOME;
  else process.env.REVIEWBATON_HOME = originalHome;
});

describe("handoff archive", () => {
  it("copies HANDOFF.md into the user archives folder", async () => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), "rb-home-"));
    const project = await fs.mkdtemp(path.join(os.tmpdir(), "rb-project-"));
    process.env.REVIEWBATON_HOME = home;
    const handoffPath = path.join(project, "HANDOFF.md");
    await fs.writeFile(handoffPath, "- status: done\n");

    const archived = await archiveHandoff({
      handoffPath,
      cwd: project,
      runId: "2026-12-19T01-23-45-123Z",
      branch: "main",
      status: "done",
      exitCode: 0,
    });

    expect(archived).toBe(
      path.join(userArchivesDir(), `2026-12-19T01-23-45-123Z-${path.basename(project)}`, "HANDOFF.md"),
    );
    expect(await fs.readFile(archived!, "utf8")).toBe("- status: done\n");
    expect(await fs.readFile(handoffPath, "utf8")).toBe("- status: done\n");
    const meta = JSON.parse(await fs.readFile(path.join(path.dirname(archived!), "meta.json"), "utf8")) as {
      project: string;
      status: string;
    };
    expect(meta.project).toBe(project);
    expect(meta.status).toBe("done");
  });

  it("returns undefined when the handoff file is missing", async () => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), "rb-home-"));
    process.env.REVIEWBATON_HOME = home;
    const archived = await archiveHandoff({
      handoffPath: path.join(home, "missing.md"),
      cwd: home,
    });
    expect(archived).toBeUndefined();
  });
});
