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

export const antigravityAdapter: Adapter = {
  id: "antigravity",
  binaries: ["agy", "antigravity"],
  capabilities: () => CAPS,
  detect: () => probe("antigravity", ["agy", "antigravity"], CAPS),
  buildArgv(input: LaunchInput, binary: string): LaunchSpec {
    const args = ["-p", "--output-format", "stream-json"];
    if (input.model) args.push("--model", input.model);
    if (input.effort) args.push("--effort", input.effort);
    if (input.yolo && input.role === "developer") {
      args.push("--dangerously-skip-permissions");
    } else {
      // Plan mode cannot save HANDOFF.md. accept-edits lets the reviewer write
      // the handoff; source edits still fail the run.
      args.push("--mode", "accept-edits");
    }
    if (input.resumeSessionId) args.push("--resume", input.resumeSessionId);
    return { cmd: binary, args: positionalPrompt(args, input.prompt) };
  },
  parseSessionId: parseGenericSessionId,
};
