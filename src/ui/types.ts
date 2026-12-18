import type { Finding, FindingCounts } from "../types.js";

export type Phase = "resolve" | "develop" | "review" | "fix" | "validate" | "done" | "failed";

export interface UiState {
  project: string;
  branch: string;
  startedAt: number;
  developer: string;
  reviewer: string;
  session?: string;
  iteration: number;
  maxIterations: number;
  phase: Phase;
  status: string;
  counts: FindingCounts | null;
  unparsed: boolean;
  findings: Finding[];
  activity: string[];
  timeoutRemainingMs?: number;
  message?: string;
}

export interface Ui {
  start(state: UiState): void;
  update(patch: Partial<UiState>): void;
  log(line: string): void;
  stop(): void;
  confirm?(question: string, defaultYes?: boolean): Promise<boolean>;
}
