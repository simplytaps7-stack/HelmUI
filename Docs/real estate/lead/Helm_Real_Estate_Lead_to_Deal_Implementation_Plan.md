# HELM --- AI-Powered Real Estate Lead-to-Deal Workspace

**Complete product, UX, operating model and step-by-step implementation
plan**\
Version 1.0 · 20 December 2026 · Dubai-first planning baseline

> **Product north star:** One chat-first Helm AI teammate helps a real
> estate brokerage discover and generate leads, respond, qualify,
> nurture, arrange meetings and viewings, coordinate offers, and support
> a verified deal close. Broker and Agent use the same lead engine
> through role-specific views.

> **Core promise:** No qualified enquiry should be forgotten, no
> important follow-up should silently expire, and every lead should have
> a clear owner, current stage, verified history and next action.

**Important:** All sample metrics, names and dashboard values in this
plan are illustrative. The plan is not a claim that these features
already exist in HelmUI. Compare it with the actual repository and
approved engineering steps before implementation.

## How to use this plan

-   Sections 1--4 define product, target users, lead generation and
    lifecycle.
-   Sections 5--8 define Broker/Agent dashboards, lead profile and
    communication.
-   Sections 9--14 define the AI agent, automation, meetings, data,
    compliance and analytics.
-   Sections 15--18 define implementation, acceptance tests, risks and
    MVP.
-   The Word version includes visual lifecycle, architecture and
    dashboard wireframes.

## 1. Product definition and scope

### 1.1 Product statement

Helm is a chat-first AI sales teammate for real estate organisations. It
helps teams discover and generate prospects, respond quickly, qualify
buyer/seller/investor intent, maintain conversations, match prospects to
live inventory, schedule meetings and viewings, manage offers, and
coordinate steps required to close a deal.

### 1.2 Business outcome

Increase the percentage of eligible leads that become attended meetings,
qualified opportunities and completed transactions, while reducing
response delays, manual administration and lead leakage.

### 1.3 In scope

-   Lead generation, source capture, attribution and campaign tracking.
-   Identity resolution, duplicate detection, consent and suppression.
-   Phone, WhatsApp Business, Telegram, email, website chat and human
    handoff.
-   Qualification, enrichment, transparent scoring, assignment and
    prioritisation.
-   Matching against verified available property inventory.
-   Follow-ups, nurture journeys, reminders and lead recycling.
-   Consultations, meetings, site visits, viewings, offers and
    negotiation tracking.
-   Broker and Agent dashboards, chat control, approvals and analytics.
-   CRM, calendar, telephony and communication integrations.
-   Verified deal outcomes and post-close referral/relationship handoff.

### 1.4 Out of scope for first lead-focused release

Full property-management ERP, rent collection, tenancy management,
legal/conveyancing advice, escrow, autonomous negotiation or binding
commitments, unlawful scraping/outreach, and separate autonomous agent
identities.

### 1.5 Target market

Initial assumption: Dubai real estate brokerages and sales teams.
Validate local workflows, provider availability, permitted outreach,
language needs, licensing and regulatory obligations with UAE
specialists before production.

### 1.6 Buyers and users

  -----------------------------------------------------------------------
  Role                    Need                    Helm value
  ----------------------- ----------------------- -----------------------
  Broker owner /          Conversion, visibility, Team pipeline,
  principal               accountability          distribution, SLA and
                                                  analytics

  Sales manager           Workload, follow-up     Team queues, aging,
                          discipline, coaching    performance and
                                                  escalation

  Agent                   Productive              My leads, AI summaries,
                          conversations, fewer    next actions, matching
                          missed tasks            

  Marketing manager       Know which spend        Source attribution and
                          creates qualified deals conversion

  CRM / operations admin  Reliable records and    Integrations, data
                          connected systems       quality, permissions
  -----------------------------------------------------------------------

### 1.7 Product principles

1.  Chat-first control: users ask Helm to inspect, create, update, plan
    and execute in text or voice.
2.  One agent identity: one Helm orchestrator; tools are capabilities,
    not separate agents.
3.  Execution over appearance: completion requires verified backend
    results.
4.  Shared source of truth: Broker, Agent, AI and integrations use the
    same records.
5.  Human authority: humans own relationships, negotiations, commitments
    and legal decisions.
6.  Consent-first communication: channel eligibility and opt-out checked
    before outreach.
7.  Role-aware access: agents see assigned/shared leads; broker scope
    follows policy.
8.  Durable autonomy: scheduled/event-triggered tasks persist beyond
    chat sessions.

## 2. Target people and qualification

### 2.1 Prospect segments

  -----------------------------------------------------------------------
  Segment           Intent            Qualification     Journey
                                      focus             
  ----------------- ----------------- ----------------- -----------------
  End-user buyer    Buy a home        Area, budget,     Enquiry →
                                      bedrooms, move    consultation →
                                      date, finance     shortlist →
                                      readiness         viewing → offer →
                                                        purchase

  Investor          Yield, capital    Budget, strategy, Enquiry → brief →
                    growth, portfolio holding period,   matching →
                                      area, funding     discussion →
                                                        viewing → offer

  Seller / landlord Sell or lease     Authority,        Enquiry →
                    property          property details, appraisal →
                                      expected          mandate →
                                      price/rent,       marketing → offer
                                      timing            

  Tenant / renter   Find home or      Move date, rent   Enquiry → qualify
                    commercial space  budget, area,     → shortlist →
                                      bedrooms, lease   viewing →
                                      needs             application

  Commercial buyer  Acquire or occupy Use, size,        Enquiry → brief →
                    space             location, budget, matching →
                                      decision makers,  inspection →
                                      timing            proposal

  Institutional     Portfolio, land   Mandate size,     Discovery →
  investor          or development    asset class,      qualification →
                    mandate           authority,        mandate →
                                      decision process  diligence →
                                                        transaction
  -----------------------------------------------------------------------

### 2.2 Qualification questions

-   Are you buying, selling, renting, leasing or investing?
-   What property type and locations are relevant?
-   What is the budget range and currency?
-   What is the purpose and expected timeline?
-   What are must-have versus flexible requirements?
-   What funding route is being considered? Capture only what is needed
    and permitted.
