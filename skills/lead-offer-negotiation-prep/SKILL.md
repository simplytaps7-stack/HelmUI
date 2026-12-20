---
name: lead-offer-negotiation-prep
description: Summarize the deal, prepare the next nudge, keep evidence for the close.
version: 1.0.0
tags: [real-estate, lead, a8]
---

# lead-offer-negotiation-prep

Workflow: **A8** · Used by: Agent

Summarize the deal, prepare the next nudge, keep evidence for the close.

## Run
`run A8 for <lead>`

## Steps (registry tools, in order)
1. lead_record_offer (made / countered / accepted / rejected)
2. lead_offer_nudge
3. lead_close_won (needs value, date, evidence)
4. deal_exception_request (B14) for discounts or commission splits

## Output
Deal stage and value, nudge status, next action. Exceptions wait for the broker's decision.

## Rules (all lead skills)
- Owner-scoped: act only on leads the user owns or is assigned.
- Every client-facing message goes through `lead_send_message` guardrails (consent, opt-out, send window, caps, reachability, kill switch). Report the provider status as returned; never call a message sent without a provider receipt.
- `outcome_unknown` is never resent automatically.
- Stop on reply, opt-out, booked viewing, or a closed lead. A person can take over any lead (`take over <lead>`).
- Lost needs a reason; Won needs value, close date and evidence.
- Helm makes no price, legal or contract commitment.
