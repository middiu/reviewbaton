import { STATUSES, type HandoffStatus, type Status, type UpdatedBy } from "./status.js";
import { parseFindings, type FindingsParse } from "./findings.js";

export interface Handoff {
  status: Status;
  updatedBy: UpdatedBy;
  updatedAt?: string;
  iteration?: number;
  sections: Record<string, string>;
  findings: FindingsParse;
  raw: string;
}

const HEADER_RE = /^\s*[-*]\s*(status|updated_by|updated_at|iteration)\s*:\s*(.*?)\s*$/i;

export const REQUIRED_SECTIONS = [
  "Plan / requirements",
  "Progress report",
  "Review brief",
  "Review report",
  "Fix brief",
  "Fix report",
] as const;

export function parseHandoff(raw: string): Handoff {
  const lines = raw.split(/\r?\n/);
  const header: Record<string, string> = {};
  const sections: Record<string, string> = {};
  let current: string | null = null;
  const buf: string[] = [];

  const flush = () => {
    if (current) sections[current] = buf.join("\n").trim();
    buf.length = 0;
  };

  for (const line of lines) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      flush();
      current = heading[1].trim();
      continue;
    }
    if (!current) {
      const item = HEADER_RE.exec(line);
      if (item) header[item[1].toLowerCase()] = item[2];
      continue;
    }
    buf.push(line);
  }
  flush();

  const status = header.status as Status;
  if (!STATUSES.includes(status)) {
    throw new Error(`HANDOFF.md has missing or invalid status: ${header.status ?? "(none)"}`);
  }
  const updatedBy = header.updated_by as UpdatedBy;
  if (!updatedBy) {
    throw new Error("HANDOFF.md is missing updated_by");
  }

  const iteration = header.iteration ? Number(header.iteration) : undefined;
  const review = sections["Review report"] ?? "";

  return {
    status,
    updatedBy,
    updatedAt: header.updated_at || undefined,
    iteration: Number.isFinite(iteration) ? iteration : undefined,
    sections,
    findings: parseFindings(review),
    raw,
  };
}

export type { HandoffStatus };
