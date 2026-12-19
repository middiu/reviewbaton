import fs from "node:fs/promises";
import path from "node:path";
import { PROMPT_FILES, shippedPromptsDir, userPromptsDir } from "../config/paths.js";
import { pathExists, readText } from "../util/fs.js";

export interface PromptStatus {
  name: string;
  path: string;
  missing: boolean;
  customized: boolean;
}

export async function seedPrompts(): Promise<void> {
  const destDir = userPromptsDir();
  await fs.mkdir(destDir, { recursive: true });
  for (const name of PROMPT_FILES) {
    const dest = path.join(destDir, name);
    if (await pathExists(dest)) continue;
    const src = path.join(shippedPromptsDir(), name);
    await fs.copyFile(src, dest);
  }
}

export async function promptStatuses(): Promise<PromptStatus[]> {
  const destDir = userPromptsDir();
  const result: PromptStatus[] = [];
  for (const name of PROMPT_FILES) {
    const dest = path.join(destDir, name);
    const shipped = path.join(shippedPromptsDir(), name);
    const missing = !(await pathExists(dest));
    let customized = false;
    if (!missing) {
      const [current, original] = await Promise.all([readText(dest), readText(shipped)]);
      customized = current !== original;
    }
    result.push({ name, path: dest, missing, customized });
  }
  return result;
}

export async function resetPrompts(force: boolean): Promise<{ restored: string[]; skipped: string[] }> {
  const destDir = userPromptsDir();
  await fs.mkdir(destDir, { recursive: true });
  const restored: string[] = [];
  const skipped: string[] = [];
  for (const status of await promptStatuses()) {
    if (status.customized && !force && !status.missing) {
      skipped.push(status.name);
      continue;
    }
    await fs.copyFile(path.join(shippedPromptsDir(), status.name), status.path);
    restored.push(status.name);
  }
  return { restored, skipped };
}

export function stripFrontMatter(text: string): string {
  const normalized = text.replace(/^\uFEFF/, "");
  if (!normalized.startsWith("---\n") && !normalized.startsWith("---\r\n")) return text;
  const match = /\r?\n---\r?\n/.exec(normalized.slice(3));
  if (!match || match.index === undefined) return text;
  return normalized.slice(3 + match.index + match[0].length);
}

export async function loadUserPrompt(name: (typeof PROMPT_FILES)[number]): Promise<string> {
  const file = path.join(userPromptsDir(), name);
  if (!(await pathExists(file))) {
    throw new Error(`Missing prompt file: ${file}`);
  }
  const text = stripFrontMatter(await readText(file));
  if (!text.trim()) {
    throw new Error(`Prompt file is empty: ${file}`);
  }
  return text;
}
