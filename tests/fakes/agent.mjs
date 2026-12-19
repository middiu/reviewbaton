#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log("fake agent --model --effort --resume --reasoning-effort --variant");
  process.exit(0);
}
if (process.argv.includes("--version") || process.argv.includes("-v")) {
  console.log("fake-agent 0.0.0");
  process.exit(0);
}
if (process.argv[2] === "auth") {
  console.log("logged in");
  process.exit(0);
}

const prompt = process.argv.slice(2).join(" ");
const cwd = process.cwd();
const handoffPath = path.join(cwd, "HANDOFF.md");
const now = new Date().toISOString();

function writeHandoff({ status, updatedBy, iteration, review }) {
  const body = `# Handoff

- status: ${status}
- updated_by: ${updatedBy}
- updated_at: ${now}
- iteration: ${iteration}

## Plan / requirements

- Goal: fake

## Progress report

- Intent: fake loop

## Review brief

Inspect the code.

## Review report

${review}

## Fix brief

Triage findings.

## Fix report

- Fixed: none
`;
  fs.writeFileSync(handoffPath, body);
}

const iterationMatch = /Iteration:\s*(\d+)/.exec(prompt);
const iteration = iterationMatch ? iterationMatch[1] : "1";

if (process.env.FAKE_SLEEP_MS) {
  const ms = Number(process.env.FAKE_SLEEP_MS);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

if (/code review agent/.test(prompt)) {
  if (process.env.FAKE_REVIEWER_EDIT === "1") {
    fs.mkdirSync(path.join(cwd, "src"), { recursive: true });
    fs.writeFileSync(path.join(cwd, "src", "evil.ts"), "export const evil = true;\n");
  }
  const clean = process.env.FAKE_REVIEW === "clean";
  const review = clean
    ? `### Summary
Readiness: ready
P0: 0  P1: 0  P2: 0

### Issues

_None_

### Non-issues / intentional gaps

_None_

### Verification notes

- inspection only
`
    : `### Summary
Readiness: not ready
P0: 0  P1: 1  P2: 0

### Issues

- [P1] R${iteration}-01 — missing retry
  - Where: src/client.ts:10
  - Problem: no retry
  - Why it matters: flake
  - Evidence: inspection
  - Suggested fix: add retry
  - Repro: inspection only

### Non-issues / intentional gaps

_None_

### Verification notes

- inspection only
`;
  writeHandoff({ status: "awaiting_fix", updatedBy: "reviewer", iteration, review });
  console.log(JSON.stringify({ session_id: "reviewer-session" }));
  process.exit(0);
}

if (process.env.FAKE_DEVELOPER_EDIT === "1" && !/code review agent/.test(prompt)) {
  fs.mkdirSync(path.join(cwd, "src"), { recursive: true });
  fs.writeFileSync(path.join(cwd, "src", "change.ts"), "export const changed = true;\n");
}

if (/that owns this work/.test(prompt)) {
  writeHandoff({
    status: "done",
    updatedBy: "developer",
    iteration,
    review: `### Summary
Readiness: ready
P0: 0  P1: 0  P2: 0

### Issues

_None_
`,
  });
  console.log(JSON.stringify({ session_id: "dev-session-1" }));
  process.exit(0);
}

writeHandoff({
  status: "awaiting_review",
  updatedBy: "developer",
  iteration,
  review: "### Summary\n\n_Pending_\n\n### Issues\n\n_None_\n",
});
console.log(JSON.stringify({ session_id: "dev-session-1" }));
