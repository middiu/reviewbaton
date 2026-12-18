export const CLI_IDS = [
  "claude",
  "copilot",
  "grok",
  "cursor",
  "codex",
  "opencode",
  "antigravity",
] as const;
export type CliId = (typeof CLI_IDS)[number];

export const ROLES = ["developer", "reviewer"] as const;
export type Role = (typeof ROLES)[number];

export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

export const STATUSES = [
  "draft",
  "awaiting_review",
  "awaiting_fix",
  "done",
  "blocked",
  "failed",
] as const;
export type Status = (typeof STATUSES)[number];

export const GATES = ["done", "no-p0-p1", "no-findings"] as const;
export type Gate = (typeof GATES)[number];

export const SEVERITIES = ["P0", "P1", "P2"] as const;
export type Severity = (typeof SEVERITIES)[number];

export type UpdatedBy = "developer" | "reviewer" | "reviewbaton" | "human";

export interface Finding {
  severity: Severity;
  id?: string;
  title: string;
  where?: string;
  raw: string;
}

export interface FindingCounts {
  P0: number;
  P1: number;
  P2: number;
}

export interface RoleConfig {
  cli?: CliId;
  model?: string;
  effort?: Effort;
}

export interface AppConfig {
  developer: RoleConfig;
  reviewer: RoleConfig;
  maxIterations: number;
  until: Gate;
  handoff: string;
  timeoutMs: number;
}