-   Who is involved in the decision and who should attend a meeting?
-   Preferred channel, language and contact time?
-   Has the prospect agreed to be contacted on this channel?

### 2.3 Qualification facts and scoring

Store facts separately from AI assessment. Use transparent business
dimensions: intent, budget fit, requirement completeness, timeline,
engagement and readiness. Keep evidence and timestamps. Do not infer or
use sensitive/protected traits such as nationality, ethnicity, religion
or health to score or route prospects.

  -----------------------------------------------------------------------
  Dimension               Example                 Evidence
  ----------------------- ----------------------- -----------------------
  Intent                  Exploring / active /    Prospect statement
                          urgent / unknown        

  Budget fit              Within / stretch /      Prospect-confirmed
                          unknown                 budget

  Requirement             Complete / partial /    Captured criteria
                          unknown                 

  Timeline                0--30 days / 1--3       Prospect statement
                          months / 3--6 months /  
                          later                   

  Engagement              Responding / no         Channel events
                          response / callback     
                          requested               

  Readiness               Needs finance           Prospect or human
                          discussion / ready to   confirmed
                          view / offer            
  -----------------------------------------------------------------------

## 3. Lead generation and discovery

### 3.1 Sources and capture

  -------------------------------------------------------------------------
  Channel             Source            Capture data      Helm action
  ------------------- ----------------- ----------------- -----------------
  Website / landing   Enquiry,          Form, consent     Create,
  page                valuation,        text/version,     acknowledge,
                      callback          campaign/page     route

  Property portals    Listing enquiry   Portal            Import, dedupe
                                        lead/listing ID,  
                                        timestamp         

  Paid search/social  Campaign form     Campaign, ad,     Attribute,
                                        creative, consent measure quality

  Organic social      DM/comment        Platform          Link conversation
                                        identity, message to lead
                                        context           

  WhatsApp inbound    Prospect message  WhatsApp          Respond within
                                        identity,         platform rules
                                        conversation ID   

  Telegram inbound    Official bot      Telegram          Create or link
                                        chat/user ID      lead

  Phone/call centre   Inbound/missed    Caller ID where   Create/update
                      call              lawful, call      lead
                                        outcome           

  Referral            Client, agent,    Referrer,         Attribute
                      partner           permission,       referral
                                        referral terms    

  Event/exhibition    QR, registration, Event, notice,    Import, dedupe,
                      card              contact           assign
                                        permission        

  Permitted outbound  Agent/broker      Source, lawful    Create lead, log
                      prospecting       basis,            outreach
                                        suppression check 

  Developer/partner   Project or        Partner, project, Track partner
                      co-broker         data-sharing      attribution
                                        basis             
  -------------------------------------------------------------------------

### 3.2 Lead capture workflow

1.  Receive through verified integration, approved import or user entry.
2.  Validate required fields; securely preserve original source payload
    where needed.
3.  Create source event with timestamp, source, campaign,
    listing/project and consent context.
4.  Normalize phone/email without overwriting original values.
5.  Run duplicate detection.
6.  Link likely duplicate to existing contact; create a separate
    enquiry/opportunity if requirements differ.
7.  Check permission and restrictions before outbound contact.
8.  Assign by organisation rules; otherwise send to unassigned queue.
9.  Trigger eligible first-response workflow and record outcome.

### 3.3 Campaign types

  -----------------------------------------------------------------------
  Campaign                Purpose                 Measurement
  ----------------------- ----------------------- -----------------------
  Buyer demand            Generate buyer          CPL, contact,
                          enquiries               qualified, meeting and
                                                  deal rates

  Seller valuation        Generate owner/seller   Valid owner, appraisal,
                          mandates                mandate, sale
                                                  conversion

  Investor                Attract investors       Qualified investor,
                                                  meeting, mandate,
                                                  transaction

  Reactivation            Re-engage dormant       Reach, response,
                          eligible leads          opt-out, requalified,
                                                  conversion

  Referral                Generate warm           Volume, qualified rate,
                          introductions           closed deals, cost
  -----------------------------------------------------------------------

**Guardrail:** Purchased, scraped or imported contacts are not
automatically contactable. Record lawful basis/consent, channel
restrictions and suppression decisions for each source.

## 4. End-to-end lead-to-deal lifecycle

1.  **Discover & generate:** campaigns, portals, referrals, website,
    social, events, permitted outbound and partners.
2.  **Capture & deduplicate:** validate, attribute, resolve identity and
    record consent.
3.  **Respond & connect:** prompt permitted call/message, with human
    handoff.
4.  **Qualify & enrich:** need, budget, area, type, purpose, timing and
    decision process.
5.  **Match & nurture:** verified inventory, shortlist, relevant
    information and follow-up.
6.  **Meet & view:** book consultation/viewing, confirm attendance and
    capture feedback.
7.  **Offer & negotiate:** offer, counteroffer, approvals, reservation
    and document coordination.
8.  **Close & retain:** verified transaction, attribution, post-close
    care and referrals.

### 4.1 Lifecycle stages and exit rules

  -----------------------------------------------------------------------
  Stage                   Meaning / required work Exit
  ----------------------- ----------------------- -----------------------
  New                     Valid enquiry received; Contacting
                          dedupe, consent,        
                          source, owner           

  Contacting              Permitted attempts      Two-way contact →
                          underway; record        Contacted
                          outcomes                

  Contacted               Conversation            Qualified or Nurturing
                          established; understand 
                          need                    

  Qualified               Core needs sufficiently Matching / consultation
                          understood              / viewing

  Matching                Search and validate     Shortlist shared / no
                          available inventory     suitable stock

  Nurturing               Interested but not      Re-engaged or Dormant
                          ready;                  
                          stage-appropriate       
                          contact                 

  Meeting / Viewing       Consultation or visit   Offer or Nurture
                          booked/underway         

  Offer / Negotiation     Offer/counteroffer and  Closing or Lost
                          human decisions         

  Closing                 Transaction milestones  Verified Won or Lost
                          being coordinated       

  Won                     Brokerage-defined close Post-close care
                          evidence verified       

  Lost                    Not proceeding; reason  Suppress, nurture or
                          recorded                archive

  Dormant                 No current next action  Re-engage only if
                                                  permitted
  -----------------------------------------------------------------------

