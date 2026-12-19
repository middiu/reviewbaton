import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function userHome(): string {
  if (process.env.REVIEWBATON_HOME) {
    return path.resolve(process.env.REVIEWBATON_HOME);
  }
  if (process.platform === "win32") {
    return path.join(process.env.USERPROFILE || os.homedir(), ".reviewbaton");
  }
  return path.join(os.homedir(), ".reviewbaton");
}

export function userPromptsDir(): string {
  return path.join(userHome(), "prompts");
}

export function userConfigPath(): string {
  return path.join(userHome(), "config.json");
}

export function updateCheckPath(): string {
  return path.join(userHome(), "update-check.json");
}

export function userArchivesDir(): string {
  return path.join(userHome(), "archives");
}

export function packageRoot(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  // dist/config or src/config
  return path.resolve(here, "..", "..");
}

export function shippedPromptsDir(): string {
  return path.join(packageRoot(), "prompts");
}

export function shippedTemplatePath(): string {
  return path.join(packageRoot(), "templates", "HANDOFF.md");
}

export const PROMPT_FILES = [
  "01-ask-the-developer-agent.md",
  "02-reviewer-prompt.md",
  "03-fix-handoff.md",
] as const;

export type PromptFile = (typeof PROMPT_FILES)[number];
