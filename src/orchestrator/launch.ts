import fs from "node:fs/promises";
import path from "node:path";
import { execa } from "execa";
import { which } from "../adapters/detect.js";
import { redact } from "../log/redact.js";

export interface LaunchResult {
  exitCode: number;
  output: string;
  timedOut: boolean;
  interrupted: boolean;
}

export async function launchAgent(input: {
  cmd: string;
  args: string[];
  cwd: string;
  timeoutMs: number;
  stdin?: string;
  onLine?: (line: string) => void;
  signal?: AbortSignal;
}): Promise<LaunchResult> {
  const resolved = await resolveSpawnCommand(input.cmd);
  const child = execa(resolved.cmd, [...resolved.prefixArgs, ...input.args], {
    cwd: input.cwd,
    timeout: input.timeoutMs,
    reject: false,
    stdin: input.stdin ? "pipe" : "ignore",
    stdout: "pipe",
    stderr: "pipe",
    detached: process.platform !== "win32",
    cancelSignal: input.signal,
    env: process.env,
  });

  if (input.stdin) {
    child.stdin?.end(input.stdin);
  }

  let output = "";
  let pending = "";
  const emit = (line: string) => {
    if (line) input.onLine?.(line);
  };
  const handle = (chunk: Buffer | string) => {
    const text = redact(chunk.toString());
    output += text;
    pending += text;
    const parts = pending.split(/\r?\n/);
    pending = parts.pop() ?? "";
    for (const line of parts) emit(line);
  };
  child.stdout?.on("data", handle);
  child.stderr?.on("data", handle);

  const result = await child;
  emit(pending);
  const timedOut = Boolean(result.timedOut);
  const interrupted = !timedOut && (Boolean(result.isCanceled) || result.signal === "SIGINT");
  return {
    exitCode: result.exitCode ?? (interrupted ? 130 : 1),
    output,
    timedOut,
    interrupted,
  };
}

export async function resolveSpawnCommand(
  cmd: string,
): Promise<{ cmd: string; prefixArgs: string[] }> {
  const located = path.isAbsolute(cmd) || cmd.includes("/") || cmd.includes("\\") ? cmd : ((await which(cmd)) ?? cmd);
  if (process.platform !== "win32" || !/\.(cmd|bat)$/i.test(located)) {
    return { cmd: located, prefixArgs: [] };
  }
  return resolveWindowsShim(located);
}

export async function resolveWindowsShim(
  shimPath: string,
): Promise<{ cmd: string; prefixArgs: string[] }> {
  const body = await fs.readFile(shimPath, "utf8");
  const dir = path.dirname(shimPath);
  const expanded = body
    .replace(/%~dp0/gi, `${dir}${path.sep}`)
    .replace(/%dp0%/gi, `${dir}${path.sep}`);

  const nodeScript =
    expanded.match(/node(?:\.exe)?"?\s+"([^"]+\.[cm]?js)"\s+%\*/i) ??
    expanded.match(/"%_prog%"\s+"([^"]+\.[cm]?js)"\s+%\*/i);
  if (nodeScript) {
    return { cmd: process.execPath, prefixArgs: [path.resolve(dir, nodeScript[1])] };
  }

  const exe = expanded.match(/"([^"]+\.exe)"\s+%\*/i);
  if (exe && !/node\.exe$/i.test(exe[1])) {
    return { cmd: path.resolve(dir, exe[1]), prefixArgs: [] };
  }

  throw new Error(
    `Cannot launch ${shimPath} with a multiline prompt on Windows. Install a native .exe for this CLI.`,
  );
}

export function formatCommand(cmd: string, args: string[]): string {
  return [cmd, ...args.map(shellQuote)].join(" ");
}

function shellQuote(value: string): string {
  if (/^[A-Za-z0-9_./:=+-]+$/.test(value)) return value;
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
