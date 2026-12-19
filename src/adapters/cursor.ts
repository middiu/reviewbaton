import { parseGenericSessionId, probe } from "./detect.js";
import { positionalPrompt, type Adapter, type Capabilities, type LaunchInput, type LaunchSpec } from "./types.js";

const CAPS: Capabilities = {
  model: true,
  effort: false,
  resume: true,
  readOnly: false,
  write: true,
  headless: true,
};

export const cursorAdapter: Adapter = {
  id: "cursor",
  binaries: ["cursor-agent", "agent"],
  capabilities: () => CAPS,
  detect: () => probe("cursor", ["cursor-agent", "agent"], CAPS),
  buildArgv(input: LaunchInput, binary: string): LaunchSpec {
    const args = ["-p", "--output-format", "stream-json", "--trust"];
    if (input.model) args.push("--model", input.model);
    if (input.resumeSessionId) args.push("--resume", input.resumeSessionId);
    // Ask mode cannot save HANDOFF.md. Reviewer runs in print mode with --force
    // so the handoff can be written; source edits still fail the turn.
    args.push("--force");
    return { cmd: binary, args: positionalPrompt(args, input.prompt) };
  },
  parseSessionId: parseGenericSessionId,
};
