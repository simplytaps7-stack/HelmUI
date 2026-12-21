import { createServer } from "node:http";

// Entry point. If the API cannot start (bad .env, database down, ...), keep a tiny server on the port that
// answers every request with the reason, so the web app shows the error instead of "cannot connect".
import("./main.js").then((m) => m.main()).catch((err: any) => {
  // Never put SQL text or query params (user data) in this message: it is shown in the web app.
  const raw = String(err?.message || err || "unknown error");
  const message = /^Failed query/i.test(raw) ? `Database error: ${String(err?.cause?.message || "query failed")}` : raw;
  const hint = /ECONNREFUSED|database|postgres|DATABASE_URL/i.test(message)
    ? "The database is not reachable. Start Postgres and check DATABASE_URL, then restart the API."
    : "Check the API terminal/log for details, fix the cause and restart the API.";
  console.error("[helm-api] failed to start:", err);
  const port = Number(process.env.PORT) || 8787;
  const body = JSON.stringify({ ok: false, error: { code: "api_startup_failed", message: `The API failed to start: ${message}`, hint, retryable: true } });
  createServer((_req, res) => { res.writeHead(503, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(body); })
    .on("error", (e) => { console.error("[helm-api] could not open the error port either:", e.message); process.exit(1); })
    .listen(port, () => console.error(`[helm-api] startup failed; serving the error on http://localhost:${port} so the app can show it`));
});
