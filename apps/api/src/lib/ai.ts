// One path for every model call: timeout + retries (SDK backoff), fallback model, spend caps, usage ledger.
import OpenAI from "openai";
import { and, eq, gte, sql } from "drizzle-orm";
import { aiConfig, aiLimits } from "../config/env.js";
import { getDb } from "../db/client.js";
import { aiUsage } from "../db/schema.js";
import { newId } from "./ids.js";
import { AppError } from "../middleware/errors.js";
import { logger } from "./logger.js";

export type AiCallContext = {
  userId: string;
  threadId?: string | null;
  purpose: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  maxRetries?: number; // long single calls (drafts) skip the SDK's retries
  hide?: (string | null | undefined)[]; // names to keep from the provider, in addition to PAN/GSTIN/Aadhaar
  turn?: { tokens: number }; // shared across the rounds of one chat turn
};

const makeClient = (apiKey: string, baseURL?: string) => new OpenAI({ fetch: globalThis.fetch as any /* global fetch honors HTTPS_PROXY (NODE_USE_ENV_PROXY); SDK node-fetch does not */, apiKey, ...(baseURL ? { baseURL } : {}), timeout: aiLimits.timeoutMs, maxRetries: aiLimits.maxRetries });
let cached: OpenAI | null = null;
let cachedFallback: OpenAI | null = null;
export function aiClient() {
  if (!aiConfig.apiKey) throw new AppError({ code: "ai_not_configured", message: "No AI provider configured", status: 503, retryable: false });
  cached ??= makeClient(aiConfig.apiKey, aiConfig.baseURL);
  return cached;
}
// Fallback provider: its own key/base URL if set, else the primary provider's client.
function fallbackClient() {
  if (!aiLimits.fallbackApiKey) return aiClient();
  cachedFallback ??= makeClient(aiLimits.fallbackApiKey, aiLimits.fallbackBaseURL || aiConfig.baseURL);
  return cachedFallback;
}
/** Main + fallback chain as configured (names only, never keys). */
export function aiChain() {
  return { main: { model: aiConfig.model, provider: aiConfig.provider, configured: !!aiConfig.apiKey },
    fallback: aiLimits.fallbackModel ? { model: aiLimits.fallbackModel, provider: aiLimits.fallbackApiKey ? "separate" : "same" } : null };
}

function budgetError(scope: string, used: number, cap: number) {
  return new AppError({ code: "budget_exceeded", message: `AI ${scope} token cap reached (${used}/${cap}). Raise AI_${scope.toUpperCase()}_TOKEN_CAP or try again later.`, status: 429, retryable: scope === "daily", details: { scope, used, cap } } as any);
}

function startOfUtcDay() { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d; }

export async function aiUsageToday(userId: string) {
  const [row] = await getDb().select({ t: sql<number>`coalesce(sum(${aiUsage.totalTokens}),0)`, n: sql<number>`count(*)` }).from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), gte(aiUsage.createdAt, startOfUtcDay())));
  return { tokens: Number(row?.t || 0), calls: Number(row?.n || 0) };
}

export async function assertAiBudget(ctx: Pick<AiCallContext, "userId" | "threadId" | "turn">) {
  const { turnTokenCap, sessionTokenCap, dailyTokenCap } = aiLimits;
  if (turnTokenCap && ctx.turn && ctx.turn.tokens >= turnTokenCap) throw budgetError("turn", ctx.turn.tokens, turnTokenCap);
  if (dailyTokenCap) { const { tokens } = await aiUsageToday(ctx.userId); if (tokens >= dailyTokenCap) throw budgetError("daily", tokens, dailyTokenCap); }
  if (sessionTokenCap && ctx.threadId) {
    const [row] = await getDb().select({ t: sql<number>`coalesce(sum(${aiUsage.totalTokens}),0)` }).from(aiUsage).where(and(eq(aiUsage.userId, ctx.userId), eq(aiUsage.threadId, ctx.threadId)));
    const used = Number(row?.t || 0);
    if (used >= sessionTokenCap) throw budgetError("session", used, sessionTokenCap);
  }
}

