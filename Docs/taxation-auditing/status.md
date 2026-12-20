# Taxation & Auditing Workspace — Status

**Updated:** 2026-12-21  
**Branch:** `Domain-Plan-03-Taxation-Auditing-Workspace`  
**Scope:** Taxation & auditing domain. Planning/status only (no code implementation in this doc).  
**Rule:** Follow `Docs/implement.md` gates. No code/schema/migration/route/test/tracker updates for a step before step docs are prepared and the step is approved.

## 1. Reality snapshot

| Track | % | Implemented (real) | Planned / missing |
|---|---:|---|---|
| Shared platform base (auth/chat/actions/audit/worker/AI runtime) | 78% | Core backend/web foundation exists on platform (see `Docs/implement.md`) | Domain wiring, RBAC hardening, observability/prod readiness |
| Tax/audit workspace UI/docs base | 22% | Platform docs present; `tax_plan.md` added as canonical Tax Notice Response operational workflow (19-stage lifecycle, docs-by-stage, branches, 8 playbook templates, DoD, traceability rule) | Role-aware tax/audit UI wired to live APIs, end-to-end flows |
| Tax/audit end-to-end execution | 5% | No dedicated tax/audit execution engine implemented | Client/case slices, approvals, evidence, analytics |
| **Overall tax/audit domain goal** | **15%** | Base + planning docs | Implement domain slices with evidence/sign-off |

## 2. Implemented now (real)
- Shared platform capabilities available to reuse: auth, chat SSE/tool-calling, actions/approvals/audit, agent runtime, worker/jobs, files, mail/calendar, browser/computer sessions, notifications/activity plumbing, Hachi H1 safety, Harness 2 governed self-improvement foundation.
- Domain planning doc created: `Docs/taxation-auditing/tax_plan.md` (Tax Notice Response workflow). No domain code/schema/routes/migrations/tests implemented.

## 3. Planned to implement (execution backlog)

Derived from `Docs/taxation-auditing/tax_plan.md` (notice-response module). Order/step docs require approval before implementation.

| Priority | Planned to implement | Status | Evidence required |
|---|---|---|---|
| P0 | TAX-NR-0 Data model: client/taxpayer, notice case, notice metadata/extracted fields, issues/questions, issue-document requirements, evidence links, findings/reconciliations, legal notes, draft/versions, annexures, approvals, submissions/acknowledgements, audit refs (traceability chain per issue) | Planned | migration + API validation + tests + docs |
| P0 | TAX-NR-1 Notice intake/registration (upload PDF/scan/email attachment) + original notice stored/linked to client case | Planned | file/case IDs + UI/API evidence |
| P0 | TAX-NR-2 Notice understanding/extraction (dept/notice no/section/AY/DIN/dates/deadline/allegations/questions) + human verification state | Planned | extracted fields + verification audit |
| P0 | TAX-NR-3 Classification + question decomposition (category/provision/response type/urgency/checklist; Issue 1..N) | Planned | issue records traceable to notice |
| P0 | TAX-NR-4 Issue-wise document requirement + client document retrieval (available/missing evidence) | Planned | checklist + evidence links |
| P0 | TAX-NR-5 Missing-document collection (client request draft/send via approved channel, uploads attach to case) | Planned | approval-gated send + case attachment evidence |
| P1 | TAX-NR-6 Evidence investigation + financial reconciliation (figures/transactions/ITR-AIS-26AS-bank-ledger/invoice compare, discrepancies) | Planned | findings + working-paper records |
| P1 | TAX-NR-7 Legal research note (law/rules/circulars/judgments, source/effective date/applicability) + CA verification gate when uncertain | Planned | issue-wise legal note + verification state |
| P1 | TAX-NR-8 Response strategy + AI draft + annexure prep (point-by-point reply, evidence/legal refs, annexure index/page refs) | Planned | draft/version + annexure package |
| P1 | TAX-NR-9 Validation + CA review/approval (unanswered/unsupported/inconsistent/missing/unverified checks; mandatory approval) | Planned | validation report + approval audit |
| P1 | TAX-NR-10 Final document generation + portal submission record (DOCX/PDF/annexures, approved version preserved; submission ref/ack) | Planned | artifact IDs + submission/ack record |
| P2 | TAX-NR-11 Post-submission monitoring + case closure/reopen (subsequent notices/queries/orders/hearings/deadlines; link related notices) | Planned | timeline + closure/reopen audit |
| P2 | Playbook templates (8): 142(1), 143(1)(a), 143(2), 148A, 156, GST ASMT-10, GST DRC-01, GST ITC mismatch | Planned | runnable playbook defs + evidence |
| P2 | Role-aware workspace UI + chat `/workflow` + live stepper/audit; deadline/escalation; settings/reset/retention | Planned | UI/API wiring + role checks |
| P2 | Memory/self-improvement (governed) for tax context | Planned (platform pending/partial) | governed memory/evals + approval |

## 4. Next execution (when approved)
- Prepare step docs for **TAX-NR-0** (data model + traceability chain) aligned to `Docs/taxation-auditing/tax_plan.md`; get explicit approval before any code/schema/migration/route/test. Then TAX-NR-1 vertical slice (notice intake/registration). Track in `steps.md`/`test.md`/`book-api.md`/`approve.md` (domain-local or global as approved).
