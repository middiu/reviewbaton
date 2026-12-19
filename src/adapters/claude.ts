import { parseGenericSessionId, probe } from "./detect.js";
import { positionalPrompt, type Adapter, type Capabilities, type LaunchInput, type LaunchSpec } from "./types.js";

const CAPS: Capabilities = {
  model: true,
  effort: true,
  resume: true,
  readOnly: false,
  write: true,
  headless: true,
};

export const claudeAdapter: Adapter = {
  id: "claude",
  binaries: ["claude"],
  capabilities: () => CAPS,
  detect: () => probe("claude", ["claude"], CAPS, ["auth", "status"]),
  buildArgv(input: LaunchInput, binary: string): LaunchSpec {
    const args = ["-p", "--output-format", "stream-json", "--verbose"];
    if (input.model) args.push("--model", input.model);
    if (input.effort) args.push("--effort", input.effort);
    if (input.yolo && input.role === "developer") {
      args.push("--permission-mode", "bypassPermissions");
    } else {
      // Reviewer must be able to write HANDOFF.md. Plan mode is read-only, so
      // reviewbaton uses acceptEdits and fails the turn if source files change.
      args.push("--permission-mode", "acceptEdits");
    }
    if (input.resumeSessionId) args.push("--resume", input.resumeSessionId);
    return { cmd: binary, args: positionalPrompt(args, input.prompt) };
  },
  parseSessionId: parseGenericSessionId,
};
