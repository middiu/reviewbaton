import { shippedTemplatePath } from "../config/paths.js";
import { pathExists, readText, writeText } from "../util/fs.js";

export async function loadTemplate(): Promise<string> {
  return readText(shippedTemplatePath());
}

export async function ensureHandoff(handoffPath: string, force = false): Promise<boolean> {
  if (!force && (await pathExists(handoffPath))) return false;
  const template = (await loadTemplate()).replace(
    "- updated_at:",
    `- updated_at: ${new Date().toISOString()}`,
  );
  await writeText(handoffPath, template.endsWith("\n") ? template : `${template}\n`);
  return true;
}

export function markFailed(raw: string, reason: string): string {
  const now = new Date().toISOString();
  let next = raw;
  if (/^\s*[-*]\s*status\s*:/m.test(next)) {
    next = next.replace(/^\s*[-*]\s*status\s*:.*$/m, "- status: failed");
  } else {
    next = `- status: failed\n${next}`;
  }
  next = next.replace(/^\s*[-*]\s*updated_by\s*:.*$/m, "- updated_by: reviewbaton");
  next = next.replace(/^\s*[-*]\s*updated_at\s*:.*$/m, `- updated_at: ${now}`);
  if (!/reviewbaton failure/i.test(next)) {
    next += `\n\n## Orchestrator failure\n\n${reason}\n`;
  }
  return next;
}
