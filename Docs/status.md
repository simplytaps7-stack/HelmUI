# HelmUI Status (Tax Notice Workspace)

**Updated:** 2026-12-22
**Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace` (all work below is pushed; last code commit `e6db9eb`, last docs commit before this file `4656428`)
**Sources:** `Docs/implement.md`, `Docs/test.md` (TN-00..TN-23), `Docs/book-api.md` (TN-0..TN-6 + Step Evidence), `Docs/Tax_notice/setup.md` (gaps G1-G6), `Docs/Tax_notice/tax_notice_response_reply.md` (WU-01..WU-16).
**Rule:** "Done" = implemented and verified with the tests named here. Physical UI sign-off is the user's and is **not** given yet.

## 1. Snapshot

| Track | % | State |
|---|---:|---|
| Tax notice workflow WU-01..WU-16 (TN-0..TN-6) | 100% code | Built, tested, pushed |
| Gaps G1-G6 (memory, retention, reset, firm roles, legal verification, client upload) | 100% | All closed |
| Case assistant ("Ask AI" chat dock) | 100% code | Built, tested with fake and real AI |
| Real AI (Kilo gateway, `kilo-auto/free`) | Working | Chat + drafting verified by hand; AI letter passed every check on attempt 3 |
| Safety rules (WU plan §4, TN-17) | ~90% | 11 of 12 enforced; "financial mismatch -> investigation task" not enforced (see §6) |
| Physical UI sign-off | 0% | Waiting for the user |
| **Overall tax notice goal** | **~97%** | Remaining: §6 items + user sign-off |

Platform figures from the previous status (not re-checked this round): backend platform 78%, workflow/agent substrate 72%.

## 2. End-to-end flow (as built)

1. **Register (WU-01..03)** — upload or paste the notice; Helm reads DIN, PAN/GSTIN, taxpayer, section, period, dates and the questions (with page/line, amount, period). Warnings for unknown/inferred/passed deadline. The CA must tick identity, authenticity and dates before the case is saved.
2. **Evidence (WU-04..06)** — per-issue document list; *Find & verify* searches the firm's files and marks each document Verified / Extracted-not-verified / Incomplete / Conflicting / Missing / N/A, with duplicates, wrong-client and wrong-year files reported. *Request missing documents* creates an expiring, revocable client upload link (no login; Helm never sends it).
3. **Investigation (WU-07..09)** — findings per issue (support class, supporting/contradicting records, CA questions), reconciliation worksheet (difference recomputed from the CA's figure), legal list. Citations stay **Unverified** until a CA verifies them on an https `.gov.in` / `.nic.in` source; period warnings for the Income-tax Act 2025 / GST s.74A.
4. **Strategy checkpoint (WU-10)** — no draft until a CA validates the response strategy; any change clears the validation.
5. **Draft + validation (WU-11..13)** — server drafts (AI up to 3 tries, else rule template), annexures A.. from verified files plus a reconciliation working paper, validation report (coverage, factual, evidence, legal, submission). Every edit is re-checked on the server. Slow AI drafts run in the background; the case is locked and the page refreshes itself.
6. **CA decision loop (WU-14)** — *Approve & lock* (exception needs a written reason) or *Return to Helm* (re-verify or redraft with a task). Helm replies in the case chat with what changed and what it could not resolve; versions keep every decision. Round 3 flags the case; a 4th return is refused (CA finishes by hand). Any edit after approval withdraws it.
7. **Submission (WU-15)** — checklist; only the approved, unchanged version; acknowledgement number required; the submitted text and annexure fingerprints (sha256) are kept; everything frozen afterwards. Filing on the portal is done by the person — Helm never logs in or files.
8. **Follow-up (WU-16)** — hearing / further information / demand / relief / appeal / closed, with new dates; follow-up notices linked both ways.
9. **Firm roles (G4)** — owner adds CAs and associates by email (*Team & roles*). Associates prepare cases; only owner/CA approve, return, verify law, validate strategy, submit.
10. **Ask AI assistant** — floating chat on every case: runs evidence match, investigation and drafting on request (same code as the buttons), says what is next and which button to press; never approves, verifies, validates, sends or submits. Works by keyword without an AI model.

## 3. Where it lives

- **API:** `apps/api/src/routes/tax-notices.ts` (cases, evidence, requests, investigation, legal verify, strategy, draft, approve, return, submission, follow-ups, assistant, firm), `lib/tax-intake.ts`, `lib/tax-evidence.ts`, `lib/tax-case.ts`; migrations `0036`-`0038`.
- **Web:** `apps/web/src/tax/Workspace.tsx`, `CaseWork.tsx` (panels + assistant dock + team modal), `ClientUpload.tsx` (`/r/<token>`), `rules.ts` (labels only), `tax-workspace.css`.
- **API contract:** `Docs/book-api.md`; **test evidence:** `Docs/test.md` TN-00..TN-23.

## 4. Test evidence (all green on the last run, 2026-12-21/22)

| Suite | Result |
|---|---|
| `apps/api/scripts/tax-intake-check.ts` / `tax-evidence-check.ts` / `tax-case-check.ts` / `tax-retention-check.ts` | 11/11 · 14/14 · 22/22 · 6/6 |
| `payload_api/tax/test_tax_tn0.py` / `tn1` / `tn2` / `tn3_6` | 26/26 · 15/15 · 24/24 · 56/56 |
| `test_tax_assistant.py` (no AI; `AI=1` with fake model) / `test_tax_background.py` | 11/11 (+2/2) · 7/7 |
| `test_tax_memory_recall.py` (fake model) | 12/12 |
| UI (Playwright): `ui_tn0_persistence` / `ui_tn1_intake` / `ui_tn2_evidence` / `ui_tn3_6` / `ui_assistant` | 15/15 · 15/15 · 12/12 · 16/16 · 6/6 |
| api + web typecheck and build | pass |
| Real AI (Kilo gateway), by hand | assistant uses tools and names real buttons; draft request returns in 20 s, letter finished in background (~4 min) and passed every check on attempt 3 |

## 5. How to run

- API: load env (`DATABASE_URL`, `SESSION_SECRET`, `ALLOW_DEV_SESSION=true` for tests), `pnpm db:migrate`, then `npx tsx src/index.ts` in `apps/api`. Web: `npx vite --port 5173` in `apps/web`.
- Real AI: set `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` in the server environment (never commit them). Behind an HTTPS proxy (cloud sessions) also set `NODE_USE_ENV_PROXY=1`.
- Tests: Python smokes need the API on :8787; UI tests need API + web on :5173; AI-path tests need `payload_api/tax/fake_llm.py` (see each file's header).

## 6. Open / not done

| Item | State |
|---|---|
| Physical UI sign-off (`Docs/approve.md`) | Waiting for the user |
| Safety rule "financial mismatch -> investigation task" | Not enforced: an unmatched reconciliation difference can reach approval without an explanation. A fix (blocking validation check + "what's next" hint) was started, stopped on request, **not committed**; patch kept outside the repo |
| Real AI quality | Free model is slow (minutes per draft) and its letters may fail checks; Helm then falls back to the rule template and says so |
| Legal library | Statute pointers for the 5 rule-pack sections only; no case law |
| Background jobs | Tracked in memory (one API process); a restart leaves status "Drafting" and the CA drafts again |
| nginx 15 MB upload limit | Configured, not tested (no Docker in the cloud session) |
| `huggingface.co` calls from another part of the app | Blocked in the cloud session; not part of the tax flow; not investigated |
| Secrets | The uploaded `.env` holds live keys; user chose to keep them. They are not in the repo |

## 7. Legacy
- Real-estate lead-to-deal docs/assets are legacy on this branch; see `Docs/Tax_notice/deck/ARCHIVED_RE_DECK.md` and git history. Reactivate only by explicit instruction.
