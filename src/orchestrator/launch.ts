import { execa } from "execa";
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
  const child = execa(input.cmd, input.args, {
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
  const handle = (chunk: Buffer | string) => {
    const text = redact(chunk.toString());
    output += text;
    for (const line of text.split(/\r?\n/)) {
      if (line) input.onLine?.(line);
    }
  };
  child.stdout?.on("data", handle);
  child.stderr?.on("data", handle);

  const result = await child;
  const timedOut = Boolean(result.timedOut);
  const interrupted = !timedOut && (Boolean(result.isCanceled) || result.signal === "SIGINT");
  return {
    exitCode: result.exitCode ?? (interrupted ? 130 : 1),
    output,
    timedOut,
    interrupted,
  };
}

export function formatCommand(cmd: string, args: string[]): string {
  return [cmd, ...args.map(shellQuote)].join(" ");
}

function shellQuote(value: string): string {
  if (/^[A-Za-z0-9_./:=+-]+$/.test(value)) return value;
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
