import type { DomainPack } from "../lib/domain-packs.js";

// Core pack shipped on Developement. A domain branch adds its own file here (e.g. audit.ts) with its checks and AI rules.
export const pack: DomainPack = {
  id: "general",
  label: "General",
  recordTypes: ["file", "finding", "document"],
  instructions: "For data checks on uploaded tables use list_checks then run_check (it renders results; set record=true to save exceptions as findings for review). For working papers, reports or summaries use build_document with the relevant findingIds so the document lists its sources.",
};
