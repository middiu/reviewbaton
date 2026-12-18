import fs from "node:fs/promises";
import path from "node:path";

export async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

export async function readText(target: string): Promise<string> {
  return fs.readFile(target, "utf8");
}

export async function writeText(target: string, contents: string): Promise<void> {
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, contents, "utf8");
}

export async function readJson<T>(target: string): Promise<T> {
  return JSON.parse(await readText(target)) as T;
}

export async function writeJson(target: string, value: unknown): Promise<void> {
  await writeText(target, `${JSON.stringify(value, null, 2)}\n`);
}
