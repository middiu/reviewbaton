import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const version = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
const releaseDir = path.resolve(process.argv[2] ?? "release");
const downloadBase =
  process.env.REVIEWBATON_DOWNLOAD_BASE ??
  `https://github.com/middiu/reviewbaton/releases/download/v${version}`;

const assets = {};
const sums = [];

for (const file of fs.readdirSync(releaseDir).sort()) {
  const match = file.match(
    /^reviewbaton-(.+)-(linux|darwin|win32)-(x64|arm64)\.(tar\.gz|zip)$/,
  );
  if (!match) continue;
  if (match[1] !== version) {
    throw new Error(`archive version ${match[1]} does not match package.json ${version}`);
  }
  const key = `${match[2]}-${match[3]}`;
  const bytes = fs.readFileSync(path.join(releaseDir, file));
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  assets[key] = {
    url: `${downloadBase}/${file}`,
    sha256,
  };
  sums.push(`${sha256}  ${file}`);
}

if (Object.keys(assets).length === 0) {
  throw new Error(`no release archives found in ${releaseDir}`);
}

fs.writeFileSync(path.join(releaseDir, "SHA256SUMS"), `${sums.join("\n")}\n`);
fs.writeFileSync(
  path.join(releaseDir, "latest.json"),
  `${JSON.stringify({ version, assets }, null, 2)}\n`,
);
console.log(`wrote latest.json for ${version} (${Object.keys(assets).join(", ")})`);
