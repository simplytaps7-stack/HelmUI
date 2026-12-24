import { env } from "../config/env.js";

export type SupportedProvider = "google-gmail" | "google-calendar" | "computer";

export type CatalogEntry = {
  provider: SupportedProvider;
  name: string;
  kind: "connector" | "local";
  auth: "composio" | "none";
  capabilities: string[];
  description: string;
};

const CATALOG: CatalogEntry[] = [
  {
    provider: "google-gmail",
    name: "Gmail",
    kind: "connector",
    auth: "composio",
    capabilities: ["mail.read", "mail.draft", "mail.send.approval_required"],
    description: "Read and draft Gmail messages through a HelmUI-managed Composio connection.",
  },
  {
    provider: "google-calendar",
    name: "Google Calendar",
    kind: "connector",
    auth: "composio",
    capabilities: ["calendar.read", "calendar.write.approval_required"],
    description: "Read and propose Google Calendar changes through a HelmUI-managed Composio connection.",
  },
  {
    provider: "computer",
    name: "Computer",
    kind: "local",
    auth: "none",
    capabilities: ["computer.observe", "computer.control"],
    description: "Local HelmUI computer/browser runtime.",
  },
];

export function getCatalog(query?: string): CatalogEntry[] {
  const q = query?.trim().toLowerCase();
  if (!q) return CATALOG;
  return CATALOG.filter((c) => [c.provider, c.name, c.description, ...c.capabilities].join(" ").toLowerCase().includes(q));
}

export function getCatalogEntry(provider: string): CatalogEntry | null {
  return CATALOG.find((c) => c.provider === provider) ?? null;
}

export function providerToComposioToolkit(provider: SupportedProvider): string | null {
  if (provider === "google-gmail") return "gmail";
  if (provider === "google-calendar") return "googlecalendar";
  return null;
}

export function providerAuthConfigId(provider: SupportedProvider): string | undefined {
  if (provider === "google-gmail") return env.COMPOSIO_GMAIL_AUTH_CONFIG_ID?.trim() || undefined;
  if (provider === "google-calendar") return env.COMPOSIO_GOOGLECALENDAR_AUTH_CONFIG_ID?.trim() || undefined;
  return undefined;
}

export function composioConfigured(): boolean {
  return Boolean(env.COMPOSIO_API_KEY?.trim());
}
