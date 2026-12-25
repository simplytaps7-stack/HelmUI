// Writes the licence texts of every package shipped in the web and mobile apps to apps/web/public/third-party-notices.txt.
// Run after changing web or mobile dependencies: pnpm notices
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const list = JSON.parse(execFileSync("pnpm", ["--filter", "@helm/web", "--filter", "@helm/mobile", "licenses", "list", "--prod", "--json"], { encoding: "utf8", shell: process.platform === "win32" }));
const out = Object.entries(list).flatMap(([licence, pkgs]) => pkgs.map((p) => {
  const text = p.paths.slice(0, 1).flatMap((d) => readdirSync(d).filter((f) => /^(licen[cs]e|notice|copying)/i.test(f)).sort().map((f) => readFileSync(join(d, f), "utf8").trim()));
  return { name: p.name, body: `${p.name} ${p.versions.join(", ")}\nLicence: ${licence}${p.homepage ? `\n${p.homepage}` : ""}\n\n${text.join("\n\n") || `(The package ships no licence file.${p.author ? ` Author: ${p.author}.` : ""})`}` };
})).sort((a, b) => a.name.localeCompare(b.name));
if (!out.length) throw new Error("No packages found: run pnpm install first");
writeFileSync(new URL("../apps/web/public/third-party-notices.txt", import.meta.url), `HelmUI uses the open-source packages below. Their licences apply to those packages.\n\n${out.map((x) => x.body).join(`\n\n${"-".repeat(72)}\n\n`)}\n`);
console.log(`${out.length} packages, ${out.filter((x) => x.body.includes("ships no licence file")).map((x) => x.name).join(", ") || "none"} without a licence file`);