> **Implementation note (M1, 2026-12-20):** Matching is tracked as an activity inside Qualified, not a stored stage; "Meeting / Viewing" is stored as `viewing`; "Offer / Negotiation" as `offer`. Canonical stored list: `lead_chat.md` §1.1.

Keep **stage** separate from **priority/temperature**. Suggested
priority: High, Medium, Low, Unscored. Contact state: Not attempted,
Attempted, Connected, No answer, Invalid, Opted out.

Rules: - An attempted call is not a connected contact. - Qualification
needs required fields or an explicit unknown reason. - Never recommend
reserved/unavailable inventory. - Viewing completion requires attendance
outcome. - Won requires configured human-verified close evidence. -
Stage changes record actor, timestamp, old/new stage and reason.

## 5. Broker workspace --- team-wide control

The Broker workspace is the brokerage control tower: lead health, team
workload, response performance, source quality, conversion and
exceptions.

### 5.1 Dashboard layout

  ---------------------------------------------------------------------------
  Area                    What appears            Action
  ----------------------- ----------------------- ---------------------------
  Header                  Brokerage, date range,  Ask Helm, filter
                          team, timezone, search, 
                          Helm chat               

  KPI strip               Active leads, new,      Open filtered records
                          unassigned, SLA risk,   
                          qualified, meetings,    
                          offers, won             

  Pipeline                Counts/conversion by    Inspect stage
                          stage, aging/drop-off   

  Source performance      Portal, website,        Inspect source quality
                          campaign, referral,     
                          social, outbound,       
                          partner                 

  Team workload           Agent capacity, lead    Assign/rebalance/escalate
                          load, response, overdue 
                          tasks                   

  AI operations           Calls, messages,        Inspect run, pause, resolve
                          qualification,          
                          follow-up jobs,         
                          matching                

  Attention queue         Hot leads, SLA          Assign/review
                          breaches, no owner,     
                          failed contact, consent 
                          issue                   

  Performance             Contact, qualified,     Compare teams/sources
                          show, offer, close      
                          rates; response time    
  ---------------------------------------------------------------------------

### 5.2 Broker actions

-   View organisation leads within authorised scope.
-   Create routing rules and SLAs.
-   Assign/reassign with reason and audit.
-   Inspect source, agent and pipeline performance.
-   Approve bulk outreach and high-impact automation changes.
-   Pause automation and inspect failures.
-   Review high-value opportunities and neglected leads.

### 5.3 Broker chat examples

  -----------------------------------------------------------------------
  Broker says                         Helm does
  ----------------------------------- -----------------------------------
  Show today's new leads not          Query organisation, timezone, date
  contacted.                          and contact state; return records.

  Distribute unassigned leads fairly. Check routing, skill/area, workload
                                      and capacity; preview then execute.

  Which campaign generated most       Aggregate defined attribution; show
  closed deals?                       date range and sample size.

  Find hot leads with no next action. Apply transparent criteria; show
                                      owner and recommended action.

  Pause this campaign automation.     Identify exact automation, explain
                                      impact, confirm if needed, pause
                                      and verify.

  Why did response time worsen?       Compare source volume, hours,
                                      capacity, assignment delay and
                                      provider latency.
  -----------------------------------------------------------------------

## 6. Agent workspace --- personal sales execution

The Agent workspace is a personal sales desk focused on assigned leads,
conversations, meetings and deal progression.

### 6.1 Dashboard layout

  -------------------------------------------------------------------------
  Area                    What appears            Action
  ----------------------- ----------------------- -------------------------
  Header                  Agent, team, date/time, Ask Helm
                          availability, chat      

  KPI strip               My active,              Open personal list
                          new/uncontacted,        
                          qualified, follow-ups,  
                          viewings, offers        

  Priority queue          Next action, urgency,   Call/message/schedule
                          SLA, lead summary and   
                          reason                  

  My pipeline             Leads by lifecycle      Open/update lead
                          stage                   

  Conversation inbox      Calls, WhatsApp,        Reply, callback, handoff
                          Telegram, email, web    
                          chat                    

  Calendar                Consultations,          Book/reschedule/outcome
                          viewings, callbacks     

  AI recommendations      Matches, drafts,        Review/approve/dismiss
                          missing facts           

  My performance          Response, contact,      Review
                          qualification, meeting, 
                          offer and close         
  -------------------------------------------------------------------------

### 6.2 Lead card fields

Name/contact (masked by permission), intent, requirement,
budget/currency and verification status, stage, priority, source, last
interaction, next action, owner and explainable AI insight.

### 6.3 Agent daily journey

1.  Ask Helm for today's priorities.
2.  Respond to new leads within SLA and channel permission.
3.  Use summaries to avoid repeating questions.
4.  Confirm missing facts; mark unknowns honestly.
5.  Match and share verified available inventory.
6.  Coordinate meeting/viewing.
7.  Record feedback and next action.
8.  Progress offers with human oversight.
9.  Ask Helm for unresolved leads and tomorrow's queue.

Agent access: assigned/shared leads only; restrict exports and
organisation-wide campaigns unless authorised.

## 7. Unified lead profile and data quality

  -----------------------------------------------------------------------
  Profile section                     Contents
  ----------------------------------- -----------------------------------
  Identity                            Name, phone, email, language,
                                      timezone, contact preference

  Source                              First/latest source, campaign,
                                      portal/listing, referral, timestamp

  Consent                             Channel, purpose, evidence,
                                      opt-out, retention

  Requirements                        Intent, property type, area,
                                      budget/currency, bedrooms, purpose,
                                      timeline

  Qualification                       Verified answers, unknowns,
                                      evidence, confidence

  Communication                       Calls, messages, channel status,
                                      summaries

  Matching                            Inventory, match reasons,
                                      availability checked time,
                                      shortlist

  Activities                          Tasks, reminders, meetings,
                                      viewings, notes

  Deal                                Offers, counteroffers, stage,
                                      outcome and close evidence

  Ownership                           Organisation, team, assigned agent
                                      and history

  AI context                          Recent summary, extracted facts,
                                      missing questions and automation
                                      refs
  -----------------------------------------------------------------------

