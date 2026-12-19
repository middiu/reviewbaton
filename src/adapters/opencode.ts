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

export const opencodeAdapter: Adapter = {
  id: "opencode",
  binaries: ["opencode"],
  capabilities: () => CAPS,
  detect: () =>
    probe("opencode", ["opencode"], CAPS, {
      helpArgs: ["run", "--help"],
      authArgs: ["auth", "list"],
    }),
  buildArgv(input: LaunchInput, binary: string): LaunchSpec {
    const args = ["run", "--format", "json"];
    let model = input.model;
    if (input.effort) {
      args.push("--variant", input.effort);
      if (model && !model.includes("#")) model = `${model}#${input.effort}`;
    }
    if (model) args.push("--model", model);
    // Plan agent cannot save HANDOFF.md. Both roles use the build agent;
    // reviewer source edits still fail the run.
    args.push("--agent", "build");
    if (input.yolo && input.role === "developer") {
      args.push("--dangerously-skip-permissions");
    } else {
      args.push("--auto");
    }
    if (input.resumeSessionId) args.push("--session", input.resumeSessionId);
    return { cmd: binary, args: positionalPrompt(args, input.prompt) };
  },
  parseSessionId: parseGenericSessionId,
};
