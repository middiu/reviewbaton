import { RELEASE_BASE } from "../version.js";

export interface ReleaseAsset {
  url: string;
  sha256: string;
}

export interface LatestManifest {
  version: string;
  assets: Record<string, ReleaseAsset>;
}

export function platformKey(): string {
  const arch = process.arch === "arm64" ? "arm64" : "x64";
  if (process.platform === "darwin") return `darwin-${arch}`;
  if (process.platform === "win32") return `win32-${arch}`;
  return `linux-${arch}`;
}

export async function fetchLatest(timeoutMs = 3000): Promise<LatestManifest> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${RELEASE_BASE}/latest.json`, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`release manifest HTTP ${response.status}`);
    }
    return (await response.json()) as LatestManifest;
  } finally {
    clearTimeout(timer);
  }
}

export function isNewer(latest: string, current: string): boolean {
  const a = latest.split(".").map((part) => Number(part) || 0);
  const b = current.split(".").map((part) => Number(part) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const left = a[i] ?? 0;
    const right = b[i] ?? 0;
    if (left > right) return true;
    if (left < right) return false;
  }
  return false;
}