Rules: retain provenance; store currency explicitly; distinguish
prospect-confirmed, agent-entered, imported and AI-inferred facts; never
silently promote inferred facts to verified; preserve distinct
enquiries; apply retention/deletion policy.

## 8. Communication channels

  --------------------------------------------------------------------------
  Channel           Use                Integration       Controls
  ----------------- ------------------ ----------------- -------------------
  Phone/voice       Fast response,     Telephony API,    Permission, calling
                    discovery,         webhooks,         hours, disclosure,
                    qualification,     STT/TTS, transfer DNC, retry,
                    appointment                          recording
                    confirmation                         

  WhatsApp Business Enquiries,         Official Business Opt-in,
                    property details,  Platform /        templates/session
                    follow-ups,        approved BSP      rules, opt-out,
                    appointments                         rate limits

  Telegram          Opt-in bot         Telegram Bot API  Bot limitations,
                    conversation                         user identity and
                                                         context

  Email             Proposals, longer  Email API/inbound Permission,
                    details, documents parsing           unsubscribe, sender
                                                         reputation,
                                                         attachments

  Website chat      Visitor capture    Web widget/API    Notice, privacy,
                    and qualification                    human handoff

  SMS               Alerts/reminders   Approved provider Consent, sender
                    where permitted                      registration,
                                                         opt-out

  Human meeting     Complex needs and  Calendar          Real availability,
                    negotiation                          timezone, outcome
  --------------------------------------------------------------------------

### 8.1 Communication workflow

1.  Resolve prospect and lead.
2.  Check channel eligibility and permission for this purpose.
3.  Load relevant context and preferred language/channel.
4.  Use approved content and verified property data.
5.  Apply policy, template, rate and approval checks.
6.  Send and store provider ID.
7.  Receive delivery/failure/reply/call webhooks.
8.  Update timeline and next action.
9.  Escalate when human requested, confidence low or commitment
    involved.

### 8.2 Voice agent requirements

Transparent business/AI identity; confirm suitable time; one question at
a time; natural pauses and interruption; exact answers separated from
interpretation; no invented property/price/return/fee/finance/legal
claims; human transfer on request or negotiation; recording only under
applicable notice/consent; clarify if speech recognition uncertain.

### 8.3 WhatsApp and Telegram requirements

Verified identity, platform-compliant templates/windows, human handoff,
provider IDs/statuses, opt-out enforcement, verified inventory, and no
unapproved channel fallback after delivery failure.

## 9. Helm AI agent --- chat-first operating model

### 9.1 One agent identity

One Helm AI orchestrator serves Broker and Agent. Organisation, role and
workspace context determine access. Tools are capabilities, not separate
agent personas.

### 9.2 Agent execution loop

1.  Receive user message or system event.
2.  Resolve actor, organisation, role, timezone and active task.
3.  Classify intent: retrieve, create, update, execute, communicate,
    schedule, automate, analyse, investigate.
4.  Retrieve relevant records and policies.
5.  Plan multi-step/side-effecting tasks.
6.  Select typed tools.
7.  Backend validates permissions, scope, consent, limits and approval.
8.  Execute short tasks or create durable workflow for long-running
    work.
9.  Verify actual state changes.
10. Pause for approval/clarification where needed.
11. Report completed, failed, skipped and pending work with evidence.
12. Persist task context; do not load entire database into prompt.

### 9.3 Tool registry

  -----------------------------------------------------------------------
  Tool family                         Example tools
  ----------------------------------- -----------------------------------
  Lead                                `lead.search`, `lead.create`,
                                      `lead.update`, `lead.assign`,
                                      `lead.stage.change`

  Qualification                       `qualification.extract`,
                                      `qualification.update`,
                                      `qualification.score.explain`

  Communication                       `call.start`, `whatsapp.send`,
                                      `telegram.send`, `email.send`

  Follow-up                           `task.create`, `followup.schedule`,
                                      `followup.pause`, `followup.cancel`

  Property                            `inventory.search`,
                                      `property.match`,
                                      `shortlist.create`,
                                      `availability.verify`

  Meeting                             `calendar.availability`,
                                      `meeting.create`, `viewing.create`

  Deal                                `offer.create`, `offer.update`,
                                      `deal.stage.change`,
                                      `deal.close.verify`

  Automation                          `automation.create`,
                                      `automation.list`,
                                      `automation.pause`,
                                      `automation.resume`

  Governance                          `approval.request`, `policy.check`,
                                      `audit.search`, `execution.cancel`

  Analytics                           `lead.metrics`,
                                      `source.performance`,
                                      `agent.performance`
  -----------------------------------------------------------------------

Every tool needs strict input/output schema, tenant and role checks,
communication consent checks, idempotency for side effects, audit event
and structured result.

### 9.4 Chat interaction types

-   Simple query: "Show my leads due today."
-   Create: "Add buyer Ahmed with these details."
-   Multi-step: "Qualify today's new leads and assign them."
-   Ambiguous: "Follow up with him." Ask which lead if unclear.
-   Standing instruction: "Every weekday report overdue follow-ups at 9
    AM Dubai time." Save persistent automation.
-   Bulk action: preview audience, consent, suppression and message;
    require approval.
-   Investigation: summarise evidence and separate facts from
    hypotheses.

### 9.5 Memory

  -----------------------------------------------------------------------
  Tier                    Contents                Source of truth
  ----------------------- ----------------------- -----------------------
  Conversation            Recent turns,           Conversation
                          references, active task store/summary

  Lead                    Confirmed requirements, Lead records and events
                          interaction summary,    
                          preferences             

  Organisation            Rules, team, SLA,       Versioned configuration
                          templates, routing      

  Automation              Trigger, scope,         Persistent automation
                          condition, action,      records
                          limits, status          

  User preference         Report style, language, User profile under
                          working preference      policy
  -----------------------------------------------------------------------

Do not use LLM memory as source of truth for lead facts, permissions,
scheduled work or execution state.

## 10. Follow-up, nurture and recycling

