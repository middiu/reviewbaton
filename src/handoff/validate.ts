import { REQUIRED_SECTIONS, parseHandoff, type Handoff } from "./parse.js";
import type { Role, Status } from "../types.js";

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  handoff?: Handoff;
}

export function validateHandoffText(
  raw: string,
  role: Role,
  allowed: Status[],
): ValidationResult {
  const errors: string[] = [];
  let handoff: Handoff;
  try {
    handoff = parseHandoff(raw);
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)] };
  }

  for (const section of REQUIRED_SECTIONS) {
    if (!(section in handoff.sections)) {
      errors.push(`missing section: ${section}`);
    }
  }

  if (handoff.updatedBy !== role) {
    errors.push(`updated_by must be ${role}, got ${handoff.updatedBy}`);
  }
  if (!allowed.includes(handoff.status)) {
    errors.push(`status must be one of ${allowed.join(", ")}, got ${handoff.status}`);
  }
  if (role === "reviewer") {
    const report = handoff.sections["Review report"]?.trim() ?? "";
    if (!report) errors.push("Review report is empty");
    if (handoff.findings.unparsed) {
      errors.push("Review report is missing parsed findings or _None_");
    }
  }
  return { ok: errors.length === 0, errors, handoff };
}
