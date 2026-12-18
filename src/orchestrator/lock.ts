import fs from "node:fs/promises";
import path from "node:path";
import { pathExists, readJson, writeJson } from "../util/fs.js";

interface LockFile {
  pid: number;
  startedAt: string;
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function acquireLock(cwd: string): Promise<() => Promise<void>> {
  const dir = path.join(cwd, ".reviewbaton");
  const lockPath = path.join(dir, "lock");
  await fs.mkdir(dir, { recursive: true });
  if (await pathExists(lockPath)) {
    try {
      const current = await readJson<LockFile>(lockPath);
      if (current.pid && pidAlive(current.pid) && current.pid !== process.pid) {
        throw new Error(`Another reviewbaton run holds the lock (pid ${current.pid})`);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("holds the lock")) throw error;
    }
  }
  await writeJson(lockPath, { pid: process.pid, startedAt: new Date().toISOString() });
  return async () => {
    try {
      const current = await readJson<LockFile>(lockPath);
      if (current.pid === process.pid) await fs.unlink(lockPath);
    } catch {
      // ignore
    }
  };
}