Every active lead needs a next action or documented reason none is due.
Cadence must respect prospect preference, stage, engagement and channel
policy---not spam a fixed sequence.

  -----------------------------------------------------------------------
  Situation               Action                  Stop/change condition
  ----------------------- ----------------------- -----------------------
  New enquiry/no response First permitted contact Connected, opt-out,
                          promptly; reasonable    invalid, limit reached
                          retry                   

  Needs information       Send requested          Reply, stop request,
                          information and agreed  channel change
                          callback                

  Qualified/evaluating    Relevant shortlist and  Viewing booked or need
                          feedback                changes

  Viewing booked          Confirmation/reminder   Cancelled/rescheduled

  After viewing           Feedback and next step  Offer, decline or
                                                  nurture

  Negotiation             Human-owned milestones  Accepted, withdrawn,
                                                  expired, lost

  Long-term buyer         Relevant check-in if    Opt-out or no longer
                          permitted               interested
  -----------------------------------------------------------------------

### 10.1 Illustrative 90-day nurture

-   Day 0--3: first response, qualification, preference capture.
-   Day 4--14: matching inventory or requested information.
-   Day 15--30: reassess budget, area and timeline.
-   Day 31--60: useful relevant updates where permitted.
-   Day 61--90: reassess intent and agree next contact or pause.
-   After day 90: opted-in long-term nurture, dormant, converted or
    closed.

Replies, opt-outs, complaints, human requests and changed requirements
override default cadence.

### 10.2 Lead recycling

Recycle only where permitted and relevant. Use loss/dormancy reason,
verify current inventory, preserve history, never recycle
opted-out/invalid/DNC records, and measure reactivation, qualification,
opt-out and closed deals.

## 11. Meetings, viewings, offers and close

### 11.1 Meeting/viewing

1.  Identify meeting type.
2.  Capture preferred time, timezone and attendees.
3.  Check real agent/property availability.
4.  Offer actual slots; never invent availability.
5.  Create event after confirmation.
6.  Send permitted confirmation/reminder.
7.  Record attendance, no-show, cancellation or reschedule.
8.  Capture feedback, objections and next action.

### 11.2 Offer tracking

Record amount/currency, property ID, submitter/date, conditions/expiry,
counteroffer history, decision status, human owner and next milestone.
Preserve every version; never overwrite negotiation history.

### 11.3 Close checklist

Human confirms agreement and authority; record milestones and parties;
track documents without legal advice; verify transaction evidence
through authorised sources; record close date/value/attribution; mark
Won only after configured evidence; start post-close care with
permission.

A verbal intention is not a verified Won deal. Define the close event
with the brokerage and legal advisers.

## 12. Data model and integrations

### 12.1 Core entities

Organisation, User, Contact, Lead/Opportunity, Lead Source Event,
Consent Record, Conversation, Message/Call Event, Qualification Fact,
Activity/Task, Automation, Workflow Run, Approval, Property Reference,
Meeting/Viewing, Offer/Deal and Audit Event.

Key requirements: - Tenant ID and organisation scope on all business
records. - Field provenance and timestamps for material facts. - Consent
record per channel/purpose. - Provider IDs and webhook correlation. -
Workflow idempotency and persisted step results. - Audit actor,
resource, timestamp, reason and correlation ID.

### 12.2 Integration adapters

  -----------------------------------------------------------------------
  Integration             Internal adapter        MVP
                          responsibility          
  ----------------------- ----------------------- -----------------------
  CRM                     Sync leads, contacts,   One real customer CRM
                          ownership, activities,  
                          stages                  

  WhatsApp                Send/receive,           Official Business
                          templates, status,      Platform / approved
                          webhooks                provider

  Telegram                Bot updates and         Opt-in bot
                          identity mapping        

  Telephony               Initiate call, status,  Provider selected after
                          transfer, recording     UAE checks
                          metadata                

  Email                   Send/receive, thread,   Authenticated domain
                          delivery                

  Calendar                Availability,           One provider
                          create/update/cancel    

  Inventory               Search, availability,   Authoritative source
                          price, project data     

  Campaign                Forms, campaign         Highest-volume sources
                          metadata and            first
                          conversions             
  -----------------------------------------------------------------------

### 12.3 Event-driven execution

Events: `lead.received`, `lead.assigned`, `message.received`,
`call.completed`, `lead.qualified`, `followup.due`, `meeting.booked`,
`viewing.completed`, `offer.updated`, `consent.withdrawn`,
`deal.closed`.

Use durable workers, outbox/event records, idempotency keys,
authenticated webhooks, persisted progress, reconnectable SSE,
pause/resume and visible retry/dead-letter handling.

## 13. Security, privacy and compliance

This is an engineering baseline, not legal advice. Obtain qualified UAE
legal review of applicable privacy, telemarketing, consumer-protection,
real-estate and platform rules before production.

-   Document lawful basis/consent per source and channel.
-   Store notice version, evidence, timestamp, purpose and withdrawal.
-   Enforce do-not-contact/suppression across channels.
-   Validate calling windows, number/registration rules and retry
    limits.
-   Use official APIs/templates where required.
-   Disclose business/AI identity and offer human escalation.
-   Least privilege, tenant isolation, encryption and secrets
    management.
-   Define recording notice, access, retention and deletion.
-   Restrict export and log sensitive access.
-   Do not use sensitive traits for scoring/routing/recommendations.
-   Humans own negotiation, legal claims, commitments and close
    verification.

### 13.1 Approval matrix (superseded by Autonomy policy v2, 2026-12-20)

All lead actions below run autonomously; the "Default" column now describes the automatic guardrail, not a human click.

| Action | Default (policy v2) |
|---|---|
| Read permitted leads | Automatic within scope |
| Create/update verified data | Automatic with provenance/audit |
| Assign under rules | Automatic; broker can override |
| One-to-one inbound response | Automatic after consent/hours/cap check |
| AI outbound call | Automatic after eligibility, calling-window and consent check; AI disclosure |
| Bulk campaign | Automatic within caps, opt-out and suppression rules; broker kill switch |
| Change broad automation | Automatic, versioned and audited; self-improvement prod publish stays human |
| Negotiation/offer acceptance/commitment | AI does not commit; hands off to human owner |
| Mark Won | Automatic only when close evidence exists (data rule) |
| Delete/export sensitive data | Restricted role, reason and audit (soft delete) |

