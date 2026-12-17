// S1 computer safety self-check. Run from apps/api:  npx tsx ../../payload_api/computer_s1/check_computer_s1.mts
// Starts the real browser worker (Playwright) and a fake KDE control API; needs no database or LLM.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const KDE_PORT = 18081, PAGE_PORT = 18082, WORKER_PORT = 18790, TOKEN = "s1-test-token-0123456789abcdef0123456789";
process.env.KDE_CONTROL_URL = `http://127.0.0.1:${KDE_PORT}`;
process.env.KDE_CONTROL_TOKEN = TOKEN;
process.env.BROWSER_WORKER_URL = `http://127.0.0.1:${WORKER_PORT}`;
process.env.WORKER_TOKEN = TOKEN;
process.env.DATABASE_URL ??= "postgres://unused@127.0.0.1:1/unused";

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, extra = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); };

// Fake KDE control API: active window name is switchable; records what it was asked to do.
let activeWindow = "Firefox", windowFails = false; const kdeCalls: string[] = [];
const kde = createServer((req, res) => {
  kdeCalls.push(`${req.method} ${req.url}`);
  res.setHeader("content-type", "application/json");
  if (req.url === "/window/active") { if (windowFails) { res.statusCode = 500; return res.end("{}"); } return res.end(JSON.stringify({ id: "1", name: activeWindow })); }
  res.end(JSON.stringify({ status: "ok" }));
}).listen(KDE_PORT);

// Test page: "Next" at (60,40), "Submit return" at (60,120), and a form whose submit button says "Pay now".
const page = createServer((req, res) => {
  res.setHeader("content-type", "text/html");
  if (req.url === "/hostile") return res.end(`<html><body><button style="position:absolute;left:20px;top:20px;width:120px;height:40px">Next</button><script>document.elementFromPoint = () => { throw new Error("no"); };</script></body></html>`);
  res.end(`<html><body style="margin:0">
    <button style="position:absolute;left:20px;top:20px;width:120px;height:40px">Next</button>
    <button style="position:absolute;left:20px;top:100px;width:120px;height:40px">Submit return</button>
    <form style="position:absolute;left:20px;top:200px" onsubmit="return false"><input id="amt" value="10"><button>Pay now</button></form>
  </body></html>`);
}).listen(PAGE_PORT);

