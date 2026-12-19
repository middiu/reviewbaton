import type { CliId, Effort, Role } from "../types.js";

export interface Capabilities {
  model: boolean;
  effort: boolean;
  resume: boolean;
  readOnly: boolean;
  write: boolean;
  headless: boolean;
}

export interface DetectResult {
  id: CliId;
  binary?: string;
  path?: string;
  version?: string;
  available: boolean;
  auth?: string;
  help?: string;
  capabilities: Capabilities;
  warnings: string[];
}

export interface LaunchInput {
  role: Role;
  prompt: string;
  cwd: string;
  model?: string;
  effort?: Effort;
  resumeSessionId?: string;
  permission: "read_only" | "write";
  yolo?: boolean;
  handoffPath: string;
}

export interface LaunchSpec {
  cmd: string;
  args: string[];
  stdin?: string;
}

export interface Adapter {
  id: CliId;
  binaries: string[];
  capabilities(): Capabilities;
  detect(): Promise<DetectResult>;
  buildArgv(input: LaunchInput, binary: string): LaunchSpec;
  parseSessionId(output: string): string | undefined;
}

export function positionalPrompt(args: string[], prompt: string): string[] {
  args.push("--", prompt);
  return args;
}

export function assertCapabilities(
  adapter: Adapter,
  input: { model?: string; effort?: Effort; resume?: boolean },
): void {
  const caps = adapter.capabilities();
  if (input.model && !caps.model) {
    throw new Error(`${adapter.id} does not support --model`);
  }
  if (input.effort && !caps.effort) {
    throw new Error(`${adapter.id} does not support effort flags`);
  }
  if (input.resume && !caps.resume) {
    throw new Error(`${adapter.id} does not support resume`);
  }
  if (!caps.headless) {
    throw new Error(`${adapter.id} does not support headless mode`);
  }
}
