import { Router } from "express";
import { aiChain, aiComplete } from "../lib/ai.js";
import { requireAuth } from "../middleware/auth.js";
import { z } from "zod";
import { aiConfig } from "../config/env.js";
import { validateBody } from "../middleware/errors.js";

export const chatRouter = Router();

chatRouter.get("/", (_req, res) => {
  res.json({ configured: !!aiConfig.apiKey, model: aiConfig.model, provider: aiConfig.provider, fallback: aiChain().fallback });
});

const ChatSchema = z.object({
  messages: z.array(z.any()).min(1),
  tools: z.array(z.any()).optional(),
});

// Auth required: this proxies to the paid model, so it must be attributable and capped.
chatRouter.post("/", requireAuth, validateBody(ChatSchema), async (req, res) => {
  if (!aiConfig.apiKey) {
    return res.status(503).json({
      error: {
        code: "openai_not_configured",
        message: "LLM_API_KEY/OPENAI_API_KEY is not set in apps/api/.env",
        retryable: false,
      },
    });
  }

  const { messages, tools } = req.body as z.infer<typeof ChatSchema>;
  try {
    const completion = await aiComplete({ messages, ...(Array.isArray(tools) && tools.length ? { tools, tool_choice: "auto" } : {}) }, { userId: req.user!.id, purpose: "legacy_chat" });
    res.json({ message: completion.choices[0]?.message ?? { role: "assistant", content: "" } });
  } catch (err: any) {
    if (err?.code === "budget_exceeded") return res.status(429).json({ error: { code: err.code, message: err.message, retryable: !!err.retryable } });
    const message = err instanceof Error ? err.message : "Model request failed";
    res.status(502).json({ error: { code: "upstream_model_error", message, retryable: true } });
  }
});
