# Helm Personal Companion (Older Adults) — Workspace Plan

## Product definition
**Helm Personal Companion** — voice-first independent living.
A personal AI agent for older adults who struggle with technology or live with limited everyday assistance. One voice-operated agent that understands needs, remembers preferences, helps communicate with people, manages everyday activities, and executes practical tasks through connected services.

**Promise:** "You don't need to learn technology. Just tell your agent what you need."

## Product philosophy
1. **Technology exclusion:** smartphones/apps/typing/passwords/navigation are barriers.
2. **Loneliness and isolation:** meaningful social interaction is missing.
3. **Everyday dependency:** calls, transport, groceries, appointments become difficult.
4. **Lack of coordination:** family may live elsewhere.

The same Helm agent addresses all four through one voice interface. This is independent-living and social-connection, **not** a clinical elderly-care/monitoring/diagnostic product.

## Architecture (one agent)
One Helm agent, one identity, one memory, multiple reusable workflows.

- **Voice interface:** Listen · Speak · Understand · Respond.
- **Helm Personal Agent:** Intent · Context · Memory · Preferences · Permissions.
- **Capabilities:** Social connection, Communication, Daily assistance, Essential services, Safety assistance, Home/tech assistance.
- **Connected services (by permission/integration):** Phone, WhatsApp/SMS, Calendar, Transport, Grocery, Smart devices.
- **Execution model:** confirm when needed -> execute -> speak result -> record activity history. User never selects workflows.

## Workspace structure (family/admin setup UI; older adult uses voice)
- **Home / Chat:** "Hello! How can I help you today?" Talk naturally.
- **My Companion:** conversations, hobbies, activities.
- **Family & Friends:** calls, messages, visits, trusted contacts.
- **My Day:** routine, reminders, appointments.
- **Daily Assistance:** shopping, transport, household help.
- **Safety:** emergency contacts, fraud protection.
- **Technology Help:** phone and application guidance.
- **Family/admin:** Profile, Permissions, Activity history, Workflow configuration, Connected services.

## Frontend references (replace real-estate UI)
- `Docs/older-adult/helm-premium-older-adults-website.html` — public landing (voice-first companion).
- `Docs/older-adult/helm-login-page.html` — sign-in.
- `Docs/older-adult/helm-premium-senior-dashboard.html` — companion dashboard/workspace.

## Workflows (same agent, reusable workflows)

| ID | Workflow | Priority | Objective |
|---|---|---:|---|
| WF-01 | Personal onboarding and voice adaptation | P0 | Easy first conversation; no technical setup burden |
| WF-02 | Voice-operated everyday assistance | P0 | One natural request completes a task |
| WF-03 | Social connection and loneliness support | P0 | Companionship + family connection + community participation |
| WF-04 | Family communication and coordination | P0 | Calls/messages/updates with consent and privacy |
| WF-05 | Daily routine and personal organization | P0 | Reminders, routines, schedule, end-of-day summary |
| WF-06 | Shopping and household assistance | P1 | Groceries/household services with confirmation |
| WF-07 | Transportation and going-out assistance | P1 | Independent travel with clear verbal options |
| WF-08 | Digital literacy and technology assistance | P1 | Step-by-step help; do only supported actions |
| WF-09 | Fraud awareness and suspicious communication protection | P1 | Warn, never share OTP/passwords, escalate to trusted contact |
| WF-10 | Emergency and safety assistance | P2 | Explicit request/configured alert -> predefined protocol |

## WF-01 Personal onboarding and voice adaptation (P0)
Trigger: first interaction, voice activation, family-assisted setup.
Steps: introduce by voice; preferred name/language/style; slow/normal/repeat speech; trusted contacts/family; routine/hobbies/interests; common needs; preferred channels; emergency contacts+permissions; explain capabilities with spoken examples; practice commands; save preferences + confirm.
Policy: no clinical intake; collect only what is needed; explicit permission for contacts/sharing.

## WF-02 Voice-operated everyday assistance (P0)
Trigger: voice request.
Steps: listen -> intent -> identify missing info -> ask only missing -> load preferences -> select workflow -> execute via connected service -> speak result -> ask if more help -> record activity.
Examples: call daughter, find taxi, groceries, read messages, tomorrow schedule, remind plants, book plumber.

## WF-03 Social connection and loneliness support (P0)
Trigger: conversation request, scheduled interaction, upcoming social activity.
A Personal companionship: natural conversation by interest/mood signal (no diagnosis); stories/news; remember topics; suggest real social activity when appropriate; arrange if requested; record follow-ups.
B Family connection: identify person/channel; check availability where supported; confirm and call/video call; if unanswered offer message; record outcome; remind future calls if requested.
C Community participation: understand interests; find nearby activities via available services; explain simply; check date/location/requirements; register/contact organizer with authorization; arrange transport; remind; follow up.

## WF-04 Family communication and coordination (P0)
Trigger: voice request, scheduled update, family coordination request.
Steps: identify family member + channel -> retrieve authorized contact -> prepare -> read message aloud when appropriate -> confirm -> execute -> report status -> record -> update coordination tasks.
Family daily updates: only explicitly permitted info; concise summary; apply privacy permissions; share with authorized members; record what/when shared. No automatic transcript/recording sharing.

## WF-05 Daily routine and personal organization (P0)
Trigger: daily schedule or voice request.
Steps: retrieve preferred schedule -> upcoming activities -> voice reminder -> ask if assistance needed -> record confirm/postpone -> reschedule/conflict handling -> remind calls/visits/community -> end-of-day summary.

## WF-06 Shopping and household assistance (P1)
A Grocery: request -> products/qty -> preferred brands/lists -> list -> check services -> read items+total -> authorize -> place order -> track -> announce delivery.
B Household services: need -> provider category -> retrieve/compare price+availability -> present verbally -> confirm -> book after authorization -> notify -> track completion.

## WF-07 Transportation and going-out assistance (P1)
Steps: destination/pickup/time -> options -> accessibility needs where supported -> explain fare/options -> confirm -> book -> share trip with authorized family if requested -> pickup instructions -> confirm arrival when supported.

## WF-08 Digital literacy and technology assistance (P1)
Steps: hear problem -> identify device/app -> goal -> simple spoken next step -> screen guidance where supported -> wait for confirmation per important step -> perform permitted actions where possible -> explain result -> offer repeat -> remember recurring difficulties.

## WF-09 Fraud awareness and suspicious communication protection (P1)
Steps: receive message/description -> extract info -> identify indicators -> explain risk simply -> warn never share OTP/password/banking credentials -> offer trusted family contact -> prepare verification request -> permission before sharing -> record incident/follow-up -> help report through supported channels.

## WF-10 Emergency and safety assistance (P2)
Steps: explicit request or configured alert -> retrieve authorized emergency contacts -> identify assistance -> execute pre-authorized protocol -> contact primary family -> escalate if unanswered -> contact emergency services per protocol -> share authorized location/info where available -> record outcomes -> notify authorized family.
Safety boundaries: missed check-in != emergency; voice cannot detect falls/medical safety; fall detection needs supported sensor/integration; emergency escalation follows predefined rules, not unrestricted LLM.

## Cross-cutting rules
- Voice-first, simple language, no technical jargon.
- Confirm before external/irreversible/cost/sharing actions.
- Privacy by default: no automatic sharing of private conversations/transcripts.
- Activity history for every executed workflow step/result/failure.
- No diagnosis, no clinical monitoring identity, no fabricated emergency detection.
- Every workflow has: trigger, required context, steps, approval policy, failure handling, retry/escalation, execution history.
