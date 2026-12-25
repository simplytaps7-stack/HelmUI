import { config as loadDotenv } from "dotenv";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url)); // src/config or dist/config
const envFiles = [
  resolve(process.cwd(), ".env"),
  resolve(here, "../../.env"),      // apps/api/.env
  resolve(here, "../../../../.env"), // repo root .env
];
for (const p of envFiles) {
  if (!existsSync(p)) continue;
  const r = loadDotenv({ path: p, override: false });
  const parsed = r.parsed || {};
  // Fill keys left empty by an earlier .env (e.g. apps/api/.env with blank Google creds).
  for (const [k, v] of Object.entries(parsed)) {
    if ((process.env[k] ?? "") === "" && v !== "") process.env[k] = v;
  }
}
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(8787),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_BASE_URL: z.string().optional(),
  OPENAI_MODEL: z.string().optional(),
  LLM_API_KEY: z.string().optional(),
  LLM_BASE_URL: z.string().optional(),
  LLM_MODEL: z.string().optional(),
  // Never run on the published example value: file links signed with it could be forged. Unset = a new secret on every start.
  SESSION_SECRET: z.string().optional().transform((v) => (v && !v.includes("change-me") ? v : randomBytes(32).toString("hex"))),
  // AES-256 key for uploaded files (openssl rand -hex 32). Losing it means losing the files.
  FILE_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i, "must be 64 hex characters: openssl rand -hex 32").optional(),
  CLAMAV_HOST: z.string().optional(), // host[:3310] of a ClamAV server; when set, uploads are refused unless the scan is clean
  DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().optional(),
  BROWSER_WORKER_URL: z.string().optional(),
  WORKER_TOKEN: z.string().optional(),
  KDE_CONTROL_URL: z.string().optional(),
  KDE_CONTROL_TOKEN: z.string().optional(),
  DESKTOP_URL: z.string().optional(),
  COMPOSIO_API_KEY: z.string().optional(),
  COMPOSIO_BASE_URL: z.string().default("https://backend.composio.dev/api/v3"),
  COMPOSIO_GMAIL_AUTH_CONFIG_ID: z.string().optional(),
  COMPOSIO_GOOGLECALENDAR_AUTH_CONFIG_ID: z.string().optional(),
  // M8 WhatsApp Cloud API (Meta). Unset = WhatsApp sends report not_configured and the webhook answers 503.
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_APP_SECRET: z.string().optional(),
  WHATSAPP_VERIFY_TOKEN: z.string().optional(),
  WHATSAPP_API_BASE: z.string().default("https://graph.facebook.com/v21.0"),
  // Telegram Bot API. Unset = Telegram sends report not_configured. Inbound: webhook (secret header) or worker polling when no webhook is set.
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_BOT_USERNAME: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional(),
  TELEGRAM_POLL: z.enum(["true", "false"]).optional(),
  TELEGRAM_API_BASE: z.string().default("https://api.telegram.org"),
  // Twilio (SMS + click-to-call). Unset = SMS/voice report not_configured. Inbound SMS webhook signature is checked against API_PUBLIC_URL.
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM_NUMBER: z.string().optional(),
  TWILIO_API_BASE: z.string().default("https://api.twilio.com/2010-04-01"),
  // Speech-to-text for lead voice notes (openai-compatible /audio/transcriptions). Unset = the lead is asked to type.
  STT_API_KEY: z.string().optional(),
  STT_BASE_URL: z.string().default("https://api.openai.com/v1"),
  STT_MODEL: z.string().default("whisper-1"),
  // Live voice agent (M33): LiveKit Cloud project (wss://<project>.livekit.cloud). Unset = live calls off. The agent hears with STT_* and speaks with LIVE_TTS_MODEL on the same STT provider.
  LIVEKIT_URL: z.string().optional(),
  LIVEKIT_API_KEY: z.string().optional(),
  LIVEKIT_API_SECRET: z.string().optional(),
  LIVE_TTS_MODEL: z.string().default("canopylabs/orpheus-v1-english"),
  LIVE_TTS_BASE_URL: z.string().optional(), // default: STT_BASE_URL
  LIVE_TTS_API_KEY: z.string().optional(), // default: STT_API_KEY
  // Native CRM adapters (M26). shortcut: one set of credentials per deployment, not per workspace; move to the connections table for multi-tenant.
  HUBSPOT_TOKEN: z.string().optional(),
  HUBSPOT_API_BASE: z.string().default("https://api.hubapi.com"),
  SALESFORCE_INSTANCE_URL: z.string().optional(),
  SALESFORCE_TOKEN: z.string().optional(),
  ZOHO_TOKEN: z.string().optional(),
  ZOHO_API_BASE: z.string().default("https://www.zohoapis.com"),
  // Web Push (M27): generate once with `npx web-push generate-vapid-keys`. Unset = in-app alerts only.
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default("mailto:push@helm.local"),
  // Broker map tiles (M28), e.g. https://tile.openstreetmap.org/{z}/{x}/{y}.png (respect the provider's usage policy). Unset = map without tiles.
  MAP_TILE_URL: z.string().optional(),
  MAP_SATELLITE_URL: z.string().optional(),
  MAP_TILE_ATTRIBUTION: z.string().default("© OpenStreetMap contributors"),
  APP_WEB_URL: z.string().default("http://localhost:5173"),
  API_PUBLIC_URL: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_OAUTH_REDIRECT_URL: z.string().optional(),
  AUTH_COOKIE_NAME: z.string().default("helm_session"),
  AUTH_COOKIE_SECURE: z.string().optional(),
  ALLOW_DEV_SESSION: z.enum(["true","false"]).optional(),
  ALLOW_DEMO_LOGIN: z.enum(["true","false"]).optional(),
  FEEDBACK_ADMIN_KEY: z.string().optional(), // opens the feedback results page (/?feedback); unset = page off
  CSRF_ENFORCE: z.enum(["true","false"]).optional(),
  PADDLEOCR_VL_ENABLED: z.enum(["true","false"]).optional(),
  PADDLEOCR_VL_URL: z.string().optional(),
  PADDLEOCR_VL_SERVICE_TOKEN: z.string().optional(),
  HELM_OCR_ARTIFACT_SECRET: z.string().optional(),
  PADDLEOCR_VL_TIMEOUT_MS: z.coerce.number().int().positive().optional(),
  PADDLEOCR_VL_MAX_PAGES: z.coerce.number().int().positive().optional(),
  PADDLEOCR_VL_MAX_CONCURRENCY: z.coerce.number().int().positive().optional(),
  PADDLEOCR_VL_ALLOW_SYNC: z.enum(["true","false"]).optional(),
  PADDLEOCR_VL_ARTIFACT_TTL_MS: z.coerce.number().int().positive().optional(),
  API_INTERNAL_URL: z.string().optional(),
  // Resilience + spend caps (0 disables a cap)
  AI_TIMEOUT_MS: z.coerce.number().int().positive().optional(),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).optional(),
  LLM_FALLBACK_MODEL: z.string().optional(),
  LLM_FALLBACK_API_KEY: z.string().optional(),
  LLM_FALLBACK_BASE_URL: z.string().optional(),
  AI_TURN_TOKEN_CAP: z.coerce.number().int().min(0).optional(),
  AI_SESSION_TOKEN_CAP: z.coerce.number().int().min(0).optional(),
  AI_DAILY_TOKEN_CAP: z.coerce.number().int().min(0).optional(),
  NET_GUARD_ALLOW_PRIVATE: z.enum(["true","false"]).optional(),
});

