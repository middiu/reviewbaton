import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { seedPrompts, promptStatuses, resetPrompts, stripFrontMatter, loadUserPrompt } from "../src/prompts/seed.js";
import { userPromptsDir } from "../src/config/paths.js";

const originalHome = process.env.REVIEWBATON_HOME;

afterEach(() => {
  if (originalHome === undefined) delete process.env.REVIEWBATON_HOME;
  else process.env.REVIEWBATON_HOME = originalHome;
});

describe("prompt seed", () => {
  it("copies defaults and does not overwrite a customized file", async () => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), "rb-home-"));
    process.env.REVIEWBATON_HOME = home;
    await seedPrompts();
    const file = path.join(userPromptsDir(), "02-reviewer-prompt.md");
    await fs.writeFile(file, "custom reviewer prompt\n");
    await seedPrompts();
    expect(await fs.readFile(file, "utf8")).toBe("custom reviewer prompt\n");
    const statuses = await promptStatuses();
    expect(statuses.find((item) => item.name === "02-reviewer-prompt.md")?.customized).toBe(true);
    const reset = await resetPrompts(false);
    expect(reset.skipped).toContain("02-reviewer-prompt.md");
    await resetPrompts(true);
    expect(await fs.readFile(file, "utf8")).not.toBe("custom reviewer prompt\n");
  });

  it("strips YAML front matter before sending a prompt to an agent", async () => {
    expect(stripFrontMatter("---\ntitle: 01\n---\nYou are the developer.\n")).toBe(
      "You are the developer.\n",
    );
    const home = await fs.mkdtemp(path.join(os.tmpdir(), "rb-home-"));
    process.env.REVIEWBATON_HOME = home;
    await seedPrompts();
    const prompt = await loadUserPrompt("01-ask-the-developer-agent.md");
    expect(prompt.startsWith("---")).toBe(false);
    expect(prompt).toContain("You are the **developer agent**");
  });
});
