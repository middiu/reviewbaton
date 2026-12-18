import type { FindingCounts, Gate } from "../types.js";

export function gatePassed(until: Gate, counts: FindingCounts | null, developerDone: boolean): boolean {
  if (until === "done") return developerDone;
  if (!counts) return false;
  if (until === "no-p0-p1") return counts.P0 === 0 && counts.P1 === 0;
  return counts.P0 === 0 && counts.P1 === 0 && counts.P2 === 0;
}

export function blockingFindings(counts: FindingCounts | null): boolean {
  if (!counts) return true;
  return counts.P0 > 0 || counts.P1 > 0;
}
