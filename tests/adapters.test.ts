import { describe, expect, it } from "vitest";
import { claudeAdapter } from "../src/adapters/claude.js";
import { copilotAdapter } from "../src/adapters/copilot.js";
import { grokAdapter } from "../src/adapters/grok.js";
import { cursorAdapter } from "../src/adapters/cursor.js";
import { assertCapabilities } from "../src/adapters/types.js";

const base = {
  prompt: "PROMPT",
  cwd: "/tmp/project",
  handoffPath: "/tmp/project/HANDOFF.md",
};

describe("adapter argv", () => {
  it("passes Claude model, effort, resume, and permission mode", () => {
    const spec = claudeAdapter.buildArgv(
      {
        ...base,
        role: "developer",
        permission: "write",
        model: "opus",
        effort: "high",
        resumeSessionId: "abc",
      },
      "claude",
    );
    expect(spec.args).toContain("--model");
    expect(spec.args).toContain("opus");
    expect(spec.args).toContain("--effort");
    expect(spec.args).toContain("high");
    expect(spec.args).toContain("--resume");
    expect(spec.args).toContain("abc");
    expect(spec.args).toContain("acceptEdits");
    expect(spec.args.at(-1)).toBe("PROMPT");
  });

  it("limits Copilot reviewer writes to the handoff file", () => {
    const spec = copilotAdapter.buildArgv(
      { ...base, role: "reviewer", permission: "read_only", model: "gpt-6-astra", effort: "xhigh" },
      "copilot",
    );
    expect(spec.args).toContain("--model=gpt-6-astra");
    expect(spec.args).toContain("--effort=xhigh");
    expect(spec.args).toContain("--allow-tool=write(HANDOFF.md)");
    expect(spec.args).not.toContain("--allow-all-tools");
  });

  it("resumes Copilot with --resume=", () => {
    const spec = copilotAdapter.buildArgv(
      { ...base, role: "developer", permission: "write", resumeSessionId: "sess" },
      "copilot",
    );
    expect(spec.args).toContain("--resume=sess");
    expect(spec.args).toContain("--allow-all-tools");
  });

  it("passes Grok model, effort, and resume", () => {
    const spec = grokAdapter.buildArgv(
      {
        ...base,
        role: "developer",
        permission: "write",
        model: "grok-4.7",
        effort: "high",
        resumeSessionId: "g1",
      },
      "grok",
    );
    expect(spec.args).toContain("--model");
    expect(spec.args).toContain("grok-4.7");
    expect(spec.args).toContain("--effort");
    expect(spec.args).toContain("--resume");
    expect(spec.args).toContain("g1");
  });

  it("rejects effort on Cursor", () => {
    expect(() => assertCapabilities(cursorAdapter, { effort: "high" })).toThrow(/effort/);
  });
});
