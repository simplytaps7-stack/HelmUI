# Tax Notice Workspace — Index

## Source of truth (this folder)
- `tax_notice_response_reply.md` — master implementation workflow (WU-01..WU-16). Execution order and rules for notice intake -> response -> CA approval -> submission -> follow-up.
- `helm_premium_landing_page.html` — landing UI reference (tax clarity / professional confidence; notice understanding, evidence-led investigation, legal research, reconciliation, structured drafting, CA review).
- `helm_premium_notice_workspace.html` — notice workspace UI reference (Notice register, case workbench tabs, review/approval, deadlines/activity).
- `setup.md` — platform verification (what already works, setup needed, gaps G1-G6, reuse map, start order).
- `tax_notice_planning.md` — workspace scope, data/UX mapping, and phased delivery plan aligned to WU-01..WU-16.

## Current code baseline (already in repo)
- Web prototype: `apps/web/src/tax/Landing.tsx`, `Workspace.tsx`, `rules.ts`, `seed.ts`, `tax-landing.css`, `tax-workspace.css`, `rules.selfcheck.ts`.
- Assets: `apps/web/public/tax/*`.
- E2E harness: `apps/web/e2e/google-login/*`.

## Delivery rule
- Implement in WU order from `tax_notice_response_reply.md`.
- First complete slice: WU-01..WU-13 on one realistic Section 142(1) notice, then WU-14/WU-15, then reuse lifecycle for GST/other categories (WU-16).
- No external side effects claimed without execution evidence. CA approval required before submission; approved draft changes invalidate approval.
