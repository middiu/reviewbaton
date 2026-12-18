import { describe, expect, it } from "vitest";
import { parseHandoff } from "../src/handoff/parse.js";
import { parseFindings } from "../src/handoff/findings.js";
import { validateHandoffText } from "../src/handoff/validate.js";
import { readFileSync } from "node:fs";
import path from "node:path";

const template = readFileSync(path.resolve("templates/HANDOFF.md"), "utf8");

describe("handoff parser", () => {
  it("parses the template header and sections", () => {
    const handoff = parseHandoff(template);
    expect(handoff.status).toBe("draft");
    expect(handoff.updatedBy).toBe("reviewbaton");
    expect(handoff.sections["Review report"]).toContain("_None_");
  });

  it("rejects a missing status", () => {
    expect(() => parseHandoff("# Handoff\n")).toThrow(/status/);
  });
});

describe("findings parser", () => {
  it("parses P0/P1/P2 lines and locations", () => {
    const parsed = parseFindings(`### Issues
- [P0] R1-01 — crash
  - Where: src/a.ts:4
- [P1] R1-02 — retry
- [P2] nit
`);
    expect(parsed.unparsed).toBe(false);
    expect(parsed.counts).toEqual({ P0: 1, P1: 1, P2: 1 });
    expect(parsed.findings[0].where).toBe("src/a.ts:4");
    expect(parsed.findings[0].id).toBe("R1-01");
  });

  it("treats _None_ as zero findings", () => {
    const parsed = parseFindings("### Issues\n\n_None_\n");
    expect(parsed.none).toBe(true);
    expect(parsed.counts).toEqual({ P0: 0, P1: 0, P2: 0 });
  });

  it("does not invent zero counts for an unparsed review", () => {
    const parsed = parseFindings("looks fine to me");
    expect(parsed.unparsed).toBe(true);
    expect(parsed.counts).toBeNull();
  });
});

describe("handoff validation", () => {
  it("accepts a reviewer handoff with findings", () => {
    const raw = template
      .replace("status: draft", "status: awaiting_fix")
      .replace("updated_by: reviewbaton", "updated_by: reviewer")
      .replace("_None_", "- [P1] R1-01 — bug\n  - Where: src/a.ts");
    const result = validateHandoffText(raw, "reviewer", ["awaiting_fix"]);
    expect(result.ok).toBe(true);
  });
});
