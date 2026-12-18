export interface PromptVars {
  GOAL: string;
  PLAN: string;
  SCOPE: string;
  KEY_FILES: string;
  COMMITS: string;
  RISKS: string;
  ITERATION: string;
  MAX_ITERATIONS: string;
  HANDOFF_PATH: string;
}

export function renderPrompt(template: string, vars: PromptVars): string {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (whole, key: string) => {
    if (key in vars) return vars[key as keyof PromptVars];
    return whole;
  });
}

export function orchestratorFooter(input: {
  role: "developer" | "reviewer";
  iteration: number;
  maxIterations: number;
  until: string;
  repairError?: string;
}): string {
  const lines = [
    "",
    "## Orchestrator",
    "",
    "You were launched by reviewbaton. Do not wait for a human to paste the next prompt.",
    "Work in this project folder. The other agent is a different tool.",
    "Update HANDOFF.md, set the required status, and exit.",
    `Iteration: ${input.iteration} / ${input.maxIterations}`,
    `Role: ${input.role}`,
    `Stop gate: ${input.until}`,
  ];
  if (input.role === "reviewer") {
    lines.push("Do not modify application source. Only HANDOFF.md may change.");
  } else {
    lines.push(
      "Do not mark done if verification failed. Do not mark done if a P0 or P1 is still open.",
    );
    if (input.until !== "done") {
      lines.push(
        `The orchestrator stop gate is ${input.until}. After a clean review you may set done, or send the work back for another review if code changed.`,
      );
    }
  }
  if (input.repairError) {
    lines.push("", "Repair required. The previous handoff failed validation:", input.repairError);
    lines.push("Fix HANDOFF.md only. Do not change application source during repair.");
  }
  lines.push("");
  return lines.join("\n");
}
