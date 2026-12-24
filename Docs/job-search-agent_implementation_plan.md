# Job Search Agent — AI Job Acquisition / Recruitment-Coordination Implementation Plan

**Branch:** `Domain-Plan-07-AI_Job_search_Apply_Agent-Workspace`  
**Status:** PLAN (docs only). No code, schema, migration, route, test, or tracker change is made by this file.  
**Gate:** Per `Docs/implement.md` rules, no implementation for a step happens before the step document is prepared and aligned to the current approved step. Evidence goes to `Docs/test.md`/`Docs/book-api.md`; sign-off to `Docs/approve.md` only on real user instruction.

---

## 1. Product concept

**Helm — Your Autonomous AI Career Representative (AI Job Acquisition Agent).**  
An AI-powered recruitment coordinator working **on behalf of the candidate**, not a conventional job-search / auto-apply tool.

**The candidate:** uploads CV, sets preferences, grants permissions, attends interviews, makes final employment decisions.  
**Helm AI Recruitment Agent:** builds candidate intelligence, finds genuine vacancies, contacts companies and HR, confirms vacancy availability, checks candidate eligibility, coordinates applications, follows up with recruiters, schedules interviews, prepares the candidate, tracks hiring decisions, manages offer communication.  
**The employer:** confirms vacancy and evaluates candidate. Helm acts as the **candidate's authorized representative**, never as the employer's hiring decision-maker.

**Candidate should:** prepare for interviews, attend them, make career decisions.  
**Helm handles:** the operational journey from CV understanding to securing an employment offer.

## **Two methods (Method A vs Method B)**

**Method A — New method: genuine job lock (agent-managed, core Helm product)**

Helm does not mass-apply. It pursues **one genuine job at a time**:
1. Discovery & verification: Helm finds a genuine vacancy and **contacts HR / company / any available people (including CEO)** to confirm the vacancy is real and open.
2. HR confirmation to proceed: once HR or the company confirms the vacancy is active and willing to consider the candidate, Helm **locks the candidate for that job**.
3. Candidate cannot quit during the lock: while locked, the candidate **cannot cancel or apply to other jobs** through Method A. The lock holds until one of:
   - Employer cancels recruitment / vacancy filled / HR rejects → lock releases.
   - HR says candidate not selected / not proceeding → lock releases.
   - Candidate **force cancels** explicitly to apply to other jobs → lock releases.
4. Interview focus: once the interview process starts, the candidate focuses on that one job until hired or until the final decision comes (selected or not). Helm prepares, schedules, follows up, coordinates every round.
5. Release after final decision: after the interview final decision arrives (hired or not selected), the lock releases; candidate is free to apply to other genuine jobs.
6. Limit removes once hired: once the candidate gets hired, the one-job limit is removed entirely.

**Motto:** Genuine job, candidate cannot quit — genuine jobs are limited and many employers don't have time to waste. Information collection around one job is genuine and time-consuming, so Helm focuses on one job at a time.

**Method B — Traditional method (apply-and-wait)**

