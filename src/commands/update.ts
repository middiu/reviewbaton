import { checkForUpdate, currentVersion, installLatest, isNewer } from "../install/update.js";

export async function updateCommand(): Promise<number> {
  const check = await checkForUpdate(true);
  if (check.error) {
    console.error(`Update check failed: ${check.error}`);
    return 1;
  }
  if (!check.latest || !isNewer(check.latest, currentVersion())) {
    console.log(`reviewbaton ${currentVersion()} is current`);
    return 0;
  }
  const installed = await installLatest();
  console.log(`Updated reviewbaton to ${installed}`);
  return 0;
}
