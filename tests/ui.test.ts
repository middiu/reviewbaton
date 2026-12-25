import { describe, expect, it } from "vitest";
import { summarizeAgentLine } from "../src/ui/activity.js";
import { bannerText } from "../src/ui/banner.js";
import { printRecap } from "../src/ui/Plain.js";
import type { UiState } from "../src/ui/types.js";
import { VERSION } from "../src/version.js";
import { diffFindings } from "../src/handoff/stats.js";
import type { Finding } from "../src/types.js";

describe("activity summary", () => {
  it("drops Claude thinking-token JSON and keeps a short tool line", () => {
    expect(
      summarizeAgentLine(
        "claude",
        '{"type":"system","subtype":"thinking_tokens","estimated_tokens":50}',
      ),
    ).toBeUndefined();
    expect(
      summarizeAgentLine(
        "claude",
        JSON.stringify({
          type: "assistant",
          message: {
            content: [{ type: "tool_use", name: "Read", input: { file_path: "src/pay/refund.ts" } }],
          },
        }),
      ),
    ).toBe("claude  Read  src/pay/refund.ts");
  });

  it("shows assistant text and hides raw tool results", () => {
    expect(
      summarizeAgentLine(
        "claude",
        JSON.stringify({
          type: "assistant",
          message: { content: [{ type: "text", text: "Updating HANDOFF.md now." }] },
        }),
      ),
    ).toBe("claude  Updating HANDOFF.md now.");
    expect(
      summarizeAgentLine("claude", JSON.stringify({ type: "user", message: { content: [] } })),
    ).toBeUndefined();
  });
});

describe("dashboard banner", () => {
  it("shows the app name, version, license, author, and repo", () => {
    expect(bannerText()).toBe(
      `reviewbaton  ·  v${VERSION}  ·  MIT  ·  middiu  ·  github.com/middiu/reviewbaton`,
    );
  });
});

describe("session recap", () => {
  it("ends with a newline so the archive line starts on its own line", () => {
    const chunks: string[] = [];
    const write = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((chunk: string | Uint8Array) => {
      chunks.push(String(chunk));
      return true;
    }) as typeof process.stdout.write;
    try {
      const state: UiState = {
        project: "sensgrid-app",
        branch: "features/demo",
        startedAt: Date.now(),
        developer: "claude",
        reviewer: "copilot",
        iteration: 3,
        maxIterations: 7,
        phase: "done",
        status: "done",
        counts: { P0: 0, P1: 0, P2: 0 },
        resolved: { P0: 0, P1: 0, P2: 2 },
        opened: { P0: 0, P1: 0, P2: 0 },
        unparsed: false,
        findings: [],
        activity: [],
      };
      printRecap(state, "/tmp/HANDOFF.md");
    } finally {
      process.stdout.write = write;
    }
    expect(chunks.join("")).toMatch(/status=done\n$/);
  });
});

describe("finding stats", () => {
  it("counts remaining, resolved, and opened findings", () => {
    const previous: Finding[] = [
      { severity: "P0", id: "R1-01", title: "double charge", raw: "" },
      { severity: "P1", id: "R1-02", title: "missing key", raw: "" },
    ];
    const current: Finding[] = [
      { severity: "P1", id: "R1-02", title: "missing key", raw: "" },
      { severity: "P2", id: "R2-01", title: "typo", raw: "" },
    ];
    expect(diffFindings(previous, current)).toEqual({
      remaining: { P0: 0, P1: 1, P2: 1 },
      resolved: { P0: 1, P1: 0, P2: 0 },
      opened: { P0: 0, P1: 0, P2: 1 },
    });
  });
});
