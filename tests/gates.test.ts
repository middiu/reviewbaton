import { describe, expect, it } from "vitest";
import { gatePassed } from "../src/orchestrator/gates.js";
import { parseDuration } from "../src/util/duration.js";
import { renderPrompt } from "../src/prompts/render.js";
import { shouldSkipAutoUpdate, isNewer } from "../src/install/update.js";

describe("stop gates", () => {
  it("passes no-p0-p1 when only P2 remains", () => {
    expect(gatePassed("no-p0-p1", { P0: 0, P1: 0, P2: 2 }, false)).toBe(true);
  });
  it("fails no-findings when a P2 remains", () => {
    expect(gatePassed("no-findings", { P0: 0, P1: 0, P2: 1 }, false)).toBe(false);
  });
  it("waits for developer done when until=done", () => {
    expect(gatePassed("done", { P0: 0, P1: 0, P2: 0 }, false)).toBe(false);
    expect(gatePassed("done", { P0: 0, P1: 0, P2: 0 }, true)).toBe(true);
  });
  it("does not treat an unparsed review as a pass", () => {
    expect(gatePassed("no-p0-p1", null, false)).toBe(false);
  });
});

describe("helpers", () => {
  it("parses durations", () => {
    expect(parseDuration("30m")).toBe(30 * 60_000);
    expect(parseDuration("90s")).toBe(90_000);
  });

  it("renders prompt placeholders", () => {
    const text = renderPrompt("Goal {{GOAL}} iter {{ITERATION}}", {
      GOAL: "ship",
      PLAN: "",
      SCOPE: "",
      KEY_FILES: "",
      COMMITS: "",
      RISKS: "",
      ITERATION: "2",
      MAX_ITERATIONS: "3",
      HANDOFF_PATH: "HANDOFF.md",
    });
    expect(text).toBe("Goal ship iter 2");
  });

  it("compares versions", () => {
    expect(isNewer("0.2.0", "0.1.0")).toBe(true);
    expect(isNewer("0.1.0", "0.1.0")).toBe(false);
  });

  it("skips auto-update in CI", () => {
    const previous = process.env.CI;
    process.env.CI = "true";
    expect(shouldSkipAutoUpdate({})).toBe("CI");
    process.env.CI = previous;
  });
});