## 14. Analytics and performance

### 14.1 Broker metrics

  -----------------------------------------------------------------------
  Metric                              Definition
  ----------------------------------- -----------------------------------
  Lead volume                         Distinct valid enquiries in
                                      selected period

  Speed to first response             Received to first successful
                                      eligible response;
                                      median/percentile

  Contact rate                        Two-way contact ÷ eligible leads

  Qualification rate                  Qualified ÷ leads with enough
                                      processing time

  Meeting booking                     Leads with meeting ÷ qualified
                                      leads

  Show rate                           Attended ÷ scheduled meetings, with
                                      cancellation rules

  Offer rate                          Offers ÷ qualified opportunities

  Lead-to-deal                        Verified Won ÷ eligible lead cohort

  Time to close                       Received to verified close

  Cost per qualified lead             Attributed spend ÷ qualified leads

  Revenue attribution                 Verified amount under defined
                                      business rule

  Follow-up compliance                Due follow-ups completed within SLA
                                      ÷ due
  -----------------------------------------------------------------------

### 14.2 Agent metrics

Assigned workload, response time, SLA, contact/qualification,
meetings/show rate, shortlist-to-viewing, offers, verified closes,
overdue tasks, record quality, opt-out handling and customer feedback.

### 14.3 AI vs human

A lead can have both AI and human touches. Use AI-first, human-first,
AI-assisted/human-closed and human-only categories. Include volume,
cohort age, source mix and sample size.

## 15. Step-by-step implementation plan

Build one vertical slice at a time. Do not start with every dashboard
tile or every channel.

  ---------------------------------------------------------------------------------------------------------------
  Phase                  Build                                               Definition of done Priority
  ---------------------- --------------------------------------------------- ------------------ -----------------
  0 Product foundation   Personas, lifecycle, permissions, consent,          Approved spec,     P0
                         integrations, metrics                               event map, role    
                                                                             matrix, data       
                                                                             dictionary         

  1 Lead system of       Tenant/user/contact/lead/source/consent/activity,   Broker and agent   P0
  record                 CRUD, dedupe/search                                 safely manage      
                                                                             leads              

  2 Broker + Agent UI    Dashboards, lists, profiles, pipeline, filters      Role-based screens P0
                                                                             show live data     

  3 Chat tool execution  Intent, typed tools, context,                       Five lead tasks    P0
                         search/create/update/assign                         work through chat  

  4 Activities/follow-up Tasks, due/overdue, scheduler, recurring automation Survives restart;  P0
                                                                             appears in chat/UI 

  5 Inbound capture      Website/webhook, one portal or CRM source,          Lead enters        P0
                         attribution                                         pipeline and       
                                                                             triggers eligible  
                                                                             response           

  6 Communication MVP    One WhatsApp and one telephony provider             Real conversation  P1
                                                                             linked to lead;    
                                                                             failures/opt-out   
                                                                             work               

  7 Qualification/memory Fact extraction, verified status, summary, missing  No invented facts; P1
                         questions                                           provenance saved   

  8 Property matching    Inventory adapter, rules, shortlist, feedback       Only valid matches P1
                                                                             with freshness     

  9 Meetings/viewings    Calendar, booking, reminders, outcomes              Complete audited   P1
                                                                             meeting journey    

  10 Nurture/recycling   Configurable nurture, stage rules, stop conditions  Editable,          P1
                                                                             pausable,          
                                                                             observable         

  11 Offers/close        Offer history, negotiation tasks, close evidence    Auditable outcome; P1
                                                                             no false           
                                                                             auto-close         

  12 Analytics           Source, agent, funnel, cohort, AI/human             Metrics reconcile  P2
                                                                             to records         

  13 Additional          Telegram, email, SMS, more CRMs                     Adapters pass      P2
  integrations                                                               security/failure   
                                                                             tests              
  ---------------------------------------------------------------------------------------------------------------

### 15.1 First sprint sequence

1.  Inspect existing Helm repositories and execution contracts.
2.  Map current lead models, APIs, workflow tables, chat tool loop and
    approvals.
3.  Approve lifecycle, permissions, data dictionary and tests.
4.  Adapt shared schema without duplicating existing tables.
5.  Build tenant-safe lead search/create/update/assign APIs.
6.  Register as typed tools in the existing Helm agent.
7.  Connect chat tool calls to real APIs and show structured results.
8.  Add event logging and verify before/after state.
9.  Build Broker and Agent lead lists against shared APIs.
10. Run permissions, duplicate, retry and audit end-to-end tests.

### 15.2 Milestone gates

-   Gate A: data correctness, tenant isolation, attribution, dedupe,
    provenance and audit.
-   Gate B: chat control with verified read/write.
-   Gate C: durable tasks, safe retries, visible failures and resumable
    approvals.
-   Gate D: consent, opt-out, webhooks and handoff.
-   Gate E: qualification through close traceable.
-   Gate F: customer pilot, support, security, legal and analytics
    reviewed.

### 15.3 Module execution map (lead focus, where to execute)

