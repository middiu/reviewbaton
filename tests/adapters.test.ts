import { describe, expect, it } from "vitest";
import { claudeAdapter } from "../src/adapters/claude.js";
import { copilotAdapter } from "../src/adapters/copilot.js";
import { grokAdapter } from "../src/adapters/grok.js";
import { cursorAdapter } from "../src/adapters/cursor.js";
import { codexAdapter } from "../src/adapters/codex.js";
import { opencodeAdapter } from "../src/adapters/opencode.js";
import { antigravityAdapter } from "../src/adapters/antigravity.js";
import { parseGenericSessionId } from "../src/adapters/detect.js";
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
    expect(spec.args.at(-2)).toBe("--");
    expect(spec.args.at(-1)).toBe("PROMPT");
  });

  it("keeps a YAML-looking prompt from being parsed as a Claude option", () => {
    const spec = claudeAdapter.buildArgv(
      { ...base, prompt: "---\ntitle: 01\n---\nDo the work.", role: "developer", permission: "write" },
      "claude",
    );
    expect(spec.args.at(-2)).toBe("--");
    expect(spec.args.at(-1)?.startsWith("---")).toBe(true);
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

  it("runs Codex headless with sandbox, effort, and resume before the prompt", () => {
    const spec = codexAdapter.buildArgv(
      {
        ...base,
        role: "developer",
        permission: "write",
        model: "gpt-6.2-sol",
        effort: "high",
        resumeSessionId: "thread-1",
      },
      "codex",
    );
    expect(spec.args.slice(0, 2)).toEqual(["exec", "--json"]);
    expect(spec.args).toContain("--model");
    expect(spec.args).toContain("gpt-6.2-sol");
    expect(spec.args).toContain("--effort");
    expect(spec.args).toContain("workspace-write");
    expect(spec.args.indexOf("resume")).toBeLessThan(spec.args.indexOf("thread-1"));
    expect(spec.args.at(-1)).toBe("PROMPT");
  });

  it("maps OpenCode effort onto --variant and the model string", () => {
    const spec = opencodeAdapter.buildArgv(
      {
        ...base,
        role: "reviewer",
        permission: "read_only",
        model: "anthropic/claude-sonnet-5-5",
        effort: "xhigh",
        resumeSessionId: "ses_4f2a1c",
      },
      "opencode",
    );
    expect(spec.args[0]).toBe("run");
    expect(spec.args).toContain("--variant");
    expect(spec.args).toContain("xhigh");
    expect(spec.args).toContain("anthropic/claude-sonnet-5-5#xhigh");
    expect(spec.args).toContain("--session");
    expect(spec.args).toContain("ses_4f2a1c");
    expect(spec.args).toContain("--auto");
  });

  it("passes Antigravity model, effort, and resume", () => {
    const spec = antigravityAdapter.buildArgv(
      {
        ...base,
        role: "developer",
        permission: "write",
        model: "gemini-4-neon-high",
        effort: "high",
        resumeSessionId: "conv-1",
      },
      "agy",
    );
    expect(spec.args).toContain("-p");
    expect(spec.args).toContain("--model");
    expect(spec.args).toContain("gemini-4-neon-high");
    expect(spec.args).toContain("--effort");
    expect(spec.args).toContain("--resume");
    expect(spec.args).toContain("conv-1");
    expect(spec.args).toContain("accept-edits");
  });

  it("parses Codex, OpenCode, and Antigravity session ids", () => {
    expect(parseGenericSessionId('{"type":"thread.started","thread_id":"01abc"}')).toBe("01abc");
    expect(parseGenericSessionId('{"sessionID":"ses_4f2a1c"}')).toBe("ses_4f2a1c");
    expect(parseGenericSessionId('{"conversation_id":"055a398f-db14"}')).toBe("055a398f-db14");
  });
});
