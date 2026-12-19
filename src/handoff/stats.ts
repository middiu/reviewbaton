import { countFindings, emptyCounts } from "./findings.js";
import type { Finding, FindingCounts } from "../types.js";

export interface FindingStats {
  remaining: FindingCounts;
  resolved: FindingCounts;
  opened: FindingCounts;
}

export function findingKey(finding: Finding): string {
  return finding.id ?? `${finding.severity}:${finding.title}`;
}

export function diffFindings(previous: Finding[], current: Finding[]): FindingStats {
  const previousKeys = new Set(previous.map(findingKey));
  const currentKeys = new Set(current.map(findingKey));
  return {
    remaining: countFindings(current),
    resolved: countFindings(previous.filter((finding) => !currentKeys.has(findingKey(finding)))),
    opened: countFindings(current.filter((finding) => !previousKeys.has(findingKey(finding)))),
  };
}

export function emptyStats(): FindingStats {
  return {
    remaining: emptyCounts(),
    resolved: emptyCounts(),
    opened: emptyCounts(),
  };
}

export function addCounts(left: FindingCounts, right: FindingCounts): FindingCounts {
  return {
    P0: left.P0 + right.P0,
    P1: left.P1 + right.P1,
    P2: left.P2 + right.P2,
  };
}
