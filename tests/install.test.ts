import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execa } from "execa";
import { describe, expect, it } from "vitest";

describe("installers", () => {
  it("copies package-lock.json before the production npm ci", async () => {
    const sh = await fs.readFile("install.sh", "utf8");
    const ps1 = await fs.readFile("install.ps1", "utf8");
    expect(sh).toContain('"$tmpdir/src/package-lock.json"');
    expect(sh).toContain("npm ci --omit=dev");
    expect(sh).toContain("npm ci && npm run build) >&2");
    expect(ps1).toContain("package-lock.json");
    expect(ps1).toContain("npm ci --omit=dev");
  });

  it("writes latest.json from packed archives", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rb-release-"));
    const archive = "reviewbaton-0.1.0-linux-x64.tar.gz";
    await fs.writeFile(path.join(dir, archive), "fake-archive");
    await execa("node", ["scripts/write-latest-json.mjs", dir], {
      env: {
        ...process.env,
        REVIEWBATON_DOWNLOAD_BASE: "https://example.test/download/v0.1.0",
      },
    });
    const manifest = JSON.parse(await fs.readFile(path.join(dir, "latest.json"), "utf8")) as {
      version: string;
      assets: Record<string, { url: string; sha256: string }>;
    };
    expect(manifest.version).toBe("0.1.0");
    expect(manifest.assets["linux-x64"]?.url).toBe(
      "https://example.test/download/v0.1.0/reviewbaton-0.1.0-linux-x64.tar.gz",
    );
    expect(manifest.assets["linux-x64"]?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(await fs.readFile(path.join(dir, "SHA256SUMS"), "utf8")).toContain(archive);
  });
});
