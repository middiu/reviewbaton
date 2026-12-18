import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execa } from "execa";
import { fetchLatest, isNewer, platformKey } from "./manifest.js";
import { updateCheckPath, userHome } from "../config/paths.js";
import { pathExists, readJson, writeJson } from "../util/fs.js";
import { VERSION } from "../version.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export function shouldSkipAutoUpdate(flags: { noUpdate?: boolean }): string | undefined {
  if (flags.noUpdate) return "--no-update";
  if (process.env.REVIEWBATON_NO_UPDATE === "1") return "REVIEWBATON_NO_UPDATE";
  if (process.env.CI === "true" || process.env.CI === "1") return "CI";
  if (!process.stdout.isTTY) return "non-TTY";
  if (process.env.REVIEWBATON_UPDATED === "1") return "already-updated";
  return undefined;
}

export async function checkForUpdate(force: boolean): Promise<{ latest?: string; skipped?: string; error?: string }> {
  if (!force && (await pathExists(updateCheckPath()))) {
    const cached = await readJson<{ checkedAt: string; latest?: string }>(updateCheckPath());
    if (Date.now() - Date.parse(cached.checkedAt) < DAY_MS) {
      return { latest: cached.latest, skipped: "cache" };
    }
  }
  try {
    const manifest = await fetchLatest(force ? 15_000 : 3000);
    await writeJson(updateCheckPath(), { checkedAt: new Date().toISOString(), latest: manifest.version });
    return { latest: manifest.version };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export async function installLatest(): Promise<string> {
  const manifest = await fetchLatest(15_000);
  const asset = manifest.assets[platformKey()];
  if (!asset) throw new Error(`No release asset for ${platformKey()}`);
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "reviewbaton-"));
  const archive = path.join(tmp, path.basename(new URL(asset.url).pathname));
  const response = await fetch(asset.url);
  if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  if (digest !== asset.sha256) throw new Error("checksum mismatch");
  await fs.writeFile(archive, bytes);

  const dest = path.join(userHome(), "versions", manifest.version);
  await fs.mkdir(dest, { recursive: true });
  if (archive.endsWith(".zip")) {
    await execa("powershell", ["-NoProfile", "-Command", `Expand-Archive -Force '${archive}' '${dest}'`]);
  } else {
    await execa("tar", ["-xzf", archive, "-C", dest]);
  }
  await writeLauncher(manifest.version);
  return manifest.version;
}

export async function writeLauncher(version: string): Promise<void> {
  const home = userHome();
  const binDir = path.join(home, "bin");
  await fs.mkdir(binDir, { recursive: true });
  const target = path.join(home, "versions", version, "dist", "cli.js");
  if (process.platform === "win32") {
    await fs.writeFile(
      path.join(binDir, "reviewbaton.cmd"),
      `@echo off\r\nnode "${target}" %*\r\n`,
      "utf8",
    );
  } else {
    const launcher = path.join(binDir, "reviewbaton");
    await fs.writeFile(launcher, `#!/usr/bin/env bash\nexec node "${target}" "$@"\n`, "utf8");
    await fs.chmod(launcher, 0o755);
  }
  await fs.writeFile(path.join(home, "current"), `${version}\n`, "utf8");
}

export function currentVersion(): string {
  return VERSION;
}

export { isNewer };
