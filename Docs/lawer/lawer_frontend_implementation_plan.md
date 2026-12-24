# Lawyer Companion — Frontend HTML Implementation Plan (Domain 08)

**Branch:** `Domain-Plan-08-Lawer-AI-Agent-Workspace`  
**Scope:** Frontend UI replacement plan (HTML/React/Tailwind-ready structure, component map, routes, states, data wiring) for Lawyer Companion. Backend plan is separate: `Docs/lawer/lawer_backend_implementation_plan.md`.  
**Status:** PLANNED / NOT STARTED (docs gate). No code/schema/migration/backend behavior change in this step.  
**Goal:** Replace current Real-Estate UI completely with a Lawyer Companion UI (one AI agent, multiple legal workflows, lawyer-controlled execution).

---

## 1. Product/UI direction

**App name (working):** Helm Legal / Lawyer Companion  
**Tone:** calm, precise, trustworthy, professional. No real-estate language/assets.  
**Primary user:** lawyer/principal; future: associate/paralegal roles.  
**Core UX rule:** every AI answer/action is source-traceable and approval-aware.

### Global layout
- Left sidebar: workspace brand + nav + case quick switch + user profile.
- Top bar: current page title, global search ("Search cases, laws, journals, citations"), quick actions (New Matter, Upload Source, Ask Agent), notifications, user menu.
- Main content: page-specific modules.
- Right/context drawer (or split panel): AI Agent chat + selected source/citation/evidence preview.

### Navigation (replace RE nav)
1. Dashboard
2. AI Agent
3. Matters (Cases)
4. Case History
5. Legal Library (Constitution/Acts/Books)
6. Journals
7. Legal Research
8. Documents & Evidence
9. Drafting
10. Court Calendar / Deadlines
11. Updates & Alerts
12. Activity / Audit
13. Settings / Identity

---

## 2. Complete UI replacement map (current -> new)

| Current (real-estate) | New (lawyer) | Action |
|---|---|---|
| `real-estate/Landing.tsx` role broker/agent | Lawyer sign-in/landing (Lawyer workspace, optional firm role later) | Replace copy/roles/visuals |
| `real-estate/Workspace.tsx` RE nav/pages | Legal workspace shell + legal pages | Full replace |
| Leads/Properties/Deals/Marketing/Visits/Team/Reports (RE) | Matters/Library/Journals/Research/Evidence/Drafting/Court/Updates | Remove RE pages, add legal pages |
| RE map/listing/deal components | Case timeline, source viewer, citation cards, evidence register, draft editor | Replace |
| `real-estate.css`, `real-estate-workspace.css` | `legal.css`, `legal-workspace.css` (or renamed tokens) | Replace |
| RE API calls `/v1/re/*` | future `/v1/legal/*` (adapter layer until backend ready) | Replace/wrap |
| RE docs/assets (`Docs/real estate/*`) | `Docs/lawer/*` | RE docs removed; lawyer docs kept |

---

## 3. Route/screen plan

Use existing simple state routing (no new router dependency unless needed).

- `/` landing/sign-in
- `/app/dashboard`
- `/app/agent`
- `/app/matters`
- `/app/matters/:matterId` (overview)
- `/app/matters/:matterId/history`
- `/app/matters/:matterId/evidence`
- `/app/matters/:matterId/drafts`
- `/app/matters/:matterId/deadlines`
- `/app/library` (Constitution/Acts/Books)
- `/app/library/:sourceId` (reader + hierarchy + page)
- `/app/journals`
- `/app/research`
- `/app/documents`
- `/app/drafting`
- `/app/calendar`
- `/app/updates`
- `/app/activity`
- `/app/settings`

Implementation note: keep URL/query-state lightweight (`?page=...&matterId=...&sourceId=...`) to fit current app style.

---

## 4. Page-by-page UI spec

### 4.1 Landing / Sign-in
- Hero: "AI Legal Workspace for lawyers" + trust points (source-traceable, approval-first, case-isolated).
- CTA: Sign in with Google / Dev sign in (existing auth).
- Remove broker/agent real-estate role selector; replace with "Lawyer workspace" (single role now).
- Optional "How it works" strip: Library -> Matter -> Case History -> Research -> Draft -> Hearing.

### 4.2 Dashboard
- Cards: Active matters, Pending approvals, Upcoming hearings/deadlines, New legal updates, Recent uploads.
- "Today for you" panel: next hearing, missing evidence, drafts awaiting review.
- Recent activity timeline (agent actions + lawyer approvals).
- Quick actions: New Matter, Upload PDF/Order, Ask Agent.

