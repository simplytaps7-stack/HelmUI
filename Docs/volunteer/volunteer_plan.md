# Volunteer Agent — Product & Implementation Plan (Docs)

**Status:** PLAN (docs only). No code changed.  
**Branch:** `Domain-Plan-06-AI_Community_Volunteer_Agent-Workspace` (currently contains real-estate code; to be replaced).  
**Rule:** `Docs/implement.md` gates apply before implementation (step docs aligned to approved step, evidence before complete, no unverified external side effects, no secrets).

## 1. Product concept
**Volunteer Agent — the AI operations coordinator for volunteer organisations.**  
An AI-powered community/volunteer operations assistant that helps volunteer organisations plan, organise, coordinate, execute, and measure voluntary work.

- **Organisations:** less time on registrations, calls, messages, schedules, resources, reports.
- **Volunteers:** discover meaningful work, join, understand responsibilities, participate without complicated processes.
- **AI agent:** handles repetitive coordination and keeps projects moving; organisation staff retain control over important decisions.

Not a volunteer directory/social app. Core job: help organisations get voluntary work completed.

## 2. End-to-end lifecycle
1. **Organisation onboarding** (NGO/non-profit/community group/foundation) -> verified profile/workspace.
2. **AI understands needs** (goals, projects, volunteers, resources).
3. **Project planning/creation** (activities, tasks, dates, locations, budget/resources).
4. **Volunteer discovery/recruitment** (publish, invite, register, match).
5. **Coordination/preparation** (availability, assignment, communication, resources).
6. **Real-world volunteer work** (attendance, tasks, field updates, evidence).
7. **Completion/impact reporting** (verification, feedback, impact, lessons learned).
8. **Next project** (reuse volunteers, improve coordination).

One central Volunteer Agent; capabilities are skills/workflows (not separate agents).

## 3. Phase details (from spec)

### Phase 1 — Organisation onboarding
Inputs: name/description, work type (education/environment/food/healthcare/disaster relief/animal welfare etc.), locations, contacts/authorised coordinators, volunteer requirements/policies, resources/funding info.  
Agent: conversational intake, create profile, identify project types, suggest structure, import existing volunteers/projects, explain capabilities.  
Output: verified organisation profile + coordinator account + workspace.  
Control: organisation verification required before public recruitment or donation requests.

### Phase 2 — Project creation and planning
Chat-first creation. Example: “tree plantation drive in Bhubaneswar next Sunday, need 30 volunteers”.  
Fields: name, category, location, date, volunteers needed, objective, resources, coordinator, status=draft.  
Agent: understand objective, ask missing essentials, break into activities/tasks, estimate roles, resource checklist, schedule, safety/permission requirements, present plan for approval.  
Human approval before publication/external commitments.

### Phase 3 — Volunteer recruitment and discovery
Discovery: listings, location/distance, interest/skills, date/availability, org invitations, WhatsApp/Telegram announcements, public links.  
Registration: open project -> read requirements -> register interest -> provide availability/skills -> confirm -> receive confirmation/instructions.  
Agent: draft announcements, send approved invitations, answer common questions (from approved project info), track registrations/gaps, remind incomplete registrations, suggest suitable volunteers by stated skills/availability/preferences/consent.  
Rule: no automatic messages to people without consent.

### Phase 4 — Volunteer matching and assignment
Consider availability, skills, location/travel, age/eligibility, voluntarily provided accessibility needs, safety requirements, prior commitments/workload.  
Workflow: review volunteers -> recommend role assignments -> identify unfilled roles -> prepare task descriptions -> send proposed assignments -> collect acceptance -> escalate unfilled/sensitive roles.  
Control: coordinator approval for safeguarding/vulnerable people/sensitive responsibilities.

### Phase 5 — Resource and logistics coordination
Manage equipment/materials, transport, food/water, venue access, safety equipment, funding/sponsorship, partners.  
Workflow: checklist -> missing resources -> track owned resources -> prepare sponsor/donation requests -> track promised/received -> assign logistics responsibilities -> prep reminders.  
Control: can prepare/track; cannot spend money, accept financial commitments, or make public fundraising claims without explicit authorisation.

### Phase 6 — Communication and volunteer support
Channels: in-app chat, WhatsApp, Telegram, email, SMS where needed.  
Handles: join confirmation, reminders, location changes, cancellations/vacancy flag, Q&A from approved info, task-change notifications, follow-ups, postponements.  
Rule: single reliable source of project info; no conflicting instructions.

