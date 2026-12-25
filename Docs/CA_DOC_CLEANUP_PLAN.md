# CA Docs Source Set and Doc Cleanup Plan

## Canonical CA source (active)
- Docs/ca-tax/ADDITIONAL_WORKFLOW_URGENT_NOTICE.md — urgent 19-item scrutiny/ITR notice requirement pack template (integrated).
- `Docs/ca-tax/end_to_end.md` — full user-provided CA end-to-end workflow/spec (canonical for frontend implementation).
- `Docs/ca-tax/CA_PRODUCT_SPEC.md` — condensed implementation summary.
- `Docs/ca-tax/NOTICE_CASE_WORKFLOW.md` — state machine/gates.
- `Docs/CA_FRONTEND_REPLACEMENT_PLAN.md` — frontend replacement execution plan.
- `Docs/CA_UI_TO_BACKEND_MAPPING.md` — UI -> existing backend mapping.
- `Docs/app.md` — active product direction entrypoint.
- `Docs/ca-tax/CA_IMPLEMENTATION_STEPS.md` — ordered implementation steps (backend + frontend), tests and gates.

## Docs to keep (backend/harness truth)
- `Docs/Plan_Backend.md` (read-only by rule).
- `Docs/book-api.md` (API evidence; keep history).
- `Docs/approve.md` (physical sign-off evidence; keep history).
- `Docs/test.md` (test evidence; keep history).
- `Docs/steps.md` (implementation details; add CA frontend section additively).
- `Docs/implement.md` (rules/status memory; locked by rule, needs explicit user instruction before edit).
- `Docs/workflow_correctoin.md`, `workflow_step0_baseline_audit.md`, `workflow_step1_reliability_report.md`, `workflow_step2_runtime_design.md`, `workflwo_creat.md` (workflow engine truth).
- `Docs/document_intelligence_b1_b2_plan.md`, `Docs/working_api.md` (backend capability refs).
- `Docs/doces-apis-.md` (connector reference; reframe later).

## Docs to replace/reframe for CA frontend
- `Docs/app.md` -> CA UI-to-backend mapping (done).
- `Docs/status.md` -> CA frontend replacement status board (done).
- `Docs/future_plan.md` -> CA roadmap (done).
- Add CA screen map + data-model mapping docs under `Docs/ca-tax/` during implementation.

## Removed
- Entire `Docs/real estate/` directory removed (RE planning, lead agent/broker docs, workflows, pitch decks/videos/screenshots/mockups, HTML refs).

## Rule boundary
- Preserved backend evidence/history docs.
- `Docs/implement.md` and `Docs/Plan_Backend.md` were not modified because locked/read-only by project rules.