// A blank line in .env (KEY=) means "not set": otherwise "" coerces to 0 and fails positive()/enum checks.
const rawEnv = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v === undefined || v.trim() !== ""));
const parsed = EnvSchema.safeParse(rawEnv);
if (!parsed.success) {
  const lines = Object.entries(parsed.error.flatten().fieldErrors)
    .map(([k, errs]) => `  - ${k}${/KEY|SECRET|TOKEN|DATABASE_URL/.test(k) ? "" : `=${JSON.stringify(process.env[k])}`}: ${(errs || []).join("; ")}. Fix the value or delete the line in apps/api/.env.`);
  console.error(`[helm-api] Invalid environment variables:\n${lines.join("\n")}`);
  // No values in this message: it is shown in the web app.
  throw new Error(`Invalid settings in apps/api/.env: ${Object.entries(parsed.error.flatten().fieldErrors).map(([k, e]) => `${k} (${(e || []).join("; ")})`).join(", ")}. Fix or delete those lines and restart the API.`);
}

export const env = parsed.data;
export type Env = typeof env;

const openaiKey = env.OPENAI_API_KEY?.trim() || undefined;
const llmKey = env.LLM_API_KEY?.trim() || undefined;
const apiKey = llmKey || openaiKey;
const provider = (llmKey ? "openai-compatible" : openaiKey ? "openai" : "scripted") as "openai" | "openai-compatible" | "scripted";
const baseURL = (provider === "openai-compatible" ? (env.LLM_BASE_URL?.trim() || env.OPENAI_BASE_URL?.trim()) : (env.OPENAI_BASE_URL?.trim() || env.LLM_BASE_URL?.trim())) || undefined;
const model = provider === "openai-compatible"
  ? (env.LLM_MODEL?.trim() || env.OPENAI_MODEL?.trim() || "gpt-4o-mini")
  : (env.OPENAI_MODEL?.trim() || env.LLM_MODEL?.trim() || "gpt-4o-mini");