### 4.3 AI Agent (chat-first workspace)
- Reuse existing chat surface/components where possible (`Chat.tsx`, cards) but retheme.
- Agent prompt chips: "Summarize this matter", "Find precedent", "Draft legal notice", "Update case history from new order".
- Right side context: selected matter, attached docs, cited sources.
- Response cards must show: answer, citations (source/page/paragraph), confidence/verification state, "Open source", "Use in draft", "Save to matter".

### 4.4 Matters (case list)
- Table/cards: Matter name, client, type (civil/criminal/constitutional/property/family/corporate/tax), court, status, next hearing, last update.
- Filters: status, court, matter type, jurisdiction, assigned lawyer.
- New Matter modal: client details, opposing party, jurisdiction, matter type, case number, court.
- Matter detail header: status badge, next hearing, quick actions.

### 4.5 Case History (centerpiece)
- Left: chronological timeline (approved).
- Right: event detail (source document/page, fact status alleged/verified/disputed, extracted text).
- "Proposed updates" inbox from new uploads/orders; diff view (add/change/conflict).
- Approve/Reject/edit before publish.
- Version history drawer: immutable snapshots + change log.

### 4.6 Legal Library (Constitution/Acts/Books)
- Source list: title, edition, year, jurisdiction, ingestion status (queued/processing/verified/partial/failed).
- Source reader: hierarchy tree (Book > Part > Chapter > Article/Section > Sub-section > Paragraph) + page viewer.
- Show original text and AI explanation separately.
- Actions: Upload source, Re-index, Verify, Compare editions (later).

### 4.7 Journals
- PDF upload/list with metadata (journal, author, date, volume).
- Article/chunk view with cited cases/statutes.
- Search within journals; open original PDF page.

### 4.8 Legal Research
- Query form: issue/question, matter, jurisdiction, date range.
- Results tabs: Statutes/Articles, Judgments, Journals/Books.
- Result card: citation, court, date, legal principle, paragraph/page, treatment (followed/distinguished/overruled/unknown), verification status.
- "Save to matter" and "Insert citation" actions.

### 4.9 Documents & Evidence
- Matter document vault: upload PDF/DOCX/images/scans.
- Evidence register table: fact, source, page, status (verified/pending/allegation), linked event.
- Duplicate/missing/conflict flags.
- Preview original page/snippet.

### 4.10 Drafting
- Template picker: legal notice, reply, petition/application, affidavit, written submission, hearing brief, client advice, case summary.
- Draft editor (left) + sources/evidence panel (right).
- Every paragraph can show citation/evidence references.
- Status: Draft -> Review -> Approved -> Exported.
- Version history.

### 4.11 Court Calendar / Deadlines
- Calendar + list: hearings, filing deadlines, compliance tasks.
- Hearing detail: court, case number, date/time, directions, linked matter.
- "Prepare hearing brief" action (opens agent/drafting with context).

### 4.12 Updates & Alerts
- Feed: new court orders, new judgments, amendments, journal additions, matter doc updates.
- Impact card: what changed, affected matters/sources, suggested action.
- Approve/apply update to case history or library.

### 4.13 Activity / Audit
- Filterable audit log: who/what/when, source, before/after, approval status.
- Include agent runs/tool calls and document ingestion events.

### 4.14 Settings / Identity
- Lawyer profile, firm name, jurisdictions, signature block.
- Agent identity/tone (reuse existing identity settings).
- Notification preferences.

---

## 5. Component plan (React/HTML)

### New folder
`apps/web/src/legal/`

### Files to create
- `LegalLanding.tsx` — landing/sign-in.
- `LegalWorkspace.tsx` — shell + nav + page switch.
- `DashboardPage.tsx`
- `AgentPage.tsx`
- `MattersPage.tsx`
- `MatterDetailPage.tsx`
- `CaseHistoryPage.tsx`
- `LibraryPage.tsx`
- `SourceReaderPage.tsx`
- `JournalsPage.tsx`
- `ResearchPage.tsx`
- `EvidencePage.tsx`
- `DraftingPage.tsx`
- `CourtCalendarPage.tsx`
- `UpdatesPage.tsx`
- `ActivityPage.tsx`
- `SettingsPage.tsx`
- `components/Timeline.tsx`
- `components/CitationCard.tsx`
- `components/EvidenceTable.tsx`
- `components/SourceTree.tsx`
- `components/PageViewer.tsx`
- `components/ApprovalBar.tsx`
- `components/StatusBadge.tsx`
- `legal.css`
- `legal-workspace.css`

