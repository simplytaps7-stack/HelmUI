# Lead Sources Plan: connect every place a Dubai agency gets leads

Status: **plan · not started** (written 2026-12-24). Nothing here is built until a phase is started; status is tracked in the table in §6 and evidence goes to `Docs/test.md`.

## 1. Goal
Every lead, from any channel, lands in **Leads & Clients** within seconds, with its source recorded. It is de-duplicated, checked for consent, scored, given an owner and a first reply. Nothing is lost in an inbox, a phone or a portal.

## 2. One door for every source (the design)
Every source goes through the same path. A new channel only needs a small "translator"; the rest already exists.

```
Source (portal email, website form, Meta ad, WhatsApp, call, CSV, Zapier…)
   │
   ▼
Intake endpoint  POST /v1/re/intake/:sourceKey   (secret per source, rate-limited)
   │   raw copy kept in re_intake_events (for audit / replay; personal data deleted after 30 days)
   ▼
Translator for that source  → { name, phone, email, message, listingRef, campaign, consent, sourceDetail }
   ▼
leadCapture()  ← already built: de-duplicate (phone/email), consent, score, owner, next action
   ▼
First reply drafted (approval or guardrail policy) + agent notified + CRM sync (if keys)
```

New pieces (small):
- `re_lead_sources` table: owner, kind, name, secret (hashed), field mapping, on/off, counters (received / created / duplicates / errors), last received.
- `re_intake_events` table: raw payload, result (created / duplicate / rejected + reason).
- **Lead sources** screen (under Apps): add a source, copy its link or address, **Send a test lead**, see counts and the last error in plain words.

Reused as is: `leadCapture`, de-duplication (B15), scoring (A3/B4), routing (B2/N31), 90-day follow-up (A7/B6), consent and opt-out, CRM sync, the WhatsApp / Telegram / SMS webhooks.

## 3. Sources, by how often Dubai agencies get leads from them

