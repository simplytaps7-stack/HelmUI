---
name: lead-bulk-reengagement
description: Re-engage a segment of old or cold leads with caps and opt-out checks.
version: 1.0.0
tags: [real-estate, lead, b13]
---

# lead-bulk-reengagement

Workflow: **B13** · Used by: Broker

Re-engage a segment of old or cold leads with caps and opt-out checks.

## Run
`run B13 <segment>  (dormant default; add message: <text> to customise, {first} = first name)`

## Steps (registry tools, in order)
1. lead_reengage_campaign -> lead_outreach (consent granted only, skips anyone contacted in 30 days, guardrails per send, same request never sends twice)
2. pause follow-ups (kill switch) stops it

## Output
Targeted / sent / skipped / blocked counts with a reason per lead.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
