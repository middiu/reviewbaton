import fs from "node:fs";

const file = "dist/cli.js";
const body = fs.readFileSync(file, "utf8");
if (!body.startsWith("#!")) {
  fs.writeFileSync(file, `#!/usr/bin/env node\n${body}`);
}
fs.chmodSync(file, 0o755);
