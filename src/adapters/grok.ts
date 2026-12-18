import path from "node:path";
import { parseGenericSessionId, probe } from "./detect.js";
import type { Adapter, Capabilities, LaunchInput, LaunchSpec } from "./types.js";

const CAPS: Capabilities = {
  model: true,
  effort: true,
  resume: true,
  readOnly: true,
  write: true,
  headless: true,
};

export const grokAdapter: Adapter = {
  id: "grok",
  binaries: ["grok"],
  capabilities: () => CAPS,
  detect: () => probe("grok", ["grok"], CAPS),
  buildArgv(input: LaunchInput, binary: string): LaunchSpec {
    const args = ["-p", input.prompt, "--output-format", "streaming-json", "--cwd", input.cwd];
    if (input.model) args.push("--model", input.model);
    if (input.effort) args.push("--effort", input.effort);
    if (input.resumeSessionId) args.push("--resume", input.resumeSessionId);
    if (input.role === "reviewer") {
      const handoff = path.basename(input.handoffPath);
      args.push("--allow", "Read");
      args.push("--allow", "Grep");
      args.push("--allow", "Bash(git *)");
      args.push("--allow", `Write(**/${handoff})`);
      args.push("--allow", `Edit(**/${handoff})`);
    } else if (input.yolo) {
      args.push("--always-approve");
    } else {
      args.push("--allow", "Read");
      args.push("--allow", "Grep");
      args.push("--allow", "Write");
      args.push("--allow", "Edit");
      args.push("--allow", "Bash");
    }
    return { cmd: binary, args };
  },
  parseSessionId: parseGenericSessionId,
};
