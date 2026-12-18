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

export const copilotAdapter: Adapter = {
  id: "copilot",
  binaries: ["copilot"],
  capabilities: () => CAPS,
  detect: () => probe("copilot", ["copilot"], CAPS),
  buildArgv(input: LaunchInput, binary: string): LaunchSpec {
    const args = ["-p", input.prompt, "--no-ask-user", "--output-format", "json"];
    if (input.model) args.push(`--model=${input.model}`);
    if (input.effort) args.push(`--effort=${input.effort}`);
    if (input.resumeSessionId) args.push(`--resume=${input.resumeSessionId}`);
    if (input.role === "reviewer") {
      const handoff = path.basename(input.handoffPath);
      // Non-interactive Copilot denies tools that were not allowed.
      args.push("--allow-tool=read");
      args.push(`--allow-tool=write(${handoff})`);
      args.push("--allow-tool=shell(git:*)");
    } else if (input.yolo) {
      args.push("--allow-all");
    } else {
      args.push("--allow-all-tools");
    }
    return { cmd: binary, args };
  },
  parseSessionId: parseGenericSessionId,
};