### Existing files to modify (UI replacement slice)
- `apps/web/src/Root.tsx` — remove RE/feedback lazy route assumptions as needed.
- `apps/web/src/App.tsx` — switch from `RealEstateLanding/Workspace` to `LegalLanding/Workspace`.
- `apps/web/src/store.tsx` — remove RE-specific state/UI assumptions; add legal UI state.
- `apps/web/src/api.ts` — add legal DTO/types/endpoints (or adapters).
- `apps/web/src/styles.css` — keep design tokens/base; remove RE-specific coupling if any.
- `apps/web/index.html` title/meta.

### Files to remove after replacement (cleanup slice)
- `apps/web/src/real-estate/*`
- `apps/web/src/_fix.py` (if unused)

---

## 6. HTML structure blueprint (for fast implementation)

### Shell
```html
<div class="legal-app">
  <aside class="legal-sidebar">...</aside>
  <div class="legal-main">
    <header class="legal-topbar">...</header>
    <main class="legal-content">...</main>
  </div>
  <aside class="legal-agent-drawer">...</aside>
</div>
```

### Case history block
```html
<section class="case-history">
  <div class="timeline-col">...events...</div>
  <div class="event-detail-col">...source/page/evidence/approval...</div>
</section>
```

### Citation card
```html
<article class="citation-card">
  <h4>Case/Section title</h4>
  <p class="meta">Court / Date / Treatment</p>
  <p class="snippet">...</p>
  <footer>Source: <button>Open page</button> <span>Verified/Unverified</span></footer>
</article>
```

---

## 7. Data/UI states (must be explicit)

For every page/component:
- Loading skeleton
- Empty state (with CTA)
- Error state (retry)
- Partial/processing state (ingestion/OCR/indexing)
- Permission/unauth state
- Approval-required state
- Unverified-source warning state

No fake data shown as real. Mock/demo data only behind explicit demo flag.

---

## 8. Backend dependency / adapter strategy

Backend legal APIs (`/v1/legal/*`) are planned but not implemented yet. Frontend replacement should be staged:

1. **UI shell replacement first:** new lawyer screens + navigation + static/demo-safe placeholders labeled.
2. **Adapter layer:** `api.ts` legal methods return "not connected" states until endpoints exist.
3. **Progressive wiring:** wire each page when its backend slice lands (L1 matters, L2 library, L3 history...).

This allows complete UI replacement now without claiming backend legal features are done.

---

## 9. Implementation phases (frontend)

### FE-L0 Docs/gate (this)
- Plan + file map + cleanup decision.

### FE-L1 Shell replacement
- Replace landing/app shell/nav/topbar/theme.
- Remove real-estate labels/routes from active UI.

### FE-L2 Core legal pages (static/adapter-backed)
- Dashboard, Matters list/detail, Case History, Library, Journals, Research, Evidence, Drafting, Calendar, Updates, Activity, Settings.

### FE-L3 Agent + source-trace UI
- Chat retheme + citation/source/evidence cards + approval UI.

### FE-L4 Backend wiring
- Connect to `/v1/legal/*` slice by slice.

### FE-L5 Cleanup
- Delete `apps/web/src/real-estate/*` and RE assets no longer referenced.
- Verify no "real estate/lead/property deal" UI strings remain.

---

## 10. Acceptance criteria (UI replacement)

- No real-estate navigation, labels, or role flow in active UI.
- Lawyer landing + workspace renders and is navigable.
- All legal nav pages exist with proper empty/loading/error states.
- Case History page supports timeline + source detail + approval UI states.
- Legal Library page supports hierarchy + page/source viewer layout.
- Research/Drafting/Evidence pages show citation/source provenance UI.
- Existing auth/session/theme shell still works.
- `pnpm --filter @helm/web typecheck` and build pass for FE slices.

---

## 11. Cleanup notes (real-estate docs/assets)

- `Docs/real estate/*` removed from active docs (this change) because branch target is Lawyer Companion.
- Real-estate backend/code may still exist temporarily until backend replacement slices remove it safely.
- Any remaining real-estate references must be classified as legacy-backend only, not active product UI/docs.
