import { userPromptsDir } from "../config/paths.js";
import { promptStatuses, resetPrompts, seedPrompts } from "../prompts/seed.js";
import { PlainUi } from "../ui/Plain.js";

export async function promptsCommand(
  action: string | undefined,
  options: { yes?: boolean; force?: boolean },
): Promise<number> {
  await seedPrompts();
  if (!action || action === "list") {
    for (const status of await promptStatuses()) {
      const state = status.missing ? "missing" : status.customized ? "customized" : "default";
      console.log(`${status.name}  ${state}  ${status.path}`);
    }
    return 0;
  }
  if (action === "path") {
    console.log(userPromptsDir());
    return 0;
  }
  if (action === "reset") {
    if (!options.yes) {
      const ui = new PlainUi();
      const ok = await ui.confirm("Restore shipped prompt defaults?", false);
      if (!ok) return 1;
    }
    const result = await resetPrompts(Boolean(options.force || options.yes));
    for (const name of result.restored) console.log(`restored ${name}`);
    for (const name of result.skipped) console.log(`kept customized ${name} (use --force)`);
    return 0;
  }
  console.error(`Unknown prompts action: ${action}`);
  return 1;
}