async function record(ctx: AiCallContext, model: string, usage: any, outcome: string) {
  const p = Number(usage?.prompt_tokens || 0), c = Number(usage?.completion_tokens || 0), t = Number(usage?.total_tokens || p + c);
  if (ctx.turn) ctx.turn.tokens += t;
  try {
    await getDb().insert(aiUsage).values({ id: newId("aiu"), userId: ctx.userId, threadId: ctx.threadId ?? null, purpose: ctx.purpose, model, promptTokens: p, completionTokens: c, totalTokens: t, outcome });
  } catch (e: any) { logger.warn({ err: e?.message }, "ai usage ledger write failed"); } // ledger must never break a reply
}

const aborted = (e: any) => e?.name === "AbortError" || e?.name === "APIUserAbortError";
// Fallback only for provider-side failures; bad requests/auth are our problem and would fail the same way.
const fallbackWorthy = (e: any) => !aborted(e) && (e?.status === undefined || e?.status === 408 || e?.status === 409 || e?.status === 429 || e?.status >= 500);

const TAX_IDS = /\b(?:(?<GSTIN>\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d])|(?<PAN>[A-Z]{5}\d{4}[A-Z])|(?<AADHAAR>[2-9]\d{3} \d{4} \d{4}))\b/gi;
const mapText = (v: any, fn: (s: string) => string): any => typeof v === "string" ? (v.startsWith("data:") ? v : fn(v)) // attached images stay as they are
  : Array.isArray(v) ? v.map((x) => mapText(x, fn)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapText(x, fn)])) : v;
/** Tax IDs and client names are replaced before a prompt leaves the server and put back in the answer. */
export function maskIds(messages: any, hide: AiCallContext["hide"] = []) {
  const real = new Map<string, string>(), tag = new Map<string, string>();
  const swap = (kind: string, value: string) => {
    if (!tag.has(value)) { const t = `[${kind}-${tag.size + 1}]`; tag.set(value, t); real.set(t, value); }
    return tag.get(value)!;
  };
  // JSON.stringify form: names sit inside JSON facts, where quotes are escaped.
  const names = hide.map((n) => n?.trim() ?? "").filter((n) => n.length > 2).flatMap((n) => [n, JSON.stringify(n).slice(1, -1)]).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const nameRe = names.length ? new RegExp(names.join("|"), "gi") : null;
  return {
    messages: mapText(messages, (s) => (nameRe ? s.replace(nameRe, (n) => swap("CLIENT", n)) : s).replace(TAX_IDS, (...a) => swap(Object.entries(a.at(-1) as Record<string, string>).find(([, v]) => v)![0], a[0]))),
    restore: (v: any) => mapText(v, (s) => s.replace(/\[(?:CLIENT|GSTIN|PAN|AADHAAR)-\d+\]/g, (t) => real.get(t) ?? t)),
  };
}

export async function aiComplete(params: Record<string, any>, ctx: AiCallContext): Promise<OpenAI.Chat.Completions.ChatCompletion & { modelUsed: string }> {
  await assertAiBudget(ctx);
  const main = params.model || aiConfig.model;
  const fb = aiLimits.fallbackModel;
  // A separate fallback provider is worth trying even with the same model name.
  const steps: { client: OpenAI; model: string }[] = [{ client: aiClient(), model: main },
    ...(fb && (fb !== main || aiLimits.fallbackApiKey) ? [{ client: fallbackClient(), model: fb }] : [])];
  const safe = maskIds(params.messages, ctx.hide);
  let lastErr: any;
  for (const [i, { client, model }] of steps.entries()) {
    try {
      const out: any = await client.chat.completions.create({ ...params, messages: safe.messages, model, stream: false } as any, { signal: ctx.signal, ...(ctx.timeoutMs ? { timeout: ctx.timeoutMs } : {}), ...(ctx.maxRetries !== undefined ? { maxRetries: ctx.maxRetries } : {}) });
      await record(ctx, model, out?.usage, i === 0 ? "ok" : "fallback");
      return Object.assign(out, { choices: safe.restore(out.choices), modelUsed: model });
    } catch (e: any) {
      lastErr = e;
      if (!fallbackWorthy(e)) throw e;
      await record(ctx, model, null, "error");
      logger.warn({ model, status: e?.status, err: e?.message }, "ai call failed; trying fallback if configured");
    }
  }
  throw new AppError({ code: "ai_unavailable", message: `AI provider unavailable: ${lastErr?.message || "unknown error"}`, status: 503, retryable: true });
}
