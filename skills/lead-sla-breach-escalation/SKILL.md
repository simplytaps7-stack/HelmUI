---
name: lead-sla-breach-escalation
description: Find leads past the 5-minute first-response SLA and high-value leads; escalate.
version: 1.0.0
tags: [real-estate, lead, b3-b5]
---

# lead-sla-breach-escalation

Workflow: **B3/B5** · Used by: Broker

Find leads past the 5-minute first-response SLA and high-value leads; escalate.

## Run
`run B3  /  run B5`

## Steps (registry tools, in order)
1. lead_sla_escalate (urgent next action, agent + broker notification, once per lead)
2. lead_high_value_escalate (tag, brief the broker, guardrailed intro if never contacted)

## Output
Escalated leads with minutes since creation; high-value briefs.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