export const aiConfig = { apiKey, baseURL, model, provider };

export const ocrConfig = {
  enabled: env.PADDLEOCR_VL_ENABLED === "true",
  url: env.PADDLEOCR_VL_URL?.trim() || "",
  serviceToken: env.PADDLEOCR_VL_SERVICE_TOKEN?.trim() || "",
  artifactSecret: env.HELM_OCR_ARTIFACT_SECRET?.trim() || env.SESSION_SECRET,
  timeoutMs: env.PADDLEOCR_VL_TIMEOUT_MS ?? 120000,
  maxPages: env.PADDLEOCR_VL_MAX_PAGES ?? 500,
  maxConcurrency: env.PADDLEOCR_VL_MAX_CONCURRENCY ?? 2,
  allowSync: env.PADDLEOCR_VL_ALLOW_SYNC === "true",
  artifactTtlMs: env.PADDLEOCR_VL_ARTIFACT_TTL_MS ?? 15 * 60 * 1000,
  internalBaseUrl: (env.API_INTERNAL_URL?.trim() || env.API_PUBLIC_URL?.trim() || `http://127.0.0.1:${env.PORT}`).replace(/\/$/, ""),
};

export const aiLimits = {
  timeoutMs: env.AI_TIMEOUT_MS ?? 45_000,
  maxRetries: env.AI_MAX_RETRIES ?? 2,
  fallbackModel: env.LLM_FALLBACK_MODEL?.trim() || undefined,
  // Optional second provider: when set, the fallback model is called there instead of on the primary provider.
  fallbackApiKey: env.LLM_FALLBACK_API_KEY?.trim() || undefined,
  fallbackBaseURL: env.LLM_FALLBACK_BASE_URL?.trim() || undefined,
  turnTokenCap: env.AI_TURN_TOKEN_CAP ?? 60_000,
  sessionTokenCap: env.AI_SESSION_TOKEN_CAP ?? 400_000,
  dailyTokenCap: env.AI_DAILY_TOKEN_CAP ?? 1_000_000,
};

// Startup report: every integration whose keys are missing, so "no API key" shows up at boot, not at first use.
export function missingConfig(): { key: string; effect: string }[] {
  const has = (...ks: (string | undefined)[]) => ks.every((v) => Boolean(v?.trim()));
  const checks: [boolean, string, string][] = [
    [has(env.DATABASE_URL), "DATABASE_URL", "nothing is saved; DB-backed endpoints fail"],
    [has(env.FILE_ENCRYPTION_KEY), "FILE_ENCRYPTION_KEY", "uploaded client files are stored unencrypted"],
    [has(env.CLAMAV_HOST), "CLAMAV_HOST", "uploads are checked by type but not scanned for viruses"],
    [aiConfig.provider !== "scripted", "LLM_API_KEY (or OPENAI_API_KEY)", "AI replies use scripted templates"],
    [has(env.LLM_FALLBACK_API_KEY), "LLM_FALLBACK_API_KEY", "no second LLM if the main one fails"],
    [has(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET), "GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET", "Google Sign-In is off"],
    [has(env.STT_API_KEY), "STT_API_KEY", "voice notes are not transcribed"],
    [has(env.TELEGRAM_BOT_TOKEN), "TELEGRAM_BOT_TOKEN", "Telegram sends report not_configured"],
    [has(env.WHATSAPP_TOKEN, env.WHATSAPP_PHONE_NUMBER_ID), "WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID", "WhatsApp sends report not_configured"],
    [has(env.LIVEKIT_URL, env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET), "LIVEKIT_URL + LIVEKIT_API_KEY + LIVEKIT_API_SECRET", "live voice calls are off"],
    [has(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY), "VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY", "no push alerts with the app closed"],
  ];
  const out = checks.filter(([ok]) => !ok).map(([, key, effect]) => ({ key, effect }));
  const secure = typeof env.AUTH_COOKIE_SECURE === "string" ? env.AUTH_COOKIE_SECURE === "true" : env.NODE_ENV === "production";
  if (secure && env.APP_WEB_URL.startsWith("http://")) out.push({ key: "AUTH_COOKIE_SECURE=false (or serve over https)", effect: "login cookies are dropped on plain http, so sign-in loops back to the login page" });
  return out;
}
