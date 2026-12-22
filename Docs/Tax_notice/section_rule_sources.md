# Tax Notice Sections & Rule Sources

Where the "section" and the section-specific response behavior come from (current code).

## 1) Notice section / fields (runtime input)
- Source: the uploaded/pasted notice text/PDF (extracted text).
- Parser: `apps/api/src/lib/tax-intake.ts` -> `extractNotice()`.
- Extracts (pattern-based, Indian IT/GST notice templates): DIN/reference, PAN, GSTIN, taxpayer name, authority, Act, **section** (`u/s` / `under section` / `section ...`), period (AY/FY), notice date, deadline (+ "within N days"), and numbered issues/questions.
- Department inferred from keywords (GST/CGST/SGST/GSTIN/DRC/ASMT vs Income-tax/ITBA/PAN/AY). Mismatches/unknowns become flags for CA confirmation.

## 2) Section category / required response (fixed map)
- Source: `apps/api/src/lib/tax-intake.ts` -> `CATEGORY`.
- Known sections mapped: Income Tax `142(1), 143(1)(a), 143(2), 148A(b), 148, 139(9)`; GST `73, 74, 61, 16`.
- Unknown section => `Other notice` / `CA to decide the response` (flagged).

## 3) Draft + rule checks (fixed rule packs, not a live law DB)
- Server source of truth: `apps/api/src/lib/tax-case.ts` (`PACKS`, `packFor`, `checkRules`, `templateDraft`, `annexures`, `reconcile`). Comment: "ported from the web rules.ts; the server is now the source of truth".
- Web label/copy copy: `apps/web/src/tax/rules.ts` (UI only; drafting/checking moved to API per its comment).
- Supported rule-pack combos (only these): `Income Tax|142(1)`, `Income Tax|143(1)(a)`, `Income Tax|148A(b)`, `GST|73`, `GST|16`.
- Each pack defines heading/authority/closing + rules (section cited, DIN, period, point-wise answers, annexures, missing-evidence flagged "to be furnished", signature, and section-specific rules e.g. 143(1)(a) agree/disagree, 148A(b) information relied upon/149, GST 73 DRC-06/hearing 75(4)/GSTR reconciliation, GST 16(2)/(4)/GSTR-2B).
- Notices outside these packs: validation reports "No rule pack for this section yet — the consultant must review the draft manually."

## 4) Legal research pointers (fixed library, CA-verified)
- Source: `apps/api/src/lib/tax-case.ts` -> `LIBRARY`, `legalResearch()`.
- Provides statute pointers for the same 5 combos (Income-tax Act, 1961 via India Code / Income Tax Dept; CGST Act/Rules via CBIC GST portal). Added as **Unverified** with period sanity notes (e.g. IT Act 2025 / GST 74A checks by year).
- Verification gate: `officialSource()` accepts only `https://*.gov.in` / `*.nic.in`; unverified citations must not be presented as verified (per WU-09/WU-13).

## 5) Evidence hints (fixed heuristics)
- Source: `apps/api/src/lib/tax-intake.ts` -> `EVIDENCE` / `requiredDocs()`.
- Maps issue text keywords to likely docs (expense ledger/invoices/payment proofs, bank statements/cash book/transaction explanations, ITR/AIS/TIS/Form 26AS, reconciliation, GSTR-2B/3B/purchase register, etc.). Only matching rows apply; CA confirms.

## Summary
- **Section value** = parsed from the actual notice.
- **How the system responds to that section** = fixed, in-repo rule packs/maps above (5 supported packs) + generic WU-01..WU-16 workflow. Not a live tax-law database; unsupported sections fall back to manual CA review.
