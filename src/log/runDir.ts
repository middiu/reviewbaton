import fs from "node:fs/promises";
import path from "node:path";
import { writeJson, writeText } from "../util/fs.js";

export interface RunDir {
  id: string;
  path: string;
}

export async function createRunDir(cwd: string): Promise<RunDir> {
  const id = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(cwd, ".reviewbaton", "runs", id);
  await fs.mkdir(dir, { recursive: true });
  return { id, path: dir };
}

export async function appendEvent(run: RunDir, event: Record<string, unknown>): Promise<void> {
  await fs.appendFile(
    path.join(run.path, "events.jsonl"),
    `${JSON.stringify({ ts: new Date().toISOString(), ...event })}\n`,
    "utf8",
  );
}

export async function snapshotHandoff(
  run: RunDir,
  label: string,
  contents: string,
): Promise<void> {
  await writeText(path.join(run.path, `${label}.md`), contents);
}

export async function writeRunConfig(run: RunDir, config: unknown): Promise<void> {
  await writeJson(path.join(run.path, "config.json"), config);
}

export async function appendLog(run: RunDir, role: string, line: string): Promise<void> {
  await fs.appendFile(path.join(run.path, `${role}.log`), `${line}\n`, "utf8");
}
