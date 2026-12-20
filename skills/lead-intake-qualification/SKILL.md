---
name: lead-intake-qualification
description: Capture a new lead, dedupe, extract requirements, score, and set the next action.
version: 1.0.0
tags: [real-estate, lead, a1]
---

# lead-intake-qualification

Workflow: **A1** · Used by: Agent

Capture a new lead, dedupe, extract requirements, score, and set the next action.

## Run
`run A1 for new lead: <name>, <phone/email>, <requirement>, <budget>`

## Steps (registry tools, in order)
1. lead_capture (dedupes by email/phone)
2. lead_qualify (score 60+ qualified, 30-59 nurturing)
3. lead_match_properties
4. lead_assign
5. lead_send_message (first response)
6. lead_set_next_action

## Output
Lead record, score with reasons, owner, first-response status, next action with due time.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
