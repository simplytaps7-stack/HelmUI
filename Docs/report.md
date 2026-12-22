# Report — Tax Notice Response Workspace

**Date:** 2026-12-22
**Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace` (all work pushed)
**Companion docs:** `Docs/status.md` (current state), `Docs/test.md` TN-00..TN-23 (test evidence), `Docs/book-api.md` (API contract), `Docs/Tax_notice/setup.md` (gaps G1-G6).

## 1. Goal

Replace the real-estate web app with a premium tool for tax consultants. A government tax notice comes in; the AI drafts a reply from the rules of the notice's section; the draft is checked against those rules; the CA approves it, or gives the AI a task in the case chat and the draft is rebuilt and comes back for approval. After three rounds without approval the case is flagged for the CA to finish by hand.

## 2. Result in one paragraph

The full notice lifecycle (master workflow WU-01..WU-16, phases TN-0..TN-6) is built, tested and pushed, plus an "Ask AI" chat assistant on every case and firm roles for CAs and associates. All six platform gaps found at the start (G1-G6) are closed. Every automated suite passed on the last run, and the system was run by hand against a real AI model (Kilo gateway): the assistant used its tools correctly and the AI-written reply passed every rule and validation check. Overall about **99%** of the goal is done; all 12 safety rules are enforced (the last one completed 2026-12-22); what remains is the user's physical sign-off and quality limits of the free AI model.

## 3. What was delivered, by phase

| Phase | Work units | Delivered |
|---|---|---|
| TN-0 | Storage | Cases saved to the account (not the browser), owner/firm scoped; memory recall in chat (G1); tax data kept through the 7-day purge (G2) and through workspace reset (G3) |
| TN-1 | WU-01..03 | Upload or paste a notice → fields, classification and questions read with page/line; CA must confirm identity, authenticity and dates before saving |
| TN-2 | WU-04..06 | Per-issue document list; search and verify the firm's files (six verification states, duplicates, wrong client/year); expiring client upload link without login (G6) |
| TN-3 | WU-07..09 | Findings per issue with CA questions; reconciliation worksheet; legal list that stays Unverified until a CA verifies it on an official government site (G5) |
| TN-4 | WU-10..13 | Strategy checkpoint before drafting; server-side draft (AI, else rule template); annexure index; validation report on every edit |
| TN-5 | WU-14..15 | Approve & lock / Return to Helm loop with case chat and version history; 3-round flag; submission only for the approved, unchanged version with an acknowledgement number; firm roles (G4) |
| TN-6 | WU-16 | Hearings, demands, relief, appeal, closure; linked follow-up notices |
| Extra | Assistant | "Ask AI" dock on every case: runs evidence, investigation and drafting on request; never takes CA decisions |
| Extra | Real AI | Background drafting for slow models; fixes for false validation failures found with the real model |

## 4. Key decisions

- **The server is the authority.** Drafting, rule checks and validation moved from the browser to the API, so a reply cannot be approved on the strength of a check the browser ran.
- **CA decisions are never automated.** Approve, return, legal verification, strategy validation and submission are CA-only buttons; associates and the AI assistant cannot do them.
- **Facts only.** The letter uses case records only; missing documents are written as "to be furnished"; unverified law never enters the reply; unknown amounts or annexures block approval.
- **Helm never files.** The person submits on the portal and records the acknowledgement.
- **Small, tested pushes.** Each piece was pushed once its tests passed (as requested by the user).

## 5. Quality evidence

- **Automated:** 4 logic self-checks (54 assertions), 7 API smoke suites (157 checks), 5 browser suites (65 checks) — all green on the last run; api + web typecheck and build pass. Details per suite in `Docs/status.md` §4.
- **Real AI run (by hand, Kilo gateway, free model):**
  - Assistant: found and verified evidence, ran the investigation, listed what was missing and named the real buttons to use.
  - Draft: request answered in 20 s, letter finished in the background in about 4 minutes; attempts 1-2 paraphrased one question and were rebuilt; attempt 3 passed every rule and validation check.

## 6. Problems found and fixed along the way

| Problem | Fix |
|---|---|
| Free model takes minutes per letter — browser/nginx would time out | Drafts and returns run in the background; case locked; page refreshes itself |
| Reasoning model used its token budget thinking and returned no letter | Larger token budget; empty answers logged and handled |
| Node did not use the cloud proxy | Documented `NODE_USE_ENV_PROXY=1` |
| Assistant invented a button and called a verified document missing | Assistant given the real list of tabs/buttons and each document's true state |
| False failures: "Assessment Year" written out, curly quotes, "Answers 1" read as Rs 1 | Validation made tolerant to these; real gaps still blocked |
| A missing document could be cited as "Annexure B (…)" | Now blocked |
| Safety rule "financial mismatch → investigation task" was not enforced | Unmatched reconciliation difference now blocks approval until the CA explains it; Reconciliation tab marks the field; assistant points to it |
| Earlier: wrong toast on failed save, expired memory not purged, line numbers off by 3, phone layout cut off, upload size limits | Fixed in TN-0..TN-2 (see `Docs/test.md`) |

## 7. Open items and risks

| Item | Impact | Suggested next step |
|---|---|---|
| Physical UI sign-off | Not yet confirmed by a person | User clicks through the case journey and records it in `Docs/approve.md` |
| Free AI model is slow and sometimes fails checks | Waits of minutes; Helm falls back to the template | Use a faster/paid model for production |
| Legal library covers 5 sections, no case law | CA adds citations by hand for other sections | Extend the library section by section |
| Background jobs tracked in memory | A restart leaves a case "Drafting"; CA drafts again | Move to the existing worker queue if needed |
| nginx 15 MB upload limit untested | Large client uploads may fail behind nginx | Test in Docker |
| Live keys in the shared `.env` | User chose to keep them; not in the repo | Rotate before production |

## 8. Conclusion

The tax notice workspace now covers the whole journey from a received notice to a submitted, approved reply and its follow-up, with the CA in control of every decision and the AI doing the preparation. It works with a real AI model. Before production: obtain the user's sign-off and choose a faster AI model.