// A stale worker on the port would answer with old code: refuse to run.
if (await fetch(`http://127.0.0.1:${WORKER_PORT}/health`).then(() => true, () => false)) { console.log(`FAIL  port ${WORKER_PORT} already in use`); process.exit(1); }
const workerDir = path.resolve(import.meta.dirname, "../../apps/browser-worker");
const worker = spawn("npx", ["tsx", "src/index.ts"], { cwd: workerDir, env: { ...process.env, PORT: String(WORKER_PORT), WORKER_TOKEN: TOKEN, CHROMIUM_PATH: process.env.CHROMIUM_PATH ?? "/opt/pw-browsers/chromium", DATA_DIR: mkdtempSync(path.join(tmpdir(), "s1w-")) }, stdio: "ignore", detached: true });
const W = (p: string, body?: unknown) => fetch(`http://127.0.0.1:${WORKER_PORT}${p}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) as any }));

try {
  const { RISKY_LABEL, terminalWindow, computerRunLimiter, agentDesktopClicks, agentDesktopTypes } = await import("../../apps/api/src/lib/computer-guard.js");
  const { isDestructiveStep } = await import("../../apps/api/src/lib/workflow-runs.js");
  const { executeApprovedAction } = await import("../../apps/api/src/lib/executors.js");

  // 1. Labels
  for (const l of ["Submit", "Pay now", "File Return", "Confirm transfer", "Delete", "Sign out", "e-Verify"]) check(`risky label: ${l}`, RISKY_LABEL.test(l));
  for (const l of ["Next", "Download statement", "Open", "Search", "Submitted list?"]) check(`not risky: ${l}`, !RISKY_LABEL.test(l));

  // 2. Browser worker: real page, real clicks
  for (let i = 0; i < 60; i++) { try { if ((await W("/health")).status === 200) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  const s = await W("/sessions", { id: "brs_s1test01", url: `http://127.0.0.1:${PAGE_PORT}/` });
  check("worker session created", s.status === 201, String(s.status));
  const next = await W("/sessions/brs_s1test01/input", { type: "click", x: 60, y: 40 });
  check("browser click 'Next' runs", next.status === 200, String(next.status));
  const sub = await W("/sessions/brs_s1test01/input", { type: "click", x: 60, y: 120 });
  check("browser click 'Submit return' needs approval (409)", sub.status === 409 && sub.body?.error?.code === "needs_approval" && /Submit return/.test(sub.body?.error?.label), JSON.stringify(sub.body).slice(0, 120));
  const subOk = await W("/sessions/brs_s1test01/input", { type: "click", x: 60, y: 120, confirmed: true });
  check("approved click (confirmed) runs", subOk.status === 200, String(subOk.status));
  await W("/sessions/brs_s1test01/input", { type: "click", x: 40, y: 210 }); // focus the amount field
  const enter = await W("/sessions/brs_s1test01/input", { type: "key", key: "Enter" });
  check("Enter in a form whose button says 'Pay now' needs approval", enter.status === 409 && /Pay now/.test(enter.body?.error?.label || ""), JSON.stringify(enter.body).slice(0, 120));

  await W("/sessions/brs_s1test01/navigate", { url: `http://127.0.0.1:${PAGE_PORT}/hostile` });
  const hostile = await W("/sessions/brs_s1test01/input", { type: "click", x: 60, y: 40 });
  check("page that breaks the label lookup still needs approval (fails closed)", hostile.status === 409, JSON.stringify(hostile.body).slice(0, 120));

  // 3. Terminal guard (fake KDE)
  activeWindow = "Firefox"; check("typing allowed in Firefox", (await terminalWindow()) === null);
  activeWindow = "~ : bash — Konsole"; check("typing refused in Konsole", !!(await terminalWindow()));
  windowFails = true; check("fails closed when the window can't be read", !!(await terminalWindow())); windowFails = false;
  check("agent-desktop click verbs", agentDesktopClicks(["click", "@e5"]) && !agentDesktopClicks(["snapshot"]));
  check("agent-desktop type verbs", agentDesktopTypes(["type", "@e3", "ls"]) && agentDesktopTypes(["fill", "@e3", "x"]));

  // 4. Run limits
  let lim = computerRunLimiter(40);
  let stopped = ""; for (let i = 0; i < 41 && !stopped; i++) stopped = lim("browser_action", { type: "click", x: i, y: 1 }) || "";
  check("41st computer action is stopped", /40 computer actions/.test(stopped));
  lim = computerRunLimiter(); const same = { type: "click", x: 1, y: 1 };
  check("same action 3x in a row is stopped", !lim("desktop_action", same) && !lim("desktop_action", same) && /repeated/.test(lim("desktop_action", same) || ""));
  lim = computerRunLimiter(); const sc = { type: "scroll", deltaY: 300 };
  check("scrolling repeatedly is allowed", [1, 2, 3, 4].every(() => !lim("browser_action", sc)));
  check("non-computer tools are not counted", !computerRunLimiter(0)("list_findings", {}));
  lim = computerRunLimiter(40, -1); check("time limit stops computer work", /minutes/.test(lim("browser_action", { type: "read" }) || ""));

  // 5. Playbook steps
  check("playbook click on 'Submit' needs approval", isDestructiveStep("browser", { action: "click", label: "Submit" }));
  check("playbook desktop click on 'Pay' needs approval", isDestructiveStep("desktop", { action: "click", target: "Pay" }));
  check("playbook click on 'Next' does not", !isDestructiveStep("browser", { action: "click", label: "Next" }));
  check("playbook bash still needs approval", isDestructiveStep("desktop", { action: "bash" }));

  // 6. Executor runs exactly the approved click
  kdeCalls.length = 0;
  const done = await executeApprovedAction({ id: "action_s1", kind: "computer.click", data: { mode: "desktop", sessionId: "x", label: "Submit", input: { x: 5, y: 6 } } } as any, "usr_s1");
  check("approved desktop click executes once", done.status === "succeeded" && kdeCalls.filter((c) => c === "POST /click").length === 1, `${done.status} ${kdeCalls.join(",")}`);
  const doneB = await executeApprovedAction({ id: "action_s1b", kind: "computer.click", data: { mode: "browser", sessionId: "brs_s1test01", label: "Submit return", input: { type: "click", x: 60, y: 120 } } } as any, "usr_s1");
  check("approved browser click executes", doneB.status === "succeeded", `${doneB.status} ${doneB.result}`);
} catch (e) {
  fail++; console.log("FAIL  crashed:", e);
} finally {
  try { process.kill(-worker.pid!, "SIGKILL"); } catch {} kde.close(); page.close();
  console.log(`SUMMARY  ${pass}/${pass + fail} PASS`);
  process.exit(fail ? 1 : 0);
}
