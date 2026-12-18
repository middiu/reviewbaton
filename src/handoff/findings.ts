import type { Finding, FindingCounts, Severity } from "../types.js";

const FINDING_RE =
  /^\s*(?:[-*]\s*)?\[(P[012])\]\s*(?:(R\d+-\d+)\s*[—–-]\s*)?(.+?)\s*$/;

export interface FindingsParse {
  findings: Finding[];
  none: boolean;
  unparsed: boolean;
  counts: FindingCounts | null;
}

export function emptyCounts(): FindingCounts {
  return { P0: 0, P1: 0, P2: 0 };
}

export function countFindings(findings: Finding[]): FindingCounts {
  const counts = emptyCounts();
  for (const finding of findings) counts[finding.severity] += 1;
  return counts;
}

export function parseFindings(reviewReport: string): FindingsParse {
  const issues = extractIssuesBlock(reviewReport);
  const body = issues ?? reviewReport;
  const trimmed = body.trim();

  if (!trimmed || /^_?pending_?$/i.test(trimmed)) {
    return { findings: [], none: false, unparsed: true, counts: null };
  }

  if (/(^|\n)\s*_None_\s*($|\n)/i.test(body) && !/\[P[012]\]/.test(body)) {
    return { findings: [], none: true, unparsed: false, counts: emptyCounts() };
  }

  const findings: Finding[] = [];
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const match = FINDING_RE.exec(lines[i]);
    if (!match) continue;
    const finding: Finding = {
      severity: match[1] as Severity,
      id: match[2],
      title: match[3].trim(),
      raw: lines[i].trim(),
    };
    for (let j = i + 1; j < lines.length; j += 1) {
      if (FINDING_RE.test(lines[j]) || /^###\s+/.test(lines[j])) break;
      const where = /^\s*[-*]\s*Where:\s*(.+)\s*$/.exec(lines[j]);
      if (where) {
        finding.where = where[1].trim();
        break;
      }
    }
    findings.push(finding);
  }

  if (findings.length === 0) {
    return { findings: [], none: false, unparsed: true, counts: null };
  }
  return { findings, none: false, unparsed: false, counts: countFindings(findings) };
}

function extractIssuesBlock(report: string): string | undefined {
  const match = /###\s+Issues\s*\n([\s\S]*?)(?=\n###\s+|$)/i.exec(report);
  return match?.[1];
}