Conventional approach still exists as a separate lower-touch track: tailor resume → discover → upload → hit apply → wait (often no response, candidate doesn't know if job is real). Job enrichment, discovery, and send-CV are part of this older method. Follow-up on traditional applications is a **premium** capability.

## **Three independent states (track separately)**
- `opportunity_status`: Is the job genuinely open?
- `qualification_status`: Does the employer consider the candidate eligible to proceed?
- `pursuit_status`: Is Helm actively representing the candidate for this opportunity (locked)?

---

## 2. Why this is different from a conventional job agent

| Traditional job agent | Helm AI Job Acquisition Agent |
|---|---|
| Finds vacancies | Finds and **verifies real vacancies** (employer-confirmed) |
| Scores job descriptions | Checks requirements against **candidate evidence** |
| Applies to many jobs | Pursues **qualified opportunities selectively** |
| Sends applications | **Builds a relationship** with the hiring organization |
| Waits for responses | **Actively follows up** with HR |
| Tracks applications | **Coordinates the recruitment process** |
| Notifies interview dates | **Arranges and confirms interviews** |
| Helps with preparation | **Continuously prepares** the candidate |
| Stops after application | **Continues until an employment outcome** |

**Two distinct conditions are never conflated:**
- **Candidate pursuit lock:** Helm has selected a vacancy as an active opportunity (internal prioritization).
- **Employer reservation:** HR explicitly agreed to hold a vacancy/interview slot. Helm never claims this unless HR confirmed it. An HR-confirmed vacancy is not an exclusive offer; the employer retains control.

---

## 3. End-to-end recruitment workflow (Phases 01–14)

**Phase 01 – Candidate onboarding and CV intelligence**
Upload: primary CV, previous CVs, education/professional certificates, project portfolio, GitHub/portfolio URLs, LinkedIn/export, employment history.  
Helm performs: CV parsing, employment extraction, skill identification, experience analysis, project analysis, education verification (where documents/authorized sources exist), achievement extraction, career-gap identification, profile enrichment, duplicate/conflict detection, candidate knowledge graph, profile verification with candidate.  
**Rule:** every qualification needs a source — distinguish self-reported vs document-supported vs independently verified.

**Phase 02 – Candidate authorization and recruitment mandate**
Candidate authorizes Helm to act on their behalf under defined conditions (share CV, contact HR, contact department heads, discuss qualifications, submit applications, follow up, schedule interviews, accept invitations within policy, share salary expectations within range).  
Candidate sets: target titles, minimum salary, preferred countries, relocation, work authorization, notice period, availability, industries, company preferences, excluded companies, working arrangements.  
**Three permission levels:**
- L1 Autonomous: discover jobs, verify vacancies, research companies, enrich profiles, prepare documents, track activity.
- L2 Pre-authorized external: contact HR, send approved CVs, submit applications, follow up, coordinate interviews within mandate.
- L3 Candidate decision required: change preferences, disclose outside mandate, negotiate outside salary policy, accept/reject offer, sign contract.

**Phase 03 – Multi-source job intelligence and discovery**
Sources: Greenhouse, Lever, Ashby, company career pages, LinkedIn (authorized/public), Indeed (permitted), Wellfound, company announcements, recruiter postings, professional networks, existing Helm connections. Build source adapters around permitted APIs/feeds/public info; do not assume automated collection/application is allowed everywhere.  
Process: read mandate → generate role variations → search sources → search companies → extract job descriptions → identify employer → normalize → dedupe → identify hiring department → find original channel → create opportunity record.  
**Differentiator:** monitor pre-board signals (company expansion, hiring campaigns, new departments, recruiter announcements, career-page changes) as hiring signals — not proof of vacancy.

**Phase 04 – Employer and vacancy verification (core differentiator)**
A job-board listing is not sufficient evidence. For each opportunity:
1. Verify employer (official website/domain, identity, career page, department).
2. Verify vacancy (exists, open, accepting, not filled, current, legitimate route).
3. Verify hiring contact (HR, talent acquisition, recruiter, hiring manager, official contact).
4. Contact organization with authorized inquiry disclosing Helm is an AI assistant acting with candidate authorization.
Outcomes: HR confirms active → proceed; career page confirms but HR unavailable → provisional; position filled → close; paused → hold; cannot confirm → unverified; no legitimate evidence → reject; suspicious → block+flag.  
Employer confirmation is a **separate verification status**, not just a numerical score.

**Phase 05 – Candidate qualification verification with HR**
Two things must be established: candidate meets documented requirements; employer/authorized representative considers candidate eligible.  
Workflow: retrieve confirmed vacancy → retrieve verified profile → extract mandatory/preferred requirements → check education/experience/skills/industry/certifications/location/work authorization → identify gaps → prepare qualification summary → contact HR with authorized profile → request eligibility confirmation → record HR response → update opportunity status.  
Statuses: `profile_match`, `eligibility_unknown`, `hr_review_requested`, `hr_qualified_to_proceed`, `hr_needs_information`, `hr_disqualified`, `employer_rejected`, `interview_invited`.  
HR authorization to proceed is **not** a job offer or guarantee of selection.

**Phase 06 – Opportunity lock and release mechanism**
Controlled pipeline, not mass application. Small configurable number of active opportunities (e.g., 1 priority interview-track + 1 secondary awaiting HR response + queued verified).  
Release conditions: HR confirms not meeting requirements; employer rejects; vacancy filled; employer cancels; candidate withdraws; candidate declines offer; opportunity inactive.  
**Three independent states:** `opportunity_status` (is job open?), `qualification_status` (does employer consider candidate eligible?), `pursuit_status` (is Helm actively representing?). Track independently.

**Phase 07 – Candidate representation and application submission**
Once HR confirms candidate can proceed: select verified vacancy → retrieve verified profile → generate role-specific CV → cover letter → project references → application answers → validate factual claims → identify submission channel (ATS/official portal/email) → submit → record submission evidence → confirm receipt → update pipeline.  
Store approved documents in a secure document vault; generate new versions per vacancy without altering originals.  
**Approval policy:** candidate may authorize Helm to prepare/submit applications when opportunity verified, criteria met, within mandate. Sensitive/new declarations outside policy → pause.

**Phase 08 – Direct HR and department communication**
Contact priority: assigned recruiter → talent acquisition → HR manager → hiring manager → department head. Avoid duplicate messages to same company.  
Workflow: identify contact → verify company affiliation → verify role relevance → prepare contextual intro → share approved CV → ask next step → record message + delivery → monitor responses → classify → prepare next communication.  
Follow-up policy: no reply → wait per contact policy; HR requests CV → share approved version; HR requests details → respond with verified info; HR requests availability → offer approved slots; HR invites interview → start scheduling; HR rejects → record + release; HR requests docs → prepare + request authorization if needed.  
Respect recipient preferences, laws, reasonable contact frequency.

**Phase 09 – Interview scheduling and Google Meet coordination**
Workflow: HR proposes → Helm detects → extract date/time/timezone → check candidate calendar → check pre-approved availability → propose alternatives if needed → respond to HR → HR confirms → Helm creates calendar event → create/record Google Meet link (from confirmed event or HR invitation — never invent) → add candidate + HR participants → send confirmation → schedule reminders → update interview dashboard.  
Use Google Calendar API + OAuth; Helm does not invent Meet links.

**Phase 10 – Candidate interview preparation**
Helm becomes personal interview coach: company business → products/services → hiring department → job description → public interviewer info → likely topics → map candidate experience → project explanations → behavioral/technical/case questions → voice-based mock interviews → evaluate answers → identify weaknesses → individual preparation plan → reminders.  
Post-interview: ask candidate how it went → capture feedback → record questions → identify weak areas → prepare next round → update interview history.

**Phase 11 – Post-interview HR follow-up**
Record completion → wait per employer timeline → check inbox → monitor HR comms → contact HR at appropriate follow-up → request update → record response → notify candidate → schedule next round or release if rejected/withdrawn.  
Use employer's stated timeline first; avoid unnecessary follow-ups.

**Phase 12 – Multiple interview rounds**
Track each round separately: HR screening → technical → department manager → product case → leadership → final HR. Helm prepares each and schedules next.

**Phase 13 – Offer and negotiation coordination**
Detect offer → retrieve document → extract compensation/title/joining/location/benefits/conditions → check against candidate preferences → identify missing/unclear → prepare negotiation suggestions → contact HR with candidate-approved position → track revised offer → notify candidate.  
**Candidate personally makes final decision; Helm must not accept/decline/sign on their behalf.**

**Phase 14 – Successful hiring and closure**
Workflow complete when candidate confirms employment outcome: verify final offer → confirm acceptance → record joining date → store employment outcome → close pursuit → archive application/communication history → update career analytics → stop follow-ups.

---

## 4. Autonomous agent operation (state-driven)

A continuous recruitment mission per candidate, persisted even when offline. State machine:
`Candidate Recruitment Mandate → Candidate Intelligence → Multi-source Job Discovery → Employer/Vacancy Verification → (genuine?) → (reject/record or proceed) → Candidate Qualification → Contact HR/Department → (employer response → clarify/qualified/more info/not qualified) → Release Opportunity / Lock Active Pursuit → Prepare CV and Application → Submit and Verify → HR Follow-up → Schedule Interview → Prepare Candidate → Attend Interview → Hiring Decision → Offer Analysis → Candidate Decision → Confirm Hiring / Rejected / Offer Accepted / Decline`

---

## 5. Core data entities (recruitment-mission model)

| Entity | Purpose |
|---|---|
| `js_candidate_profiles` | Candidate identity |
| `js_candidate_evidence` | Qualification evidence |
| `js_recruitment_mandates` | Permissions and candidate instructions |
| `js_job_sources` | Discovery sources |
| `js_opportunities` | Potential jobs |
| `js_employer_verifications` | Employer and vacancy evidence |
| `js_hr_contacts` | HR and hiring contacts |
| `js_hr_conversations` | Communication history |
| `js_qualification_assessments` | Candidate suitability |
| `js_opportunity_pursuits` | Active pursuit and lock |
| `js_application_packages` | CV and documents |
| `js_applications` | Actual submissions |
| `js_interviews` | Interview rounds |
| `js_calendar_events` | Confirmed scheduling |
| `js_followup_tasks` | Communication scheduling |
| `js_offers` | Offer information |
| `js_recruitment_events` | Complete audit trail |

---

## 6. New implementation work units (replaces prior ten)

**First release — Core recruitment engine**
- **WU-01 Candidate Intelligence:** CV upload, parsing, enrichment, evidence and verification.
- **WU-02 Recruitment Mandate:** permissions, career goals, salary, location, communication policies.
- **WU-03 Multi-source Job Intelligence:** aggregate from JustHireMe-inspired sources, ATS feeds, company pages.
- **WU-04 Employer Verification:** verify employer identity, vacancy, application channel.
- **WU-05 HR and Department Intelligence:** find/verify hiring contacts.
- **WU-06 Candidate Qualification:** compare evidence with requirements, obtain HR feedback.
- **WU-07 Opportunity Lock and Pursuit:** manage active/queued/rejected/released/completed.
- **WU-08 Application Preparation and Submission:** tailored CV/cover letter, forms, verified submission.

**Second release — Recruitment coordination**
- **WU-09 Autonomous HR Communication:** email, replies, follow-ups, conversation management.
- **WU-10 Interview Scheduling:** availability, Google Calendar, Google Meet.
- **WU-11 Interview Preparation:** company intelligence, mock interviews, voice coaching.
- **WU-12 Interview Lifecycle:** multiple rounds, feedback, next-round scheduling.

**Third release — Continuous intelligence**
- **WU-13 Offer Management:** offer extraction, negotiation, candidate decisions.
- **WU-14 Recruitment Monitoring:** continuous discovery, HR response detection, opportunity recovery.
- **WU-15 Career Intelligence:** improve search strategy using actual recruitment outcomes.

---

## 7. Backend slices (implementation order, gated)

| Slice | What it adds |
|---|---|
| **JB-1** | Candidate profile + evidence schema + CV parsing/ingestion API (`/v1/js/candidates/*`, `/v1/js/evidence/*`) |
| **JB-2** | Recruitment mandate schema + permission levels L1/L2/L3 API (`/v1/js/mandates/*`) |
| **JB-3** | Multi-source discovery + opportunity schema (`/v1/js/opportunities/*`, `/v1/js/discover/*`) |
| **JB-4** | Employer verification schema + verification-run API (`/v1/js/employer-verifications/*`) |
| **JB-5** | HR contact + conversation schema + outreach API (`/v1/js/hr-contacts/*`, `/v1/js/hr-conversations/*`) |
| **JB-6** | Qualification assessment schema + HR eligibility API (`/v1/js/qualifications/*`) |
| **JB-7** | Opportunity pursuit/lock schema + release logic (`/v1/js/pursuits/*`) |
| **JB-8** | Application package + submission schema + vault (`/v1/js/applications/*`, `/v1/js/application-packages/*`) |
| **JB-9** | Interview scheduling + calendar/Meet integration (`/v1/js/interviews/*`, `/v1/js/calendar/*`) |
| **JB-10** | Interview preparation + mock/voice coaching hooks (`/v1/js/preparation/*`) |
| **JB-11** | Offer management schema + negotiation tracking (`/v1/js/offers/*`) |
| **JB-12** | Agent orchestration: hybrid recruitment-mission cycle (WU-01→WU-13) with approval-gated sends |
| **JB-13** | MCP server exposure (`score_job_fit`, `evaluate_lead_quality`, `extract_lead_intel` adapted to job search) |
| **JB-14** | Evals harness (adversarial cases for recruitment-agent cycle) |

All owner-scoped, Zod-validated, approval-gated for external sends. Real-estate `lead_*` tools filtered out of the shared agent manifest for this domain.

---

## 8. Frontend slices (React workspace)

| Slice | What it adds |
|---|---|
| **JF-1** | React workspace shell + dashboard (`apps/web/src/job-search/`): active pursuits, qualified opportunities, pending HR responses, interview calendar, activity feed |
| **JF-2** | Candidate onboarding + CV intelligence UI: upload, parsing review, evidence/verification view |
| **JF-3** | Recruitment mandate UI: permissions L1/L2/L3, preferences, exclusions |
| **JF-4** | Discovery + verification UI: opportunity inbox, employer-verification status, provisional/confirmed/rejected |
| **JF-5** | Qualification + pursuit UI: HR-eligibility view, lock/release mechanism, active/queued pipeline |
| **JF-6** | Application UI: document vault, tailored CV/cover letter preview, submission record |
| **JF-7** | HR communication UI: conversation history, follow-up tasks, response classification |
| **JF-8** | Interview UI: scheduling calendar, Meet links, preparation plan, mock-interview coaching, round tracking |
| **JF-9** | Offer UI: offer extraction, negotiation position, candidate decision recording |
| **JF-10** | Closure + analytics UI: hiring outcome, archived history, career analytics |

Rewire `App.tsx` to render job-search landing/workspace (auth required), removing real-estate components from this branch.

---

## 9. Execution order (gated per implement.md)

| Order | Slice | Docs required first | Gate before code |
|---|---|---|---|
| 1 | JB-1 / JF-2 | Candidate profile + evidence step doc | implement.md step alignment |
| 2 | JB-2 / JF-3 | Recruitment mandate step doc | implement.md step alignment |
| 3 | JB-3 / JF-4 | Discovery + employer verification step doc | implement.md step alignment |
| 4 | JB-4 / JF-4 | Employer verification step doc | implement.md step alignment |
| 5 | JB-5 / JF-7 | HR contact + conversation step doc | implement.md step alignment |
| 6 | JB-6 / JF-5 | Qualification assessment step doc | implement.md step alignment |
| 7 | JB-7 / JF-5 | Opportunity pursuit/lock step doc | implement.md step alignment |
| 8 | JB-8 / JF-6 | Application package + vault step doc | implement.md step alignment |
| 9 | JB-9 / JF-8 | Interview scheduling + calendar step doc | implement.md step alignment |
| 10 | JB-10 / JF-8 | Interview preparation step doc | implement.md step alignment |
| 11 | JB-11 / JF-9 | Offer management step doc | implement.md step alignment |
| 12 | JB-12 | Agent orchestration step doc | implement.md step alignment |
| 13 | JB-13 / JB-14 | MCP + evals step doc | implement.md step alignment |
| 14 | JF-1 | Dashboard consolidation step doc | visual rollback rule |

**Mandatory rules (do not violate):**
- No code/schema/migrations/routes/tests/tracker updates for a step before step docs prepared and aligned to the current approved step (`Docs/implement.md`).
- `Plan_Backend.md` read-only; do not edit.
- `Docs/implement.md` rules locked; do not add/change/remove/reword unless explicitly asked.
- Mark complete only when implemented + verified with evidence; record in `Docs/test.md`/`Docs/book-api.md`; physical sign-off in `Docs/approve.md` only from user instruction.
- No secrets committed (`.env`, keys, tokens).
- Visual/UI safety: capture baseline before visual changes; report affected files + what user sees + request review; revert immediately if not good; respect `prefers-reduced-motion`.

---

## 10. Verification plan (per slice)

**Static checks (every slice):**
- `pnpm --filter @helm/api typecheck`, `pnpm --filter @helm/api build`, `pnpm --filter @helm/web typecheck`

**Backend smoke (JB-1..JB-14):**
- New `payload_api/job-search/test_job_search_*.py` for mandate/discovery/verification/qualification/pursuit/application/interview/offer/agent cycle
- Regressions: existing auth/chat/actions/tasks/calendar suites stay green

**Frontend smoke (JF-1..JF-10):**
- Playwright: dashboard loads, mandate save, opportunity inbox from API, verification status, pursuit lock/release, document vault, draft application blocked until approval, interview calendar, offer decision capture
- Physical UI sign-off only from user (`Docs/approve.md`)

---

## 11. JustHireMe patterns to port (not copy — AGPL-3.0-only license)

| JustHireMe source | HelmUI target | Porting approach |
|---|---|---|
| `backend/ranking/evaluator.py` + `scoring_engine.py` | Candidate qualification scoring | Re-implement rubric in TS/Python |
| `backend/discovery/quality_gate.py` | Job-source quality gate | Re-implement boilerplate/red-flag rules |
| `backend/profile/*` | Candidate profile ingestion | Re-implement resume/GitHub/LinkedIn parsing |
| `backend/generation/*` | Application package generation | Re-implement generator + PDF renderer |
| `backend/mcp_server.py` | JB-13 MCP server | Re-implement stdio MCP server pattern |
| `backend/evals/harness.py` + cases | JB-14 evals | Add adversarial evals for recruitment-agent cycle |
| `backend/data/vector/embeddings.py` | Local-first search | Local embeddings for opportunity/candidate search |

**License caution:** JustHireMe is AGPL-3.0-only. Do not copy its source into HelmUI. Re-implement patterns/algorithms independently.

---

## 12. Open decisions (must lock before implementation)
- **Apply automation level:** draft applications for user approval vs auto-apply to pre-approved leads? Recommendation: draft + user approval for every external submission (human-in-loop).
- **Profile sources allowed:** resume upload only at MVP; LinkedIn/GitHub ingestion optional later (scraping ToS considerations).
- **External apply channel:** document generation + draft email + user submits, vs automated portal submission? Recommendation: no automated portal submission at MVP.
- **Concurrency:** how many active pursuit locks? Recommendation: 1 priority + 1 secondary + queued verified.

---

## 13. Risks
- AGPL license on JustHireMe — port patterns, don't copy code.
- Job board scraping ToS/rate limits — official APIs where available; respect robots.txt; rate-limit discovery.
- LLM calibration cost — gate expensive LLM scoring to top-K leads.
- Real-estate `lead_*` tools in shared agent manifest — filter out for job-search domain.
- Agent memory injection into LLM could increase token cost — enforce per-run budget.
- Background jobs in-memory only; restart leaves status — known limitation, defer persistent job store.
- Employer communication must disclose AI identity and candidate authorization; respect contact frequency and laws.
