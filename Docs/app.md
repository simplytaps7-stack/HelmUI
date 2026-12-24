# Helm â€” Job Acquisition Agent

> Planning/reference. Active product direction: **Job Acquisition Agent** (AI recruitment coordinator working on behalf of the candidate). Real-estate docs removed from this branch; see `Docs/job-search-agent_implementation_plan.md`.

## Product
- **Helm â€” Your Autonomous AI Career Representative.** Helps job seekers go from CV to employment offer: discover genuine vacancies, verify employers, check eligibility with HR, prepare tailored applications, coordinate interviews, prepare the candidate, follow up, manage offers â€” until an employment outcome.
- Candidate prepares for interviews, attends them, makes final decisions. Helm handles the operational recruitment journey.
- Not a job board or auto-apply spam tool. Helm is the candidate's authorized representative.

## Core workflow (Phases 01â€"14)
01 Candidate onboarding and CV intelligence
02 Candidate authorization and recruitment mandate (L1/L2/L3 permissions)
03 Multi-source job intelligence and discovery
04 Employer and vacancy verification (core differentiator)
05 Candidate qualification verification with HR
06 Opportunity lock and release mechanism
07 Candidate representation and application submission
08 Direct HR and department communication
09 Interview scheduling and Google Meet coordination
10 Candidate interview preparation
11 Post-interview HR follow-up
12 Multiple interview rounds
13 Offer and negotiation coordination (candidate decides)
14 Successful hiring and closure

## Docs
- `Docs/job-search-agent_implementation_plan.md` â€” product workflow + technical replacement plan (JB-1â€"JB-14, JF-1â€"JF-10).
- `Docs/status.md` â€” current status.
- `Docs/future_plan.md` â€” readiness/roadmap.
- `Docs/implement.md` â€” implementation control/gates (rules locked).

## MVP (first release)
WU-01 Candidate Intelligence â€" WU-08 Application Preparation and Submission.

## Controls (must hold)
- AI never autonomously sends/applies; approval-gated external sends.
- User decides every application/offer/signing.
- Employer confirmation is a separate verification status.
- Three independent states: opportunity_status / qualification_status / pursuit_status.
- No secrets committed.
