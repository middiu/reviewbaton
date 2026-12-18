import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execa } from "execa";

const version = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
const arch = process.arch === "arm64" ? "arm64" : "x64";
const platform = process.platform === "win32" ? "win32" : process.platform === "darwin" ? "darwin" : "linux";
const key = `${platform}-${arch}`;
const outDir = path.resolve("release");
fs.mkdirSync(outDir, { recursive: true });

const stage = fs.mkdtempSync(path.join(os.tmpdir(), "reviewbaton-pack-"));
for (const name of ["dist", "prompts", "templates", "package.json", "package-lock.json", "README.md", "LICENSE"]) {
  fs.cpSync(name, path.join(stage, name), { recursive: true });
}
await execa("npm", ["ci", "--omit=dev"], { cwd: stage, stdio: "inherit" });

const archive = path.join(outDir, platform === "win32" ? `reviewbaton-${version}-${key}.zip` : `reviewbaton-${version}-${key}.tar.gz`);
if (platform === "win32") {
  await execa("powershell", ["-NoProfile", "-Command", `Compress-Archive -Path '${stage}\\*' -DestinationPath '${archive}' -Force`]);
} else {
  await execa("tar", ["-czf", archive, "-C", stage, "."]);
}
const sha256 = crypto.createHash("sha256").update(fs.readFileSync(archive)).digest("hex");
fs.appendFileSync(path.join(outDir, "SHA256SUMS"), `${sha256}  ${path.basename(archive)}\n`);
console.log(`${archive} ${sha256}`);
