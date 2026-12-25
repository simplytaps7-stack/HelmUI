# CA Frontend Replacement Status

## Scope
Complete frontend replacement for CA Tax Notice workflow. Backend preserved (API/DB/jobs/harness/approvals/connectors/OCR/browser/desktop).

## Current state
- [x] Repo/backend/frontend architecture scanned.
- [x] RE real-estate docs removed from `Docs/real estate/`.
- [x] CA replacement plan docs created in `Docs/`.
- [x] Active `Docs/app.md` replaced with CA direction.
- [x] Urgent CA notice requirement pack integrated (`Docs/ca-tax/ADDITIONAL_WORKFLOW_URGENT_NOTICE.md`).
- [ ] `Docs/ca-tax/CA_PRODUCT_SPEC.md` normalized from provided full CA spec (next doc step).
- [ ] `implement.md` source-set/rule text migration to CA (blocked by locked-rules policy; requires explicit user instruction).
- [x] Step plan ready: `Docs/ca-tax/CA_IMPLEMENTATION_STEPS.md` (backend CA-0..CA-15, frontend F-0..F-6, MVP cut, open decisions). Domain-Plan-03 retired (no longer maintained).
- [x] Tax engine ported from Domain-Plan-03 and all tax tests pass on this branch (Docs/test.md CA-PORT-01).
- [x] New frontend: website -> sign-in (judge/user free, Google) -> premium tax dashboard with AI assistant + browser/computer (CA-FE-01). Physical sign-off pending.
- [x] Case alerts + deadline reminders, closure rules, alerts bell and feedback button on the dashboard (Docs/test.md CA-ALERT-01). Physical sign-off pending.
- [ ] Frontend code replacement (`apps/web/src`) not started.
- [ ] Build/typecheck/smoke not run (no code changes yet).

## Risks
- `Docs/implement.md` and `Docs/Plan_Backend.md` are locked/read-only by project rule text.
- Existing backend domain tables/routes include RE-specific modules; they remain backend-side until separate approved deprecation.
- P0 uses task/file/action/workflow metadata for Notice Case model; additive backend schema only if metadata proves insufficient.

## 2026-12-25
- [x] Website, sign-in and dashboard from the three mockups; tax engine; alerts; reports; client replies; calculators; guide tour (`Docs/test.md` CA-PORT-01 to CA-DESK-01).
- [ ] User sign-off, live AI wording, Google sign-in on the owner's machine, department portal checks.