| Module | What it does | Where to execute (system) | Phase / gate | Status |
|---|---|---|---|---|
| AI Speed to Lead | Calls new leads within 1 minute | Inbound lead event/webhook -> worker queue -> voice/call adapter (Twilio/LiveKit SIP) -> Helm voice agent qualifies -> log to lead timeline/activity; fallback WhatsApp/SMS if call fails | Phase 5 + 6 (voice) + 4; Gate D | Missing (needs telephony/voice stack) |
| AI Qualification | Identifies budget, location and buying intent | Chat/voice intake + tool `qualification.extract/update/score.explain`; save qualification facts on lead; missing-question prompt in chat | Phase 3 + 7; Gate B/E | Partial (fields exist; no auto extract/score workflow) |
| Live Inventory | Connects prospects with available properties | `inventory.search/property.match/shortlist.create` over `re_properties`; show shortlist in chat + lead profile; only verified/available inventory | Phase 8; Gate E | Partial (properties CRUD exists; no matching engine) |
| WhatsApp AI Agent | Handles enquiries 24/7 | Official WhatsApp Business webhook -> consent/opt-out check -> Helm chat agent draft/reply flow -> approval for outbound templates/sends per policy -> activity/audit | Phase 6 + 5 + 10; Gate D | Missing (no WhatsApp provider/webhook) |
| 90-Day Follow-up | Automatically nurtures prospects | Durable nurture workflow/scheduler (BullMQ/worker) by stage; draft messages in chat; approval before external send; stop on reply/opt-out/booked/closed | Phase 4 + 10; Gate C/D | Missing (runtime exists; no lead nurture wired) |
| Lead Enrichment | Adds useful information about prospects | Enrichment adapter (approved provider only) -> write provenance-tagged facts to lead; never overwrite verified fields silently | Phase 7 / 13; Gate A | Missing (no provider/integration) |
| Cold Outreach | Finds buyers and investors | Source/import prospect list (approved/legal only) -> dedupe/consent check -> outreach sequence via approved channel; strict caps + approval | Phase 13 + 10; Gate D | Missing (needs compliant source + consent controls) |
| Lead Recycling | Re-engages old and inactive leads | Scheduled query for stale/no-response/lost-cold leads -> reactivation workflow -> draft personalized nudge -> approval before send -> track outcome | Phase 10; Gate C/D | Missing (planned RE-L2D-4) |
| Intelligent Automation | Changes communication based on buyer stage | Stage/rule engine: trigger on `lead.stage.change`/events -> select next action/template/cadence by stage+intent+engagement; safe actions auto, risky actions approval-gated | Phase 4 + 10 + 11; Gate C | Partial (stages exist; no rules engine wired) |
| CRM Integration | Connects with existing CRM | Adapter sync (HubSpot/Salesforce/Zoho etc.) via webhooks/poll+cursor; idempotent upsert; field mapping; conflict/provenance log | Phase 5 + 13; Gate A/D | Missing (internal RE records only; Composio Gmail/Calendar exists) |
| Sales Dashboard | Compares AI vs human sales performance | Analytics events + materialized views: AI-first/human-first/AI-assisted/human-only cohorts; response time, conversion, show rate, close rate, revenue | Phase 12 + 2; Gate F | Partial (basic counts only; no AI-vs-human attribution) |

**Execution order (practical):** 1) Lead system + capture + qualification facts (P0) -> 2) chat workflow slice A2 + follow-up tasks -> 3) Live Inventory match -> 4) WhatsApp/call channel MVP with approval/consent -> 5) Speed-to-lead + 90-day nurture + recycling + stage automation -> 6) enrichment/CRM connectors -> 7) AI-vs-human dashboard.

### 15.4 UI / visual layer execution plan (highest attractiveness, presentation-safe)

**Priority:** highest attractiveness with simple, clean, non-messy flow. Presentation quality is a release gate.

| UI component (visual layer) | Purpose | Tech (planned) |
|---|---|---|
| Chat Execution Plan card | Shows command intent, steps, autonomous vs approval before run | CopilotKit Generative UI + existing chat cards |
| Live workflow flow/stepper | Real-time generative diagram: queued/running/waiting approval/done/failed | CopilotKit Generative UI + SSE/WebSocket trace events |
| Behind-the-scenes audit panel | Timeline/Tool calls/Model calls/Safety(Hachi)/Approvals/Audit/Self-improvement tabs | React panel + SSE/WebSocket + existing audit/run events |
| Approval preview card | Preview/edit/approve/decline external action with evidence/risk | Existing action card pattern + CopilotKit card |
| Lead Activity queue | Needs-attention/Approvals/Overdue/Failed/All with evidence links | React table/cards + filters + activity/notification APIs |
| Broker god's-eye map (broker-only) | Real-time portfolio map (street/satellite -> area/city) with lead/property/viewing/SLA heat | Mapbox GL JS/MapLibre (+ deck.gl optional) + live events |
| Agent/Broker dashboards | Role-specific KPI cards, priority queue, pipeline, calendar/decision desk | Existing workspace cards/charts, refined for clarity |
| Motion pointer/guided replay | Pointer moves/clicks target with ripple/highlight/state change (demo/replay/guidance) | Motion (motion.dev, Motion for React) |
| Micro-animations (subtle) | Running pulse, active-path flow, approval lock/unlock, success check, error shake, map pin drop; optional small confetti once | Motion/Framer Motion + CSS (respect `prefers-reduced-motion`) |

**Visual rules (must follow):**
- Simple flow, clear cards, strong spacing/typography, no clutter, no noisy animation.
- One primary action per card; status colors consistent; evidence always visible.
- Attractive but calm: motion explains state, never distracts.
- Mobile/desktop responsive; dark/light compatible if theme exists.

**Rollback plan (mandatory for every visual/UI change):**
1. **Before change:** record affected files/components, current behavior, and baseline screenshot/preview note.
2. **Isolate change:** prefer isolated component/feature flag/CSS scope; do not mix visual experiment with backend/data migration.
3. **Implement smallest attractive version:** one surface at a time (card/stepper/map/pointer).
4. **Review immediately:** after each visual change, report what changed (files + what user will see) and request review before continuing.
5. **If not good:** revert immediately to last approved visual state (restore/revert files); keep backend/data-safe logic intact.
6. **No silent visual drift:** no unrelated UI refactors, no hidden style regressions.

## 16. Acceptance criteria

  -----------------------------------------------------------------------
  ID                      Test                    Expected
  ----------------------- ----------------------- -----------------------
  LEAD-001                Same source lead twice  Duplicate handled;
                                                  source events preserved

  LEAD-002                Same phone, different   Separate opportunity
                          requirement             linked to contact

  LEAD-003                Agent searches          Access denied
                          unauthorised lead       

  LEAD-004                Broker searches         Only authorised scope
                          organisation            

  CHAT-001                Today's leads query     Correct organisation
                                                  timezone

  CHAT-002                Ambiguous "follow up    Ask which prospect
                          with him"               

  CHAT-003                Create timeout/retry    No duplicate

  CHAT-004                Tool fails              Report failure, not
                                                  success

  COMMS-001               WhatsApp opt-out        Send blocked and
                                                  suppression saved

  COMMS-002               Undelivered message     Failure recorded; no
                                                  unapproved fallback

  COMMS-003               Prospect asks for human Handoff to agent

  AUTO-001                Follow-up due while     Worker executes and
                          chat closed             persists

  AUTO-002                Automation paused       No new actions start

  AUTO-003                Worker restarts mid-run Safe resume, no
                                                  duplicate side effect

  MATCH-001               Unit reserved           Not recommended as
                                                  available

  MEET-001                Slot unavailable        Real alternatives, no
                                                  invented booking

  DEAL-001                Won without evidence    Human verification
                                                  required

  ANALYTICS-001           AI vs human report      Definitions, cohort and
                                                  sample size

  AUDIT-001               AI changes stage        Actor, old/new,
                                                  timestamp, run ID and
                                                  reason
  -----------------------------------------------------------------------

