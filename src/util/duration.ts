const UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
};

export function parseDuration(input: string): number {
  const trimmed = input.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1000;
  }
  const re = /(\d+)(ms|s|m|h)/g;
  let total = 0;
  let matched = "";
  let match: RegExpExecArray | null;
  while ((match = re.exec(trimmed))) {
    matched += match[0];
    total += Number(match[1]) * UNIT_MS[match[2]];
  }
  if (!matched || matched !== trimmed || total <= 0) {
    throw new Error(`Invalid duration: ${input}`);
  }
  return total;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
