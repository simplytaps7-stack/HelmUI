---
name: lead-viewing-booking
description: Propose a slot, book the viewing, confirm with the client, set reminders.
version: 1.0.0
tags: [real-estate, lead, a5]
---

# lead-viewing-booking

Workflow: **A5** · Used by: Agent

Propose a slot, book the viewing, confirm with the client, set reminders.

## Run
`run A5 for <lead>`

## Steps (registry tools, in order)
1. lead_shortlist_create (A4) if no shortlist
2. lead_book_next_viewing (first free 11:00/14:00/17:00 slot in 3 days; available stock only)
3. viewing_prep (A13) the day before

## Output
Viewing on the calendar, confirmation status, post-visit task. After it: run A6 for <lead>: attended|no show, <feedback>.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
