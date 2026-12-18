import { claudeAdapter } from "./claude.js";
import { copilotAdapter } from "./copilot.js";
import { grokAdapter } from "./grok.js";
import { cursorAdapter } from "./cursor.js";
import { codexAdapter } from "./codex.js";
import { opencodeAdapter } from "./opencode.js";
import { antigravityAdapter } from "./antigravity.js";
import type { Adapter } from "./types.js";
import { CLI_IDS, type CliId } from "../types.js";

const ADAPTERS: Record<CliId, Adapter> = {
  claude: claudeAdapter,
  copilot: copilotAdapter,
  grok: grokAdapter,
  cursor: cursorAdapter,
  codex: codexAdapter,
  opencode: opencodeAdapter,
  antigravity: antigravityAdapter,
};

export function getAdapter(id: string): Adapter {
  if (!CLI_IDS.includes(id as CliId)) {
    throw new Error(`Unknown CLI '${id}'. Use one of: ${CLI_IDS.join(", ")}`);
  }
  return ADAPTERS[id as CliId];
}

export function allAdapters(): Adapter[] {
  return CLI_IDS.map((id) => ADAPTERS[id]);
}

export { assertCapabilities } from "./types.js";
export type { Adapter, DetectResult, LaunchInput, LaunchSpec } from "./types.js";
