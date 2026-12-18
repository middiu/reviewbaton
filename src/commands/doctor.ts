import { allAdapters, getAdapter } from "../adapters/index.js";
import { gitInfo } from "../git/info.js";
import { inspectIgnore } from "../gitignore/check.js";
import { promptStatuses, seedPrompts } from "../prompts/seed.js";
import { checkForUpdate, currentVersion, isNewer } from "../install/update.js";
import type { CliId } from "../types.js";

export async function doctorCommand(options: {
  cwd: string;
  handoff: string;
  developer?: string;
  reviewer?: string;
}): Promise<number> {
  await seedPrompts();
  const requested = [options.developer, options.reviewer].filter(Boolean) as CliId[];
  const adapters = requested.length > 0 ? requested.map((id) => getAdapter(id)) : allAdapters();
  let usable = 0;
  let requestedFailed = false;

  console.log(`reviewbaton  ${currentVersion()}`);
  for (const adapter of adapters) {
    const detect = await adapter.detect();
    const caps = detect.capabilities;
    console.log(
      [
        detect.id.padEnd(8),
        detect.available ? "ok" : "missing",
        detect.path ?? "-",
        detect.version ?? "-",
        `model=${caps.model}`,
        `effort=${caps.effort}`,
        `resume=${caps.resume}`,
        `readOnly=${caps.readOnly}`,
        detect.auth ? `auth=${detect.auth}` : "",
      ]
        .filter(Boolean)
        .join("  "),
    );
    for (const warning of detect.warnings) console.log(`  warning: ${warning}`);
    if (detect.available) usable += 1;
    else if (requested.includes(adapter.id)) requestedFailed = true;
  }

  const git = await gitInfo(options.cwd);
  console.log(`git         ${git.repo ? `${git.branch} ${git.dirty ? "dirty" : "clean"}` : "not a repo"}`);
  const ignore = await inspectIgnore(options.cwd, options.handoff);
  console.log(`handoff     ${ignore.relativePath}  ignored=${ignore.ignored}  tracked=${ignore.tracked}`);
  for (const prompt of await promptStatuses()) {
    const state = prompt.missing ? "missing" : prompt.customized ? "customized" : "default";
    console.log(`prompt      ${prompt.name}  ${state}`);
  }
  const update = await checkForUpdate(false);
  if (update.latest && isNewer(update.latest, currentVersion())) {
    console.log(`update      ${update.latest} available`);
  } else if (update.error) {
    console.log(`update      check failed: ${update.error}`);
  } else {
    console.log(`update      current`);
  }

  if (requested.length > 0) return requestedFailed ? 3 : 0;
  return usable > 0 ? 0 : 3;
}