Non-functional: durable jobs, bounded retries, tenant isolation, secrets
protection, authenticated webhooks, pagination, indexed queries,
correlation IDs, accessibility, audit, idempotency and cancellation.

## 17. Risks and decisions to validate

  --------------------------------------------------------------------------
  Area                    Risk                       Mitigation
  ----------------------- -------------------------- -----------------------
  Dubai compliance        Rules vary by              UAE legal and provider
                          channel/provider           review

  Lead source access      Portals/CRMs restrict      Start with accessible
                          APIs/data                  customer source

  WhatsApp                Opt-in/templates/session   Official API onboarding
                          rules                      

  Voice                   UAE numbers, caller ID,    Provider pilot
                          recording, language/cost   

  Inventory               Stale availability         Authoritative feed,
                                                     timestamp, fail-closed

  AI hallucination        Invented property claims   Ground in verified data
                                                     and safe fallback

  Scoring bias            Opaque/sensitive inference Transparent business
                                                     criteria and audit

  Duplicates              Multi-source repeat leads  Identity resolution,
                                                     separate opportunities

  Adoption                Agent distrust             Chat-first,
                                                     explainable, easy
                                                     correction

  Attribution             AI and human both          Multi-touch definitions
                          contribute                 and cohort reporting

  Over-automation         Excess messaging           Consent, caps, stop
                                                     rules

  Scope creep             ERP ambition delays MVP    Strict lead-to-deal
                                                     scope
  --------------------------------------------------------------------------

### Pilot decisions

1.  First CRM/system of record?
2.  Main portals, website and paid sources?
3.  Lead ownership model?
4.  Actual response SLA and business hours?
5.  MVP lead types?
6.  Required languages and voice?
7.  Approved UAE telephony and WhatsApp providers?
8.  What event defines a completed deal?
9.  Which actions are pre-authorised versus broker-approved?

## 18. MVP boundary and final definition

### Build first

-   Shared multi-tenant lead database, source, consent, owner, stage,
    requirements and activity.
-   Broker dashboard: all leads, unassigned, pipeline, workload, SLA
    exceptions, basic source metrics.
-   Agent dashboard: my leads, priority queue, conversations,
    follow-ups, meetings, personal pipeline.
-   Chat tools: search, create, update, qualify, assign, schedule
    follow-up.
-   Durable workflow engine with idempotency, retry, pause/resume and
    audit.
-   One real inbound source and one approved communication channel.
-   Human handoff and approval for bulk communication and commercial
    decisions.
-   Lead-to-deal stages through meeting/viewing, offer, Won/Lost with
    verified close policy.

### Defer

Multiple CRMs simultaneously, every channel at launch, questionable
enrichment sources, autonomous negotiation/commitments, predictive
scoring before clean outcomes, advanced attribution before reliable
events, full property ERP.

### Success definition

A broker can ask Helm to inspect today's new leads, identify uncontacted
eligible prospects, qualify them, match inventory, assign agents and
schedule next actions. Agents manage assigned prospects, conversations,
meetings and offers through chat. Every action is visible, auditable and
recoverable, and the business measures which sources and activities
contribute to verified deals.

> **Final product definition:** Helm is one AI sales teammate
> controlling a shared, permissioned lead-to-deal operating system
> through chat. It discovers and generates leads, manages communication,
> qualifies prospects, coordinates agents and meetings, nurtures
> opportunities, supports negotiation and tracks verified closure---with
> humans retaining authority over relationships and commitments.

## Appendix A --- Example chat command library

  -----------------------------------------------------------------------
  Command                             Capability
  ----------------------------------- -----------------------------------
  Give me my top 10 leads to contact  Retrieval and priority explanation
  today and explain why.              

  Show new leads not contacted within SLA exception list
  SLA.                                

  Create a buyer lead from this       Extraction, dedupe, creation
  WhatsApp conversation.              

  What is missing to qualify this     Qualification completeness
  prospect?                           

  Find available properties matching  Inventory matching
  confirmed requirements.             

  Prepare WhatsApp follow-ups for     Contextual draft and approval
  these prospects.                    

  Book a viewing when agent and       Calendar/inventory availability
  property are available.             

  Pause nurture for leads who         Automation update
  replied.                            

  Show lost budget-mismatch leads     Recycling
  that may match current stock.       

  Which source generated most         Attribution
  verified deals last quarter?        

  Prepare today's team briefing and   Proactive reporting
  neglected leads.                    

  Show deal history and remaining     Timeline and closing checklist
  close steps.                        
  -----------------------------------------------------------------------

## Appendix B --- Repository artefacts to create

-   `Product/lead-management/PRD.md` --- scope, personas, lifecycle,
    requirements.
-   `Product/lead-management/UX-spec.md` --- Broker/Agent dashboard,
    list, profile and chat states.
-   `Product/lead-management/data-dictionary.md` --- entities, fields,
    enums, provenance, retention.
-   `Product/lead-management/tool-contracts.md` --- typed tool schemas,
    permissions and side effects.
-   `Product/lead-management/automation-catalog.md` --- triggers,
    conditions, actions, retries, stop rules.
-   `Product/lead-management/integration-matrix.md` --- providers,
    credentials, webhooks and tested capabilities.
-   `Product/lead-management/security-compliance-checklist.md` ---
    controls and owners.
-   `Product/lead-management/test-plan.md` --- acceptance, permission,
    failure and end-to-end tests.
-   Align implementation with the existing `Docs/steps.md` and
    `Docs/test.md` workflow.
