---
name: lead-pipeline-risk-review
description: Find stalled deals and leads without a next action; act on them.
version: 1.0.0
tags: [real-estate, lead, b9]
---

# lead-pipeline-risk-review

Workflow: **B9** · Used by: Broker

Find stalled deals and leads without a next action; act on them.

## Run
`run A12  /  run B9  /  run A11`

## Steps (registry tools, in order)
1. deal_stale_scan (reminder + notification, once)
2. deal_stale_rescue (broker review + guardrailed check-in)
3. lead_next_actions

## Output
Stuck deals with idle days and escalation flag; rescue check-in status.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
