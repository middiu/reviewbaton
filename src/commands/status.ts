import path from "node:path";
import { parseHandoff } from "../handoff/parse.js";
import { pathExists, readText } from "../util/fs.js";

export async function statusCommand(cwd: string, handoff: string): Promise<number> {
  const handoffPath = path.resolve(cwd, handoff);
  if (!(await pathExists(handoffPath))) {
    console.error(`No handoff file at ${handoffPath}`);
    return 1;
  }
  const parsed = parseHandoff(await readText(handoffPath));
  const counts = parsed.findings.unparsed || !parsed.findings.counts
    ? "unparsed"
    : `P0 ${parsed.findings.counts.P0}  P1 ${parsed.findings.counts.P1}  P2 ${parsed.findings.counts.P2}`;
  console.log(`status      ${parsed.status}`);
  console.log(`updated_by  ${parsed.updatedBy}`);
  console.log(`iteration   ${parsed.iteration ?? "?"}`);
  console.log(`findings    ${counts}`);
  console.log(`handoff     ${handoffPath}`);
  return 0;
}
