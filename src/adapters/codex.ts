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

export const codexAdapter: Adapter = {
  id: "codex",
  binaries: ["codex"],
  capabilities: () => CAPS,
  detect: () =>
    probe("codex", ["codex"], CAPS, {
      helpArgs: ["exec", "--help"],
      versionArgs: ["--version"],
    }),
  buildArgv(input: LaunchInput, binary: string): LaunchSpec {
    // Flags must come before `resume`. Read-only sandbox cannot write HANDOFF.md,
    // so the reviewer uses workspace-write and source edits still fail the run.
    const args = ["exec", "--json", "-C", input.cwd];
    if (input.model) args.push("--model", input.model);
    if (input.effort) args.push("--effort", input.effort);
    if (input.yolo && input.role === "developer") {
      args.push("--sandbox", "danger-full-access");
    } else {
      args.push("--sandbox", "workspace-write");
    }
    if (input.resumeSessionId) args.push("resume", input.resumeSessionId);
    return { cmd: binary, args: positionalPrompt(args, input.prompt) };
  },
  parseSessionId: parseGenericSessionId,
};
