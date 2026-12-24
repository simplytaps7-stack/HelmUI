// M33 live voice agent worker: joins LiveKit rooms dispatched by POST /v1/re/settings/live-session and talks with the caller in real time.
// Run: `pnpm exec tsx src/live-agent.ts dev` (local) or `start` (production). Hears with STT_* (Groq Whisper), thinks with the main LLM then
// the fallback LLM, speaks with LIVE_TTS_MODEL on the STT provider (Groq Orpheus). Interruptions, call length and persona come from lead settings.
import "dotenv/config";
import { fileURLToPath } from "node:url";
import { type JobContext, type JobProcess, ServerOptions, cli, defineAgent, llm, voice } from "@livekit/agents";
import * as openai from "@livekit/agents-plugin-openai";
import * as silero from "@livekit/agents-plugin-silero";
import { z } from "zod";
import { aiConfig, aiLimits, env } from "./config/env.js";
import { getLeadSettings, DEFAULT_LIVE_AGENT } from "./routes/re-leads.js";
import { listProjectsForCall, usesLeads, volContext } from "./lib/volunteer-agent.js";
import { LIVE_AGENT_NAME, liveFindListings, liveHandoff, liveSaveTranscript } from "./lib/re-live.js";

const STYLE = { warm: "Sound like a friendly, upbeat person: short sentences, natural fillers are fine, never robotic.", formal: "Be polite and professional, like a senior consultant.", brief: "Keep every answer to one or two short sentences." };

