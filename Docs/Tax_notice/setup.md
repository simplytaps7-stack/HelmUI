# Tax Notice Workspace — Platform Setup & Verification

**Checked:** 2026-12-21 · **Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace` (commit `6a05d4f`)
**How:** full stack started locally (Postgres 16, API + inline worker, web on Vite), signed in with a dev session, each feature called through the real API. No AI key, no external services. Test data removed afterwards.

## 1. What exists and was verified

| Feature | Result | Evidence | Tax use (WU) |
|---|---|---|---|
| API, database, worker | ✅ Works | `/health` ok, migrations applied, inline worker on | All |
| Login (Google + dev session) | ✅ Works | Dev session login; Google flow 17/17 (TAX-W1-03) | All |
| Agent identity | ✅ Works | Renamed to "Helm Tax", tone concise — saved | Case chat persona |
| Tool registry | ✅ Works | 91 tools; approval-gated: `send_email`, `propose_event` | Tax tools plug in here |
| Memory — `remember` | ✅ Saves | Tool call + chat command "remember: deadline_buffer = 3 days" both saved | CA preferences |
| Memory — candidates | ✅ Works | Candidate saved with provenance/confidence; "my password is …" refused (`secret_rejected`) | Firm facts |
| Memory — recall | ✅ Wired (TN-0) | Up to 20 newest memories go into the chat prompt as data; sensitive/forgotten/expired left out (`test_tax_memory_recall.py` 12/12) | G1 closed |
| Chat (threads, runs) | ⚠️ No AI | Works and persists; without an AI key replies are scripted | Case chat (WU-14 loop) |
| Agent runs (autonomous) | ✅ Works | "List my tasks" → 1 cycle, `list_tasks`, completed (keyword fallback without AI) | AI does the CA's task |
| File upload + text extraction | ✅ Works | Sample 142(1) notice → background job → markdown, 1 page | WU-01, WU-05 |
| Evidence search | ✅ Works | "bank deposits" found the notice with source ref + hash | WU-05, WU-07 |
| Document type detection | ❌ Off | `model_unavailable` — local embedding model (all-MiniLM-L6-v2) not installed | WU-04/05 |
| Scanned PDF OCR | ⚪ Not tested | Needs PaddleOCR-VL service (`PADDLEOCR_VL_*`), off by default | WU-01 scans |
| Workflow with approval pause | ✅ Works | 3-step playbook → paused at "CA approves reply" (`workflow.approval` action) → approved → resumed → 3/3 succeeded | WU-14 CA gate |
| Procedure skills | ✅ Works | "Reply to 142(1) notice" created; dry-run test → `tested` | Per-section procedure |
| Harness 2 (self-improvement) | ✅ Ready | Lessons endpoint: 7 fix strategies, 0 lessons yet | Improve procedures |
| Safety Sentinel (skills) | ✅ Works | Bundled `helm-safe-demo` scanned → approved | Tax skill packs |
| Workspace reset | ✅ Works | Preview lists reset/kept; reset without typing RESET refused | Needs tax wording (G3) |
| Data retention | ⚠️ Active | Purge ran at startup, `retentionDays: 7` | **Risk** (G2) |

Also present (code-read, not run here): AI fallback provider + token caps + usage ledger; Gmail/Google Calendar via Composio; Telegram, WhatsApp, Twilio; voice notes (Groq Whisper) and LiveKit voice agent; web push + installable app; desktop (Tauri) and mobile (Capacitor) apps; browser worker and KDE desktop control; CSRF, rate limits, SSRF guard, prompt-injection labelling; run/tool/model/safety logs.

## 2. Setup needed (configuration, no code)

| Need | Setting | Without it |
|---|---|---|
| AI for chat, extraction, drafting | `LLM_API_KEY` / `OPENAI_API_KEY` (+ optional `LLM_FALLBACK_*`) | Scripted replies; rule template drafts |
| Document type detection | Local embedding model all-MiniLM-L6-v2 available to the API | Every document "unknown" |
| Scanned PDFs | `PADDLEOCR_VL_ENABLED=true`, `PADDLEOCR_VL_URL`, `PADDLEOCR_VL_SERVICE_TOKEN` | Only digital PDFs/text are read |
| Google login | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URL` | Dev session only |
| Deadline alerts on phone (optional) | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | No push |
| Client document requests by email (optional) | `COMPOSIO_*` (Gmail) | No email requests |

## 3. Gaps to fix in code (added to `Docs/steps.md` TN-0 and `Docs/test.md`)

| ID | Gap | Why it matters for tax | Phase |
|---|---|---|---|
| G1 | ✅ Closed 2026-12-21 — saved memory reaches the chat | CA preferences/firm facts are used | TN-0 |
| G2 | ◐ Partly closed 2026-12-21 — tax cases, timelines, approvals and memory are kept; the tax case chat (TN-4/5) still needs exempting when built | Tax cases, CA approvals and history must be kept for years | TN-0 → TN-4/5 |
| G3 | ✅ Closed 2026-12-21 — reset preview lists tax cases as kept (with count); full reset leaves them untouched | A reset must never touch tax cases | TN-0 |
| G4 | ✅ Closed 2026-12-21 — firm owner adds CAs / associates by email (Team & roles); associates cannot approve, return, verify law, validate strategy or submit | Who may draft vs approve | TN-5 |
| G5 | ✅ Closed 2026-12-21 — citations stay Unverified until a CA verifies them on an https .gov.in / .nic.in source; only verified law enters the reply | WU-09 rule: unverified law never shown as verified | TN-3 |
| G6 | ✅ Closed 2026-12-21 — clients upload through an expiring, revocable link (no login) | Clients must send missing documents (WU-05) | TN-2 |

## 4. Reuse map (no rebuild)

| Tax need | Reuse |
|---|---|
| CA approval gate (WU-14) | Playbook `approval` step → `workflow.approval` action → approve/deny → run resumes |
| AI does the CA's task | Case chat (threads + chat runs) + agent runs with tax tools |
| Notice/evidence reading | `/v1/files` upload, document processing, `search_document_evidence` |
| Per-section procedure | Procedure skills (+ Harness 2 to improve them) |
| Audit/timeline | Activity entries, tool/model/run logs |

## 5. Start order
TN-0 (storage + API + G1/G2/G3) → TN-1 intake → TN-2 evidence (+G6) → TN-3 analysis (+G5) → TN-4 draft/validate → TN-5 approve/submit (+G4) → TN-6 follow-up.