| # | Source | How leads arrive | How we connect | Keys / access the owner provides | Phase |
|---|---|---|---|---|---|
| S1 | **Property Finder** | Lead emails per enquiry (listing ref, name, phone, message); calls and WhatsApp clicks | Read the lead emails (S6 translator for PF format). Later: the agency's lead/CRM API, where the agency has partner access | Gmail connection or a forwarding address; API access only if PF grants it | P1 (email) · P4 (API) |
| S2 | **Bayut** | Same pattern: lead emails, calls, WhatsApp | Lead-email translator (Bayut format); API later if granted | Same as S1 | P1 · P4 |
| S3 | **Dubizzle** | Lead emails / chat notifications | Lead-email translator (Dubizzle format) | Same as S1 | P1 |
| S4 | **WhatsApp** | Client messages the agency number (also from portal and Instagram "WhatsApp" buttons) | Already built (webhook, consent, guardrailed AI reply) | WhatsApp Business (Meta Cloud API) number + token | P1 (go live) |
| S5 | **Website** | Contact / enquiry forms, "Book a viewing", chat widget | A ready **embeddable form** + a form link per page or campaign; any existing form can POST to the intake link | None (spam protection: rate limit + hidden field + optional captcha key) | P1 |
| S6 | **Email (general inbox)** | Enquiries to info@ / agent mailboxes; developer and partner emails | Read emails with a "Leads" label (Gmail connector) **or** a dedicated forwarding address; the AI extracts the lead and shows its confidence; unclear ones go to review | Gmail connection (Composio) or mail forwarding | P1 |
| S7 | **Instagram & Facebook lead ads** | Lead form on an ad | Meta Lead Ads webhook → fetch the lead → intake (campaign and ad name kept) | Meta app + Page access token | P2 |
| S8 | **Instagram & Facebook DMs** | Direct messages | Meta Messaging webhook (same pattern as WhatsApp); AI reply under guardrails | Same Meta app + Instagram business account | P2 |
| S9 | **Google Ads** | Lead form on search ads; calls from ads | Google Ads lead-form webhook (key per form) → intake; calls via S11 | Webhook key set in Google Ads | P2 |
| S10 | **TikTok ads** | Instant lead forms | TikTok lead webhook / CRM integration → intake; fallback S13 | TikTok Ads access | P2 |
| S11 | **Phone calls** | Calls from portals, ads, signboards, website | One tracking number per source (Twilio); a missed call becomes a lead; voicemail transcribed (STT exists); the AI qualification call is already built | Twilio account + numbers | P3 |
| S12 | **Telegram** | Russian / CIS investors message the bot | Already live | Done | Live |
| S13 | **Zapier / Make (catch-all)** | Any tool we have no direct connector for (LinkedIn Lead Gen, Typeform, Calendly, other CRMs…) | The generic intake link + field mapping | The owner's Zapier/Make account | P0 |
| S14 | **CRM (HubSpot / Salesforce / Zoho)** | Leads already in the agency CRM | Sync is built (outbound); add pull of new contacts | CRM keys | P4 |
| S15 | **Developer launches / broker portals** (Emaar, DAMAC, Sobha …) | Lead lists and registrations; usually no API | CSV import (built) with a consent column + launch tag; emails via S6 | None | P4 |
| S16 | **Events & roadshows** (Cityscape, overseas) | Sign-up sheets, badge scans, QR | QR code → form link tagged with the event; CSV import afterwards | None | P1 (QR) · built (CSV) |
| S17 | **Signboards, flyers, brochures** | People scan or call | QR code + tracking number per board / listing | Twilio for the number | P1 (QR) · P3 (number) |
| S18 | **Referrals & past clients** | Personal introductions | Personal referral link per client / partner agent; the referrer is credited; repeat signals (N30) built | None | P1 |
| S19 | **LinkedIn** | Lead Gen forms, InMail replies | Through S13 (LinkedIn's direct lead API needs partner approval) | Zapier/Make | P2 (via S13) |
| S20 | **WeChat** (if targeting Chinese buyers) | Official account messages | Later, only if the agency targets this market | WeChat official account | Later |

## 4. Phases

**P0: One door (foundation).** `re_lead_sources`, `re_intake_events`, `POST /v1/re/intake/:sourceKey` (secret per source, 60/min limit, 64 KB max, strict field rules), the Lead sources screen with **Send a test lead**, and the generic Zapier/Make source (S13).
*Done when:* a test lead from each source type creates exactly one lead with the right source; a repeat creates no duplicate; a wrong secret is refused; the counters and the last error show on screen.

**P1: Biggest volume, no paid keys needed.** Email lead reading (S1–S3 formats + general S6), website form and embeddable widget (S5), QR and referral links (S16–S18), WhatsApp go-live as soon as keys arrive (S4).
*Done when:* real sample emails from Property Finder, Bayut and Dubizzle (anonymised, provided by the owner) become correct leads with the listing reference; an email that isn't a lead is not turned into one; a website form lead gets a first reply within 1 minute (draft or guardrail policy).

**P2: Social and ads.** Meta lead ads + DMs (S7, S8), Google Ads forms (S9), TikTok (S10), LinkedIn via S13 (S19). Campaign and ad names are kept on the lead, which feeds the N22 campaign attribution.
*Done when:* Meta's and Google's test leads arrive, with the campaign name, and webhook signatures are checked.

**P3: Phone.** Tracking numbers per source, missed call → lead, voicemail transcript, call outcome on the lead (S11, S17).
*Done when:* a test call to a tracking number creates or updates the lead with the right source; a missed call creates a "call back" next action.

**P4: Partner access and back-office.** Portal APIs where the agency has access (S1, S2), CRM pull (S14), developer launch imports (S15).

**P5: Measure.** Per source: leads, qualified, viewings, wins, revenue, cost per lead (cost typed in or imported), median first-reply time. Shown on the broker dashboard (B12/N22).

## 5. Rules that apply to every source (UAE)
- **Consent** recorded per lead with its basis (form tick, inbound message, existing client). Outreach only with consent (existing 30-day rule, cap and kill switch).
- **Telemarketing:** UAE telemarketing rules (2024) limit call hours and protect numbers on the Do-Not-Call Registry. Calls are only suggested inside allowed hours, and opted-out numbers are blocked. *Confirm the current rules with the agency's compliance contact before go-live.*
- **Advertising permit:** ads and listings need the DLD/RERA permit (Trakheesi). The intake keeps the permit or listing reference when the source sends it.
- **Data protection (PDPL):** raw intake copies are deleted after 30 days; leads can be exported or deleted on request; secrets never appear in screens, logs or errors.
- **Never fake:** a source shows "connected" only after a real test lead arrived; nothing says "sent" or "delivered" unless the provider confirmed it.

## 6. Status

| Phase | Status |
|---|---|
| P0 One door | Not started |
| P1 Email, website, QR/referral, WhatsApp go-live | Not started (WhatsApp code built, waiting for keys) |
| P2 Meta, Google, TikTok, LinkedIn via Zapier | Not started |
| P3 Phone tracking | Not started (Twilio call + AI call built, waiting for keys) |
| P4 Portal APIs, CRM pull, developer imports | Not started (CSV import + CRM push built) |
| P5 Per-source ROI | Partly built (B12 source report) |

## 7. What the owner needs to provide (when each phase starts)
- P1: 3–5 **anonymised** sample lead emails from each portal (Property Finder, Bayut, Dubizzle); the website address; the Gmail account (or a forwarding address) that receives leads; WhatsApp Business keys.
- P2: Meta app + Page access; Google Ads access; TikTok Ads access.
- P3: Twilio account and numbers.
- P4: Portal partner API access (if the agency has it); CRM keys.