// Groq's speech endpoint only returns WAV; the OpenAI TTS plugin expects raw 16-bit PCM, so request WAV and hand back the data chunk.
export function wavToPcm(buf: ArrayBuffer): ArrayBuffer {
  const v = new DataView(buf); let o = 12;
  while (o + 8 <= v.byteLength) { const id = String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)); const n = v.getUint32(o + 4, true);
    if (id === "data") return buf.slice(o + 8, Math.min(o + 8 + n, v.byteLength)); o += 8 + n + (n % 2); }
  return buf; // not a WAV: assume raw PCM already
}
const wavClient = (baseURL: string, apiKey: string) => ({ baseURL, audio: { speech: { create: async (b: any, o?: { signal?: AbortSignal }) => {
  const r = await fetch(`${baseURL.replace(/\/$/, "")}/audio/speech`, { method: "POST", signal: o?.signal, headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: b.model, voice: b.voice, input: b.input, response_format: "wav" }) });
  if (!r.ok) throw new Error(`TTS ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const pcm = wavToPcm(await r.arrayBuffer()); return { arrayBuffer: async () => pcm };
} } } });

export default defineAgent({
  prewarm: async (proc: JobProcess) => { proc.userData.vad = await silero.VAD.load(); },
  entry: async (ctx: JobContext) => {
    const meta = JSON.parse(ctx.job.metadata || "{}") as { ownerId?: string; leadId?: string | null };
    if (!meta.ownerId) return ctx.shutdown("missing owner");
    const ownerId = meta.ownerId, leadId = meta.leadId ?? null;
    const cfg = { ...DEFAULT_LIVE_AGENT, ...(await getLeadSettings(ownerId)).liveAgent };
    const lines: { role: string; text: string }[] = [];

    const vol = leadId || (await usesLeads(ownerId)) ? null : await volContext(ownerId);
    const style = [STYLE[cfg.style], cfg.language === "ar" ? "Reply in Gulf Arabic." : "Reply in English unless the caller speaks another language."];
    const request_human = llm.tool({ description: "Hand the caller to a human colleague who will call back.", parameters: z.object({ reason: z.string() }),
      execute: async ({ reason }) => { await liveHandoff(ownerId, leadId, reason); return `Done. Tell the caller: ${cfg.handoffMessage}`; } });
    const agent = vol?.staff ? new voice.Agent({
      instructions: [`You are ${cfg.name}, an AI assistant for the volunteer organisation ${vol.org.name}, speaking on a live voice call.`, ...style,
        "Answer questions about its open volunteer projects. ALWAYS call list_projects first; never invent projects, dates or places. To take part, callers register on the website.",
        "Speak dates and numbers naturally. No lists, markdown or emojis. For an injury or danger, tell the caller to contact the local emergency number first, then call request_human.",
        "If the caller asks for a person, is upset, or asks something you cannot answer, call request_human.",
        "If asked, say plainly that you are an AI assistant."].join("\n"),
      tools: {
        list_projects: llm.tool({ description: "The organisation's published volunteer projects.", parameters: z.object({}), execute: async () => { const rows = await listProjectsForCall(vol.org.id); return rows.length ? rows : "No open projects right now."; } }),
        request_human,
      },
    }) : new voice.Agent({
      instructions: [`You are ${cfg.name}, an AI property assistant for a Dubai real-estate brokerage, speaking on a live voice call.`,
        ...style,
        "Answer questions about buying or renting in Dubai. For available homes, ALWAYS call find_listings; never invent listings, prices or availability.",
        "Ask one question at a time: area, bedrooms, budget, timeline. Speak numbers naturally (say 'two million dirhams', not digits). No lists, markdown or emojis.",
        "If the caller asks for a person, is upset, or asks something you cannot answer (legal, mortgage approval, negotiation), call request_human.",
        "If asked, say plainly that you are an AI assistant."].join("\n"),
      tools: {
        find_listings: llm.tool({ description: "Search the brokerage's available listings.", parameters: z.object({ area: z.string().nullable().describe("Dubai area, e.g. Dubai Marina"), beds: z.number().int().nullable(), maxBudgetAed: z.number().nullable() }),
          execute: async (a) => { const rows = await liveFindListings(ownerId, a); return rows.length ? rows : "No matching available listings right now."; } }),
        request_human,
      },
    });

    const groq = (k: string | undefined, url: string | undefined) => k ? { apiKey: k, baseURL: url } : null;
    const chain = [groq(aiConfig.apiKey, aiConfig.baseURL) && new openai.LLM({ model: aiConfig.model, ...groq(aiConfig.apiKey, aiConfig.baseURL)! }),
      aiLimits.fallbackModel && aiLimits.fallbackApiKey && new openai.LLM({ model: aiLimits.fallbackModel, apiKey: aiLimits.fallbackApiKey, baseURL: aiLimits.fallbackBaseURL || aiConfig.baseURL })].filter(Boolean) as llm.LLM[];
    const sttBase = env.STT_BASE_URL;
    const session = new voice.AgentSession({
      vad: ctx.proc.userData.vad as silero.VAD,
      stt: openai.STT.withGroq({ model: env.STT_MODEL, apiKey: env.STT_API_KEY, baseURL: sttBase, language: cfg.language }), // VAD-segmented requests: the plain OpenAI STT opens a realtime socket Groq does not offer
      llm: chain.length > 1 ? new llm.FallbackAdapter({ llms: chain, attemptTimeout: 8 }) : chain[0],
      tts: new openai.TTS({ model: cfg.language === "ar" ? env.LIVE_TTS_MODEL.replace(/english$/, "arabic-saudi") : env.LIVE_TTS_MODEL, voice: cfg.voice as any, sampleRate: 24000, client: wavClient(env.LIVE_TTS_BASE_URL || sttBase, env.LIVE_TTS_API_KEY || env.STT_API_KEY!) as any }),
      turnHandling: { interruption: { enabled: cfg.interruptions } },
    });
    session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (ev) => { const m = ev.item as any; const t = m?.textContent?.trim(); if (t && (m.role === "user" || m.role === "assistant")) lines.push({ role: m.role, text: t }); });
    ctx.addShutdownCallback(async () => { await liveSaveTranscript(ownerId, leadId, ctx.room.name ?? "", lines); });

    await session.start({ agent, room: ctx.room });
    await ctx.connect();
    // AI disclosure is not optional: prepend it when the configured greeting does not say so.
    const hello = /\bAI\b|assistant/i.test(cfg.greeting) ? cfg.greeting : `Hi, I'm ${cfg.name}, an AI assistant. ${cfg.greeting}`;
    session.say(hello, { allowInterruptions: cfg.interruptions });
    const limit = setTimeout(async () => { await session.say("We're at our time limit, so I'll let you go. A colleague will follow up. Goodbye!", { allowInterruptions: false }).waitForPlayout(); ctx.shutdown("max duration"); }, cfg.maxMinutes * 60_000);
    ctx.addShutdownCallback(async () => clearTimeout(limit));
  },
});

if (process.argv[1] === fileURLToPath(import.meta.url))
  cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: LIVE_AGENT_NAME, wsURL: env.LIVEKIT_URL, apiKey: env.LIVEKIT_API_KEY, apiSecret: env.LIVEKIT_API_SECRET }));
