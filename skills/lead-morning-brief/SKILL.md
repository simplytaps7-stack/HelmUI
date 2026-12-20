---
name: lead-morning-brief
description: Overnight summary: open, unassigned, SLA breaches, high priority, follow-ups due, blocked sends.
version: 1.0.0
tags: [real-estate, lead, b10]
---

# lead-morning-brief

Workflow: **B10** · Used by: Broker

Overnight summary: open, unassigned, SLA breaches, high priority, follow-ups due, blocked sends.

## Run
`/workflow morning-brief  or  run B10`

## Steps (registry tools, in order)
1. runLeadCommand morning brief
2. lead_digest (also posts an in-app notification)

## Output
Counts plus lead names per row; says whether automation is paused.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
