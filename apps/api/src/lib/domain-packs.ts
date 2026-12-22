import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { logger } from "./logger.js";
import { registerCheck, type CheckDef } from "./checks.js";

/**
 * A domain branch plugs in by adding one file in src/domains/ exporting `pack`.
 * Core code never imports a domain directly, so domain files never conflict with Developement.
 */
export type DomainPack = { id: string; label: string; instructions?: string; checks?: CheckDef[]; recordTypes?: string[] };

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "domains");
let loaded: Promise<DomainPack[]> | null = null;

export function domainPacks(): Promise<DomainPack[]> {
  loaded ??= (async () => {
    let names: string[] = [];
    try { names = (await fs.readdir(dir)).filter((n) => /\.(ts|js)$/.test(n) && !n.endsWith(".d.ts")).sort(); } catch { return []; }
    const packs: DomainPack[] = [];
    for (const n of names) {
      try {
        const mod: any = await import(pathToFileURL(path.join(dir, n)).href);
        const p: DomainPack | undefined = mod.pack;
        if (!p?.id) continue;
        for (const c of p.checks || []) registerCheck(c);
        packs.push(p);
      } catch (e: any) { logger.warn({ file: n, err: e?.message }, "domain pack failed to load"); } // one bad pack must not stop the API
    }
    return packs;
  })();
  return loaded;
}

export async function domainInstructions() {
  return (await domainPacks()).map((p) => p.instructions?.trim()).filter(Boolean).join(" ");
}
