import pino from "pino";
import { createRequire } from "node:module";
import { env } from "../config/env.js";

const require = createRequire(import.meta.url);
const hasPinoPretty = (() => {
  try {
    require.resolve("pino-pretty");
    return true;
  } catch {
    return false;
  }
})();

const redact = {
  paths: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
    "*.OPENAI_API_KEY",
    "*.LLM_API_KEY",
    "*.SESSION_SECRET",
    "*.GOOGLE_CLIENT_SECRET",
    "*.COMPOSIO_API_KEY",
    "*.password",
    "*.token",
    "*.secret",
    "*.apiKey",
    "*.refreshToken",
    "*.accessToken",
  ],
  censor: "[REDACTED]",
};

export const logger = pino({
  level: env.NODE_ENV === "production" ? "info" : "debug",
  redact,
  transport:
    env.NODE_ENV === "production" || !hasPinoPretty
      ? undefined
      : {
          target: "pino-pretty",
          options: { colorize: true, translateTime: "SYS:standard" },
        },
});
