---
name: lead-assignment-routing
description: Route unassigned leads by keyword rules and agent load.
version: 1.0.0
tags: [real-estate, lead, b2]
---

# lead-assignment-routing

Workflow: **B2** · Used by: Broker

Route unassigned leads by keyword rules and agent load.

## Run
`run B2  or  assign <lead> to <agent> for <task>`

## Steps (registry tools, in order)
1. lead_route_unassigned
2. lead_assign (rule match, else lowest open load among active team members with a login)

## Output
Owner per lead and the reason. Owner-only mode keeps leads with the broker.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
