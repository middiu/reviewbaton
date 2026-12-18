import path from "node:path";
import { ensureHandoff } from "../handoff/template.js";
import { seedPrompts } from "../prompts/seed.js";
import { maybeGitignore } from "./run.js";

export async function initCommand(options: {
  cwd: string;
  handoff: string;
  force?: boolean;
  yes?: boolean;
  noGitignorePrompt?: boolean;
}): Promise<number> {
  await seedPrompts();
  const handoffPath = path.resolve(options.cwd, options.handoff);
  const created = await ensureHandoff(handoffPath, options.force);
  console.log(created ? `Wrote ${handoffPath}` : `${handoffPath} already exists`);
  await maybeGitignore({
    cwd: options.cwd,
    handoff: options.handoff,
    yes: options.yes,
    noGitignorePrompt: options.noGitignorePrompt,
  });
  return 0;
}
