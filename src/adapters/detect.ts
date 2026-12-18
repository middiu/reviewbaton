import fs from "node:fs/promises";
import path from "node:path";
import { execa } from "execa";
import type { Capabilities, DetectResult } from "./types.js";
import type { CliId } from "../types.js";

export async function which(binary: string): Promise<string | undefined> {
  const pathEnv = process.env.PATH ?? "";
  const exts =
    process.platform === "win32"
      ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";").filter(Boolean)
      : [""];
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const candidate = path.join(dir, binary + ext);
      try {
        await fs.access(candidate);
        return candidate;
      } catch {
        // continue
      }
    }
  }
  return undefined;
}

export interface ProbeOptions {
  authArgs?: string[];
  helpArgs?: string[];
  versionArgs?: string[];
}

export async function probe(
  id: CliId,
  binaries: string[],
  capabilities: Capabilities,
  authOrOptions?: string[] | ProbeOptions,
): Promise<DetectResult> {
  const options: ProbeOptions = Array.isArray(authOrOptions)
    ? { authArgs: authOrOptions }
    : (authOrOptions ?? {});
  const warnings: string[] = [];
  let binary: string | undefined;
  let resolved: string | undefined;
  for (const name of binaries) {
    const found = await which(name);
    if (found) {
      binary = name;
      resolved = found;
      break;
    }
  }
  if (!binary || !resolved) {
    return {
      id,
      available: false,
      capabilities,
      warnings: [`${id} binary not found on PATH (${binaries.join(", ")})`],
    };
  }

  let version: string | undefined;
  let help = "";
  try {
    const result = await execa(resolved, options.versionArgs ?? ["--version"], {
      reject: false,
      timeout: 8000,
      env: process.env,
    });
    version = (result.stdout || result.stderr).trim().split(/\r?\n/)[0];
  } catch (error) {
    warnings.push(`version probe failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  try {
    const result = await execa(resolved, options.helpArgs ?? ["--help"], {
      reject: false,
      timeout: 8000,
    });
    help = `${result.stdout}\n${result.stderr}`;
  } catch (error) {
    warnings.push(`help probe failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  let auth: string | undefined;
  if (options.authArgs) {
    try {
      const result = await execa(resolved, options.authArgs, { reject: false, timeout: 8000 });
      auth = (result.stdout || result.stderr).trim().split(/\r?\n/)[0] || (result.exitCode === 0 ? "ok" : "unknown");
    } catch {
      auth = "unknown";
    }
  }

  const caps = { ...capabilities };
  if (help) {
    if (
      capabilities.effort &&
      !/--effort|--reasoning-effort|--variant|model_reasoning_effort/.test(help) &&
      id !== "claude"
    ) {
      // Claude help does not always list every flag.
      if (!help.includes("effort") && !help.includes("variant")) {
        caps.effort = false;
        warnings.push(`${id} help does not list an effort flag`);
      }
    }
    if (capabilities.model && !/--model/.test(help) && id === "cursor") {
      caps.model = /--model/.test(help);
    }
  }

  if (!caps.readOnly) {
    warnings.push(`${id} cannot fully enforce reviewer read-only; source edits still fail the run`);
  }

  return {
    id,
    binary,
    path: resolved,
    version,
    available: true,
    auth,
    help,
    capabilities: caps,
    warnings,
  };
}

export function parseGenericSessionId(output: string): string | undefined {
  const patterns = [
    /"session_id"\s*:\s*"([^"]+)"/,
    /"sessionId"\s*:\s*"([^"]+)"/,
    /"sessionID"\s*:\s*"([^"]+)"/,
    /"thread_id"\s*:\s*"([^"]+)"/,
    /"conversation_id"\s*:\s*"([^"]+)"/,
    /--resume(?:=|\s+)([A-Za-z0-9._:-]+)/,
    /session(?: id)?[:\s]+([A-Za-z0-9._:-]{6,})/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(output);
    if (match) return match[1];
  }
  return undefined;
}