### Phase 7 — Project execution and live monitoring
Before: confirm attendance, share location/instructions, confirm resources, share emergency/escalation contacts, remind leaders.  
During: check-ins, task status, progress updates, resource issues, safety escalation, notify delays/absences.  
Statuses: Not started, Assigned, In progress, Blocked, Reported complete, Verified complete.  
Rule: volunteer report != verified completion.

### Phase 8 — Completion verification
Evidence: before/after photos, team-leader confirmation, task checklists, attendance, resource usage, partner/beneficiary confirmation where appropriate.  
Workflow: submit completion -> check required evidence -> leader review -> coordinator approves/requests clarification -> verified complete -> project completion calculated from verified tasks.  
Distinguish planned / reported / verified outcomes.

### Phase 9 — Feedback and impact reporting
Volunteer feedback: organised, clear responsibilities, resources sufficient, volunteer again, improvements.  
Org report: registered/attended/tasks completed/verified outcome/volunteer hours/resources used/status.  
Outputs: completion, participation, hours, resource utilisation, impact summary, lessons learned, recommendations. Impact claims must be evidence-backed.

### Phase 10 — Volunteer retention and future projects
Ask future interests; update skills/availability with consent; recommend upcoming projects; invite previous participants; recognise contributions; identify potential team leaders; plan recurring activities.

## 4. Agent skills (one agent)
Organisation management, Project management, Volunteer management, Volunteer matching, Recruitment, Scheduling, Task management, Resource management, Communication, Field coordination, Verification, Impact reporting.  
Principle: agent manages workflow; organisation controls decisions.

## 5. User experiences
### A. Organisation dashboard
Overview, Projects, Volunteer directory, Applications/registrations, Task assignments, Calendar/schedules, Resources/donations, Communication centre, Attendance/field updates, Reports/impact, AI Agent chat, Organisation settings.  
Must answer: active projects? volunteers available? tasks pending? problems needing attention? work actually completed?

### B. Volunteer experience
Discover projects, view details, join/withdraw, assigned tasks, upcoming schedules, messages/reminders, check-in/progress, submit evidence, contribution history, feedback, natural-language chat.

### C. AI Agent workspace
Chat commands (create project, find volunteers, who not confirmed, assign roles, prepare message, blocked tasks, generate report). Activity timeline states: understood/completed, prepared/completed, drafted/completed, awaiting approval, pending/running/failed. Coordinator sees what agent did/doing/needs approval.

## 6. Human approval matrix
| Action | Control |
|---|---|
| Create project draft | Agent auto |
| Generate tasks | Agent auto |
| Recommend volunteers | Agent auto |
| Send recruitment/external messages | Approval before sending |
| Assign routine tasks | Volunteer acceptance required |
| Publish project | Coordinator approval |
| Request donations | Approval required |
| Spend money | Explicit human authorisation |
| Access sensitive beneficiary info | Restricted permissions |
| Verify completion | Human confirmation for consequential claims |
| Handle safety incidents | Escalate to responsible human |

Never autonomous: vulnerable beneficiaries, children participation, volunteer misconduct, emergency response, spending, public fundraising claims.

## 7. MVP (build first)
1. Organisation onboarding
2. Project creation through chat
3. Volunteer registration
4. Volunteer matching and assignment
5. Messaging and reminders
6. Task tracking and completion reports

Then: resources/donations, attendance/evidence verification, WhatsApp integration, volunteer history/recognition, org collaboration, advanced analytics.
Pilot: 1 NGO, 1 community, 1 project type, 20–30 volunteers, 2–3 projects.

## 8. Success metrics
Time to create project, time to recruit, registration-to-attendance rate, task completion rate, project completion rate, coordinator hours saved, volunteer retention, resource fulfilment rate, verified impact.

## 9. Roadmap
Stage 1 Organisation workspace; Stage 2 Project operations; Stage 3 Volunteer operations; Stage 4 Communication; Stage 5 Execution tracking; Stage 6 Impact and retention.

## 10. Open decision (must lock before implementation)
Target only verified NGOs/volunteer organisations initially, or also informal community groups? Affects onboarding, trust verification, permissions, public publishing, donations/beneficiary safeguards. **Default for plan:** verified organisations only (pilot).
